// A directly opened article and an in-page preview share the same markup and controls.
export function mount(reader, notify) {
  const events = new AbortController()
  const { signal } = events
  const outline = reader.querySelector('.outline')
  const toc = reader.querySelector('.toc')
  const headings = [...reader.querySelectorAll('.prose h2')]
  const progress = reader.querySelector('.progress')
  const article = reader.querySelector('article')
  const narrow = matchMedia('(max-width: 990px)')
  const syncOutline = () => {
    if (outline) outline.open = !narrow.matches
  }
  syncOutline()
  narrow.addEventListener('change', syncOutline, { signal })
  let active
  let frame
  function update() {
    frame = null
    const height = article.getBoundingClientRect().bottom + scrollY - innerHeight
    const fraction = Math.min(1, scrollY / Math.max(1, height))
    progress.style.transform = 'scaleX(' + fraction + ')'
    if (!toc) return
    const index =
      fraction === 1 ? headings.length - 1 : headings.findLastIndex(h => h.getBoundingClientRect().top <= 145)
    const next = toc.children[index]
    if (next === active) return
    active?.removeAttribute('aria-current')
    active = next
    if (active) {
      active.setAttribute('aria-current', 'location')
      if (
        active.offsetTop < toc.scrollTop ||
        active.offsetTop + active.offsetHeight > toc.scrollTop + toc.clientHeight
      ) {
        toc.scrollTop = active.offsetTop - toc.clientHeight / 3
      }
    }
  }
  const schedule = () => {
    frame ??= requestAnimationFrame(update)
  }
  window.addEventListener('scroll', schedule, { passive: true, signal })
  const observer = new ResizeObserver(schedule)
  observer.observe(article)

  async function copy(text, message) {
    try {
      await navigator.clipboard.writeText(text)
      notify(message)
    } catch {
      notify('无法访问剪贴板，请手动复制。')
    }
  }
  reader.querySelector('.copy-url').onclick = () => copy(location.href, '已复制文章链接')
  const sizes = ['normal', 'large', 'small']
  const labels = ['标准', '大', '小']
  try {
    reader.dataset.size = localStorage.getItem('size') || 'normal'
  } catch {}
  reader.querySelector('.size').onclick = () => {
    const i = (sizes.indexOf(reader.dataset.size) + 1) % sizes.length
    reader.dataset.size = sizes[i]
    try {
      localStorage.setItem('size', sizes[i])
    } catch {}
    notify('正文字号 · ' + labels[i])
  }

  for (const pre of reader.querySelectorAll('pre')) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'copy-code'
    button.textContent = '复制'
    button.setAttribute('aria-label', '复制代码')
    button.onclick = () => copy(pre.textContent, '已复制代码')
    const box = document.createElement('div')
    box.className = 'code-block'
    pre.replaceWith(box)
    box.append(pre, button)
  }

  reader.addEventListener(
    'click',
    event => {
      const a = event.target.closest('a')
      if (!a || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (a.pathname === location.pathname && a.hash) {
        const target = document.getElementById(decodeURIComponent(a.hash.slice(1)))
        if (!target) return
        event.preventDefault()
        if (outline && narrow.matches) outline.open = false
        history.replaceState(history.state, '', a.hash)
        target.scrollIntoView()
        target.tabIndex = -1
        target.focus({ preventScroll: true })
      }
      if (a.classList.contains('media-link')) {
        event.preventDefault()
        const viewer = document.createElement('dialog')
        viewer.className = 'viewer'
        viewer.setAttribute('aria-label', '查看大图')
        const image = a.querySelector('img').cloneNode()
        const close = document.createElement('button')
        close.setAttribute('aria-label', '关闭大图')
        close.textContent = '×'
        viewer.append(close, image)
        reader.append(viewer)
        viewer.onclick = e => {
          if (e.target === image) viewer.classList.toggle('zoomed')
          else viewer.close()
        }
        viewer.onclose = () => viewer.remove()
        viewer.showModal()
      }
    },
    { signal },
  )
  schedule()
  return () => {
    events.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
}
