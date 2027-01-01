import assert from 'node:assert/strict'
import { globSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'
import { parse } from 'parse5'
import { parse as parseYaml } from 'yaml'
import { noteDates, parseHistory, sortNotes } from '../dates.mjs'

const attr = (node, key) => node.attrs.find(a => a.name === key)?.value
const text = node => node.value ?? (node.childNodes ?? []).map(text).join('')

function find(root, tag, className) {
  const result = []
  function visit(node) {
    if (
      node.tagName &&
      (!tag || node.tagName === tag) &&
      (!className || attr(node, 'class')?.split(/\s+/).includes(className))
    )
      result.push(node)
    node.childNodes?.forEach(visit)
  }
  visit(root)
  return result
}

function published(file) {
  const header = readFileSync(file, 'utf8').match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  const meta = header && parseYaml(header[1])
  return !meta?.draft && meta?.published !== false
}

const origin = 'https://blog.test'
const routes = globSync('dist/notes/*/index.html').map(file => `/notes/${basename(dirname(file))}/`)
const pages = new Map(
  ['/', '/notes/', ...routes].map(route => {
    const doc = parse(readFileSync(join('dist', route, 'index.html'), 'utf8'))
    const ids = find(doc)
      .map(node => attr(node, 'id'))
      .filter(id => id !== undefined)
    return [route, { doc, ids: new Set(ids), count: ids.length }]
  }),
)

test('个人首页保留原版介绍和导航，笔记目录有独立入口', () => {
  const { doc } = pages.get('/')
  const [title] = find(doc, 'h1')
  assert.ok(title && text(title).replace(/\s/g, '').includes('和AI一起向上攀登'))
  for (const name of ['portrait', 'hanging-spider', 'dock', 'github-node']) {
    assert.ok(find(doc, null, name).length, `首页缺少 .${name}`)
  }
  const [dock] = find(doc, null, 'dock')
  assert.ok(
    find(dock, 'a').some(a => attr(a, 'href') === '/notes/'),
    '导航缺少笔记链接',
  )
  for (const name of ['note-link', 'note-list', 'article-list', 'prose']) {
    assert.equal(find(doc, null, name).length, 0, `首页不应包含 .${name}`)
  }
  assert.ok(!find(doc, 'input').some(input => attr(input, 'type') === 'search'))
})

test('笔记目录只展示已发布文章的站内入口和分享稿，不预加载正文', () => {
  const { doc } = pages.get('/notes/')
  const links = find(doc, 'a', 'note-link')
  assert.equal(routes.length, globSync('AI/**/*.md').filter(published).length)
  assert.deepEqual(
    links.map(a => decodeURIComponent(attr(a, 'href'))).sort(),
    [...routes, '/kv-cache-share/'].sort(),
  )
  for (const link of links) {
    const href = decodeURIComponent(attr(link, 'href'))
    if (href === '/kv-cache-share/') continue
    const [title] = find(pages.get(href).doc, 'h1')
    assert.ok(title && text(title).trim() && text(link).includes(text(title)), `索引标题不匹配 ${href}`)
    assert.notEqual(attr(link, 'target'), '_blank')
  }
  assert.equal(find(doc, null, 'prose').length, 0)
  for (const route of ['/', '/notes/']) {
    for (const link of find(pages.get(route).doc, 'link')) {
      assert.doesNotMatch(attr(link, 'href') ?? '', /^\/notes\/[^/]/)
    }
  }
})

test('笔记从新到旧排列，列表和正文显示相同的发布、更新日期', () => {
  let last = Infinity
  for (const link of find(pages.get('/notes/').doc, 'a', 'note-link')) {
    const route = decodeURIComponent(attr(link, 'href'))
    const [dates] = find(link, 'span', 'note-dates')
    assert.match(text(dates), /发布\s+\d{4}-\d{2}-\d{2}\s+更新\s+\d{4}-\d{2}-\d{2}/)
    const times = find(dates, 'time')
    assert.equal(times.length, 2)
    for (const time of times) {
      const value = attr(time, 'datetime')
      assert.ok(Number.isFinite(Date.parse(value)), route)
      assert.equal(text(time), value.slice(0, 10))
    }
    const published = Date.parse(attr(times[0], 'datetime'))
    assert.ok(published <= last, route)
    last = published
    if (pages.has(route)) {
      const [header] = find(pages.get(route).doc, 'header', 'article-head')
      assert.equal(text(find(header, 'span', 'note-dates')[0]), text(dates))
    }
  }
})

test('改名和修订保留首次发布日期，同日发布按时间排序', () => {
  const records = parseHistory(
    [
      '@2026-07-23T08:00:00+08:00',
      'A\tAI/原稿.md',
      '@2026-07-23T09:00:00+08:00',
      'A\tAI/新文.md',
      '@2026-07-24T08:00:00+08:00',
      'R099\tAI/原稿.md\tAI/修订.md',
      '@2026-07-25T08:00:00+08:00',
      'R100\tAI/修订.md\tAI/改名.md',
    ].join('\n'),
  )
  const old = noteDates({ source: 'AI/改名.md' }, records)
  const recent = noteDates({ source: 'AI/新文.md' }, records)
  assert.equal(old.published, '2026-07-23T08:00:00+08:00')
  assert.equal(old.updated, '2026-07-24T08:00:00+08:00')
  assert.deepEqual(sortNotes([old, recent]), [recent, old])
  const migrated = { source: 'AI/改名.md', published: '2025-01-01', updated: '2025-02-01' }
  assert.deepEqual(noteDates(migrated, records), { published: migrated.published, updated: old.updated })
  assert.throws(() => noteDates({ ...migrated, published: '2025-02-29' }, records), /日期无效/)
})

test('每篇正文均可直接阅读，目录覆盖二级标题', () => {
  for (const route of routes) {
    const { doc } = pages.get(route)
    const [article] = find(doc, 'article')
    assert.ok(article, route)
    assert.ok(
      find(doc, 'a', 'return').some(a => attr(a, 'href') === '/notes/'),
      `${route} 缺少返回笔记目录的链接`,
    )
    assert.equal(find(doc, 'h1').length, 1, route)
    const [prose] = find(article, null, 'prose')
    assert.ok(prose && text(prose).trim(), route)
    const headings = find(prose, 'h2')
    if (!headings.length) continue
    const [toc] = find(doc, 'nav', 'toc')
    assert.ok(toc, `缺少目录 ${route}`)
    const targets = find(toc, 'a').map(a => decodeURIComponent(new URL(attr(a, 'href'), origin + route).hash))
    for (const heading of headings) {
      const id = attr(heading, 'id')
      assert.ok(id && targets.includes('#' + id), `${route} 目录遗漏 ${text(heading)}`)
    }
  }
})

test('页面 ID 唯一，站内链接、锚点与资源存在', () => {
  for (const [route, { doc, ids, count }] of pages) {
    assert.equal(ids.size, count, `${route} 存在重复 ID`)
    for (const node of find(doc)) {
      const ref = attr(node, 'href') ?? attr(node, 'src')
      if (node.tagName === 'img') {
        assert.ok(ref, `${route} 图片没有 src`)
        assert.notEqual(attr(node, 'alt'), undefined, `${route} ${ref} 缺少 alt`)
      }
      if (ref === undefined) continue
      const url = new URL(ref, origin + route)
      if (url.origin !== origin) continue
      const path = decodeURIComponent(url.pathname)
      const file = join('dist', path, path.endsWith('/') ? 'index.html' : '')
      assert.ok(statSync(file, { throwIfNoEntry: false })?.isFile(), `${route} → ${ref}`)
      if (url.hash && pages.has(path)) {
        assert.ok(pages.get(path).ids.has(decodeURIComponent(url.hash.slice(1))), `${route} → ${ref}`)
      }
    }
  }
})

test('Markdown 相对路径和双链指向站内文章，公式与图表已静态渲染', () => {
  const prose = slug => find(pages.get(`/notes/${slug}/`).doc, null, 'prose')[0]
  const links = slug => find(prose(slug), 'a').map(a => attr(a, 'href'))
  assert.ok(links('rag-index').includes('/notes/bm25/'))
  assert.ok(links('agent-architecture').includes('/notes/claude-code/'))
  const formulas = find(prose('bm25'), 'math')
  assert.ok(
    formulas.some(node => attr(node, 'display') === 'block'),
    '缺少 BM25 评分公式',
  )
  assert.ok(
    formulas.some(node => attr(node, 'display') !== 'block'),
    '缺少行内公式',
  )
  const images = find(prose('rag-overview'), 'img')
  const overview = images.find(img => /全链路/.test(attr(img, 'alt')))
  assert.ok(overview && attr(overview, 'src').startsWith('/'), '缺少本地 RAG 全链路图解')
  assert.ok(
    images.some(img => /\.svg$/.test(attr(img, 'src'))),
    '缺少流程图',
  )
  for (const img of images) assert.equal(attr(img, 'loading'), 'lazy')
})
