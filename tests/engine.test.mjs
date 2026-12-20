import test from 'node:test'
import assert from 'node:assert/strict'
import { load, dir } from './data.mjs'
import { trains, stations, point, numbered } from '../src/core/catalog.ts'
import {
  active,
  run,
  enabled,
  closestDay,
  traverse,
  passingMinute,
  maxSpeed,
  progress,
  runId,
} from '../src/core/motion.ts'
import { route, leg, km, boxes, bearing, along } from '../src/core/geometry.ts'
import { today, DAY, MIN, dayString, start, fmt } from '../src/core/time.ts'
import { readReport, parseSchedule } from '../src/core/reports.ts'
import { board, passages, stationMatches, between } from '../src/core/explore.ts'
load()
const at = Date.parse('2026-12-15T17:12:00+05:30')
const date = today(at)
const vb = numbered.get('20608')
test('IST calendar rolls over at 18:30 UTC, including earlier times on through journeys', () => {
  assert.equal(dayString(today(Date.parse('2026-12-15T18:29:59Z'))), '2026-12-15')
  assert.equal(dayString(today(Date.parse('2026-12-15T18:30:00Z'))), '2026-12-16')
  assert.equal(fmt(1441), '00:01')
  assert.equal(fmt(-1), '23:59')
  const t = numbered.get('12627')
  assert(enabled(t, date))
  assert(active(start(date + 1) + 30 * MIN, {}).find((r) => r.id === runId(t, date)))
})
test('every packed trip has valid stops, a day mask, continuous coordinates and a monotone clock', () => {
  assert(trains.length > 12000)
  assert.equal(numbered.size, trains.length)
  let matched = 0,
    total = 0
  const checked = new Set()
  for (const t of trains) {
    assert(t.stops.length >= 2 && t.days > 0 && t.days < 128, t.num)
    for (let i = 0; i < t.stops.length; i++) {
      const [c, a, d] = t.stops[i]
      assert(stations[c] && d >= a && Number.isFinite(t.times[2 * i + 1]), t.num + ' ' + c)
      assert(t.times[2 * i + 1] >= t.times[2 * i])
      if (!i) continue
      const prev = t.stops[i - 1][0]
      assert(t.times[2 * i] > t.times[2 * i - 1], t.num + ' ' + c)
      const l = leg(prev, c)
      total++
      if (l.match) matched++
      if (checked.has(l)) continue
      checked.add(l)
      assert(l.xy.length >= 2 && l.ds.length === l.xy.length && Number.isFinite(l.total))
      assert(
        km(point(prev), l.xy[0]) < 0.003 && km(point(c), l.xy.at(-1)) < 0.003,
        t.num + ' ' + prev + '–' + c,
      )
      assert.equal(l.mask.length, l.xy.length - 1)
      assert(l.ds.every((d, j) => !j || d >= l.ds[j - 1]))
    }
  }
  assert(matched / total > 0.995)
  assert(Object.keys(boxes()).length > 15000)
})
function biggestTurn(part) {
  let peak = 0
  for (let i = 1; i + 1 < part.xy.length; i++) {
    const a = bearing(part.xy[i - 1], part.xy[i])
    const b = bearing(part.xy[i], part.xy[i + 1])
    peak = Math.max(peak, Math.abs(((b - a + 540) % 360) - 180))
  }
  return peak
}
test('both Katra–Delhi Vande Bharats leave eastwards without reversing through the yard', () => {
  for (const num of ['22440', '22478']) {
    const train = numbered.get(num)
    assert(train, num)
    assert.equal(train.stops[0][0], 'SVDK')
    assert.equal(train.stops.at(-1)[0], 'NDLS')
    const trip = route(train)
    const first = trip.legs[0]
    assert(along(first, 0.5)[0] > first.xy[0][0])
    for (const [i, part] of trip.legs.entries()) {
      const id = num + ' ' + train.stops[i][0] + '–' + train.stops[i + 1][0]
      assert(part.match, id)
      assert(biggestTurn(part) < 60, id)
    }
    assert.equal(trip.matched, trip.total)
  }
})
test('station approaches use the relevant track group and preserve the return path', () => {
  for (const [from, to] of [
    ['SDAH', 'PQS'],
    ['SBC', 'YPR'],
    ['GTR', 'CYR'],
    ['KYN', 'VLDI'],
    ['MSB', 'MSF'],
  ]) {
    const outward = leg(from, to)
    assert(outward.match && biggestTurn(outward) < 60, from + '–' + to)
    assert.deepEqual([...leg(to, from).xy].reverse(), outward.xy)
  }
  assert(along(leg('SDAH', 'PQS'), 0.4)[1] < point('SDAH')[1])
  assert(along(leg('SBC', 'YPR'), 0.4)[1] > point('SBC')[1])
})
test('a stopped train stays still and the simulated speed integrates to the mapped distance', () => {
  const t = vb,
    trip = route(t),
    ts = start(date)
  const stop = run(t, date, ts + MIN * (t.times[2] + 0.1))
  assert.equal(stop.phase, 'stopped')
  assert.equal(stop.speed, 0)
  assert(km(stop.position, point('SBC')) < 0.001)
  for (let i = 0; i < t.stops.length - 1; i++) {
    const len = trip.legs[i].total
    const m = passingMinute(t, i, 0.52 * len, t.times)
    assert(Math.abs(traverse(t, i, m, len, t.times).d - 0.52 * len) < 0.004)
    const a = run(t, date, ts + MIN * m),
      b = run(t, date, ts + MIN * m + 1000)
    assert(Math.abs((b.km - a.km) * 3600 - a.speed) < 0.3)
    assert(a.speed <= maxSpeed(t))
  }
  assert.equal(progress(run(t, date, ts)), 0)
  assert.equal(progress(run(t, date, ts + DAY)), 1)
})
test('a report anchors a position, preserves platform and never promotes predicted times to actual', () => {
  const epoch = (m) => (start(date) + m * MIN) / 1000
  const raw = {
    source_station: 'MYS',
    destination_station: 'MAS',
    distance: 331.22,
    curStn: 'MPI',
    lastUpdateIsoDate: new Date(at).toISOString(),
    start_date: '15-12-2026',
    days_schedule: [
      { station_code: 'MYS', actual_departure_tm: epoch(785), source: 'eta' },
      {
        station_code: 'SBC',
        actual_arrival_tm: epoch(897),
        actual_departure_tm: epoch(900),
        platform: '6',
      },
      {
        station_code: 'MPI',
        curStn: true,
        stops: false,
        actual_departure_tm: epoch(1024),
        delay_in_departure: 0,
      },
      { station_code: 'KPD', actual_arrival_tm: epoch(1055), actual_departure_tm: epoch(1057) },
      { station_code: 'MAS', actual_arrival_tm: epoch(1160), source: 'eta', distance: 496.6 },
    ],
  }
  const fix = readReport(raw, vb, date, at)
  assert.equal(fix.calls[0].departed, false)
  assert.equal(fix.calls[1].arrived, true)
  assert.equal(fix.calls[1].platform, '6')
  assert.equal(fix.calls[2].arrived, false)
  assert.equal(fix.calls[3].arrived, false)
  assert(fix.anchor)
  assert(Math.abs(progress(run(vb, date, at, fix)) - 331.22 / 496.6) < 0.00001)
  assert.throws(() => readReport(raw, vb, date + 1, at))
  assert.throws(() => readReport(raw, vb, date, at + MIN * 31))
  assert.throws(() => readReport({ ...raw, source_station: 'NDLS' }, vb, date, at))
  const id = runId(vb, date)
  assert(!active(at, { [id]: { ...fix, cancelled: true } }).some((r) => r.id === id))
})
test('commuter branches are joined, parcel routes follow the dedicated tracks', () => {
  const k = numbered.get('96101')
  assert.deepEqual([k.stops[0][0], k.stops.at(-1)[0]], ['CSMT', 'KJT'])
  assert.equal(k.stops.filter(([c]) => c === 'KYN').length, 1)
  const w = numbered.get('90001')
  assert.equal(w.regional[2], 12)
  assert.equal(w.stops[0][2], 245)
  const cargo = route(numbered.get('00909'))
  assert(cargo.total > 1180 && cargo.total < 1220)
  assert(cargo.legs.every((l) => l.mask.every((v) => v & 16)))
})
test('city discovery, station search, direction and past encounters agree', () => {
  const list = active(at, {})
  for (const [code, count] of [
    ['CCG', 50],
    ['MSB', 20],
    ['NDLS', 2],
  ]) {
    assert(
      list.filter((r) => r.train.group === 5 && km(r.position, point(code)) <= 20).length >= count,
      code,
    )
    assert(board(code, at, {}).length > 10)
  }
  assert.equal(stationMatches('bellandur')[0], 'BLRR')
  assert.equal(stationMatches('bangalore')[0], 'SBC')
  assert.equal(stationMatches('CSMT')[0], 'CSMT')
  assert(between('SBC', 'MYS', at, {}).every((v) => v.index < v.last && v.arrive > v.until))
  const near = passages(point('SBC'), 6, at, {})
  assert(near.some((v) => v.at < at) && near.some((v) => v.at > at))
  assert.equal(new Set(near.map((v) => v.id)).size, near.length)
  assert.equal(closestDay(vb, at), date)
})
test('newly retrieved services wrap midnight without mutating the base snapshot', () => {
  const t = parseSchedule(
    {
      train_number: '00000',
      schedule: [
        { station_code: 'SBC', departure: '23:15' },
        { station_code: 'MYS', arrival: '02:00' },
      ],
    },
    '00000',
    date,
  )
  assert.equal(t.stops[1][1], 1560)
  assert(!numbered.has(t.num))
  assert.throws(() => parseSchedule({}, '00000', date))
})

