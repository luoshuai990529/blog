const root = document.documentElement
const library = document.getElementById('library')
const toast = document.querySelector('.toast')

let timer
function notify(text, duration = 2000) {
  clearTimeout(timer)
  toast.textContent = text
  if (duration) timer = setTimeout(() => toast.replaceChildren(), duration)
}

document.addEventListener('click', event => {
  if (!event.target.closest('[data-theme-switch]')) return
  const dark = getComputedStyle(root).colorScheme === 'dark'
  root.dataset.theme = dark ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', root.dataset.theme)
  } catch {}
})

const plainClick = event =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

function setupFilters() {
  const search = library.querySelector('input')
  const filters = library.querySelector('.filters')
  const buttons = [...filters.querySelectorAll('button')]
  const rows = [...library.querySelectorAll('.note-link')].map(link => ({
    link,
    text: [link.querySelector('.note-title').textContent, link.dataset.category, link.dataset.tags]
      .join(' ')
      .toLowerCase(),
  }))
  let topic

  function filter() {
    const words = search.value.toLowerCase().trim().split(/\s+/)
    let visible = 0
    buttons.forEach(button => button.setAttribute('aria-pressed', button === topic))
    for (const { link, text } of rows) {
      link.hidden =
        (topic !== buttons[0] && link.dataset.category !== topic.textContent) ||
        !words.every(word => text.includes(word))
      if (!link.hidden) link.querySelector('.ordinal').textContent = String(++visible).padStart(2, '0')
    }
    library.querySelector('#count').textContent = visible
    library.querySelector('#empty').hidden = visible > 0
  }
  function update() {
    filter()
    const url = new URL(location.href)
    for (const [key, value] of [
      ['topic', topic !== buttons[0] && topic.textContent],
      ['q', search.value.trim()],
    ]) {
      if (value) url.searchParams.set(key, value)
      else url.searchParams.delete(key)
    }
    history.replaceState(history.state, '', url)
  }
  function revealTopic() {
    const left = topic.offsetLeft - filters.offsetLeft
    const right = left + topic.offsetWidth
    if (left < filters.scrollLeft) filters.scrollLeft = left - 12
    else if (right > filters.scrollLeft + filters.clientWidth)
      filters.scrollLeft = right - filters.clientWidth + 12
  }
  function restoreFilters() {
    const params = new URLSearchParams(location.search)
    const selected = buttons.find(button => button.textContent === params.get('topic')) || buttons[0]
    const query = (params.get('q') || '').slice(0, search.maxLength)
    if (topic !== selected || search.value !== query) {
      topic = selected
      search.value = query
      filter()
    }
    revealTopic()
  }
  restoreFilters()
  library.addEventListener('show-list', restoreFilters)
  search.addEventListener('input', update)
  filters.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    topic = button
    revealTopic()
    update()
  })
  library.querySelector('#empty button').addEventListener('click', () => {
    search.value = ''
    topic = buttons[0]
    filters.scrollLeft = 0
    update()
    search.focus()
  })
  document.addEventListener('keydown', event => {
    if (library.hidden || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === '/' && event.target !== search) {
      event.preventDefault()
      search.focus()
    }
  })
}

// Each link is also a complete HTML document. Only enhance ordinary in-tab clicks.
let css
function readerStyles() {
  return (css ??= new Promise((resolve, reject) => {
    const style = document.createElement('link')
    style.rel = 'stylesheet'
    style.href = '/assets/reader.css'
    style.onload = resolve
    style.onerror = () => {
      css = undefined
      style.remove()
      reject(new Error('阅读样式加载失败'))
    }
    document.head.append(style)
  }))
}

