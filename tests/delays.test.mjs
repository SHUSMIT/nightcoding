import test from 'node:test'
import assert from 'node:assert/strict'
import { read } from './data.mjs'
import { installNetwork, asof, numbered, stations, stationPriority } from '../src/core/catalog.ts'
import { compareDelays, recentDelays, delayPins, validArchive } from '../src/core/delays.ts'
import { start, today, weekday, MIN, DAY } from '../src/core/time.ts'

test('station comparisons use equivalent services, exclude cancellations and require coverage', () => {
  const s = compareDelays([16, 2, 13, 9, 10, 6, 4.5])
  assert.deepEqual([s.rate, s.usual, s.diff, s.level], [60, 45, 15, 'high'])
  assert.equal(compareDelays([20, 0, 20, 6, 14, 3, 5.1]).level, 'low')
  assert.equal(compareDelays([20, 0, 20, 6, 14, 3, 5.03]).level, 'low')
  assert.equal(compareDelays([15, 0, 10, 9, 10, 9, 0]).level, 'sparse')
  assert.equal(compareDelays([10, 1, 9, 9, 9, 9, 0]).level, 'sparse')
  assert.equal(compareDelays([15, 0, 11, 3, 11, 3, 4.46]).level, 'usual')
  assert.equal(compareDelays([0, 0, 0, 0, 0, 0, 0]).rate, undefined)
  assert.equal(compareDelays([20, 0, 8, 4, 4, 2, 1]).usual, undefined)
})

test('a checked board counts only fresh outcomes matched to this arrival and origin date', () => {
  const origin = today(Date.parse('2026-12-15'))
  const due = 1430,
    scheduled = start(origin) + due * MIN
  const now = scheduled + 42 * MIN
  const service = {
    num: '11111',
    stops: [
      ['A', 1200, 1200],
      ['B', due, due + 3],
    ],
    days: 1 << weekday(origin),
  }
  const report = {
    num: service.num,
    day: origin,
    arr: scheduled,
    eta: scheduled + 16 * MIN,
    arrived: true,
    checked: now,
  }
  const profiles = { 11111: [null, [4, 1]] }
  const score = (fields = {}, train = {}, at = now) =>
    recentDelays('B', at, [{ ...report, ...fields }], profiles, [{ ...service, ...train }])
  assert.deepEqual(score(), [1, 0, 1, 1, 1, 1, 0.25, [['11111', due, 16]]])
  assert.deepEqual(score({ eta: scheduled + 15 * MIN }), [1, 0, 1, 0, 1, 0, 0.25, []])
  assert.deepEqual(score({ cancelled: true }), [1, 1, 0, 0, 0, 0, 0, []])
  for (const invalid of [
    { num: '22222' },
    { day: origin - 1 },
    { arr: scheduled + 2 * MIN },
    { arrived: false },
    { eta: undefined },
    { eta: now + MIN },
    { checked: now - 16 * MIN },
    { checked: now + 3 * MIN },
    { eta: now, checked: now - 6 * MIN },
    { eta: now, checked: now - MIN },
  ])
    assert.deepEqual(score(invalid), [1, 0, 0, 0, 0, 0, 0, []])
  for (const excluded of [
    { days: 0 },
    { regional: ['wr'] },
    { group: 7 },
    { group: 5 },
    { motionClass: 'EMU' },
  ])
    assert.equal(score({}, excluded)[0], 0)
  assert.equal(score({}, {}, scheduled + 120 * MIN)[0], 0)
  assert.equal(score({}, {}, scheduled - 1)[0], 0)
  assert.equal(recentDelays('A', now, [report], profiles, [service])[0], 0)
  assert.deepEqual(recentDelays('B', now, [report, report], {}, [service]), [
    1,
    0,
    1,
    1,
    0,
    0,
    0,
    [],
  ])
  const overnight = { ...service, stops: [service.stops[0], ['B', due + 1440, due + 1440]] }
  const nextDay = {
    ...report,
    arr: scheduled + DAY,
    eta: scheduled + DAY + 25 * MIN,
    checked: now + DAY,
  }
  assert.equal(recentDelays('B', now + DAY, [nextDay], profiles, [overnight])[4], 1)
})

test('every archived percentage, example and map rating traces to the installed timetable', () => {
  installNetwork(read('services'))
  const a = read('station-delays')
  assert(validArchive(a, asof))
  assert(!validArchive(a, 'unrelated timetable'))
  assert(!validArchive({ ...a, dates: a.dates.toReversed() }, asof))
  assert(!validArchive({ ...a, stations: { NDLS: a.stations.NDLS.slice(1) } }, asof))
  assert(!validArchive({ ...a, stations: { NDLS: Array(7).fill(null) } }, asof))
  assert.equal(a.timetable, asof)
  assert.equal(a.dates.length, 7)
  assert.equal(Date.parse(a.throughDate) + DAY, Date.parse(a.dates[0]))
  assert.ok(Date.parse(a.throughDate) - Date.parse(a.fromDate) >= 20 * DAY)
  assert.ok(Date.parse(a.sourceDate) >= Date.parse(a.dates.at(-1)) + 2 * DAY)
  for (const [num, profile] of Object.entries(a.profiles)) {
    assert.equal(profile.length, numbered.get(num).stops.length)
    assert.equal(profile[0], null)
    for (const stat of profile) if (stat) assert(stat[0] >= 3 && stat[1] <= stat[0] && stat[1] >= 0)
  }
  for (const [code, week] of Object.entries(a.stations)) {
    assert(stations[code])
    assert.equal(week.length, 7)
    for (const row of week) {
      const [scheduled, cancelled, reported, late, matched, matchedLate, expected, examples = []] =
        row
      assert(scheduled >= cancelled + reported && reported >= late && late >= matchedLate)
      assert(reported >= matched && matched >= matchedLate && matched >= expected && expected >= 0)
      assert(examples.length <= 3 && examples.length <= matchedLate)
      let previous = Infinity
      for (const [num, due, delay] of examples) {
        assert(delay > 15 && delay <= previous)
        assert(
          numbered
            .get(num)
            .stops.some(([s, t], i) => s === code && t === due && a.profiles[num][i]),
        )
        previous = delay
      }
    }
  }
  for (const [index, date] of a.dates.entries()) {
    assert.equal(Date.parse(date), Date.parse(a.dates[0]) + index * DAY)
    const pins = delayPins(a, index, stationPriority)
    assert.ok(pins.length > 500)
    assert.equal(
      pins.length,
      Object.values(a.stations).filter((rows) => compareDelays(rows[index]).level !== 'sparse')
        .length,
    )
    for (const p of pins) assert(p.rate >= 0 && p.rate <= 100 && Number.isFinite(p.diff))
  }
})
