// Keep one spring and one navigation bar for both index routes.
{
  const dock = document.querySelector('.dock')
  const links = [...dock.querySelectorAll('a')]
  let current = links.findIndex(a => a.hasAttribute('aria-current'))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  let x = current,
    velocity = 0,
    target = current,
    frame,
    lastTime

  function paint() {
    dock.style.setProperty('--x', x)
    // Both edges stay inside the track, even when reversing at speed.
    const stretch = Math.min(0.14, 0.62 * x, 0.62 * (1 - x), Math.abs(velocity) * 0.019)
    dock.style.setProperty('--stretch', 1 + stretch)
    const side = x < 0.5 ? 'left' : 'right'
    if (dock.dataset.highlight !== side) dock.dataset.highlight = side
  }

  function tick(now) {
    // Closed-form critically damped spring. Retarget without resetting velocity.
    const dt = Math.max(0, Math.min(now - lastTime, 48)) / 1000
    const speed = 23
    const decay = Math.exp(-speed * dt)
    const offset = x - target
    const slope = velocity + speed * offset
    x = target + (offset + slope * dt) * decay
    velocity = (velocity - speed * slope * dt) * decay
    lastTime = now
    if (Math.abs(x - target) < 0.001 && Math.abs(velocity) < 0.025) {
      x = target
      velocity = 0
    } else {
      frame = requestAnimationFrame(tick)
    }
    paint()
  }

  function move(to) {
    cancelAnimationFrame(frame)
    target = to
    if (reduced.matches) {
      x = target
      velocity = 0
    }
    lastTime = performance.now()
    tick(lastTime)
  }

  const pages = [
    { selector: '.site', css: '/assets/home.css', init: () => import('./home.js') },
    { selector: '#library', css: '/assets/notes.css', init: () => import('./site.js') },
  ]
  const toast = document.querySelector('.toast')
  const initial = pages[current]
  initial.panel = document.querySelector(initial.selector)
  initial.dialog = document.querySelector('.boot')
  initial.style = document.querySelector('link[href="' + initial.css + '"]')
  initial.title = document.title
  const canonical = document.querySelector('link[rel=canonical]')
  initial.canonical = canonical.href
  initial.ready = true
  history.scrollRestoration = 'manual'

  // Prepare only the sibling index, never the individual posts. A click during
  // warmup consumes the same promise. Inactive CSS must not restyle the live tab.
  async function prepare(index) {
    const page = pages[index]
    const style = document.createElement('link')
    style.rel = 'stylesheet'
    style.media = 'not all'
    style.href = page.css
    const styled = new Promise((resolve, reject) => {
      style.onload = resolve
      style.onerror = reject
    })
    document.head.append(style)
    try {
      const html = fetch(links[index].pathname).then(response => {
        if (!response.ok) throw new Error(String(response.status))
        return response.text()
      })
      const [source] = await Promise.all([html, styled])
      const doc = new DOMParser().parseFromString(source, 'text/html')
      const panel = doc.querySelector(page.selector)
      if (!panel) throw new Error('Missing tab content')
      panel.hidden = true
      panel.dataset.title = doc.title
      page.title = doc.title
      page.canonical = doc.querySelector('link[rel=canonical]').href
      page.style = style
      page.panel = panel
      page.dialog = doc.querySelector('.boot')
      if (page.dialog) dock.before(page.dialog)
      dock.before(panel)
      await page.init()
      page.ready = true
    } catch (error) {
      style.remove()
      page.dialog?.remove()
      page.panel?.remove()
      page.loading = null
      throw error
    }
  }
  function warm(index) {
    const page = pages[index]
    if (!page.ready) return (page.loading ??= prepare(index))
  }

  let request = 0,
    notice
  function clearNotice() {
    clearTimeout(notice)
    for (const link of links) link.removeAttribute('aria-busy')
    if (toast.dataset.dock) {
      toast.replaceChildren()
      delete toast.dataset.dock
    }
  }
  function show(to, fromHistory) {
    const old = pages[current]
    const next = pages[to]
    if (!fromHistory) {
      old.y = scrollY
      old.search = location.search
      history.replaceState({ ...history.state, tabY: scrollY }, '')
      history.pushState({}, '', links[to].pathname + (next.search || ''))
    }
    if (current === 1) old.panel.dispatchEvent(new Event('leave-list'))
    else old.dialog?.close()
    old.panel.hidden = true
    old.style.media = 'not all'
    links[current].removeAttribute('aria-current')
    current = to
    if (to === 1) {
      try {
        document.documentElement.dataset.theme = localStorage.getItem('theme') || ''
      } catch {}
    }
    next.style.media = 'all'
    next.panel.hidden = false
    links[to].setAttribute('aria-current', 'page')
    document.title = next.title
    canonical.href = next.canonical
    if (to === 1) next.panel.dispatchEvent(new Event('show-list'))
    scrollTo(0, fromHistory ? (history.state?.tabY ?? history.state?.listY ?? 0) : (next.y ?? 0))
    if (!reduced.matches)
      next.panel.animate([{ opacity: 0.45 }, { opacity: 1 }], {
        duration: 165,
        easing: 'ease-out',
      })
  }

  async function switchTab(to) {
    const id = ++request
    clearNotice()
    move(to)
    if (current === to) return
    if (!pages[to].ready) {
      notice = setTimeout(() => {
        links[to].setAttribute('aria-busy', 'true')
        toast.dataset.dock = 'true'
        toast.textContent = to ? '正在加载笔记目录…' : '正在加载首页…'
      }, 250)
      try {
        await warm(to)
      } catch {
        if (request !== id) return
        clearNotice()
        move(current)
        toast.dataset.dock = 'true'
        const direct = document.createElement('a')
        direct.href = links[to].href
        direct.textContent = '直接打开'
        toast.replaceChildren('暂时无法切换，', direct)
        notice = setTimeout(clearNotice, 5000)
        return
      }
      if (request !== id) return
      clearNotice()
    }
    show(to, false)
  }

  dock.addEventListener('click', event => {
    const link = event.target.closest('a')
    if (
      !link ||
      event.defaultPrevented ||
      event.button ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      link.target
    )
      return
    event.preventDefault()
    switchTab(links.indexOf(link))
  })
  addEventListener('popstate', () => {
    ++request
    clearNotice()
    const to = links.findIndex(link => link.pathname === location.pathname)
    if (to < 0) return
    if (!pages[to].ready) return location.reload()
    move(to)
    if (to !== current) show(to, true)
  })
  reduced.addEventListener('change', () => move(target))
  // Ignore a slow tab response if the visitor has since opened an article.
  document.addEventListener(
    'click',
    event => {
      if (target !== current && event.target.closest('.note-link')) {
        ++request
        clearNotice()
        move(current)
      }
    },
    true,
  )
  const sibling = 1 - current
  const preload = () => warm(sibling)?.catch(() => {})
  links[sibling].addEventListener('pointerenter', preload, { once: true })
  links[sibling].addEventListener('focus', preload, { once: true })
  if (!navigator.connection?.saveData) {
    const idle = () => {
      if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 1000 })
      else setTimeout(preload, 0)
    }
    if (document.readyState === 'complete') idle()
    else addEventListener('load', idle, { once: true })
  }
}