test('provider schedule uses explicit day numbers, time fields and calling stops', () => {
  const t = parseSchedule(
    {
      train_number: '12951',
      running_days: '1111111',
      stations: [
        { code: 'MMCT', dep_time: '17:00', arr_time: '', day: 1, is_stop: true },
        { code: 'BVI', arr_time: '17:20', dep_time: '17:22', day: 1, is_stop: true },
        { code: 'ST', arr_time: '19:43', dep_time: '19:48', day: 1, is_stop: false },
        { code: 'RTM', arr_time: '00:25', dep_time: '00:28', day: 2, is_stop: true },
        { code: 'NDLS', arr_time: '08:32', dep_time: '', day: 2, is_stop: true },
      ],
    },
    '12951',
    date,
  )
  assert.equal(t.stops.length, 4)
  assert.equal(t.stops[2][1], 1465)
  assert.equal(t.stops[3][2], 1440 + 8 * 60 + 32)
  assert.equal(t.days, 127)
  assert.equal(t.external, true)
})
test('a station platform and coach list belong to the selected station and train', async () => {
  const { readBoard, parseFormation } = await import('../src/core/reports.ts')
  const listed = {
    number: '12951',
    from_code: 'MMCT',
    to_code: 'NDLS',
    rake: 'EOG B1 B2 A1 H1',
    from_stop: { stn_code: 'MMCT', platform: '1' },
    to_stop: { stn_code: 'NDLS', platform: '5' },
  }
  const rows = { station: { code: 'NDLS' }, trains: [listed] }
  assert.equal(readBoard(rows, 'NDLS')[0].platform, '5')
  assert.throws(() => readBoard(rows, 'MMCT'))
  assert.throws(() => readBoard({ trains: [listed] }, 'RTM'))
  assert.deepEqual(parseFormation(rows, numbered.get('12951')), ['EOG', 'B1', 'B2', 'A1', 'H1'])
  assert.throws(() => parseFormation(rows, numbered.get('12952')))
})

