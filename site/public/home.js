const terminal = document.querySelector('.boot')
const spider = document.querySelector('[data-spider]')
const skip = document.querySelector('[data-skip-intro]')
const enter = document.querySelector('[data-enter-home]')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let openTimer
let closeTimer

function reveal() {
  if (!terminal.open || terminal.classList.contains('is-opening')) return
  clearTimeout(openTimer)
  terminal.classList.add('is-opening')
  closeTimer = setTimeout(() => terminal.close(), reducedMotion.matches ? 0 : 850)
}

function openTerminal(about) {
  terminal.classList.remove('is-opening')
  terminal.classList.toggle('is-about', about)
  skip.hidden = about
  enter.hidden = !about
  terminal.showModal()
  if (!about) openTimer = setTimeout(reveal, 3350)
}

terminal.addEventListener('close', () => {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
})
skip.addEventListener('click', reveal)
enter.addEventListener('click', reveal)
spider.addEventListener('click', () => openTerminal(true))

// Play the original boot sequence once per tab. A return from Notes goes straight to the profile.
let firstVisit =
  !document.querySelector('.site').hidden && !document.referrer.startsWith(location.origin + '/')
try {
  firstVisit &&= !sessionStorage.getItem('intro-seen')
  sessionStorage.setItem('intro-seen', '1')
} catch {}
if (firstVisit && !reducedMotion.matches) openTerminal(false)
