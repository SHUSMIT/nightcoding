// Input is the ordered, dated archive export from replay.py. Run the actual
// browser model offline. A recorded station arrival only tells us where the
// train was at that instant, never its precise path between stations.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { load } from '../tests/data.mjs'
import { asof, numbered, point } from '../src/core/catalog.ts'
import { passages, spottingScore } from '../src/core/explore.ts'
import { route } from '../src/core/geometry.ts'
import { canReport, distanceCovered, enabled, run, runId } from '../src/core/motion.ts'
import { readReport } from '../src/core/reports.ts'
import { today, start, MIN } from '../src/core/time.ts'

load()
const scheduled = [],
  model = [],
  distances = [],
  pins = []
const uncorrected = [],
  withReport = []
const counts = { eligibleRuns: 0, attempted: 0, unconfirmed: 0, shifted: 0 }
const valid = (actual, due) =>
  actual !== null && due !== null && actual >= due - 180 && actual <= due + 1440
const similar = (a, b) => a !== null && Math.abs(a - b) <= 10

function evaluateMap(train, day, date, calls) {
  const trip = route(train)
  const id = runId(train, day)
  let index = -1,
    last = -Infinity
  for (const [code, due, , arrival, departure] of calls) {
    const i = train.stops.findIndex(([c], j) => j > index && c === code)
    if (i >= 0) index = i
    const inOrder = arrival >= last
    last = departure ?? arrival ?? last
    if (
      i < 1 ||
      !inOrder ||
      !valid(arrival, due) ||
      arrival < 0 ||
      arrival > 6 * 1440 ||
      !similar(due, train.stops[i][1])
    )
      continue
    scheduled.push(Math.abs(train.stops[i][1] - arrival))
    model.push(Math.abs(train.times[2 * i] - arrival))
    // A position clamped at the destination would reward an early prediction.
    if (i === train.stops.length - 1) continue
    const ts = start(day) + arrival * MIN
    const current = run(train, day, ts)
    distances.push(Math.abs(distanceCovered(current) - trip.starts[i]))
    // Keep the original 17 December audit seed for reproducible samples.
    const key = createHash('sha256')
      .update('pin-17-dec-' + [train.num, date, i, code].join('/'))
      .digest('hex')
    pins.push({ key, code, id, ts })
  }
}

function evaluateUpdates(train, day, date, calls) {
  if (
    !canReport(train) ||
    train.stops.length !== calls.length ||
    !calls.every(([code], i) => train.stops[i][0] === code)
  )
    return
  const epoch = (m) => (m === null ? undefined : (start(day) + m * MIN) / 1000)
  const rows = calls.map(([station_code, a, b]) => ({
    station_code,
    sch_arrival_tm: epoch(a),
    sch_departure_tm: epoch(b),
    stops: true,
  }))
  const trip = route(train)
  for (let i = 0; i < calls.length - 1; i++) {
    const [code, , booked, arrival, departure] = calls[i]
    const [, due, , next] = calls[i + 1]
    // Expose events only through this departure. No later observation or
    // supplied ETA is available to readReport when it predicts the next call.
    Object.assign(rows[i], {
      actual_arrival_tm: epoch(arrival),
      actual_departure_tm: epoch(departure),
      arrived: arrival !== null,
      departed: departure !== null,
      curStn: true,
    })
    if (i) rows[i - 1].curStn = false
    if (
      !valid(departure, booked) ||
      !valid(next, due) ||
      next <= departure ||
      (arrival !== null && arrival > departure) ||
      !trip.legs[i].match ||
      !similar(booked, train.stops[i][2]) ||
      !similar(due, train.stops[i + 1][1])
    )
      continue
    counts.attempted++
    const now = epoch(departure) * 1000
    const fix = readReport(
      {
        train_number: train.num,
        start_date: date,
        lastUpdateIsoDate: new Date(now).toISOString(),
        curStn: code,
        days_schedule: rows,
      },
      train,
      day,
      now,
    )
    if (!fix.calls[i].departed) {
      counts.unconfirmed++
      continue
    }
    if (Math.abs(fix.times[2 * i + 1] - departure) > 0.001) counts.shifted++
    uncorrected.push(Math.abs(train.times[2 * i + 2] - next))
    withReport.push(Math.abs(fix.times[2 * i + 2] - next))
  }
}

function metrics(values) {
  if (!values.length) return { count: 0 }
  const sorted = values.sort((a, b) => a - b)
  const quantile = (p) => +sorted[Math.floor((sorted.length - 1) * p)].toFixed(2)
  return {
    count: values.length,
    median: quantile(0.5),
    p90: quantile(0.9),
    within5Percent: +((100 * values.filter((v) => v <= 5).length) / values.length).toFixed(2),
  }
}
function nearby() {
  const sample = pins.sort((a, b) => a.key.localeCompare(b.key)).slice(0, 2000)
  let first = 0,
    topThree = 0
  for (const { ts, id, code } of sample) {
    const matches = passages(point(code), 5, ts, {}, 60, 120).sort(
      (a, b) => spottingScore(a, ts) - spottingScore(b, ts),
    )
    if (matches[0]?.id === id) first++
    if (matches.slice(0, 3).some((v) => v.id === id)) topThree++
  }
  return { count: sample.length, first, topThree }
}

const input = createInterface({ input: createReadStream(process.argv[2]) })
for await (const line of input) {
  const { num, d, calls } = JSON.parse(line)
  if (d <= asof) continue
  const train = numbered.get(num),
    day = today(Date.parse(d))
  if (
    !train ||
    !enabled(train, day) ||
    train.stops[0][0] !== calls[0][0] ||
    train.stops.at(-1)[0] !== calls.at(-1)[0]
  )
    continue
  counts.eligibleRuns++
  evaluateMap(train, day, d, calls)
  evaluateUpdates(train, day, d, calls)
}
if (!model.length) throw Error('No comparable arrivals after the snapshot dated ' + asof)
console.log(
  JSON.stringify(
    {
      asof,
      ...counts,
      arrivalMinutes: { timetable: metrics(scheduled), model: metrics(model) },
      alongRouteKm: metrics(distances),
      nearby: nearby(),
      nextStopMinutes: { withoutReport: metrics(uncorrected), withReport: metrics(withReport) },
    },
    null,
    2,
  ),
)
