// All photographs and credits are plain HTML. The enhanced view provides
// local search, a keyboard/touch browser and shareable photo addresses.
const $ = (selector, root = document) => root.querySelector(selector)
const all = (selector, root = document) => [...root.querySelectorAll(selector)]
const articles = all('.collection article')
const controls = all('.categories button')
const field = $('.search input')
const results = $('.results')
const modal = $('dialog')
const frame = $('.stage img')
const clean = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
const content = articles.map((node) =>
  clean(
    [
      node.dataset.type,
      node.dataset.keywords,
      $('h2', node).textContent,
      $('.record', node).textContent,
    ].join(' '),
  ),
)
let type = 'All',
  visible = articles,
  index = -1
let changed = false
const picture = (node) => $('.picture', node)
const pool = () => (visible.length ? visible : articles)
function filter(go = true) {
  const words = clean(field.value).split(/\s+/).filter(Boolean)
  visible = articles.filter((node, i) => {
    const label = content[i]
    const ok =
      (type === 'All' || type === node.dataset.type) &&
      words.every((w) => label.includes(w) || label.replaceAll(' ', '').includes(w))
    node.hidden = !ok
    return ok
  })
  for (const button of controls) button.setAttribute('aria-pressed', String(button.textContent === type))
  results.hidden = visible.length === articles.length
  $('.results span').textContent = visible.length
    ? visible.length === 1
      ? '1 photograph'
      : visible.length + ' photographs'
    : 'No matching photographs'
  if (go && $('.toolbar').getBoundingClientRect().top === 0)
    window.scrollTo({ top: $('.banner').offsetTop + $('.banner').offsetHeight })
}
function reset() {
  field.value = ''
  type = 'All'
  filter(false)
  $('.categories').scrollLeft = 0
}
$('.toolbar').hidden = false
for (const button of controls)
  button.addEventListener('click', () => {
    type = button.textContent
    filter()
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
field.addEventListener('input', () => filter())
$('.results button').addEventListener('click', () => {
  reset()
  field.focus({ preventScroll: true })
})
let finger, copyTimer
function show(node, historyMode) {
  if (!node?.matches('article')) return
  if (node.hidden) reset()
  const list = pool()
  index = list.indexOf(node)
  const name = $('h2', node).textContent
  frame.alt = name
  frame.src = picture(node).href
  $('#caption').textContent = name
  $('.counter').textContent = index + 1 + ' / ' + list.length
  $('.byline').replaceChildren($('.record', node).cloneNode(true))
  const routes = $('.routes', node)
  $('.journey').replaceChildren(...(routes ? [routes.cloneNode(true)] : []))
  $('.prev').hidden = $('.next').hidden = list.length < 2
  $('.copy span').textContent = 'Copy link'
  $('.copy').hidden = !navigator.clipboard
  clearTimeout(copyTimer)
  if (historyMode === 'open') history.pushState({ photo: true }, '', '#' + node.id)
  if (historyMode === 'step') history.replaceState(history.state, '', '#' + node.id)
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  $('.description').scrollTop = 0
}
function step(delta) {
  const list = pool()
  show(list[(index + delta + list.length) % list.length], 'step')
}
function dismiss() {
  if (!modal.open) return
  if (history.state?.photo) {
    history.back()
    return
  }
  history.replaceState(history.state, '', location.pathname + location.search)
  sync()
}
function sync() {
  const node = document.getElementById(location.hash.slice(1))
  if (node?.matches('article')) {
    show(node)
    return
  }
  if (modal.open) {
    const old = pool()[index]
    modal.close()
    if (old && changed) picture(old).focus({ preventScroll: true })
    changed = false
  }
}
for (const node of articles) {
  picture(node).addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    show(node, 'open')
  })
}
$('.cover-credit').addEventListener('click', (e) => {
  e.preventDefault()
  show(document.getElementById('vb-sunset'), 'open')
})
$('.copy').addEventListener('click', async () => {
  const url = location.href
  try {
    await navigator.clipboard.writeText(url)
    if (location.href !== url) return
    $('.copy span').textContent = 'Copied'
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      $('.copy span').textContent = 'Copy link'
    }, 2300)
  } catch {
    window.prompt('Copy this photo link', url)
  }
})
$('.close').addEventListener('click', dismiss)
$('.prev').addEventListener('click', () => step(-1))
$('.next').addEventListener('click', () => step(1))
modal.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
modal.addEventListener('click', (e) => {
  if (e.target === modal) dismiss()
})
window.addEventListener('keydown', (e) => {
  if (!modal.open || e.metaKey || e.altKey || e.ctrlKey) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    changed = true
    step(e.key === 'ArrowLeft' ? -1 : 1)
  }
})
frame.addEventListener(
  'touchstart',
  (e) => {
    finger = e.touches.length === 1 ? e.touches[0] : null
  },
  { passive: true },
)
frame.addEventListener(
  'touchend',
  (e) => {
    if (!finger) return
    const dx = e.changedTouches[0].clientX - finger.clientX,
      dy = e.changedTouches[0].clientY - finger.clientY
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.55) step(dx < 0 ? 1 : -1)
    finger = null
  },
  { passive: true },
)
window.addEventListener('popstate', sync)
window.addEventListener('pageshow', () => {
  filter(false)
  sync()
})
filter(false)
sync()
