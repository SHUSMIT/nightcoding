import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './data.mjs'
import { numbered, point } from '../src/core/catalog.ts'
import { stationEvents } from '../src/core/board.ts'
import { readBoard, readReport } from '../src/core/reports.ts'
import { MIN, start, today, clock } from '../src/core/time.ts'
import { active, nextStopIndex, passingMinute, run, runId, traverse } from '../src/core/motion.ts'
import { between, board, nearestStations, passages } from '../src/core/explore.ts'
import { route } from '../src/core/geometry.ts'

load()
const day = today(Date.parse('2026-12-15'))
const at = (m) => start(day) + m * MIN
const iso = (ms) => new Date(ms).toISOString()
const train = numbered.get('66586')
const id = runId(train, day)
const t0 = train.stops[0][2]
const target = numbered.get('66560')
const due = target.stops.at(-1)[1]
const baseTime = at(due - 35)

function boardRow(overrides = {}) {
  return {
    number: target.num,
    from_stop: { stn_code: 'SBC', platform: '4', arr_time: due, delay: '01:41' },
    live_data: {
      startDate: '15 Dec 2026',
      scheduled_arrival: iso(at(due)),
      last_update_isodate: iso(baseTime),
      delay_in_arrival: '01:41',
      arrived: true,
      ...overrides,
    },
  }
}
function line(rows, ts = baseTime, fixes = {}) {
  return stationEvents('SBC', ts, fixes, 'arrive', rows).find((e) => e.num === target.num)
}
function sample(minute = t0 + 3) {
  return {
    train_number: train.num,
    start_date: '2026-12-15',
    lastUpdateIsoDate: iso(at(minute)),
    curStn: train.stops[0][0],
    days_schedule: train.stops.map(([code, arr, dep], i) => ({
      station_code: code,
      sch_arrival_tm: at(arr) / 1000,
      sch_departure_tm: at(dep) / 1000,
      ...(i === 0 ? { actual_departure_tm: at(minute - 1) / 1000 } : {}),
    })),
  }
}

test('an unmatched, expired or undated board row cannot move a train or confirm its platform', () => {
  const original = line([])
  for (const bad of [
    { last_update_isodate: iso(baseTime - 46 * MIN) },
    { last_update_isodate: iso(baseTime + 3 * MIN) },
    { last_update_isodate: undefined },
    { last_update_isodate: '2026-12-15T19:55:00' },
    { startDate: '14 Dec 2026' },
    { startDate: undefined },
    { scheduled_arrival: iso(at(due + 11)) },
  ]) {
    const reports = readBoard(
      [boardRow({ ...bad, platform: '9', cancelled: true })],
      'SBC',
      baseTime,
    )
    const row = line(reports)
    assert.equal(row.at, original.at)
    assert.equal(row.delay, undefined)
    assert(!row.actual && !row.cancelled && row.listed)
    assert.notEqual(row.platform, '9')
  }
  const cached = readBoard(
    [boardRow({ last_update_isodate: iso(baseTime - 44 * MIN) })],
    'SBC',
    baseTime,
  )
  assert.equal(line(cached).delay, 101)
  assert.equal(line(cached, baseTime + 2 * MIN).at, original.at)
  assert.equal(line(cached, baseTime + 2 * MIN).delay, undefined)
})

test('only dated station events at or before the update earn a check mark', () => {
  const ts = at(due + 5)
  const actArr = clock(at(due + 2)) + ', 15 Dec'
  const report = (fields) =>
    readBoard([boardRow({ last_update_isodate: iso(ts), ...fields })], 'SBC', ts)
  for (const fields of [
    { actArr: clock(at(due + 6)) + ', 15 Dec' },
    { actArr, last_update_isodate: iso(at(due + 1)) },
    { actArr, source: 'eta' },
    { actArr, eta: true },
    { actArr, cancelled: true },
    { delay_in_arrival: '00:02' },
  ])
    assert.equal(report(fields)[0].arrived, false)
  const good = report({ actArr })
  assert.equal(good[0].arrived, true)
  const entry = line(good, ts)
  assert.equal(entry.actual, true)
  assert.equal(entry.delay, 2)
  assert.equal(entry.listed, true)
  assert.equal(entry.platform, '4')
  const station = report({ actArr, platform: '7' })
  assert.equal(line(station, ts).listed, false)
  assert.equal(line(station, ts).platform, '7')
})

test('a train observation wins over a newer forecast but not a newer observation', () => {
  const ts = at(due + 5)
  const calls = target.stops.map(() => ({}))
  calls.at(-1).arrival = due + 1
  calls.at(-1).arrived = true
  const fixes = { [runId(target, day)]: { stamp: at(due + 2), calls, times: target.times } }
  const event = (arrived) =>
    line(
      readBoard(
        [
          boardRow({
            last_update_isodate: iso(ts),
            actArr: clock(at(due + 3)) + ', 15 Dec',
            arrived,
          }),
        ],
        'SBC',
        ts,
      ),
      ts,
      fixes,
    )
  assert.equal(event(false).at, at(due + 1))
  assert.equal(event(false).actual, true)
  assert.equal(event(true).at, at(due + 3))
  assert.equal(event(true).actual, true)
})

