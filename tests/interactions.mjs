// Exercise actual painted markers and failed ride downloads in a production
// build. No external report service, map provider or telemetry required.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const server = await preview({ preview: { host: '127.0.0.1', port: 4425, open: false } })
const root = server.resolvedUrls.local[0]
const images = process.env.TEST_SHOTS
if (images) mkdirSync(images, { recursive: true })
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
async function check(browser, name, phone) {
  const tag = name + (phone ? '-mobile' : '-desktop')
  const touch = phone || (name === 'webkit' && process.env.WEBKIT_TOUCH === '1')
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 920 },
    isMobile: phone,
    hasTouch: touch,
    deviceScaleFactor: 1,
    timezoneId: 'Asia/Kolkata',
    reducedMotion: 'reduce',
    colorScheme: phone ? 'dark' : 'light',
  })
  page.setDefaultTimeout(16000)
  await page.clock.setFixedTime(new Date('2026-12-15T21:18:00+05:30'))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    const fetch = window.fetch.bind(window)
    const relief = new Promise((resolve) => {
      window.releaseRelief = () => {
        // One flat, synthetic Terrarium tile for every delayed response.
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 256
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = 'rgb(129, 0, 0)'
        ctx.fillRect(0, 0, 256, 256)
        canvas.toBlob(resolve)
      }
    })
    window.fetch = (q, ...a) => {
      const url = new URL(q?.url ?? q, location.href)
      if (url.origin === location.origin) return fetch(q, ...a)
      if (location.search.startsWith('?train=22478&') && url.pathname.includes('/terrarium/12/'))
        return relief.then((tile) => new Response(tile))
      if (url.pathname.endsWith('/train/live/status') && location.search === '?train=22440') {
        return new Promise((resolve) => {
          window.releaseReport = () =>
            resolve(
              Response.json({
                train_number: '22440',
                curStn: 'UMB',
                lastUpdateIsoDate: new Date(Date.now()).toISOString(),
                days_schedule: [
                  { station_code: 'SVDK' },
                  { station_code: 'UMB', actual_departure_tm: Date.now() / 1000 - 60 },
                  { station_code: 'NDLS', actual_arrival_tm: Date.now() / 1000 + 9600 },
                ],
              }),
            )
        })
      }
      return Promise.resolve(new Response('test outage', { status: 503 }))
    }
    // A drawImage of the locomotive sprite represents one actual train.
    // Count only the last frame. City names and stick-on UI aren't trains.
    const proto = CanvasRenderingContext2D.prototype
    const frames = new WeakMap()
    const clear = proto.clearRect,
      draw = proto.drawImage,
      fill = proto.fillText
    proto.clearRect = function (...args) {
      if (this.canvas.matches('.map-ink')) {
        // The atlas and motion cues are separate layers. Only the final
        // ink canvas is responsible for drawing the train itself.
        if (window.flight && this.canvas === window.trainLayer && frames.has(this.canvas)) {
          const sprite = frames.get(this.canvas).find((p) => p.selected)
          window.flight.push(sprite ? [sprite.x, sprite.y] : null)
        }
        frames.set(this.canvas, [])
      }
      return clear.apply(this, args)
    }
    proto.drawImage = function (image, ...args) {
      if (image.width === 168 && image.height === 168 && args.length === 4)
        frames.get(this.canvas)?.push({
          x: args[0] + args[2] / 2,
          y: args[1] + args[3] / 2,
          n: 1,
          selected: args[2] === 72,
        })
      return draw.call(this, image, ...args)
    }
    proto.fillText = function (label, x, y, ...args) {
      if (this.font.startsWith('780') && /^[0-9]{1,4}$/.test(label))
        frames.get(this.canvas)?.push({ x, y, n: Number(label) })
      return fill.call(this, label, x, y, ...args)
    }
    window.renderedTrains = () =>
      Array.from(document.querySelectorAll('.map-ink')).flatMap((c) => frames.get(c) || [])
  })
  const snap = async (title) => {
    if (images) await page.screenshot({ path: resolve(images, tag + '-' + title + '.png') })
  }
  const loc = (s) => page.locator(s).first()
  const activate = (el) => (touch ? el.tap() : el.click())
  const click = (s) => activate(loc(s))
  const open = async (query) => page.goto(root + query, { waitUntil: 'domcontentloaded' })
  const ready = async () => {
    await loc('button.count:visible').waitFor()
    await loc('.data-stage,.pocket-progress').waitFor({ state: 'hidden' })
  }
  const count = async () =>
    Number((await loc('button.count:visible b').innerText()).replaceAll(',', ''))
  const waitForDraw = async (n) => {
    await page.waitForFunction(
      (total) => window.renderedTrains().reduce((s, m) => s + m.n, 0) === total,
      n,
    )
    return page.evaluate(() => window.renderedTrains())
  }
  const press = (point) =>
    touch ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y)
  const pickType = async (label) => {
    if (phone) {
      await click('.pocket button.count')
      await activate(page.locator('.counts-bars button').filter({ hasText: label }).first())
    } else await activate(page.locator('.legend button').filter({ hasText: label }).first())
    if (!touch) await page.mouse.move(1, 1)
    await loc('button:has-text("Clear filters")').waitFor()
    return waitForDraw(await count())
  }
  try {
    let viewerRequests = 0
    let failCount = 1
    await page.route('**/assets/viewer-*.js*', (r) => {
      viewerRequests++
      if (failCount > 0) {
        failCount--
        return r.fulfill({ status: 503, contentType: 'text/javascript', body: '' })
      }
      return r.continue()
    })
    if (!phone) {
      let failed = 0
      await page.route('**/assets/index-*.js', (r) => {
        if (failed++ === 0)
          return r.fulfill({ status: 503, contentType: 'text/javascript', body: '' })
        return r.continue()
      })
    }
    await open('?type=rajdhani')
    await ready()
    const all = await count()
    let markers = await waitForDraw(all)
    assert.equal(markers.length, all)
    await snap('rajdhani')
    for (const label of ['Vande Bharat', 'Shatabdi', 'Rajdhani']) {
      markers = await pickType(label)
      assert.equal(markers.length, await count(), label)
      assert(
        await page.evaluate(
          (points) =>
            points.every(({ x, y }) => document.elementFromPoint(x, y)?.closest('.map-root')),
          markers,
        ),
        'a marker is covered by another control',
      )
    }
    // Pick a train in a group, then dismiss and verify the filter survives.
    const closePair = markers.find((a, i) =>
      markers.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.y - b.y) < 28),
    )
    assert(closePair)
    await press(closePair)
    await loc('.train-title').waitFor()
    await click('[aria-label="Close details"]')
    await ready()
    assert.equal(await count(), all)
    await click('button:has-text("Clear filters")')
    await click('button[aria-label="Filters"]')
    await activate(page.locator('.filter-groups button').filter({ hasText: 'Rajdhani' }))
    assert.equal(await page.locator('.filter-groups [aria-pressed=true]').count(), 1)
    await snap('filters')
    await click('.dialog.filters .primary')
    await waitForDraw(all)
    markers = await pickType('Suburban')
    assert(markers.some((p) => p.n > 1))
    await snap('suburban')
    const biggest = markers.reduce((a, b) => (a.n > b.n ? a : b))
    await press(biggest)
    await page.waitForFunction(
      (n) =>
        window.renderedTrains().some((p) => p.n > 1) &&
        window.renderedTrains().every((p) => p.n < n),
      biggest.n,
    )
    await snap('suburban-zoom')
    assert.equal(await page.locator('.train-title').count(), 0)
    assert.equal(viewerRequests, 0, 'opening the map should not request the viewer')
    console.log(tag, 'filters, clusters, marker selection OK')
    // Keep the selected train in the visible map for the whole animation
    // from Follow (street scale) to Route (hundreds of kilometres).
    await open('?train=22440')
    await loc('.actions .solid:enabled').waitFor()
    await click('.actions button:has-text("Follow")')
    await loc('.actions button:has-text("Following")').waitFor()
    await page.waitForFunction(() => window.renderedTrains().some((p) => p.selected))
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForTimeout(350)
    await page.evaluate(() => {
      window.trainLayer = [...document.querySelectorAll('.map-ink')].at(-1)
      window.flight = []
    })
    await click('.actions button:has-text("Route")')
    await page.waitForTimeout(1520)
    const frames = await page.evaluate(() => window.flight)
    assert(frames.length >= 3, 'No route transition captured')
    const size = page.viewportSize()
    const panel = await loc('.panel').boundingBox()
    const missing = frames.filter(
      (p) =>
        !p ||
        p[0] < (phone ? 16 : panel.x + panel.width) ||
        p[0] > size.width - 16 ||
        p[1] < 36 ||
        p[1] > (phone ? panel.y - 8 : size.height - 21),
    )
    assert.deepEqual(missing, [], 'Route animation lost the selected train')
    await snap('complete-route')
    console.log(tag, 'selected train stayed in view for', frames.length, 'frames')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open('?train=22440')
    await click('.actions .solid:enabled')
    const riding = async () => {
      await loc('.journey-world').waitFor()
      await loc('.journey-intro').waitFor({ state: 'hidden' })
      await loc('.ride-name:has-text("22440")').waitFor()
      assert(!(await page.locator('.ride-recovery').count()))
    }
    await riding()
    assert.equal(viewerRequests, 2, 'failed first request must be retried once')
    assert.equal(
      page.url(),
      root + '?train=22440',
      'a transient download should leave the tab in place',
    )
    await loc('.journey-world[data-model="vande"][data-scenery="detailed"]').waitFor()
    await snap('katra')
    // This run deliberately blocks every external source. Keep the
    // reconstruction usable and accurately describe what was loaded.
    await click('.scene-source')
    const info = await loc('.scene-info').innerText()
    assert(info.includes('Illustrated') && info.includes('No mapped outlines'))
    await snap('about-scene')
    await click('[aria-label="Close menu"]')
    await click('.camera-list button:has-text("Aerial")')
    await loc('.camera-list button:has-text("Aerial")[aria-pressed="true"]').waitFor()
    await snap('aerial')
    // Simulate a live reply arriving after the visitor has scrubbed back
    // to the departure station. A replay and its clock must stay together.
    await click('.telemetry button[title="Pause"]')
    const timeline = loc('.ride-timeline')
    await timeline.press('Home')
    await riding()
    await page.waitForFunction(() => !!window.releaseReport)
    const paused = await loc('.telemetry').innerText()
    const length = await timeline.getAttribute('max')
    assert.equal(await timeline.inputValue(), '0')
    await page.evaluate(async () => {
      window.releaseReport()
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
    })
    assert.equal(await timeline.inputValue(), '0', 'late report moved the paused playhead')
    assert.equal(
      await timeline.getAttribute('max'),
      length,
      'late report changed the replay length',
    )
    assert.equal(await loc('.telemetry').innerText(), paused, 'late report changed the next stop')
    await click('.scene-source')
    await loc('.scene-info:has-text("buildings as scenery")').waitFor()
    await snap('offline-station')
    await click('[aria-label="Close menu"]')
    const canvas = loc('.journey-world')
    await canvas.evaluate((el) => {
      el.id = 'originalContext'
      el.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    await loc('#originalContext').waitFor({ state: 'detached' })
    await riding()
    await canvas.evaluate((el) =>
      el.dispatchEvent(new Event('webglcontextlost', { cancelable: true })),
    )
    await loc('.ride-recovery:has-text("interrupted")').waitFor()
    await click('.ride-recovery .primary')
    await riding()
    await click('[aria-label="Exit 3D"]')
    await loc('.train-title').waitFor()
    await loc('.report:has-text("Ambala")').waitFor({ state: 'attached' })
    console.log(tag, '22440, delayed report, transient download and graphics recovery OK')
    // Repeated failures must stop after one reload and offer both actions.
    failCount = 15
    const before = viewerRequests
    await open('?train=22440&view=3d&camera=side&light=day')
    await loc('.ride-recovery:has-text("download")').waitFor()
    await snap('download-retry')
    assert.equal(viewerRequests - before, 4, 'only one automatic reload is allowed')
    assert.equal(new URL(page.url()).searchParams.get('camera'), 'side')
    failCount = 0
    await click('.ride-recovery .primary')
    await riding()
    await loc('.camera-list button:has-text("Side")[aria-pressed="true"]').waitFor()
    assert.deepEqual(errors, [])
    console.log(tag, 'persistent download recovery and camera restoration OK')
    // A shareable window seat selects the correct side of a moving replay.
    // Looking at an archive image must not make the viewer miss the sight.
    await open('?train=22440&view=3d&camera=window&light=day&sight=ghanta-ghar')
    await riding()
    await loc('.journey-world[data-satellite="2025"]').waitFor()
    await loc('.trackside:has-text("Ludhiana Clock Tower")').waitFor()
    await loc('[aria-label="Left window"][aria-pressed="true"]').waitFor()
    await loc('.trackside button[aria-label$="from above"]').waitFor()
    await loc('[aria-label="Pause ride"]').waitFor()
    await click('.trackside .photo-cover')
    await loc('.photo-credits a').waitFor()
    const held = await timeline.inputValue()
    await page.waitForTimeout(520)
    assert.equal(await timeline.inputValue(), held, 'opening a photo should hold this spot')
    await click('[aria-label="Close menu"]')
    await click('[aria-label="Pause ride"]')
    await click('[aria-label="Right window"]')
    await click('.trackside button[aria-label^="Look towards"]')
    await loc('[aria-label="Left window"][aria-pressed="true"]').waitFor()
    await snap('clocktower')
    await click('.trackside button[aria-label$="from above"]')
    await loc('.camera-list button[aria-label="Aerial"][aria-pressed="true"]').waitFor()
    await click('.open-chapters')
    await click('.chapters .segmented button:has-text("Stops")')
    assert.equal(await page.locator('.chapters .chapter').count(), 7)
    await click('.chapters .segmented button:has-text("Sights")')
    await click('.chapter:has-text("Gurdwara Dukh Niwaran")')
    await loc('.trackside:has-text("Gurdwara Dukh Niwaran")').waitFor()
    await loc('.camera-list button[aria-label="Window"][aria-pressed="true"]').waitFor()
    assert.deepEqual(errors, [])
    console.log(
      tag,
      'landmark links, imagery, photo pause, viewpoint changes and chapter navigation OK',
    )

    await open('')
    await ready()
    if (phone && (await loc('.panel.mini').count())) await click('.handle')
    if (phone && (await loc('.panel.half').count())) await click('.handle')
    await click('[aria-label="Explore India by rail"]')
    const departure = '.window-examples button[aria-label^="Ride past Ludhiana Clock Tower"]'
    await loc(departure).scrollIntoViewIfNeeded()
    await snap('window-seats')
    await click(departure)
    await riding()
    await loc('.trackside:has-text("Ludhiana Clock Tower")').waitFor()
    await click('[aria-label="Exit 3D"]')
    await loc(departure).waitFor()
    assert.equal(await loc('.journey-world').count(), 0)
    await open('?train=12003&view=3d&light=day&sight=fort')
    await loc('.trackside:has-text("Red Fort")').waitFor()
    await loc('.camera-list button[aria-label="Aerial"][aria-pressed="true"]').waitFor()
    await loc('.trackside button[aria-label="Look towards Red Fort"]').waitFor()
    await click('[aria-label="Pause ride"]')
    await snap('fort-overview')
    await click('.trackside button[aria-label="Look towards Red Fort"]')
    await loc('[aria-label="Left window"][aria-pressed="true"]').waitFor()
    await snap('fort-window')
    assert.deepEqual(errors, [])
    console.log(tag, 'Explore India, return to list and default landmark cameras OK')

    // Even if neither satellite source can be reached, a ride must still open.
    await page.route('**/earth/**', (r) => r.abort())
    try {
      await open('?train=22439&view=3d&camera=window&light=day&sight=ghanta-ghar')
      await loc('.trackside:has-text("Ludhiana Clock Tower")').waitFor()
      await loc('[aria-label="Right window"][aria-pressed="true"]').waitFor()
      await click('.scene-source')
      await loc('.scene-info:has-text("Illustrated ground")').waitFor()
      await snap('ground-fallback')
      assert.deepEqual(errors, [])
      console.log(tag, 'return journey window and imagery outage OK')
    } finally {
      await page.unroute('**/earth/**')
    }
    let release,
      small = 0
    // Delay both optional Blender files past first paint. When they arrive,
    // the same canvas should pick up both upgrades without restarting.
    let deliver
    const delayed = new Promise((resolve) => {
      deliver = resolve
    })
    await page.route('**/models/*.bin*', async (r) => {
      await delayed
      await r.continue()
    })
    const blocked = new Promise((resolve) => {
      release = resolve
    })
    await page.route('**/data/map/r*.bin*', async (r) => {
      await blocked
      await r.continue()
    })
    await page.route('**/data/links/2247.bin*', (r) => {
      if (++small === 1) return r.fulfill({ status: 503, body: '' })
      return r.continue()
    })
    try {
      await open('?train=22478&view=3d&camera=front&light=day')
      await loc('.ride-name:has-text("22478")').waitFor()
      await loc('.journey-world').waitFor()
      await loc('.journey-intro').waitFor({ state: 'hidden' })
      assert.equal(small, 2, 'the selected route must retry without waiting for national tracks')
      const original = await loc('.journey-world[data-model="standard"]').elementHandle()
      deliver()
      await loc('.journey-world[data-model="vande"][data-scenery="detailed"]').waitFor()
      await loc('.journey-intro').waitFor({ state: 'hidden' })
      await click('.scene-source')
      await loc('.scene-info dl div:has-text("Terrain"):has-text("Illustrated")').waitFor()
      await page.evaluate(() => window.releaseRelief())
      await loc('.scene-info dl div:has-text("Terrain"):has-text("Elevation data")').waitFor()
      await loc('.scene-info dl div:has-text("Local map"):has-text("Illustrated")').waitFor()
      await snap('partial-recovery')
      await click('[aria-label="Close menu"]')
      assert(await original.evaluate((node) => node.isConnected))
      await snap('delayed')
      assert.deepEqual(errors, [])
      console.log(tag, '22478 recovered terrain while national tracks were blocked')
    } finally {
      deliver()
      release()
    }
  } catch (error) {
    await snap('interaction-failure')
    console.error(tag, (await page.locator('body').innerText()).slice(0, 330), errors)
    throw error
  } finally {
    await page.close()
  }
}
try {
  for (const [name, engine, options] of engines) {
    const browser = await engine.launch(options)
    try {
      for (const phone of [false, true]) await check(browser, name, phone)
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