test('66586 at 18:18 near Anekal Road rejects the expired departure and the old Heelalige ETA', () => {
  const t = numbered.get('66586')
  const epoch = (h, m, s = 0) => (start(date) + MIN * (h * 60 + m)) / 1000 + s
  const observed = epoch(18, 18, 47) * 1000
  const raw = {
    start_date: '15-12-2026',
    curStn: 'AEK',
    distance: 14.76793,
    lastUpdateIsoDate: new Date(observed).toISOString(),
    days_schedule: [
      {
        station_code: 'HSRA',
        stops: true,
        departed: true,
        actual_departure_tm: epoch(17, 52, 50),
        sch_departure_tm: epoch(17, 40),
      },
      {
        station_code: 'AEK',
        stops: true,
        curStn: true,
        actual_arrival_tm: epoch(18, 4, 33),
        actual_departure_tm: epoch(17, 55),
        delay_in_departure: 0,
        sch_arrival_tm: epoch(17, 54),
        sch_departure_tm: epoch(17, 55),
        platform: '1',
      },
      {
        station_code: 'HLE',
        source: 'eta',
        actual_arrival_tm: epoch(18, 4),
        actual_departure_tm: epoch(18, 5),
        distance: 24.8,
      },
      { station_code: 'YPR', source: 'eta', distance: 66.1 },
    ],
  }
  const fix = readReport(raw, t, date, observed + 13000)
  const r = run(t, date, observed + 13000, fix)
  assert.equal(fix.calls[1].departed, false)
  assert.equal(fix.calls[1].departure, undefined)
  assert.equal(fix.delayEvent, 'arrival')
  assert.equal(fix.delay, 10)
  assert.equal(fix.anchor, undefined)
  assert.equal(fix.unresolvedStop, 1)
  assert.equal(r.speedKnown, false)
  assert.equal(r.phase, 'stopped')
  assert.equal(r.index, 1)
  assert.equal(r.speed, 0)
  assert(fix.times[4] - fix.times[3] >= 8.5)
  assert(fix.times[4] > 18 * 60 + 27)
  for (let m = 0; m < 12; m += 0.05) {
    const frame = run(t, date, observed + m * MIN, fix)
    assert(frame.speed < 90)
    if (frame.index === 1) assert(!frame.speedKnown)
  }
})