test('earlier missing stops cannot move a confirmed arrival or departure', () => {
  const raw = sample()
  const arrived = t0 + 23
  const departed = arrived + 1
  raw.curStn = train.stops[2][0]
  raw.lastUpdateIsoDate = iso(at(departed))
  Object.assign(raw.days_schedule[2], {
    actual_arrival_tm: at(arrived) / 1000,
    actual_departure_tm: at(departed) / 1000,
  })
  const fix = readReport(raw, train, day, at(departed))
  assert(fix.calls[2].arrived && fix.calls[2].departed)
  assert.equal(fix.times[1], t0 + 2)
  assert(fix.times[2] > fix.times[1] && fix.times[3] < arrived)
  assert.equal(fix.times[4], arrived)
  assert.equal(fix.times[5], departed)
  assert.equal(run(train, day, at(departed), fix).index, 2)
  assert(!fix.calls[1].arrived && !fix.calls[1].departed)
})

test('a new service needs a matching station clock and a valid origin date', () => {
  const known = boardRow()
  const extra = { ...known, number: '00000', from_code: 'ATP', to_code: 'SBC' }
  const check = (row) => readBoard([row], 'SBC', baseTime)
  assert.throws(() => check({ ...extra, from_stop: { stn_code: 'SBC' } }))
  assert.throws(() =>
    check({ ...extra, live_data: { ...known.live_data, startDate: '31 Nov 2026' } }),
  )
  const good = check(extra)
  assert(stationEvents('SBC', baseTime, {}, 'all', good).some((e) => e.extra && e.num === '00000'))
  assert(
    !stationEvents('SBC', baseTime + 46 * MIN, {}, 'all', good).some(
      (e) => e.extra && e.num === '00000',
    ),
  )
})

test('future flags, out-of-order clocks and unlocated stations cannot confirm movement', () => {
  const ts = at(t0 + 3)
  const read = (raw) => readReport(raw, train, day, ts)
  const raw = sample()
  for (const bad of [
    { lastUpdateIsoDate: '2026-12-15T17:43:00' },
    { curStn: 'MADEUP', days_schedule: [...raw.days_schedule, { station_code: 'MADEUP' }] },
    { curStn: undefined, days_schedule: [{}, ...raw.days_schedule] },
    {
      curStn: 'NDLS',
      days_schedule: [
        raw.days_schedule[0],
        { station_code: 'NDLS' },
        ...raw.days_schedule.slice(1),
      ],
    },
  ])
    assert.throws(() => read({ ...raw, ...bad }))
  const first = raw.days_schedule[0]
  first.actual_departure_tm = (ts + 5000) / 1000
  assert(!read(raw).calls[0].departed)
  first.actual_departure_tm = at(t0 + 2) / 1000
  raw.curStn = raw.days_schedule[1].station_code
  raw.days_schedule[1].actual_arrival_tm = at(t0 + 1) / 1000
  const reversed = read(raw)
  assert(!reversed.calls[1].arrived)
  assert.equal(reversed.delay, undefined)
  assert(reversed.eta)
})

test('a skipped station is not a halt, a confirmed event or the next destination', () => {
  const raw = sample()
  raw.days_schedule[1].cancelled = true
  raw.days_schedule[1].platform = '5'
  const fix = readReport(raw, train, day, at(t0 + 3))
  assert(fix.calls[1].skipped)
  assert(!fix.calls[1].arrived && !fix.calls[1].departed && !fix.calls[1].platform)
  const cross = fix.times[2]
  assert.equal(cross, fix.times[3])
  const r = run(train, day, at(cross - 0.1), fix)
  assert.equal(nextStopIndex(r), 2)
  const passing = run(train, day, at(cross), fix)
  assert.equal(passing.phase, 'running')
  assert(passing.speed > 0)
  const line = route(train).legs[1]
  const minute = passingMinute(train, 1, line.total * 0.4, fix.times, fix.anchor, fix.calls)
  const step = traverse(train, 1, minute, line.total, fix.times, fix.anchor, fix.calls)
  assert(Math.abs(step.d - line.total * 0.4) < 0.002)
  const fixes = { [id]: fix }
  assert(!board('AEK', at(cross), fixes).some((v) => v.id === id))
  const next = between('HSRA', 'AEK', at(t0 - 1), fixes).find((v) => v.t === train)
  assert(next && next.day > day)
})

