import test from 'node:test'
import assert from 'node:assert/strict'
import { read } from './data.mjs'
import { asof, installNetwork, numbered, stations, trains } from '../src/core/catalog.ts'
import { trainStory, stationStory } from '../src/core/stories.ts'
import stories from '../src/core/stories.json' with { type: 'json' }
import { adventures } from '../src/core/rides.ts'
import { today } from '../src/core/time.ts'

installNetwork(read('services'))
const day = today(Date.parse(asof))

test('stories have a review date, support, unique targets and a working local action', () => {
  assert.match(stories.reviewed, /^\d{4}-\d\d-\d\d$/)
  const used = new Set()
  for (const row of stories.stories) {
    const source = stories.sources[row.source]
    assert.ok(source?.publisher)
    assert.equal(new URL(source.url).protocol, 'https:')
    assert(row.text.length > 35 && row.text.length <= 150)
    assert(row.stations?.length || row.via?.length)
    for (const code of [...(row.stations || []), ...(row.trains || [])]) {
      assert(!used.has(code), code)
      used.add(code)
    }
    for (const code of row.stations || []) {
      assert(stations[code], code)
      assert.equal(stationStory(code)?.text, row.text)
      // The Howrah Duronto moved from Yesvantpur to SMVT in 2022.
      const current = code === 'YPR' && row.train === '12246' ? 'SMVB' : code
      if (row.train)
        assert(
          numbered.get(row.train)?.stops.some(([at]) => at === current),
          code,
        )
    }
    if (row.trains) assert(row.trains.some((n) => numbered.has(n)))
    for (const num of row.trains || []) {
      if (!numbered.has(num)) continue
      assert.equal(trainStory(numbered.get(num), day)?.text, row.text)
    }
    for (const code of row.via || []) assert(stations[code], code)
    if (row.ride) assert(adventures.some((a) => a.slug === row.ride && numbered.has(a.num)))
    if (row.station) assert(stations[row.station])
    if (row.train) assert(numbered.has(row.train))
  }
})

test('reused numbers and lookups cannot borrow the story of a different route', () => {
  const changed = { ...numbered.get('66586'), num: '22440' }
  assert.equal(trainStory(changed, day)?.source, undefined)
  assert.equal(trainStory({ ...numbered.get('12001'), external: true }, day), undefined)
  assert.equal(trainStory(numbered.get('22440'), day)?.ride, undefined)
  assert.equal(trainStory(numbered.get('26401'), day)?.ride, 'chenab')
  assert.equal(trainStory(numbered.get('90007'), day)?.ride, 'vasai')
  assert.equal(trainStory(numbered.get('20608'), day)?.ride, 'kaveri')
  assert.equal(trainStory(numbered.get('10103'), day)?.ride, 'mandovi')
  assert.equal(trainStory(numbered.get('22661'), day)?.ride, 'pamban')
})

test('multiple Rajdhani departures use actual service dates and the reverse stop sequence', () => {
  const t = numbered.get('22691'),
    d = today(Date.parse('2026-12-18'))
  const result = trainStory(t, d)
  assert.equal(result.train, '22692')
  assert.deepEqual(result.departures, [d - 1, d, d + 1])
  assert.equal(trainStory({ ...t, days: 0 }, d).departures, undefined)
  assert.equal(trainStory({ ...t, stops: t.stops.slice(1) }, d).departures, undefined)
})

test('midnight stops, overnight stretches and fast locals link to the right place and day', () => {
  const friday = today(Date.parse('2026-12-18'))
  const midnight = trainStory(numbered.get('11126'), friday)
  assert.equal(midnight.station, 'GUNA')
  assert.match(midnight.text, /23:55.*00:05/)
  const kerala = trainStory(numbered.get('12625'), friday)
  assert.deepEqual(
    kerala.midnights.map((m) => [m.day, m.station]),
    [
      [friday + 1, 'JTJ'],
      [friday + 2, 'ET'],
    ],
  )
  const fast = trainStory(numbered.get('90020'), friday)
  assert.equal(fast.train, '90050')
  assert.deepEqual(fast.departures, [friday])
  assert.match(fast.text, /13 fewer stops.*18m less/)
  assert.match(trainStory(numbered.get('12951'), friday).text, /4 states and 1 union territory/)
})

test('timetable observations link to an actual stop or a train serving that station', () => {
  let trainCount = 0,
    stationCount = 0
  for (const t of trains) {
    const s = trainStory(t, day)
    if (!s) continue
    trainCount++
    if (s.source || s.departures) continue
    if (s.midnights) {
      for (const { station } of s.midnights) assert(t.stops.some((stop) => stop[0] === station))
    } else assert(t.stops.some((stop) => stop[0] === s.station))
    assert(!/undefined|NaN|Infinity/.test(s.text + s.note))
  }
  for (const code of Object.keys(stations)) {
    const s = stationStory(code)
    if (!s) continue
    stationCount++
    if (s.source) continue
    assert(numbered.get(s.train)?.stops.some((stop) => stop[0] === code))
    assert(!/undefined|NaN|Infinity/.test(s.text + s.note))
  }
  assert(trainCount > trains.length * 0.9)
  assert(stationCount > Object.keys(stations).length * 0.9)
})
