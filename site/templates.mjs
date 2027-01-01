export const siteUrl = 'https://libersum99.cc'
const github = 'https://github.com/luoshuai990529'
const escape = value =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const categories = [
  'Agent 工程',
  'RAG',
  'AI Coding',
  'LLM',
  'Prompt 工程',
  '大模型训练',
  'AI 搜索与内容可见性',
]

const paths = {
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  external: '<path d="M6 18 18 6M6 6h12v12"/>',
  moon: '<path d="M20.7 14a9 9 0 0 1-10.8-10.8A9 9 0 1 0 20.7 14Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  link: '<path d="m10 14 4-4m-4-3 2-2a5 5 0 1 1 7 7l-2 2m-3 3-2 2a5 5 0 1 1-7-7l2-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  slides: '<path d="M2 4h20M4 4v13h16V4M12 17v4m-4 0h8m-6-8V8l5 2.5z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5"/>',
}
const icon = name => `<svg class="icon ${name}" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"
  stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths[name]}</svg>`
const theme = `<button type="button" class="icon-button js-only" data-theme-switch aria-label="切换深浅色" title="切换深浅色">${icon('moon')}${icon('sun')}</button>`
const footer = `<footer>© 2026 LiberSum99 <span>CC BY-NC-SA 4.0</span></footer>`

function page({ title, description, url, content, style }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(description)}">
  <link rel="canonical" href="${siteUrl}${url}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:type" content="${style === 'reader' ? 'article' : 'website'}">
  <meta property="og:url" content="${siteUrl}${url}">
  <meta property="og:image" content="${siteUrl}/assets/avatar.webp">
  <link rel="icon" href="/assets/avatar.webp" type="image/webp">
  <script>
    document.documentElement.classList.add('js')
    ${style === 'home' ? `if (location.hash === '#notes' || /[?&](q|topic)=/.test(location.search)) location.replace('/notes/' + location.search)` : `try { document.documentElement.dataset.theme = localStorage.getItem('theme') || '' } catch {}`}
  </script>
  <link rel="stylesheet" href="/assets/base.css">
  ${style === 'reader' ? '' : '<link rel="stylesheet" href="/assets/navigation.css">'}
  <link rel="stylesheet" href="/assets/${style}.css">
  <script type="module" src="/assets/${style === 'home' ? 'home' : 'site'}.js"></script>
  ${style === 'reader' ? '' : '<script type="module" src="/assets/dock.js"></script>'}
</head>
<body>
  ${content}
  ${style === 'reader' ? '' : dock(style === 'notes')}
  <div role="status" class="toast" aria-live="polite"></div>
