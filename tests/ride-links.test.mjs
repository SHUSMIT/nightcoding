import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './data.mjs'
import { journeyLink, readRideOptions } from '../src/core/rideLinks.ts'
import { numbered } from '../src/core/catalog.ts'
import { run } from '../src/core/motion.ts'
import { start, today, MIN } from '../src/core/time.ts'
import { adventures } from '../src/core/rides.ts'

load()
const day = today(Date.parse('2026-12-16T12:00:00Z'))
const selected = run(numbered.get('22691'), day, start(day) + MIN * 1320)
const origin = new URL('https://example.org/?near=private&search=example#local')
const state = {
  selected,
  mode: 'night',
  three: true,
  rightWindow: true,
  angle: 'window',
  live: true,
}

test('sharing a service keeps its origin day and strips private URL state', () => {
  const live = journeyLink(origin, state)
  assert.equal(
    live.href,
    'https://example.org/?train=22691&date=2026-12-16&view=3d&light=night&camera=window&side=right',
  )
  assert.equal(
    journeyLink(origin, { three: false, station: 'SBC' }).href,
    'https://example.org/?station=SBC',
  )
  const replay = journeyLink(origin, { ...state, live: false })
  const options = readRideOptions(replay.searchParams, false)
  assert.equal(options.right, true)
  assert.equal(options.mode, 'night')
  assert.equal(options.angle, 'window')
  assert(options.km > 0)
})

test('scenic links start at the landmark and ignore unrelated train parameters', () => {
  const url = journeyLink(origin, {
    ...state,
    adventure: adventures[0],
    angle: 'front',
    live: false,
  })
  assert.equal(url.search, '?ride=chenab&light=night')
  const options = readRideOptions(new URLSearchParams('km=12&angle=test&sight=other'), true)
  assert.equal(options.angle, 'front')
  assert.equal(options.km, undefined)
  assert.equal(options.sight, undefined)
})

test('unrecognised ride parameters use the camera and lighting defaults', () => {
  for (const km of ['', '-1', 'NaN', 'Infinity']) {
    const options = readRideOptions(
      new URLSearchParams({ km, camera: 'unknown', light: 'bad' }),
      false,
    )
    assert.equal(options.angle, undefined)
    assert.equal(options.mode, undefined)
    assert.equal(options.km, undefined)
  }
  assert.equal(readRideOptions(new URLSearchParams('km=0'), false).km, 0)
})
