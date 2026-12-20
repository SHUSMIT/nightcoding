// Render the project's own vector mark and web link card using the same
// fonts and illustration as the interactive home screen.
import { chromium } from 'playwright'
import path from 'node:path'
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const server = process.env.FINDTRAINREALTIME_URL || 'http://127.0.0.1:5173'
const publicUrl = process.env.FINDTRAINREALTIME_PUBLIC_URL
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await page.route('https://**/*', (route) => route.abort())
  await page.goto(server)
  await page.locator('.ride-preview').first().waitFor()
  const iconBody = readFileSync('public/radar.svg', 'utf8')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>.*?<\/title>/, '')
  mkdirSync('public/brand', { recursive: true })
  for (const [file, ink] of [
    ['light', '#0c2442'],
    ['dark', '#f4f8ff'],
  ]) {
    const lockup =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 348 70"><title>FindTrainRealTime</title>' +
      iconBody +
      '<g fill="' +
      ink +
      '"><text x="94" y="46" font-family="Inter,Arial,sans-serif" font-size="21" font-weight="800" letter-spacing="-0.6">FindTrainRealTime</text></g></svg>'
    writeFileSync('public/brand/findtrainrealtime-' + file + '.svg', lockup + '\n')
  }
  await page.evaluate(async () => {
    const icon = document.querySelector('.identity img')
    const wordmark = document.querySelector('.identity .wordmark')
    const view = new Image()
    view.className = 'vista'
    view.src = '/art/india-by-rail.jpg'
    await view.decode()
    const card = document.createElement('div')
    card.className = 'poster-card'
    const style = document.createElement('style')
    style.textContent = `.poster-card{background:#0d274d;width:1200px;height:630px;display:block;position:fixed;inset:0;isolation:isolate;z-index:100}
   .poster-card .vista{position:absolute;inset:0;width:1200px;height:auto;z-index:-1}
   .poster-card:after{content:"";display:block;position:absolute;inset:0;z-index:-1;background:linear-gradient(0deg,#081b38 16%,#081d3ba3 31%,transparent 53%)}
   .poster-card .word{display:flex;align-items:center;gap:13px;color:#fff;margin:402px 0 0 52px}
   .word .wordmark{width:372px;color:white}
   .poster-card .word img{height:102px;width:112px}
   .poster-card .tagline{color:white;margin:4px 0 0 62px;font-size:31px;letter-spacing:-.025em;font-weight:530}`
    document.head.appendChild(style)
    card.append(view.cloneNode(true))
    let word = document.createElement('div')
    word.className = 'word'
    word.append(icon.cloneNode(), wordmark.cloneNode(true))
    card.append(word)
    let tag = document.createElement('div')
    tag.className = 'tagline'
    tag.textContent = 'Explore India’s railways, one train at a time'
    card.append(tag)
    document.body.replaceChildren(card)
    await document.fonts.ready
  })
  await page.locator('.poster-card').screenshot({ path: path.resolve('public/preview.png') })
  for (const n of [16, 32, 180, 192, 512]) {
    await page.setViewportSize({ width: n, height: n })
    await page.evaluate(async (size) => {
      document.documentElement.style.background = size === 180 ? '#f7fbff' : 'transparent'
      const icon = new Image(size, size)
      icon.src = '/radar.svg'
      await icon.decode()
      if (size === 180) {
        icon.style.boxSizing = 'border-box'
        icon.style.padding = '17px'
      }
      document.body.replaceChildren(icon)
    }, n)
    await page.screenshot({
      path: path.resolve('public/radar-' + n + '.png'),
      omitBackground: true,
    })
  }
  // Keep every edge of the train inside the circular mask safe area.
  await page.evaluate(async () => {
    document.documentElement.style.background = 'linear-gradient(145deg,#143865,#041b3e)'
    const icon = new Image(326, 326)
    icon.src = '/radar.svg'
    icon.style.cssText = 'position:fixed;left:93px;top:93px;display:block'
    await icon.decode()
    document.body.replaceChildren(icon)
  })
  await page.screenshot({ path: path.resolve('public/radar-maskable.png') })
  const out = 'docs/brand'
  mkdirSync(out, { recursive: true })
  for (const [source, target] of [
    ['radar.svg', 'symbol.svg'],
    ['radar-512.png', 'symbol.png'],
    ['radar-maskable.png', 'avatar.png'],
    ['preview.png', 'link-preview.png'],
  ]) {
    copyFileSync('public/' + source, out + '/' + target)
  }
  for (const variant of ['light', 'dark']) {
    const fn = 'findtrainrealtime-' + variant
    copyFileSync('public/brand/' + fn + '.svg', out + '/' + fn + '.svg')
    await page.setViewportSize({ width: 2088, height: 420 })
    await page.evaluate(
      async (src) => {
        document.documentElement.style.background = 'transparent'
        const logo = new Image(2088, 420)
        logo.src = src
        await logo.decode()
        document.body.replaceChildren(logo)
      },
      '/brand/' + fn + '.svg',
    )
    await page.screenshot({ path: path.resolve(out + '/' + fn + '.png'), omitBackground: true })
  }
  // Full marks on their actual backgrounds, plus two wide social covers.
  await page.setViewportSize({ width: 1500, height: 420 })
  await page.evaluate(async () => {
    const root = document.body
    root.style.cssText = 'display:flex;margin:0;align-items:stretch;height:420px;width:1500px'
    root.replaceChildren()
    for (const style of ['light', 'dark']) {
      const side = document.createElement('div')
      side.style.cssText =
        'flex:1;display:grid;place-items:center;background:' +
        (style === 'light' ? '#fbfaff' : '#0c2442')
      const logo = new Image(543)
      logo.src = '/brand/findtrainrealtime-' + style + '.svg'
      await logo.decode()
      side.append(logo)
      root.append(side)
    }
  })
  await page.screenshot({ path: path.resolve(out + '/identity.png') })
  await page.setViewportSize({ width: 1500, height: 500 })
  for (const key of ['day', 'night']) {
    await page.evaluate(async (night) => {
      const root = document.body
      root.style.cssText =
        'display:block;background:#0c2442;width:1500px;height:500px;position:relative'
      root.replaceChildren()
      const art = new Image(1125)
      art.src = '/art/india-by-rail' + (night ? '-night' : '') + '.jpg'
      art.style.cssText = 'position:absolute;top:0;right:0;width:1125px;height:auto'
      const tint = document.createElement('div')
      tint.style.cssText =
        'position:absolute;inset:0;background:linear-gradient(90deg,#061b39 1%,#0c2542 25%,#09264b80 30%,#09264b25 36%,transparent 44%)'
      const logo = new Image(353)
      logo.src = '/brand/findtrainrealtime-dark.svg'
      logo.style.cssText = 'position:absolute;top:157px;left:46px;width:353px'
      await Promise.all([art.decode(), logo.decode()])
      const link = document.createElement('div')
      link.textContent = 'FindTrainRealTime'
      link.style.cssText =
        'position:absolute;left:146px;top:245px;font-family:"Inter Variable",sans-serif;font-size:30px;font-weight:500;letter-spacing:-.5px;color:#d6e8ff'
      root.append(art, tint, logo, link)
    }, key === 'night')
    await page.screenshot({
      path: path.resolve(out + '/cover-' + key + '.jpg'),
      type: 'jpeg',
      quality: 95,
    })
  }
  const cardExports = ['map-card-light.png', 'map-card-dark.png']
  if (publicUrl) {
    await page.setViewportSize({ width: 1280, height: 860 })
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme })
      await page.goto(server)
      await page.locator('.titlebar [aria-label="Share FindTrainRealTime"]').click()
      const encoded = await page.locator('.card-preview img').evaluate(async (el) => {
        const file = await (await fetch(el.src)).blob()
        return new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = reject
          reader.readAsDataURL(file)
        })
      })
      writeFileSync(
        out + '/map-card-' + theme + '.png',
        Buffer.from(encoded.split(',')[1], 'base64'),
      )
    }
  } else {
    console.warn(
      'Skipping map cards; set FINDTRAINREALTIME_PUBLIC_URL and VITE_PUBLIC_ORIGIN after deployment.',
    )
  }
  const files = [
    'symbol.svg',
    'symbol.png',
    'avatar.png',
    'findtrainrealtime-light.svg',
    'findtrainrealtime-light.png',
    'findtrainrealtime-dark.svg',
    'findtrainrealtime-dark.png',
    'link-preview.png',
    'identity.png',
    'cover-day.jpg',
    'cover-night.jpg',
    'README.md',
    ...(publicUrl ? cardExports : []),
  ]
  if (process.platform === 'win32') {
    const list = files.map((file) => "'" + file + "'").join(',')
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        'Compress-Archive -Path @(' +
          list +
          ") -DestinationPath '../FindTrainRealTime-brand.zip' -Force",
      ],
      { cwd: out },
    )
  } else {
    execFileSync('zip', ['-q', '-X', '../FindTrainRealTime-brand.zip', ...files], { cwd: out })
  }
} finally {
  await browser.close()
}