</body>
</html>`
}

const rowIcon = name => `<svg aria-hidden="true" width="20" height="20"><use href="#icon-${name}"/></svg>`

function dates({ published, updated }) {
  return `<span class="note-dates">
    <span>发布 <time datetime="${published}">${published.slice(0, 10)}</time></span>
    <span>更新 <time datetime="${updated}">${updated.slice(0, 10)}</time></span>
  </span>`
}

function noteLink(note, index) {
  return `<a class="note-link" href="${note.url}" data-category="${escape(note.category)}" data-tags="${escape(note.tags.join(' '))}">
    <span class="ordinal" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
    <span class="note-title">${escape(note.title)}</span>
    <span class="category">${escape(note.category)}</span>
    <span class="duration">${note.slides ? rowIcon('slides') + '分享稿' : rowIcon('clock') + note.minutes + ' 分钟'}</span>
    ${dates(note)}
    ${rowIcon(note.slides ? 'external' : 'arrow')}
  </a>`
}

const brand = `<span class="site-brand"><span></span><strong>LiberSum99</strong><small>still exploring</small></span>`

function dock(notes) {
  return `<nav class="dock" aria-label="页面入口">
    <a href="/"${notes ? '' : ' aria-current="page"'}><span>01</span><small>about me</small></a>
    <a href="/notes/"${notes ? ' aria-current="page"' : ''}><span>02</span><small>notes</small></a>
  </nav>`
}

export function homePage() {
  return page({
    title: 'LiberSum99 · 向上攀登',
    description: 'LiberSum99：和 AI 一起向上攀登。',
    url: '/',
    style: 'home',
    content: `<dialog class="boot" aria-label="终端">
    <div class="boot__log boot__log--initial" aria-live="polite">
      <p class="boot__label">LIBERSUM99 / SYSTEM BOOT</p>
      <p>&gt; collecting curiosities...</p>
      <p>&gt; connecting knowledge nodes...</p>
      <p>&gt; drawing a new route...</p>
      <p>&gt; <span class="boot__loading">route ready.</span><span class="boot__cursor" aria-hidden="true"></span></p>
    </div>
    <div class="boot__log boot__log--about" aria-live="polite">
      <p class="boot__label">LIBERSUM99 / ABOUT ME</p>
      <p>&gt; whoami</p>
      <p>LiberSum99，和 AI 一起探索。</p>
      <p>&gt; press Enter to return<span class="boot__cursor" aria-hidden="true"></span></p>
      <button class="boot__enter" type="button" data-enter-home>ENTER ↵</button>
    </div>
    <button class="boot__skip" type="button" data-skip-intro>跳过开场</button>
  </dialog>

  <main class="site">
    <header>${brand}</header>
    <div class="web-grid" aria-hidden="true"></div>

    <section class="stage">
      <div class="stage-panel__copy">
        <p class="eyebrow">PERSONAL IP / 001</p>
        <h1>和 AI 一起<br><em>向上攀登。</em></h1>
        <p class="one-line">探索、记录、持续前进。</p>
        <a class="github-node" href="${github}" target="_blank" rel="noopener noreferrer" aria-label="访问 LiberSum99 的 GitHub 主页（新标签页）">
          <span class="github-node__circuit" aria-hidden="true"></span>
          <span class="github-node__copy"><small>GITHUB / OPEN SOURCE</small><strong>@luoshuai990529</strong></span>
          <span class="github-node__arrow" aria-hidden="true">↗</span>
        </a>
      </div>
      <div class="portrait-zone">
        <span class="orbit orbit--blue"></span><span class="orbit orbit--red"></span>
        <img class="portrait" src="/assets/avatar.webp" width="460" height="460" fetchpriority="high" alt="LiberSum99 的手绘头像">
      </div>
    </section>

    <button class="hanging-spider js-only" type="button" data-spider aria-label="一只悬挂的小蜘蛛">
      <span class="hanging-spider__thread" aria-hidden="true"></span>
      <span class="hanging-spider__anchor" aria-hidden="true"></span>
      <span class="spider" aria-hidden="true">
        <i class="spider__abdomen"></i><i class="spider__head"><b></b><b></b></i>
        <i class="spider__leg spider__leg--1"><b></b></i><i class="spider__leg spider__leg--2"><b></b></i><i class="spider__leg spider__leg--3"><b></b></i><i class="spider__leg spider__leg--4"><b></b></i>
        <i class="spider__leg spider__leg--5"><b></b></i><i class="spider__leg spider__leg--6"><b></b></i><i class="spider__leg spider__leg--7"><b></b></i><i class="spider__leg spider__leg--8"><b></b></i>
      </span>
    </button>

    <footer>© 2026 LIBERSUM99 · CC BY-NC-SA 4.0</footer>
  </main>`,
  })
}

export function notesPage(notes) {
  const topics = [...new Set([...categories, ...notes.map(n => n.category)])].filter(category =>
    notes.some(n => n.category === category),
  )
  return page({
    title: 'Notes · LiberSum99',
    description: '记录 Agent 工程、RAG 和大模型的学习与实践。',
    url: '/notes/',
    style: 'notes',
    content: `<div id="library" class="wrap">
    <header class="notes-bar">
      <a href="/" aria-label="LiberSum99 个人主页">${brand}</a>
      ${theme}
    </header>
    <main id="notes" aria-labelledby="notes-title">
        <div class="section-heading">
          <div>
            <p class="eyebrow">WRITING LOG / 002</p>
            <h1 id="notes-title">Notes <span id="count" aria-live="polite">${notes.length}</span></h1>
            <p class="subtitle">把走过的路留下来。</p>
          </div>
          <label class="search-box js-only">${icon('search')}
            <input type="search" aria-label="搜索标题或标签" placeholder="搜索标题或标签" autocomplete="off" maxlength="100">
            <kbd aria-hidden="true">/</kbd>
          </label>
        </div>
        <div class="filters js-only" role="group" aria-label="笔记分类">
          ${['全部', ...topics].map((topic, i) => `<button type="button" aria-pressed="${i === 0}">${escape(topic)}</button>`).join('\n')}
        </div>
        <svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
          ${['arrow', 'external', 'clock', 'slides']
            .map(
              name => `<symbol id="icon-${name}" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</symbol>`,
            )
            .join('')}
        </defs></svg>
        <div class="note-list">${notes.map(noteLink).join('\n')}</div>
        <div id="empty" hidden><p>没有找到匹配的笔记。</p><button type="button">清除筛选</button></div>
    </main>
    ${footer}
  </div>`,
  })
}

export function articlePage(post, related) {
  const { title, category, url, minutes, description, toc, source, html } = post
  const sourceUrl = github + '/blog/blob/main/' + source.split('/').map(encodeURIComponent).join('/')
  return page({
    title: title + ' · LiberSum99',
    description,
    url,
    style: 'reader',
    content: `<div id="reader">
    <header class="reader-bar">
      <div class="wrap">
        <a class="return" href="/notes/">${icon('back')}笔记列表</a>
        <div class="tools">
          <button type="button" class="js-only copy-url">${icon('link')}复制链接</button>
          <button type="button" class="icon-button js-only size" aria-label="切换正文字号" title="切换正文字号">Aa</button>
          ${theme}
        </div>
      </div>
      <div class="progress" aria-hidden="true"></div>
    </header>
    <main class="reading-layout wrap">
      ${
        toc.length
          ? `<details open class="outline">
        <summary>${icon('list')}本文目录</summary>
        <nav class="toc" aria-label="本文目录">
          ${toc.map(({ id, text }) => `<a href="#${encodeURIComponent(id)}">${escape(text)}</a>`).join('\n')}
        </nav>
      </details>`
          : ''
      }
      <article>
        <header class="article-head">
          <div data-category="${escape(category)}">
            <span class="category">${escape(category)}</span>
            <span class="duration">${icon('clock')}约 ${minutes} 分钟</span>
            ${dates(post)}
          </div>
          <h1 tabindex="-1">${escape(title)}</h1>
          <a href="/" class="byline"><img src="/assets/avatar.webp" alt="" width="30" height="30">LiberSum99</a>
        </header>
        <div class="prose">${html}</div>
        <div class="end">
          <a href="${sourceUrl}" target="_blank" rel="noopener noreferrer">在 GitHub 查看原文 ${icon('external')}</a>
          <a href="#reader">回到顶部 ↑</a>
        </div>
        ${
          related.length
            ? `<nav class="related" aria-label="同主题笔记">
          <h2>继续阅读</h2>
          ${related
            .slice(0, 3)
            .map(note => `<a href="${note.url}">${escape(note.title)} ${icon('arrow')}</a>`)
            .join('\n')}
        </nav>`
            : ''
        }
        ${footer}
      </article>
    </main>
  </div>`,
  })
}
