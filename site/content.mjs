import { glob, mkdir, readFile } from 'node:fs/promises'
import { posix as path } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { md, contentFile, prepareMedia } from './markdown.mjs'
import originalSlugs from './slugs.json' with { type: 'json' }

const slugs = new Map(Object.entries(originalSlugs))
const slugify = text =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
const plain = tokens =>
  tokens
    .map(t => (t.type.endsWith('break') ? ' ' : t.content))
    .join('')
    .trim()

async function readPost(source) {
  const file = (await readFile(await contentFile(source), 'utf8'))
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
  const front = file.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)
  const meta = front ? (parseYaml(front[1]) ?? {}) : {}
  if (meta.draft || meta.published === false) return

  const stem = path.basename(source, '.md')
  const slug = meta.slug ?? slugs.get(source) ?? slugs.get(stem) ?? slugify(stem)
  if (typeof slug !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(slug)) {
    throw new Error(source + ' 的 slug 无效')
  }
  const body = file.slice(front?.[0].length ?? 0)
  const tokens = md.parse(body, {})
  const titleIndex = tokens.findIndex(t => t.type === 'heading_open' && t.tag === 'h1')
  const title = titleIndex < 0 ? (meta.title ?? stem) : plain(tokens.splice(titleIndex, 3)[1].children)
  const ids = new Set()
  const toc = []
  let description, intro
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      if (token.tag === 'h1') throw new Error(source + ' 有多个一级标题')
      const text = plain(tokens[i + 1].children)
      const base = slugify(text) || 'section'
      let id = base
      for (let n = 2; ids.has(id); n++) id = base + '-' + n
      ids.add(id)
      token.attrSet('id', id)
      if (token.tag === 'h2') toc.push({ id, text })
    }
    if (token.type === 'paragraph_open' && !token.level) {
      const text = plain(tokens[i + 1].children)
      if (text && !/^项目地址[：:]/.test(text)) intro ||= text
    }
    // Prefer the author's summary over an excerpt of the introduction.
    if (token.type === 'blockquote_open') {
      const content = tokens[i + 2]?.children
      if (content?.[0]?.type !== 'text') continue
      const marker = content[0].content.match(/^\[!(summary|note|warning)\]\s*(.*)$/)
      if (!marker) continue
      const [, type, label] = marker
      token.attrSet('class', 'callout callout-' + type)
      if (type === 'summary') description ||= plain(content.slice(1))
      content[0].type = 'callout_title'
      content[0].content = label || { summary: '摘要', note: '提示', warning: '注意' }[type]
    }
  }
  description = meta.description || description || intro || title
  if (description.length > 150) {
    description = description.slice(0, 149).replace(/([。！？]).{0,50}$/, '$1')
    if (!/[。！？]$/.test(description)) description += '…'
  }
  const count = body.match(/\p{Script=Han}|[\p{Script=Latin}\d]+/gu)?.length || 0
  const post = {
    slug,
    url: '/notes/' + encodeURIComponent(slug) + '/',
    title,
    category: path.dirname(source).split('/')[1] ?? 'AI',
    tags: (meta.tags ?? []).map(String),
    minutes: Math.max(1, Math.ceil(count / 400)),
    published: meta.published === true ? meta.date : (meta.published ?? meta.date),
    updated: meta.updated,
    description,
    source,
    toc,
  }
  return { post, tokens, ids, names: [stem, title, ...(meta.aliases ?? [])] }
}

// Index every published page before resolving links, including forward references.
function resolveLinks(pages) {
  const routes = new Map()
  const names = new Map()
  for (const page of pages) {
    const { source } = page.post
    const url = decodeURIComponent(page.post.url)
    if (routes.has(url)) throw new Error(source + ' 路径冲突 ' + url)
    routes.set(url, page)
    routes.set(source, page)
    for (const name of new Set(page.names)) {
      names.set(name, names.has(name) ? null : page)
    }
  }
  for (const { tokens, post } of pages) {
    for (const block of tokens) {
      for (const token of block.children ?? []) {
        if (token.type !== 'link_open') continue
        const href = token.attrGet('href')
        if (/^(https?:)?\/\//i.test(href)) {
          token.attrSet('target', '_blank')
          token.attrSet('rel', 'noopener noreferrer')
          continue
        }
        if (/^mailto:/i.test(href)) continue
        const [dest, fragment] = href.split('#').map(decodeURIComponent)
        if (dest.startsWith('/') && !dest.startsWith('/notes/')) continue
        const local = dest ? path.join(path.dirname(post.source), dest) : post.source
        const target = token.meta?.wiki ? names.get(dest) : routes.get(dest) || routes.get(local)
        const id = fragment && slugify(fragment)
        if (!target || (fragment && !target.ids.has(id))) {
          throw new Error(post.source + ' 无法解析站内链接 ' + decodeURIComponent(href))
        }
        token.attrSet('href', target.post.url + (id ? '#' + encodeURIComponent(id) : ''))
      }
    }
  }
}

export async function loadPosts(outDir) {
  const sources = []
  for await (const file of glob('AI/**/*.md')) sources.push(file.replaceAll('\\', '/'))
  const pages = (await Promise.all(sources.sort().map(readPost))).filter(Boolean)
  resolveLinks(pages)
  await mkdir(path.join(outDir, 'media'), { recursive: true })
  return Promise.all(
    pages.map(async ({ post, tokens }) => {
      await prepareMedia(tokens, post, outDir)
      return { ...post, html: md.renderer.render(tokens, md.options, {}) }
    }),
  )
}
