import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './data.mjs'
import { numbered } from '../src/core/catalog.ts'
import { route } from '../src/core/geometry.ts'
import {
  boardingDay,
  changeTrip,
  railTrip,
  readTrips,
  summary,
  ticketFigures,
  travelMap,
  tripKey,
  tripStart,
  validDate,
} from '../src/core/passport.ts'

load()
const train = numbered.get('22691')
const reverse = numbered.get('22692')
const stop = (t, code) => t.stops.findIndex(([k]) => k === code)
const outward = railTrip(train, 0, stop(train, 'SC'), '2025-12-31')
const home = railTrip(reverse, stop(reverse, 'SC'), reverse.stops.length - 1, '2026-01-03')
const again = { ...outward, date: '2026-02-04' }

test('ticket export is aggregate-only unless the specific longest ride was chosen', () => {
  const log = [outward, home]
  assert.deepEqual(ticketFigures(log, '2025'), {
    year: '2025',
    km: outward.km,
    stations: 2,
    journeys: 1,
    longest: outward.km,
    route: undefined,
  })
  assert.equal(ticketFigures(log, '2025', tripKey(outward)).route, 'SBC → SC')
  assert.equal(ticketFigures(log, '2026', tripKey(outward)).route, undefined)
  assert.equal(
    ticketFigures(
      [...log, railTrip(train, 0, train.stops.length - 1, '2025-12-10')],
      '2025',
      tripKey(outward),
    ).route,
    undefined,
  )
  assert.equal(ticketFigures(log, '2024'), undefined)
})

test('rail years follow the actual boarding day in India, including over midnight', () => {
  assert.equal(boardingDay(Date.parse('2025-12-31T18:29:59Z')), '2025-12-31')
  assert.equal(boardingDay(Date.parse('2025-12-31T18:30:00Z')), '2026-01-01')
  assert(validDate('2024-02-29', '2026-02-28'))
  for (const invalid of [
    '',
    '2025-02-29',
    '2026-03-01',
    '2026-01-30T00:00',
    null,
    ['2026-02-28'],
  ]) {
    assert.equal(validDate(invalid, '2026-02-28'), false)
  }
  assert.deepEqual(summary([outward, home], '2025').rides, [outward])
  assert.deepEqual(summary([outward, home], '2026').rides, [home])
})

test('only the chosen section of a train is logged in travel order', () => {
  const from = stop(train, 'GTL'),
    to = stop(train, 'SC')
  const section = railTrip(train, from, to, '2026-01-01')
  assert.equal(section.stops[0], 'GTL')
  assert.equal(section.stops.at(-1), 'SC')
  const expected = route(train)
    .legs.slice(from, to)
    .reduce((s, l) => s + l.total, 0)
  assert(Math.abs(section.km - expected) < 1e-7)
  assert(section.km < outward.km && outward.km < route(train).total)
  assert.deepEqual(travelMap([section]).legs, route(train).legs.slice(from, to))
  for (const [i, j] of [
    [0, 0],
    [from, 0],
    [-1, 1],
    [1.5, 2],
    [0, train.stops.length],
  ]) {
    assert.throws(() => railTrip(train, i, j, '2026-01-01'))
  }
})

test('return trips count twice for distance and once for each visited station', () => {
  const passport = summary([outward, home, again], '')
  assert.equal(passport.stations, 2)
  assert.equal(passport.rides.length, 3)
  assert.equal(passport.km, outward.km + home.km + again.km)
  assert.deepEqual(travelMap(passport.rides).ends, ['SBC', 'SC'])
  assert.equal(travelMap([outward, again]).legs.length, travelMap([outward]).legs.length)
  assert.deepEqual(summary([], ''), { rides: [], stations: 0, km: 0, longest: undefined })
  const full = railTrip(train, 0, train.stops.length - 1, '2026-02-03')
  assert.equal(summary([outward, full, home], '2026').longest, full)
})

test('adding, editing and removing preserve unrelated trips and reject duplicate entries', () => {
  const pair = changeTrip([outward], undefined, home)
  assert.deepEqual(pair, [home, outward])
  assert.throws(() => changeTrip(pair, undefined, { ...outward, km: 700 }), /already logged/)
  assert.throws(() => changeTrip(pair, outward, home), /already logged/)
  assert.throws(() => changeTrip(pair, again, home), /another tab/)
  assert.deepEqual(changeTrip(pair, outward, again), [again, home])
  assert.deepEqual(changeTrip(pair, home), [outward])
  assert.equal(tripKey(outward), '2025-12-31/22691/SBC/SC')
})

test('the stored route survives timetable changes and missing stations', () => {
  assert.equal(tripStart(train, outward), 0)
  assert.equal(tripStart({ ...train, stops: [train.stops[0], ...train.stops] }, outward), 1)
  assert.equal(tripStart(reverse, outward), -1)
  const historic = { ...outward, stops: ['SBC', 'MISSING', 'SC'] }
  const restored = readTrips(JSON.stringify([historic]))
  assert.deepEqual(restored, [historic])
  assert.equal(summary(restored, '').km, outward.km)
  assert.deepEqual(travelMap(restored), { ends: ['SBC', 'SC'], legs: [], incomplete: true })
})

test('invalid stored data cannot silently overwrite a journey log', () => {
  assert.deepEqual(readTrips(null), [])
  assert.deepEqual(readTrips(JSON.stringify([outward, home])), [outward, home])
  for (const value of ['invalid', 'null', '{}', '[null]', JSON.stringify([home, home])])
    assert.throws(() => readTrips(value))
  for (const patch of [
    { km: null },
    { km: -4 },
    { stops: ['SC'] },
    { stops: ['SC', '__proto__'] },
    { num: 'abc<script>' },
    { date: '2030' },
  ]) {
    assert.throws(() => readTrips(JSON.stringify([{ ...home, ...patch }])))
  }
})
