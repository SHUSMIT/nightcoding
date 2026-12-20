// Exercises the real local build with off-site traffic disabled.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { read } from './data.mjs'
import { passportChecks } from './passport.mjs'
import { installNetwork, stationTrains, numbered } from '../src/core/catalog.ts'
import { enabled } from '../src/core/motion.ts'
import { MIN, start, today } from '../src/core/time.ts'

const sample = '2026-12-17T10:15:00+05:30'
installNetwork(read('services'))
function syntheticBoard(code) {
  const now = Date.parse(sample),
    rows = []
  for (const train of stationTrains.get(code)) {
    for (const [station, minute] of train.stops.slice(1)) {
      if (station !== code) continue
      const day = today(now - minute * MIN),
        at = start(day) + minute * MIN
      if (at > now || at <= now - 120 * MIN || !enabled(train, day)) continue
      const date = new Date(start(day)).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })
      rows.push({
        number: train.num,
        from_stop: { stn_code: code },
        live_data: {
          arrived: true,
          actArr:
            new Date(at).toLocaleString('en-GB', {
              timeZone: 'Asia/Kolkata',
              hour: '2-digit',
              minute: '2-digit',
            }) +
            ', ' +
            new Date(at).toLocaleDateString('en-GB', {
              timeZone: 'Asia/Kolkata',
              day: 'numeric',
              month: 'short',
            }),
          delay_in_arrival: '00:00',
          scheduled_arrival: new Date(at).toISOString(),
          startDate: date,
          train_no: train.num,
          last_update_isodate: sample,
        },
      })
    }
  }
  return rows
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4431, open: false } })
const root = server.resolvedUrls.local[0]
const shots = process.env.TEST_SHOTS
if (shots) mkdirSync(shots, { recursive: true })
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
assert(engines.length)
async function features(browser, engine, width) {
  const phone = width < 720
  const height = width === 320 ? 568 : phone ? 844 : 900
  const tag = engine + '-' + width
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: 1,
    colorScheme: phone ? 'dark' : 'light',
    timezoneId: 'Asia/Kolkata',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  await page.clock.setFixedTime(new Date(sample))
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await context.route('https://**/*', (r) =>
    r.fulfill({ status: 503, body: 'Offline', headers: { 'access-control-allow-origin': '*' } }),
  )
  if (process.env.TEST_CANVAS)
    await context.addInitScript(() => {
      const make = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return type.includes('webgl') ? null : make.call(this, type, ...rest)
      }
    })
  await page.addInitScript(() => {
    const fetch = window.fetch.bind(window)
    window.reportChecks = 0
    window.fetch = (query, ...options) => {
      const url = new URL(query?.url ?? query, location.href)
      if (url.pathname.endsWith('/train/live/status') && window.syntheticTrain) {
        return Promise.resolve(Response.json(window.syntheticTrain))
      }
      if (url.pathname.endsWith('/station/live')) {
        window.reportChecks++
        if (window.syntheticReport)
          return Promise.resolve(new Response(JSON.stringify(window.syntheticReport)))
      }
      if (url.pathname.endsWith('station-delays.bin') && sessionStorage.getItem('failHistory'))
        return Promise.resolve(new Response('Unavailable', { status: 503 }))
      return url.origin === location.origin
        ? fetch(query, ...options)
        : Promise.resolve(new Response('Offline', { status: 503 }))
    }
    const layers = new WeakMap()
    const proto = CanvasRenderingContext2D.prototype
    const clear = proto.clearRect,
      fill = proto.fillText
    proto.clearRect = function (...args) {
      if (this.canvas.matches('.map-ink')) layers.set(this.canvas, [])
      return clear.apply(this, args)
    }
    proto.fillText = function (label, x, y, ...args) {
      layers.get(this.canvas)?.push({ label, x, y })
      return fill.call(this, label, x, y, ...args)
    }
    window.inkLabels = () =>
      Array.from(document.querySelectorAll('.map-ink')).flatMap((c) => layers.get(c) || [])
  })
  // WebKit reports cancelled, same-origin track downloads as access errors if
  // a second deep link replaces the document while the first one is loading.
  const open = async (params) => {
    if (engine === 'webkit' && page.url().startsWith(root))
      await page.waitForLoadState('networkidle', { timeout: 20000 })
    await page.goto(root + params)
  }
  const loc = (s) => page.locator(s).first()
  const visible = (s) => loc(s).waitFor({ state: 'visible' })
  const click = (s) => (phone ? loc(s).tap() : loc(s).click())
  const snap = async (name) => {
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    if (shots) await page.screenshot({ path: resolve(shots, tag + '-' + name + '.png') })
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.sheet,.sheet-page,.dashboard-stats,.stop-button,.report,.delay-filters,.delay-map-top,.rail-story,.mystery-actions,.mystery-options,.daily-photo,.result-links,.mystery-pick,.mystery-game,.passport-form,.passport-tools,.passport-actions,.passport-row,.dialog-body',
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.className),
    )
    assert.deepEqual(overflow, [], name + ' horizontal overflow ' + overflow)
  }
  const tapLabel = async (pattern) => {
    const { x, y } = await page.evaluate((re) => {
      const edge = document.querySelector('.panel').getBoundingClientRect()
      return window
        .inkLabels()
        .find(
          (p) =>
            new RegExp(re).test(p.label) &&
            p.x > 20 &&
            p.y > 70 &&
            p.x < innerWidth - 60 &&
            p.y < innerHeight - 68 &&
            (p.x > edge.right || p.y < edge.top),
        )
    }, pattern.source)
    if (phone) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
  }
  const checkTicket = async (image, button, filename, href, shot) => {
    const png = await loc(image).evaluate(async (img) => {
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      canvas.getContext('2d').drawImage(img, 0, 0)
      return canvas.toDataURL()
    })
    if (shots)
      writeFileSync(
        resolve(shots, tag + '-' + shot + '.png'),
        Buffer.from(png.split(',')[1], 'base64'),
      )
    if (!phone) {
      const [download] = await Promise.all([page.waitForEvent('download'), click(button)])
      assert.equal(download.suggestedFilename(), filename)
      const saved = readFileSync(await download.path())
      assert.equal(saved.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.equal(saved.readUInt32BE(16), 1080)
      assert.equal(saved.readUInt32BE(20), 1080)
    }
    const scanner = await browser.newPage()
    try {
      await scanner.addScriptTag({ path: resolve('node_modules/jsqr/dist/jsQR.js') })
      const qr = await scanner.evaluate(async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 1080
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        return window.jsQR(ctx.getImageData(0, 0, 1080, 1080).data, 1080, 1080)?.data
      }, png)
      assert.equal(qr, href)
    } finally {
      await scanner.close()
    }
  }
  const checkExport = async () => {
    await click('.share-result')
    await visible('.result-links [download]')
    await checkTicket(
      '.result-preview img',
      '.result-links [download]',
      'FindTrainRealTime-mystery-2026-12-17.png',
      new URL('/?mystery=2026-12-17', page.url()).href,
      'ticket',
    )
    await snap('export')
  }
  async function reportChecks() {
    const t = numbered.get('66586')
    const date = '2026-12-15'
    const origin = start(today(Date.parse(date)))
    const halt = origin + ((t.times[2] + t.times[3]) * MIN) / 2
    await page.clock.setFixedTime(new Date(halt))
    await open('?train=' + t.num)
    await visible('.report:has-text("No fresh report")')
    if (phone) await click('[aria-label="Expand panel"]')
    assert.equal(await loc('.next-stop small').innerText(), 'Expected at')
    assert.match(await loc('.stop-row.next').innerText(), /Expected/)
    await snap('estimated-stop')
    if (shots && !phone)
      await loc('.panel').screenshot({ path: resolve(shots, tag + '-estimate-panel.png') })

    const stamp = halt - 8 * MIN
    const update = {
      train_number: t.num,
      start_date: date,
      lastUpdateIsoDate: new Date(stamp).toISOString(),
      curStn: t.stops[0][0],
      days_schedule: t.stops.map(([station_code, , d], i) => ({
        station_code,
        sch_departure_tm: (origin + d * MIN) / 1000,
        ...(i === 0 ? { actual_departure_tm: stamp / 1000 } : {}),
        ...(i === 1 ? { cancelled: true, platform: '7' } : {}),
      })),
    }
    await page.evaluate((data) => {
      window.syntheticTrain = data
    }, update)
    await page.clock.setFixedTime(new Date(halt + MIN))
    await click('[aria-label="Refresh running status"]')
    await visible('.report:has-text("Reported")')
    const skipped = loc('.stop-row:has-text("Skipped")')
    assert.match(await skipped.innerText(), /AEK/)
    assert.doesNotMatch(await skipped.innerText(), /PF|✓|Next/)
    assert.match(await loc('.stop-row.next').innerText(), /HLE/)
    assert.equal(await loc('.next-stop small').innerText(), 'Next stop')
    assert.equal(await loc('.report time').innerText(), '17:55 IST')
    if (shots) await loc('text=Train report updated').waitFor({ state: 'hidden' })
    await snap('skipped-stop')
    if (shots && phone)
      await loc('.panel').screenshot({ path: resolve(shots, tag + '-skipped-panel.png') })
    await click('.stop-row:has-text("Skipped") button')
    assert.doesNotMatch(await loc('.stop-more').innerText(), /reported|expected/i)
    await page.evaluate(
      (data) => {
        window.syntheticTrain = data
      },
      { ...update, lastUpdateIsoDate: new Date(stamp - MIN).toISOString(), status: 'CANCELLED' },
    )
    await page.clock.setFixedTime(new Date(halt + 3 * MIN))
    await click('[aria-label="Refresh running status"]')
    await visible('text=The available report is older. Keeping the previous update.')
    assert.match(await loc('.stop-row.next').innerText(), /HLE/)
  }
  try {
    await passportChecks({ page, open, click, loc, visible, snap, checkTicket, phone })
    assert.deepEqual(errors, [])
    console.log(tag, 'Rail Passport map, journey log and ticket OK')
    if (process.env.TEST_PASSPORT) return
    await open('?delays=1')
    await visible('.delay-list button')
    await snap('delays')
    await click('[aria-label="Show all India"]')
    await visible('.delay-list button')
    await tapLabel(/^\d+%$/)
    await visible('.delay-result')
    await click('.back')
    await click('.delay-filters button:has-text("More delays")')
    await page.waitForFunction(
      () =>
        document.querySelector('.delay-list button') &&
        !document.querySelector('.delay-list .trend:not(.high)'),
    )
    await snap('high')
    await click('.delay-filters button:has-text("All stations")')
    await click('.delay-days button:nth-child(3)')
    await loc('.delay-search input').fill('NDLS')
    await click('.delay-list button:has-text("NDLS")')
    await visible('.delay-result')
    assert.equal(await loc('.delay-days button:nth-child(3)').getAttribute('aria-pressed'), 'true')
    await snap('compare')
    await click('.delay-examples button')
    await visible('.train-id')
    await click('.back')
    await visible('.delay-result')
    assert.equal(await loc('.delay-days button:nth-child(3)').getAttribute('aria-pressed'), 'true')
    await click('.delay-days button:nth-child(7)')
    await click('.delay-toggle')
    await snap('station')
    await click('.story-main')
    await visible('.story-links')
    assert.match(await loc('.story-cite').getAttribute('href'), /pib.gov.in/)
    await snap('story')
    assert.equal(await page.evaluate(() => window.reportChecks), 0)
    await page.evaluate((rows) => {
      window.syntheticReport = rows
    }, syntheticBoard('NDLS'))
    await click('.section-heading button:has-text("Check reports")')
    await click('.delay-toggle')
    await click('.delay-tabs button:has-text("Last 2 hours")')
    await visible('.delay-toggle .low')
    assert.equal(await loc('.delay-result b').textContent(), '0%')
    assert.equal(await page.evaluate(() => window.reportChecks), 1)
    await snap('synthetic-board')
    await click('.delay-tabs button:has-text("Recorded week")')
    await visible('.delay-days.chart')
    await click('.back')
    await visible('.delay-panel,.delay-list')
    assert.equal(await loc('.delay-search input').inputValue(), 'NDLS')
    await click('[aria-label="Close delay map"]')
    await visible('.search-btn')
    await snap('explore')
    await click('.daily-photo')
    await visible('.mystery-search input')
    await snap('quiz')
    assert.equal(await page.locator('.mystery-game .enamel').count(), 0)
    await click('[aria-label="Inspect photo clue"]')
    await click('[aria-label="Zoom into clue"]')
    await visible('.clue-zoom span:has-text("2×")')
    await snap('inspection')
    const dimensions = await loc('.clue-inspector').evaluate((el) => [
      el.scrollWidth,
      el.clientWidth,
      el.scrollHeight,
      el.clientHeight,
      el.scrollLeft,
      el.scrollTop,
    ])
    assert.ok(
      dimensions[0] >= 1.95 * dimensions[1] && dimensions[2] >= 1.95 * dimensions[3],
      dimensions.join(','),
    )
    assert.ok(dimensions[4] > 0 && dimensions[5] > 0, dimensions.join(','))
    await click('[aria-label="Close menu"]')
    await visible('.mystery-search')
    await click('.hint-actions button')
    await click('.hint-actions button')
    await visible('.mystery-options button')
    assert.equal(await page.locator('.mystery-options button').count(), 4)
    await snap('hints')
    if (phone) await click('[aria-label="Collapse panel"]')
    await snap('choices')
    await tapLabel(/^[ABCD]  ·  /)
    await visible('.mystery-pick')
    await click('[aria-label="Change my guess"]')
    await loc('.mystery-search input').fill(width === 390 ? 'HWH' : 'CSMT')
    await click('.mystery-results button')
    await snap('pick')
    // A second open tab cannot accidentally spend another guess for today.
    const peer = width === 1440 ? await context.newPage() : null
    if (peer) {
      await peer.goto(root + '?mystery=today')
      await peer.locator('.mystery-pick').waitFor({ timeout: 10000 })
    }
    await click('.mystery-pick .primary')
    await visible('.mystery-result')
    if (peer) {
      await peer.locator('.mystery-result').waitFor({ timeout: 10000 })
      await peer.close()
      await page.bringToFront()
    }
    assert.match(
      await loc('.mystery-result strong').innerText(),
      width === 390 ? /km away/ : /Spot on/,
    )
    await snap('result')
    await checkExport()
    await click('.mystery-actions .secondary')
    await visible('.station-buttons')
    await visible('.station-facts b:has-text("CSMT")')
    await open('?mystery=today')
    await visible('.mystery-result')
    assert.equal(await page.locator('.mystery-search input').count(), 0)
    await open('?train=22691&date=2026-12-18')
    await visible('.story-main')
    await click('.story-main')
    assert.equal(await page.locator('.story-departures button').count(), 3)
    await snap('train-story')
    await click('.story-departures button')
    await visible('.train-id:has-text("22692")')
    await open('?train=12625&date=2026-12-18')
    await click('.story-main')
    await visible('.story-midnights button')
    assert.equal(await page.locator('.story-midnights button').count(), 2)
    await snap('midnights')
    await click('.story-midnights button')
    await visible('.station-facts b:has-text("JTJ")')
    await open('?train=90020&date=2026-12-18')
    await click('.story-main')
    await visible('.story-line:has-text("fewer stops")')
    await snap('fast-local')
    await click('.story-departures button')
    await visible('.train-id:has-text("90050")')
    if (width === 1440) {
      await page.evaluate(() => sessionStorage.setItem('failHistory', 'yes'))
      await open('?station=CSMT')
      await visible('.delay-status button')
      await visible('.departure')
      await visible('.story-main')
      await page.evaluate(() => sessionStorage.removeItem('failHistory'))
      await click('.delay-status button')
      await visible('.delay-toggle')
      await open('?mystery=today')
      await visible('.mystery-result')
      await page.clock.setFixedTime(new Date('2026-12-18T00:00:01+05:30'))
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await visible('.mystery-search input')
      await visible('.clue-photo img[alt*="Snow"]')
      await open('?mystery=2026-12-17')
      await visible('.mystery-result')
      await click('.mystery-game .wide-link')
      await visible('.mystery-search input')
      await page.clock.setFixedTime(new Date(sample))
      await open('?station=NDLS')
      await visible('.delay-toggle')
      await page.evaluate(
        (rows) => {
          window.syntheticReport = rows
        },
        syntheticBoard('NDLS').slice(0, 2),
      )
      await click('.section-heading button:has-text("Check reports")')
      await click('.delay-toggle')
      await click('.delay-tabs button:has-text("Last 2 hours")')
      await visible('.delay-toggle .sparse')
      assert.match(
        await loc('.delay-coverage:has-text("unconfirmed")').textContent(),
        /Too few reports/,
      )
      await snap('sparse')
    }
    await reportChecks()
    console.log(tag, 'estimated stops, skipped calls and out-of-order refresh OK')
    assert.deepEqual(errors, [])
    console.log(
      tag,
      'delay map and station board, stories, photo game, QR export and persistence OK',
    )
  } catch (error) {
    if (shots) await page.screenshot({ path: resolve(shots, tag + '-failed.png') })
    console.error(tag, errors.join(' | '), (await page.locator('body').innerText()).slice(0, 270))
    throw error
  } finally {
    await context.close()
  }
}
try {
  for (const [engine, launcher, options] of engines) {
    const browser = await launcher.launch(options)
    try {
      for (const width of [1440, 390, 320]) await features(browser, engine, width)
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
