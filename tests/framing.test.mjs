import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { phoneOverview, sheetInset } from '../src/core/framing.ts'
const boundary = JSON.parse(
  readFileSync(new URL('../public/data/india.geojson', import.meta.url)),
).coordinates.flat(2)
const ordinate = (y) => (Math.asinh(Math.tan((y * Math.PI) / 180)) * 180) / Math.PI
test('phone framing fits the complete India outline above the sheet and brings the train map closer', () => {
  for (const [w, h, top] of [
    [320, 568, 0],
    [375, 667, 0],
    [360, 720, 0],
    [390, 844, 0],
    [393, 852, 59],
    [430, 932, 47],
    [412, 781, 0],
    [600, 800, 0],
  ]) {
    const area = h - 56 - top - 14 - sheetInset(h, 'half')
    const { zoom, center } = phoneOverview(w, area)
    const scale = (512 * 2 ** zoom) / 360
    assert(scale > Math.min((w - 14) / 32.5, (area - 20) / 34.1) * 1.04)
    if (w === 390) assert(scale > 12.6 && scale < 12.8)
    for (const [lon, lat] of boundary) {
      assert(Math.abs(lon - center[0]) * scale <= w / 2 - 7.99)
      assert(Math.abs(ordinate(lat) - ordinate(center[1])) * scale <= area / 2 - 4.99)
    }
  }
})

test('the phone camera reserves the space occupied by the active sheet', () => {
  assert.equal(sheetInset(568, 'half'), 193)
  assert.equal(sheetInset(844, 'half'), 298)
  assert.equal(sheetInset(844, 'mini'), 94)
  assert.equal(sheetInset(844, 'mini', { train: true }), 110)
  assert.equal(sheetInset(844, 'half', { train: true }), 346)
  assert.equal(sheetInset(844, 'half', { station: true }), 354)
  assert.equal(sheetInset(844, 'half', { passport: true }), 414)
  assert.equal(sheetInset(568, 'half', { passport: true }), 278)
  assert.equal(sheetInset(844, 'full', { station: true }), 764)
  assert.equal(sheetInset(844, 'full', { three: true, train: true }), 187)
  assert.equal(sheetInset(844, 'half', { three: true, fullscreen: true }), 0)
})