test('every projected section respects the train profile and the distance actually covered', () => {
  let legs = 0
  for (const t of trains) {
    const trip = route(t)
    for (const [i, l] of trip.legs.entries()) {
      const start = t.times[2 * i + 1],
        end = t.times[2 * i + 2]
      const mid = (start + end) / 2
      const v = traverse(t, i, mid, l.total, t.times)
      assert(v.credible, t.num + ' section ' + i)
      assert(v.v <= maxSpeed(t) + 0.0001 && v.v >= 0)
      if (t.group === 4 || t.group === 5) assert(v.v < 100)
      const arriving = traverse(t, i, end, l.total, t.times)
      assert.equal(arriving.v, 0)
      assert(Math.abs(arriving.d - l.total) < 0.0001)
      const before = traverse(t, i, mid - 0.0001, l.total, t.times)
      const after = traverse(t, i, mid + 0.0001, l.total, t.times)
      assert(Math.abs(v.v - ((after.d - before.d) * 60) / 0.0002) < 0.03)
      legs++
    }
  }
  assert(legs > 200000)
})

test('Express and Special labels retain their category but honour the named unit', async () => {
  const { stock } = await import('../src/core/fleet.ts')
  const { makeTrain, unitArt } = await import('../src/core/catalog.ts')
  for (const [title, commercial, unit] of [
    ['HPT-ASK UR DEMU SPL', 'TOD', 'DMU'],
    ['BWT-SBC UR MEMU EXP SPL', 'MEX', 'MEMU'],
  ]) {
    const t = makeTrain([
      '99999',
      title,
      commercial,
      127,
      [
        ['KJM', 300, 300],
        ['SBC', 320, 320],
      ],
      [0, 0, 0, 0],
    ])
    assert.equal(t.cat, commercial)
    assert.equal(t.motionClass, unit)
    assert.equal(unitArt(t), 4)
    assert.equal(stock(t).style, 'commuter')
    assert(maxSpeed(t) < 100)
  }
})