function setupNavigation() {
  const initialTitle = library.dataset.title || document.title
  let current = null
  let pending
  let lastFocus
  const positions = new Map()
  history.scrollRestoration = 'manual'
  if (history.state?.listY != null) scrollTo(0, history.state.listY)
  const remember = () => {
    if (current || !library.hidden) positions.set(current?.depth || 0, scrollY)
  }
  addEventListener('scroll', remember, { passive: true })

  function cancel() {
    pending?.abort()
    pending = null
    notify('')
  }
  function showList() {
    cancel()
    current?.dispose()
    document.querySelector('#reader')?.remove()
    current = null
    document.title = initialTitle
    library.hidden = false
    lastFocus?.focus({ preventScroll: true })
    scrollTo(0, positions.get(0) ?? 0)
  }
  function close() {
    cancel()
    if (history.state?.depth) history.go(-history.state.depth)
    else showList()
  }
  library.addEventListener('leave-list', () => {
    if (current) showList()
    else cancel()
  })

  async function open(url, depth, fromHistory = false) {
    cancel()
    const request = new AbortController()
    pending = request
    // popstate changes the URL before the corresponding HTML arrives. Prevent
    // navigation using the previous document's links during that interval.
    const previous = document.getElementById('reader') || library
    if (fromHistory) previous.inert = true
    const loading = setTimeout(() => {
      notify('正在加载笔记…', 0)
      const stop = document.createElement('button')
      stop.textContent = '取消'
      stop.onclick = () => (fromHistory ? close() : cancel())
      toast.append(stop)
    }, 280)
    function release() {
      clearTimeout(loading)
      if (fromHistory) previous.inert = false
    }
    request.signal.addEventListener('abort', release, { once: true })
    try {
      const [html, { mount }] = await Promise.all([
        fetch(url.pathname, { signal: request.signal }).then(response => {
          if (!response.ok) throw new Error(String(response.status))
          return response.text()
        }),
        import('./reader.js'),
        readerStyles(),
      ])
      if (request.signal.aborted) return
      const page = new DOMParser().parseFromString(html, 'text/html')
      const reader = page.getElementById('reader')
      if (!reader?.querySelector('.prose')) throw new Error('缺少正文')
      if (!fromHistory) {
        remember()
        if (!current) history.replaceState({ listY: scrollY }, '')
        history.pushState({ depth }, '', url)
      }
      current?.dispose()
      document.getElementById('reader')?.remove()
      library.hidden = true
      library.after(reader)
      document.title = page.title
      const y = fromHistory ? positions.get(depth) : undefined
      current = { depth, dispose: mount(reader, notify) }
      reader.querySelector('h1').focus({ preventScroll: true })
      if (url.hash && y == null)
        document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView()
      else scrollTo(0, y ?? 0)
      notify('')
    } catch {
      if (request.signal.aborted) return
      if (fromHistory || location.pathname === url.pathname) return location.reload()
      notify('笔记加载失败，请检查网络。', 0)
      const retry = document.createElement('button')
      retry.textContent = '重试'
      retry.onclick = () => open(url, depth)
      toast.append(retry)
    } finally {
      if (pending === request) {
        release()
        pending = null
      }
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a')
    if (
      !link ||
      event.defaultPrevented ||
      !plainClick(event) ||
      link.target ||
      link.origin !== location.origin
    )
      return
    if (link.classList.contains('return')) {
      event.preventDefault()
      close()
    } else if (/^\/notes\/[^/]+\/$/.test(link.pathname) && link.pathname !== location.pathname) {
      event.preventDefault()
      if (!current) lastFocus = link
      open(new URL(link.href), (current?.depth || 0) + 1)
    }
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
      if (pending && history.state?.depth !== current?.depth) close()
      else if (pending) cancel()
      else if (current) close()
      else if (toast.textContent) notify('')
    }
  })
  addEventListener('popstate', event => {
    if (event.state?.depth) open(new URL(location.href), event.state.depth, true)
    else if (location.pathname === '/notes/' && (current || pending)) showList()
  })
}

if (library) {
  setupFilters()
  setupNavigation()
} else {
  // A reload replaces the in-memory list with a standalone article, but earlier
  // entries can still belong to the same browser history document.
  const initialPath = location.pathname
  addEventListener('popstate', () => {
    if (location.pathname !== initialPath) location.reload()
  })
  const { mount } = await import('./reader.js')
  mount(document.querySelector('#reader'), notify)
  // After a reload the browser may restore the previous entry's manual scroll mode.
  // Resolve the anchor once the mobile outline and the saved text size are applied.
  if (location.hash) {
    const target = document.querySelector(':target')
    if (target) requestAnimationFrame(() => target.scrollIntoView())
  }
  if (history.state?.depth) {
    document.querySelector('.return').addEventListener('click', event => {
      if (!plainClick(event)) return
      event.preventDefault()
      history.go(-history.state.depth)
    })
  }
}