test('a late departure and a missing next call do not squeeze a section into a few seconds', () => {
  const now = t0 + 79
  const raw = sample(now)
  raw.days_schedule.splice(1, 1)
  const fix = readReport(raw, train, day, at(now))
  assert.equal(fix.calls[0].departed, true)
  assert(Math.abs(fix.times[2] - fix.times[1] - (train.times[2] - train.times[1])) < 0.001)
  assert(fix.times[4] - fix.times[3] >= train.times[4] - train.times[3] - 0.001)
  const r = run(train, day, at(now), fix)
  assert.equal(r.index, 0)
  assert.equal(r.phase, 'running')
  assert(r.speed < 100)
})

test('a later intermediate report takes precedence over the previous departure', () => {
  const t = numbered.get('20608')
  const now = at(1032)
  const seconds = (minute) => at(minute) / 1000
  const raw = {
    train_number: t.num,
    start_date: '2026-12-15',
    lastUpdateIsoDate: iso(now),
    curStn: 'MPI',
    days_schedule: [
      { station_code: 'MYS' },
      { station_code: 'SBC', actual_departure_tm: seconds(900) },
      {
        station_code: 'MPI',
        stops: false,
        sch_departure_tm: seconds(1000),
        actual_departure_tm: seconds(1024),
      },
      { station_code: 'KPD', sch_arrival_tm: seconds(1053) },
      { station_code: 'MAS' },
    ],
  }
  const fix = readReport(raw, t, day, now)
  assert.equal(fix.delay, 24)
  assert.equal(fix.anchor?.minute, 1024)
  assert.equal(fix.times[4], 1053 + 24)
  const estimated = readReport({ ...raw, eta: true }, t, day, now)
  assert.equal(estimated.delay, undefined)
  assert.equal(estimated.anchor, undefined)
  assert.equal(estimated.passed.length, 0)
  assert(estimated.calls[1].departed)
})

test('an explicit cancellation stays with its own departure date', () => {
  const raw = { ...sample(), status: 'CANCELLED', days_schedule: [], curStn: undefined }
  const ts = at(t0 + 15)
  const fix = readReport(raw, train, day, ts)
  assert.throws(() => readReport({ ...raw, train_number: undefined }, train, day, ts))
  assert.throws(() =>
    readReport({ ...sample(), status: 'CANCELLED', start_date: undefined }, train, day, ts),
  )
  assert(active(ts, {}).some((r) => r.id === id))
  assert(!active(ts, { [id]: fix }).some((r) => r.id === id))
  assert(!passages(point('HSRA'), 5, ts, { [id]: fix }).some((v) => v.id === id))
  assert.equal(run(train, day, ts, fix).phase, 'cancelled')
})

test('two visits to Bengaluru Cantt on the same 11013 run remain distinct', () => {
  const t = numbered.get('11013')
  const code = 'BNC'
  const [first, second] = t.stops.flatMap(([station], i) => (station === code ? [i] : []))
  const rows = t.stops.map(([station_code, , d], i) => ({
    station_code,
    sch_departure_tm: at(d) / 1000,
    ...(i <= second ? { actual_departure_tm: at(d + 3) / 1000, departed: true } : {}),
  }))
  const report = {
    start_date: '2026-12-15',
    train_number: t.num,
    curStn: code,
    days_schedule: rows,
  }
  const time = at(t.stops[second][2] + 3)
  const fix = readReport({ ...report, lastUpdateIsoDate: iso(time) }, t, day, time)
  assert(fix.calls[second].departed)
  assert.equal(run(t, day, time, fix).index, second)
  const betweenVisits = at(t.times[2 * first + 1] + 1)
  const next = between(code, 'HSRA', betweenVisits, {}).find((v) => v.t === t)
  assert.equal(next.day, day)
  assert.equal(next.index, second)
  const checkTime = at(t.stops[first][1] - 5)
  const visits = [first, second].map((i, j) => ({
    number: t.num,
    from_stop: { stn_code: code },
    live_data: {
      startDate: '15 Dec 2026',
      last_update_isodate: iso(checkTime),
      scheduled_arrival: iso(at(t.stops[i][1])),
      platform: String(j + 1),
      delay_in_arrival: j + 2,
    },
  }))
  const reports = readBoard(visits, code, checkTime)
  const lines = stationEvents(code, checkTime, {}, 'arrive', reports).filter((v) => v.num === t.num)
  assert.deepEqual(
    lines.map((v) => [v.platform, v.delay]),
    [
      ['1', 2],
      ['2', 3],
    ],
  )
})

test('nearest stations and date-specific runs survive the fast map path', () => {
  assert.deepEqual(nearestStations(point('SBC'), 0), [])
  assert.deepEqual(nearestStations(point('SBC'), 3), nearestStations(point('SBC'), 10).slice(0, 3))
  const now = t0 + 100
  const ts = at(now)
  const fix = readReport(sample(now), train, day, ts)
  assert.equal(active(ts, { [id]: fix }).find((r) => r.id === id)?.fix, fix)
})