test('every triple-digit projection has a history of fast journeys on the same leg', async () => {
  const { readFileSync } = await import('node:fs')
  const { gunzipSync } = await import('node:zlib')
  const byPrefix = new Map()
  for (const t of trains) {
    const trip = route(t)
    for (const [i, l] of trip.legs.entries()) {
      const mid = (t.times[2 * i + 1] + t.times[2 * i + 2]) / 2
      const v = traverse(t, i, mid, l.total, t.times)
      if (Math.round(v.v) < 100) continue
      const prefix = t.num.slice(0, 2)
      if (!byPrefix.has(prefix)) {
        const file = new URL('history/' + prefix + '.bin', dir)
        byPrefix.set(prefix, JSON.parse(gunzipSync(readFileSync(file))))
      }
      const [median, , samples] = byPrefix.get(prefix)[t.num].legs[i]
      assert(
        l.match && samples >= 4 && l.total >= 11.99 && (l.total * 60) / median >= 87.99,
        t.num + ' leg ' + i,
      )
      assert(!['MEMU', 'DMU', 'PAS', 'SUB', 'EMU', 'PEXP'].includes(t.motionClass))
    }
  }
})

test('online-only timetables cannot imply an unsupported high speed', () => {
  const t = parseSchedule(
    {
      train_name: 'Example MEMU Express',
      schedule: [
        { station_code: 'KJM', departure: '10:00' },
        { station_code: 'SBC', arrival: '10:02' },
      ],
    },
    '99999',
    date,
  )
  const l = route(t).legs[0]
  const speed = traverse(t, 0, (t.times[1] + t.times[2]) / 2, l.total, t.times)
  assert(speed.credible && speed.v <= 95.001)
  assert.equal(t.motionClass, 'MEMU')
  assert.equal(t.stops[1][1], 602)
})

test('adjacent stations do not collapse onto the same pin when codes disagree', () => {
  for (const [a, b, lo, hi] of [
    ['KVD', 'KTQ', 5, 8],
    ['NCA', 'VNE', 10, 14],
    ['BJWS', 'GRKA', 4, 6],
    ['KNS', 'PJY', 4, 6],
    ['MNP', 'BLHR', 3.2, 5],
    ['BDYR', 'AGMN', 6, 9],
    ['BZGT', 'RTBR', 3, 6],
    ['PCT', 'DME', 3, 6],
  ]) {
    const section = leg(a, b)
    assert(section.total > lo && section.total < hi, a + ' to ' + b + ' distance ' + section.total)
  }
})
test('the Dekakund and Rowghat branches are available in both directions', () => {
  for (const [number, destination] of [
    ['68768', 'RWT'],
    ['59123', 'DAKD'],
  ]) {
    const outward = numbered.get(number),
      back = numbered.get(String(Number(number) + 1))
    assert.equal(outward.stops.at(-1)[0], destination)
    assert.equal(back.stops[0][0], destination)
    assert(Math.abs(route(outward).total - route(back).total) < 1)
    if (destination === 'RWT') {
      const branch = route(outward).legs.at(-1)
      assert(Math.abs(branch.total - 17.5) < 0.15)
      if (!branch.match) assert(branch.xy.length > 10)
    }
  }
})
