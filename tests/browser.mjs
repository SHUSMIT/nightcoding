// Smoke tests for a production build, with no dependency on provider uptime.
// Run npm run build, then npm run test:browser. Set WEBKIT_PATH for Safari's
// engine. TEST_SITE can target an existing preview instead of the dist folder.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

const server = process.env.TEST_SITE
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4418, open: false } })
const origin = new URL(process.env.TEST_SITE || server.resolvedUrls.local[0]).origin
const shots = process.env.TEST_SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const phone = { width: 390, height: 844 }
const desk = { width: 1420, height: 920 }
const engines = process.env.WEBKIT_ONLY
  ? []
  : [
      [
        'chromium',
        chromium,
        { channel: process.env.CHROME_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] },
      ],
    ]
if (process.env.WEBKIT_PATH)
  engines.push(['webkit', webkit, { executablePath: process.env.WEBKIT_PATH }])
assert(engines.length, 'No engines specified')
const sampleTime = '2026-12-15T19:59:55+05:30'
async function exercise(browser, engine, small) {
  const tag = engine + '-' + (small ? 'phone' : 'desktop')
  const touch = engine === 'webkit' && process.env.WEBKIT_TOUCH === '1'
  const page = await browser.newPage({
    viewport: small ? phone : desk,
    deviceScaleFactor: 1,
    isMobile: small,
    hasTouch: touch || small,
    reducedMotion: 'reduce',
    colorScheme: small ? 'dark' : 'light',
    timezoneId: 'Asia/Kolkata',
  })
  page.setDefaultTimeout(9500)
  // Use a blank, isolated page for jsQR. No script injection into the
  // application means the same checks run under production CSP.
  const scanner = await browser.newPage()
  await scanner.addScriptTag({ path: resolve('node_modules/jsqr/dist/jsQR.js') })
  const failures = []
  page.on('pageerror', (err) => {
    failures.push(err.message)
    console.error(tag, err.message)
  })
  page.on('response', (r) => {
    if (r.url().startsWith(origin + '/') && r.status() >= 400 && r.status() !== 404)
      failures.push(r.status() + ' ' + r.url())
  })
  const liveTiles = process.env.ALLOW_TILES === '1'
  // Intercepting every tile in WebKit can itself produce spurious CORS
  // errors at navigation. Let first-party map requests run unmodified.
  if (engine === 'webkit') {
    await page.addInitScript((tiles) => {
      const fetch = window.fetch.bind(window)
      window.fetch = (q, ...args) => {
        const url = new URL(q?.url ?? q, location.href)
        // Match the route handler below, including satellite fallbacks. Keep
        // first-party fetches and local blob URLs on the browser's own path.
        const external = url.protocol === 'https:' && url.origin !== location.origin
        if (url.hostname === 'lokox.devh.in' || (!tiles && external))
          return Promise.resolve(new Response('Unavailable in offline tests', { status: 503 }))
        return fetch(q, ...args)
      }
    }, liveTiles)
  }
  if (!liveTiles || engine !== 'webkit')
    await page.route(
      liveTiles
        ? /^https:\/\/(?:[^/]*cloudflareinsights\.com|lokox\.devh\.in)\/|\/cdn-cgi\//
        : 'https://**/*',
      (r) => {
        const url = new URL(r.request().url())
        if (url.pathname.startsWith('/cdn-cgi/') || url.hostname.includes('cloudflareinsights'))
          return r.abort()
        if (url.origin === origin || (liveTiles && !url.hostname.startsWith('lokox.')))
          return r.continue()
        // A deliberate provider outage should produce a real HTTP response.
        // Aborting a WebKit subresource mid-navigation emits a CORS exception
        // in the host page even if the map handled the rejected request.
        return r.fulfill({
          status: 503,
          body: 'Unavailable in offline tests',
          headers: { 'access-control-allow-origin': '*' },
        })
      },
    )
  await page.clock.setFixedTime(new Date(sampleTime))
  const loc = (s) => page.locator(s).first()
  const click = (s) => (touch ? loc(s).tap() : loc(s).click())
  const press = (k) => page.keyboard.press(k)
  const open = async (params = '') => {
    // Leaving a page while its raster tiles are loading produces WebKit
    // cancellation errors. Finish sampling the current view before navigating.
    if ((liveTiles || engine === 'webkit') && page.url().startsWith(origin))
      await page.waitForLoadState('networkidle', { timeout: 20000 })
    await page.goto(origin + '/' + params, { waitUntil: 'domcontentloaded' })
  }
  const visible = (s) => loc(s).waitFor({ state: 'visible' })
  const absent = (s) => loc(s).waitFor({ state: 'hidden' })
  const snap = async (name) => {
    if (shots) await page.screenshot({ path: resolve(shots, tag + '-' + name + '.png') })
  }
  const ready = async () => {
    await visible('.panel')
    await absent('.data-stage')
    await absent('.pocket-progress')
  }
  const expanded = async () => {
    if (small && (await loc('.panel.half .handle').count())) await click('.handle')
  }
  async function card(expected) {
    await visible('.card-preview img')
    const png = await page.locator('.card-preview img').evaluate(async (img) => {
      await img.decode()
      const c = document.createElement('canvas')
      c.height = c.width = 720
      c.getContext('2d').drawImage(img, 0, 0, 720, 720)
      return c.toDataURL()
    })
    const url = await scanner.evaluate(async (src) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const c = document.createElement('canvas')
      c.height = c.width = 720
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0, 720, 720)
      return window.jsQR(ctx.getImageData(0, 0, 720, 720).data, 720, 720)?.data
    }, png)
    assert.equal(url, new URL(expected, page.url()).href)
    await snap('card-' + (new URL(url).searchParams.keys().next().value || 'map'))
    await click('dialog [aria-label="Close menu"]')
    await absent('dialog')
  }
  try {
    let release
    const waiting = new Promise((resolve) => {
      release = resolve
    })
    await page.route('**/data/snapshot.json', async (route) => {
      await waiting
      await route.continue()
    })
    try {
      await open()
      await visible('.boarding')
      assert(
        await loc('.boarding-logo img').evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth > 0
        }),
      )
      await loc('.boarding-view img').evaluate((img) => img.decode())
      await snap('opening')
    } finally {
      release()
    }
    await ready()
    await absent('.boarding')
    await page.unroute('**/data/snapshot.json')
    assert.equal(
      await loc(small ? '.pocket .brand-name' : '.identity .brand-name').textContent(),
      'FindTrainRealTime',
    )
    if (small) {
      for (const width of [320, 360, 381, 390, 430]) {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 844 })
        await page.waitForFunction(
          (w) => document.querySelector('.map-top').offsetWidth > w - 70,
          width,
        )
        assert(
          await page.locator('.map-top').evaluate((node) => {
            const frame = node.querySelector('.pocket').getBoundingClientRect()
            const logo = node.querySelector('.wordmark').getBoundingClientRect()
            return (
              node.scrollWidth <= node.clientWidth + 1 &&
              frame.top <= logo.top &&
              logo.bottom < frame.bottom
            )
          }),
          'clipped logo or controls at ' + width,
        )
      }
      await page.setViewportSize(phone)
      await click('.mini-brand')
      await visible('.dialog.about')
      assert.equal(await loc('.dialog.about .about-id a').count(), 0)
      await press('Escape')
      await click('.pocket .count')
      await visible('.dialog.counts')
      await press('Escape')
    }
    if (liveTiles) await page.waitForLoadState('networkidle', { timeout: 20000 })
    await snap('home')
    if (small) await click('.mini-brand')
    await click('[aria-label="Share FindTrainRealTime"]')
    await card('')
    await click('.search-btn')
    const input = loc('input[aria-label="Search trains or stations"]')
    // A delayed response from an abandoned search must not replace a new
    // selection or raise an error on a completely different screen.
    await page.evaluate(() => {
      const original = window.fetch
      window.fetch = (request, options) => {
        if (!String(request).endsWith('/train/schedule')) return original(request, options)
        window.fetch = original
        return new Promise((resolve) => {
          window.finishOldSearch = () => resolve(new Response('', { status: 503 }))
        })
      }
    })
    await input.fill('99999')
    await click('.search-results button:has-text("latest schedule for 99999")')
    await page.waitForFunction(() => typeof window.finishOldSearch === 'function')
    await click('.active-search > button')
    await visible('.search-btn')
    await page.evaluate(async () => {
      window.finishOldSearch()
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    assert.doesNotMatch(await loc('.status[role=status]').textContent(), /99999/)
    await click('.search-btn')
    await input.fill('Show me the fastest train passing through Goa right now?')
    await visible('.answer-detail')
    assert.match(await loc('.answer-detail').innerText(), /Goa/)
    await visible('.featured .match-badge')
    const number = await loc('.featured .service').innerText()
    await click('.answer-detail button')
    await visible('.answer-detail button:has-text("Edit search")')
    await snap('goa')
    await click('.featured')
    await visible('.train-title')
    assert.match(await loc('.train-title').innerText(), new RegExp(number))
    await click('.back')
    await click('.answer-detail button:has-text("Edit search")')
    await input.fill('HWH to KGP')
    await visible('.ask-ai')
    await visible('.search-results .note')
    let capturedAsk
    await page.route('**/api/ask', async (route) => {
      capturedAsk = JSON.parse(route.request().postData() || '{}')
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          answer:
            '## Direct trains\n\n| Train No. | Name | Departure | Arrival |\n|---|---|---|---|\n| 12130 | Azad Hind Express | 21:43 IST | 23:39 IST |\n\n1. **12130 Azad Hind Express** — departs Howrah at **21:43 IST**, arrives Kharagpur at **23:39 IST**.\n\n> **Note:** Schedule details are from the supplied timetable.\n\n[Official timetable](https://www.indianrail.gov.in/)',
        }),
      })
    })
    await click('.ask-ai .wide-link')
    await visible('.answer-content ol')
    await visible('.answer-content table')
    assert.equal(await page.locator('.answer-content tbody tr').count(), 1)
    assert.match(await page.locator('.answer-content tbody').innerText(), /21:43 IST/)
    await visible('.answer-content blockquote')
    assert.match(await page.locator('.answer-content blockquote').innerText(), /Note/)
    assert.ok(capturedAsk.trains.length > 0)
    assert.equal(capturedAsk.trains[0].origin, 'Howrah')
    assert.equal(capturedAsk.trains[0].destination, 'Kharagpur')
    assert.ok(capturedAsk.trains[0].route.departureTime)
    assert.ok(capturedAsk.trains[0].route.arrivalTime)
    assert.match(await loc('.answer-content li').innerText(), /12130 Azad Hind Express/)
    assert.equal(await page.locator('.answer-content a[href^="https://"]').count(), 1)
    await page.unroute('**/api/ask')
    await input.fill('Where is train 66586?')
    await visible('.search-results .train-row:has-text("66586")')
    await press('Enter')
    await visible('.train-title')
    await click('[aria-label="Save"]')
    await visible('[aria-label="Remove from Saved"]')
    await click('.train-title .photo-cover')
    await visible('.photo-credits a')
    const first = await loc('.photo-foot strong').innerText()
    await press('ArrowRight')
    assert.notEqual(await loc('.photo-foot strong').innerText(), first)
    await press('Escape')
    await absent('dialog')
    await click('[aria-label="Share"]')
    await card('?train=66586&date=2026-12-16')
    await click('.trip-ends button')
    await visible('.station-head')
    await click('.back')
    await visible('.train-title')
    await click('[aria-label="Close details"]')
    await visible('.search-results')
    await click('.active-search > button')
    await visible('.search-btn')
    await click('.main-tabs button:has-text("Saved")')
    await visible('.rows .train-row:has-text("66586")')
    await open('?station=MYS')
    await ready()
    await visible('.station-head')
    assert.match(await loc('.enamel').innerText(), /ಮೈಸೂರು/)
    await click('[aria-label="Share"]')
    await card('?station=MYS')
    await expanded()
    await click('.board-types button:has-text("Departures")')
    await visible('.departure')
    await click('.departure')
    await visible('.train-title')
    await click('[aria-label="Close details"]')
    await visible('.panel.explore')
    await expanded()
    await click('.shortcut-grid button:has-text("Busy stations")')
    await visible('.station-row')
    const main = await loc('.station-row').innerText()
    await click('.traffic-mode button:has-text("Suburban")')
    assert.notEqual(await loc('.station-row').innerText(), main)
    await open('?train=12627')
    await ready()
    await visible('.train-title')
    await expanded()
    await click('.tabs button:has-text("Train & coaches")')
    await click('.coach-grid button:has-text("H1")')
    await click('.car-label .photo-cover')
    await visible('.photo-foot strong')
    assert.match(await loc('.photo-foot strong').innerText(), /first class AC/i)
    await press('Escape')
    await snap('coaches')
    if (engine === 'chromium' || engine === 'webkit') {
      await open('?train=66586')
      await ready()
      await visible('.actions .solid:enabled')
      await click('.actions .solid')
      await visible('.journey-world')
      await absent('.journey-intro')
      await click('[aria-label="Pause ride"]')
      await click('.open-chapters')
      await visible('.chapter-cover.station')
      assert.equal(await page.locator('.chapter-cover.station').count(), 9)
      await click('.chapter:has-text("Heelalige")')
      await visible('.telemetry b:has-text("Heelalige")')
      await absent('.journey-intro')
      await click('[aria-label="Pause ride"]')
      await snap('ordinary')
      assert.match(await loc('.telemetry').innerText(), /Next · \d\d:\d\d/)
      if (small) {
        for (const [width, height] of [
          [568, 320],
          [667, 375],
          [844, 390],
        ]) {
          await page.setViewportSize({ width, height })
          await page.waitForFunction(
            ([w, h]) =>
              innerWidth === w &&
              innerHeight === h &&
              !document.querySelector('main.mobile') &&
              getComputedStyle(document.querySelector('.camera')).display === 'grid',
            [width, height],
          )
          await page.waitForFunction(
            () => document.querySelector('.camera').offsetHeight <= 94,
            undefined,
            { timeout: 2300 },
          )
          const controlHeight = await loc('.camera').evaluate((node) => node.offsetHeight)
          assert(
            controlHeight < height * 0.3,
            width + 'px viewport has ' + controlHeight + 'px ride controls',
          )
          assert(
            await loc('main').evaluate((root) => {
              const top = root.querySelector('.ride-top').getBoundingClientRect()
              const actions = root.querySelector('.scene-actions').getBoundingClientRect()
              return top.right < actions.left && actions.top <= top.top + 1
            }),
          )
        }
        await snap('landscape')
        await page.setViewportSize(phone)
        await page.waitForFunction(() => !!document.querySelector('main.mobile'))
      }
      await click('.camera-list button:has-text("Side")')
      await click('.camera-list button:has-text("Map")')
      await absent('.journey-world')
      await click('.camera-list button:has-text("Front")')
      await visible('.journey-world')
      await absent('.journey-intro')
      if (small) await click('.ride-light')
      await click('[aria-label="View at sunset"]')
      await visible('[aria-label="View at night"]')
      await page.waitForTimeout(780)
      await absent('.journey-intro')
      await visible('[aria-label="Play ride"]')
      await click('.ride-share')
      await click('.choose-share button:has-text("My view")')
      await visible('[download$="-view.png"]')
      assert(
        await loc('.ride-print img').evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth >= 1080
        }),
      )
      await snap('ride-still')
      await press('Escape')
      await loc('.ride-timeline').focus()
      await press('End')
      await visible('[aria-label="Replay ride"]')
      await absent('.journey-intro')
      await click('[aria-label="Replay ride"]')
      await visible('[aria-label="Pause ride"]')
      await absent('.journey-intro')
      await click('[aria-label="Exit 3D"]')
      await visible('.train-title')
      await visible('button:has-text("Preview from departure")')
      for (const [journey, active] of [
        ['chenab', false],
        ['pamban', true],
      ]) {
        await open('?ride=' + journey + '&camera=free&light=night')
        await visible('.journey-world')
        await visible('[aria-label="Pause ride"]')
        await click('[aria-label="Pause ride"]')
        await visible('[aria-label="Play ride"]')
        await click('.scene-actions .photo-cover')
        await visible('.photo-credits a')
        await press('Escape')
        await click('.ride-share')
        await card('?ride=' + journey + '&light=night&camera=free')
        await snap(journey)
        const pos = await loc('.ride-timeline').inputValue()
        await click('.ride-light')
        await visible('[aria-label="View at sunset"]')
        await absent('.journey-intro')
        await visible('[aria-label="Play ride"]')
        assert.equal(await loc('.ride-timeline').inputValue(), pos, 'lighting moved playhead')
        await click('.find-current')
        await visible('.train-title')
        await absent('.journey-world')
        assert.equal(await page.locator('.actions button').count(), 3)
        await visible(
          active ? 'button[title="Stop following"]' : 'button:has-text("Preview from departure")',
        )
        await click('[aria-label="Close details"]')
        await visible('.panel.explore')
      }
    }
    await open('photos/credits.html')
    await visible('.toolbar')
    await page.evaluate(() => document.fonts.ready)
    await snap('gallery')
    assert((await page.locator('.collection article').count()) >= 250)
    await click('.categories button:has-text("Engines")')
    assert.equal(await page.locator('article:visible:not([data-type="Engines"])').count(), 0)
    await click('.results button')
    const field = loc('.search input')
    await field.fill('ಮೈಸೂರು')
    await visible('article#MYS')
    await click('#MYS .picture')
    await visible('.journey a[href="/?station=MYS"]')
    await page.goBack()
    await absent('dialog')
    assert.equal(await field.inputValue(), 'ಮೈಸೂರು')
    await click('.results button')
    await click('.collection article:first-child .picture')
    await press('ArrowRight')
    await visible('.journey a[href="/?station=CSMT"]')
    await press('Escape')
    await absent('dialog')
    await open('photos/credits.html#pamban-old')
    await visible('.journey a[href="/?ride=pamban"]')
    await loc('.stage img').evaluate((img) => img.decode())
    await snap('archive-photo')
    await click('dialog .close')
    await absent('dialog')
    await open('404.html')
    await visible('h1:has-text("Wrong platform")')
    assert(
      await loc('.mark img').evaluate(async (el) => {
        await el.decode()
        return el.naturalWidth > 0
      }),
    )
    await snap('lost')
    assert.deepEqual(failures, [])
    console.log(
      tag,
      'brand, questions, navigation, albums, scannable cards, boards, rankings, rides, gallery, 404 OK',
    )
  } catch (error) {
    await snap('failure')
    console.error(tag, (await page.locator('body').innerText()).slice(0, 470))
    throw error
  } finally {
    await scanner.close()
    await page.close()
  }
}
try {
  for (const [name, engine, options] of engines) {
    const browser = await engine.launch(options)
    try {
      for (const small of [true, false]) await exercise(browser, name, small)
    } finally {
      await browser.close()
    }
  }
} finally {
  await server?.close()
}
