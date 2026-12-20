// This runs independently of the application bundle. A failed module or
// stylesheet download should never strand a visitor on the opening screen.
;(() => {
  const key = 'tr24:retry-app'
  const check = () => {
    const root = document.getElementById('root')
    if (!root) return
    const started = root.hasAttribute('data-started')
    const stylesheet = document.querySelector('link[rel=stylesheet][href^="/assets/index-"]')
    if (started && (!stylesheet || stylesheet.sheet)) {
      try {
        sessionStorage.removeItem(key)
      } catch {}
      return
    }
    if (!started) {
      const link = root.querySelector('.slow-link')
      if (link) {
        link.style.visibility = 'visible'
        link.textContent = 'The map couldn’t load. Try again'
      }
    }
    // Retry once per outage. Keep the same domain, train and filters.
    try {
      if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(key)) < 120000) return
      sessionStorage.setItem(key, String(Date.now()))
      setTimeout(() => {
        if (!root.hasAttribute('data-started') || (stylesheet && !stylesheet.sheet)) location.reload()
      }, 1000)
    } catch {}
  }
  if (document.readyState === 'complete') check()
  else addEventListener('load', check, { once: true })
})()
