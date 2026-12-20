import assert from 'node:assert/strict'

// Exercise the rendered result, including the WebGL layer under the labels.
// Exclude all buttons and the sheet so a blue button cannot pass this check.
async function routeIsDrawn(page, phone) {
  // Resizing changes the sheet before the WebGL layer finishes its new frame.
  const deadline = Date.now() + 2500
  let pixels = 0
  do {
    const png = await page.screenshot()
    pixels = await page.evaluate(
      async ({ src, phone }) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + src
        await image.decode()
        const c = document.createElement('canvas')
        c.width = image.naturalWidth
        c.height = image.naturalHeight
        const ctx = c.getContext('2d')
        ctx.drawImage(image, 0, 0)
        const panel = document.querySelector('.panel').getBoundingClientRect()
        const x = phone ? 0 : Math.ceil(panel.right)
        const w = c.width - x - 44
        const h = Math.floor((phone ? panel.top : c.height) - 90)
        if (w <= 0 || h <= 0) return 0
        const { data } = ctx.getImageData(x, 64, w, h)
        let hits = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 2] > 246 && data[i + 1] - data[i] > 60 && data[i + 1] < 195 && data[i] < 120)
            hits++
        }
        return hits
      },
      { src: png.toString('base64'), phone },
    )
    if (pixels > 175) return
  } while (Date.now() < deadline)
  assert(pixels > 175, 'Visible route missing from the map (' + pixels + ' blue pixels)')
}

export async function passportChecks({
  page,
  open,
  click,
  loc,
  visible,
  snap,
  checkTicket,
  phone,
}) {
  const trips = () => page.evaluate(() => JSON.parse(localStorage.getItem('tr24:passport:v1')))
  const form = '.passport-form'
  const submit = () => click(form + ' [type="submit"]')
  const add = async (num, date) => {
    await click('.passport-actions .primary')
    await loc('.passport-search input').fill(num)
    await click('.logTrip .train-row:has-text("' + num + '")')
    await loc(form + ' input').fill(date)
    await submit()
  }
  await open('?passport=1')
  await visible('.passport-welcome')
  await snap('passport-empty')
  await click('[aria-label="Close Rail Passport"]')
  await click('.main-tabs button:has-text("Saved")')
  await click('.passport-link')
  await visible('.passport-cover.empty')
  await open('?train=22691')
  await visible('.log-ride')
  await snap('passport-train')
  await click('.log-ride')
  const to = loc(form + ' label:has-text("Got off") select')
  const sc = await to.locator('option:has-text("(SC)")').getAttribute('value')
  await to.selectOption(sc)
  await loc(form + ' input').fill('2026-12-31')
  assert(await loc(form + ' [type="submit"]').isDisabled())
  await loc(form + ' input').fill('2025-12-31')
  await visible('.passport-estimate')
  await snap('passport-form')
  await submit()
  await visible('.passport-row')
  assert.equal((await trips())[0].stops.at(-1), 'SC')
  assert.match(await loc('.passport-cover').textContent(), /1 journey.*2 stations/)
  await add('16511', '2026-03-04')
  await add('16512', '2026-03-08')
  await add('16236', '2026-10-21')
  assert.equal((await trips()).length, 4)
  await open('?passport=1')
  const period = loc('.passport-cover select')
  await period.selectOption('2026')
  await visible('.passport-cover:has-text("3 journeys")')
  const count = await loc('.passport-cover p').textContent()
  assert.match(count, /3 journeys.*4 stations/)
  await page.waitForFunction(
    () => document.querySelector('.map-ink') && !document.querySelector('.data-stage'),
  )
  await routeIsDrawn(page, phone)
  await snap('passport')
  if (phone && page.viewportSize().width === 390) {
    const size = page.viewportSize()
    await page.setViewportSize({ width: size.height, height: size.width })
    await visible('.passport.desktop')
    await routeIsDrawn(page, false)
    await snap('passport-landscape')
    await page.setViewportSize(size)
    await visible('.passport.half')
    await routeIsDrawn(page, true)
  }
  await click('.passport-path')
  await visible('[aria-label="Show all journeys"]')
  await routeIsDrawn(page, phone)
  await snap('passport-focus')
  await click('[aria-label="Show all journeys"]')
  await click('.passport-actions .secondary')
  await visible('img.rail-ticket')
  assert.equal(await loc('.passport-options select').inputValue(), '2026')
  assert.doesNotMatch(await loc('img.rail-ticket').getAttribute('alt'), /SBC|MYS|CLT/)
  await checkTicket(
    'img.rail-ticket',
    '.railTicket a[download]',
    'FindTrainRealTime-2026-Rail-Passport.png',
    new URL('/?passport=1', page.url()).href,
    'passport-ticket',
  )
  await snap('passport-share')
  if (await loc('.railTicket button:has-text("Copy image")').count()) {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          async write([item]) {
            window.copiedImage = (await item.getType('image/png')).type
          },
        },
      })
    })
    await click('.railTicket button:has-text("Copy image")')
    await visible('.railTicket button:has-text("Copied")')
    assert.equal(await page.evaluate(() => window.copiedImage), 'image/png')
  }
  await click('.passport-options input')
  await visible('img.rail-ticket[alt*="MYS"]')
  await loc('.passport-options select').selectOption('2025')
  await visible('img.rail-ticket[alt*="2025"]')
  assert.equal(await loc('.passport-options input').isChecked(), false)
  await click('[aria-label="Close menu"]')
  await add('16236', '2026-10-21')
  await visible(form + ' [role="alert"]')
  assert.equal((await trips()).length, 4)
  await click('[aria-label="Close menu"]')
  if (phone) await click('.panel .handle')
  await click('.passport-row .icon')
  await loc(form + ' input').fill('2025-12-30')
  await submit()
  await visible('.passport-cover:has-text("2 journeys")')
  assert.equal(await period.inputValue(), '2025')
  await click('.passport-row .icon')
  await click('button.remove')
  await click('button:has-text("Keep journey")')
  await click('button.remove')
  await click('button.primary.remove')
  await visible('.passport-cover:has-text("1 journey")')
  assert.equal((await trips()).length, 3)
  assert.equal(page.url().split('?')[1], 'passport=1')
  await click('[aria-label="Close Rail Passport"]')
  await visible('.main-tabs')
  if (!phone) {
    await open('?passport=1')
    await visible('.passport-row')
    await page.evaluate(() => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'tr24:passport:v1') throw new DOMException('Storage full', 'QuotaExceededError')
        write.call(this, key, value)
      }
    })
    await add('16511', '2026-07-04')
    await visible('.passport-form [role="alert"]:has-text("storage")')
    assert.equal((await trips()).length, 3)
  }
}
