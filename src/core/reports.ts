import { type Stop, type Train, makeTrain, stations, point, numbered } from './catalog.ts'
import { leg, nearestOn, route, indexAt } from './geometry.ts'
import { minimumMinutes, projectedMinimum, type Fix, type Call, type Anchor } from './motion.ts'
import { dayString, MIN, sinceStart } from './time.ts'
import {
  type Obj,
  record,
  items,
  text,
  numeric,
  codeOf,
  coachesOf,
  validPlatform,
  timestamp,
} from './reportFields.ts'

export { readBoard, type BoardReport } from './boardReports.ts'
export class RouteMismatch extends Error {}

// All remote requests originate from a selection or an explicit search. Keep
// the shared provider out of map animation, polling and bulk data generation.
const pending = new Map<string, Promise<unknown>>()
const memory = new Map<string, { stamp: number; data: unknown }>()
let lastRequest = 0
export async function request(
  path: 'train/live/status' | 'station/live' | 'train/schedule' | 'search/route',
  body: Obj,
) {
  const key = path + JSON.stringify(body)
  const previous = memory.get(key)
  if (previous && Date.now() - previous.stamp < 60_000) return previous.data
  if (pending.has(key)) return pending.get(key)!
  if (Date.now() - lastRequest < 280) throw Error('Please wait a moment before checking again.')
  lastRequest = Date.now()
  const current = (async () => {
    const response = await fetch('https://lokox.devh.in/api/v1/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    })
    if (!response.ok) throw Error('No report')
    const data: unknown = await response.json()
    if (memory.size > 18) memory.delete(memory.keys().next().value!)
    memory.set(key, { stamp: Date.now(), data })
    return data
  })()
  pending.set(key, current)
  try {
    return await current
  } finally {
    pending.delete(key)
  }
}
export const statusFor = async (t: Train, day: number) =>
  readReport(
    await request('train/live/status', {
      train_number: t.num,
      date: dayString(day),
      provider: 'wimt',
    }),
    t,
    day,
  )

function epochMinute(day: number, stamp: unknown) {
  const n = numeric(stamp)
  if (!n) return undefined
  const m = sinceStart(day, n > 1e12 ? n : n * 1000)
  return m >= -90 && m <= 8 * 1440 ? m : undefined
}
function readCall(r: Obj, day: number, observed: number, eligible: boolean, here: boolean): Call {
  const arrival = epochMinute(day, r.actual_arrival_tm)
  const rawDeparture = epochMinute(day, r.actual_departure_tm)
  // A scheduled departure sometimes survives after an actual late arrival.
  // It cannot be a departure if it happened before the train arrived.
  const impossible = arrival !== undefined && rawDeparture !== undefined && rawDeparture < arrival
  const departure = impossible ? undefined : rawDeparture
  const skipped = r.cancelled === true || r.is_cancelled === true || r.skipped === true
  const measured = (v: number | undefined) =>
    !skipped &&
    v !== undefined &&
    eligible &&
    v <= observed &&
    text(r.source).toLowerCase() !== 'eta' &&
    r.eta !== true
  return {
    arrival,
    departure,
    arrived: measured(arrival) && r.arrived !== false,
    departed:
      measured(departure) &&
      r.departed !== false &&
      !(
        here &&
        r.stops === true &&
        r.departed !== true &&
        departure === epochMinute(day, r.sch_departure_tm) &&
        arrival !== undefined &&
        arrival > observed - 2
      ),
    scheduledArrival: epochMinute(day, r.sch_arrival_tm),
    scheduledDeparture: epochMinute(day, r.sch_departure_tm),
    platform: skipped ? undefined : validPlatform(r.platform),
    skipped,
  }
}
// Preserve dated observations even when an earlier, unreported stop would
// have been later in the model. Spread the time between two observations
// across any missing calls in proportion to the original running times.
function fitHistory(baseline: Float64Array, calls: Call[]) {
  const times = baseline.slice()
  let last = -1
  const pin = (index: number, minute: number) => {
    if (last < 0) {
      const shift = Math.min(0, minute - times[index])
      for (let i = 0; i < index; i++) times[i] += shift
    } else if (index > last + 1) {
      const span = baseline[index] - baseline[last]
      for (let i = last + 1; i < index; i++) {
        const part = span > 0 ? (baseline[i] - baseline[last]) / span : (i - last) / (index - last)
        times[i] = times[last] + part * (minute - times[last])
      }
    }
    times[index] = minute
    last = index
  }
  for (const [i, c] of calls.entries()) {
    const previous = last < 0 ? -Infinity : times[last]
    if (c.arrived && c.arrival! <= previous) c.arrived = false
    if (c.departed && c.departure! <= previous) c.departed = false
    if (c.arrived && i > 0) pin(2 * i, c.arrival!)
    if (c.departed && i < calls.length - 1) pin(2 * i + 1, c.departure!)
  }
  times[0] = times[1]
  for (let i = 1; 2 * i + 1 <= last; i++) {
    if (calls[i].skipped) times[2 * i + 1] = times[2 * i]
  }
  return { times, firstForecast: Math.floor((last + 1) / 2) }
}

export function readReport(raw: unknown, t: Train, day: number, now = Date.now()): Fix {
  const data = record(raw)
  const o = record(data.data ?? data)
  const date = dayString(day)
  const d = text(o.start_date)
  const n = text(o.train_number)
  if ((d && d !== date && d !== date.split('-').reverse().join('-')) || (n && n !== t.num))
    throw Error('Different run')
  if (
    (o.source_station && text(o.source_station) !== t.stops[0][0]) ||
    (o.destination_station && text(o.destination_station) !== t.stops.at(-1)![0])
  )
    throw new RouteMismatch('Route changed')
  const stamp = timestamp(o.lastUpdateIsoDate)
  if (stamp === undefined || stamp > now + 2 * MIN || now - stamp > 30 * MIN)
    throw Error('Old report')
  const rows = items(o.days_schedule)
  const codes = rows.map(codeOf)
  const currentCode = text(o.curStn).toUpperCase()
  const observed = sinceStart(day, Math.min(stamp, now))
  let cur = rows.findIndex((r) => r.curStn === true)
  if (cur < 0 && currentCode) {
    cur = codes.indexOf(currentCode)
    // A reversing service may call at the same station twice. Without
    // a row marker only an explicit event can identify the later visit.
    if (cur !== codes.lastIndexOf(currentCode)) {
      cur = rows.findLastIndex((row, i) => {
        if (codes[i] !== currentCode || o.eta === true) return false
        const event = readCall(row, day, observed, true, true)
        return (row.departed === true && event.departed) || (row.arrived === true && event.arrived)
      })
    }
  }
  const cancelled = o.cancelled === true || o.is_cancelled === true || o.status === 'CANCELLED'
  if (cancelled && (!n || !d)) throw Error('Unidentified cancellation')
  if ((cur < 0 || !rows.length) && !cancelled) throw Error('No report')
  const station = codes[cur] || currentCode
  if (!cancelled && (!station || (currentCode && currentCode !== station)))
    throw Error('Station mismatch')
  const calls: Call[] = []
  const positions: number[] = []
  // A feed-level ETA describes the current point. Earlier stops can still
  // have dated observations, including the previous departure.
  const callAt = (i: number) =>
    readCall(rows[i], day, observed, i < cur || (i === cur && o.eta !== true), i === cur)
  let last = -1
  for (const [code] of t.stops) {
    const ix = codes.indexOf(code, last + 1)
    if (ix >= 0) last = ix
    positions.push(ix)
    calls.push(ix >= 0 ? callAt(ix) : {})
  }
  if (!cancelled && positions.filter((i) => i >= 0).length < 2)
    throw new RouteMismatch('Route mismatch')
  const currentIndex = cur >= 0 ? positions.indexOf(cur) : -1
  const lastStop = positions.findLastIndex((v) => v >= 0 && v <= cur)
  const curr = rows[cur] || {}
  const latest = calls[currentIndex] ?? (cur >= 0 ? callAt(cur) : {})
  if (!cancelled && (latest.skipped || calls[0].skipped || calls.at(-1)?.skipped))
    throw new RouteMismatch('Route changed')
  const { times, firstForecast } = fitHistory(t.times, calls)
  const eta = !latest.departed && !latest.arrived
  const delayEvent = latest.departed ? 'departure' : latest.arrived ? 'arrival' : undefined
  const time = latest.departed ? latest.departure : latest.arrived ? latest.arrival : undefined
  const booked = latest.departed
    ? latest.scheduledDeparture
    : latest.arrived
      ? latest.scheduledArrival
      : undefined
  const difference =
    time !== undefined && booked !== undefined ? Math.trunc(time - booked) : undefined
  const value = latest.departed
    ? numeric(curr.delay_in_departure)
    : latest.arrived
      ? numeric(curr.delay_in_arrival)
      : undefined
  const delay =
    difference !== undefined && (value === undefined || Math.abs(value - difference) > 1)
      ? difference
      : value
  const trip = route(t)
  const reportedDistance = numeric(o.distance)
  const totalFromFeed = numeric(rows.at(-1)?.distance)
  const total =
    reportedDistance !== undefined &&
    reportedDistance >= 0 &&
    totalFromFeed &&
    trip.total > 0 &&
    reportedDistance <= totalFromFeed &&
    Math.abs(totalFromFeed - trip.total) / trip.total < 0.12
      ? (reportedDistance * trip.total) / totalFromFeed
      : undefined
  const distanceIndex = total === undefined ? -1 : indexAt(trip.starts, total)
  const between = currentIndex < 0 && lastStop >= 0 && lastStop < trip.legs.length
  const location =
    between && stations[station] && trip.legs[lastStop].match
      ? nearestOn(trip.legs[lastStop], point(station))
      : undefined
  if (
    !cancelled &&
    currentIndex < 0 &&
    (!between || (distanceIndex !== lastStop && (!location || location.distance >= 0.65)))
  )
    throw new RouteMismatch('Station off route')
  const currentAtStation =
    currentIndex >= 0 &&
    currentIndex < trip.legs.length &&
    (total === undefined ||
      Math.abs(total - trip.starts[currentIndex]) <
        Math.min(0.8, trip.legs[currentIndex].total * 0.23))
  const unresolvedStop =
    currentAtStation && latest.arrived && !latest.departed && !cancelled ? currentIndex : undefined
  // Grow only the forecast part of a run. A late position invalidates past
  // ETAs. Use the typical running time rather than racing to the old ETA.
  function travel(i: number, fraction = 1) {
    const length = trip.legs[i].total * fraction
    const typical = (t.times[2 * i + 2] - t.times[2 * i + 1]) * fraction
    const physical = projectedMinimum(t, i, length, fraction === 1, true)
    return Math.max(physical, typical)
  }
  for (let i = firstForecast; i < calls.length; i++) {
    const c = calls[i],
      s = t.stops[i]
    const future = i > lastStop && cur >= 0
    const scheduled = c.scheduledArrival ?? s[1]
    const adjusted = delay !== undefined ? scheduled + delay : times[2 * i]
    const prev = times[2 * i - 1]
    let a = c.arrived ? c.arrival! : future ? (c.arrival ?? adjusted) : times[i * 2]
    const dwell = Math.max(0.3, Math.min(2, s[2] - s[1]))
    if (i && !c.arrived && future) {
      const typical = travel(i - 1)
      if (
        c.arrival === undefined &&
        calls[i - 1].departed &&
        (i - 1 === currentIndex || delay === undefined)
      )
        a = prev + typical
      const clockMin = projectedMinimum(t, i - 1, trip.legs[i - 1].total)
      const invalid = a <= observed || a - prev < clockMin || a - prev < 0.66 * typical
      a = Math.max(observed, prev + (invalid || unresolvedStop === i - 1 ? typical : clockMin), a)
    }
    let b = c.departed
      ? c.departure!
      : future || c.arrived
        ? (c.departure ?? Math.max(c.scheduledDeparture ?? s[2], a + dwell))
        : times[i * 2 + 1]
    if (!c.departed && (future || c.arrived))
      b = Math.max(b, a + dwell, c.scheduledDeparture ?? s[2])
    if (unresolvedStop === i) b = Math.max(observed + dwell, b)
    times[2 * i] = i === 0 ? b : c.arrived ? a : Math.max(prev + 0.05, a)
    times[2 * i + 1] =
      i === calls.length - 1 || c.skipped ? times[2 * i] : Math.max(times[2 * i], b)
  }
  let anchor: Anchor | undefined
  if (!cancelled && total !== undefined && total > 0 && unresolvedStop === undefined) {
    const i = distanceIndex
    if (
      i === lastStop &&
      trip.legs[i].match &&
      observed > times[2 * i + 1] &&
      observed < times[2 * i + 2] + 45 &&
      total - trip.starts[i] > 0.025
    ) {
      anchor = { minute: observed, index: i, km: total - trip.starts[i] }
    }
  }
  // A dated intermediate station can anchor a train even when the provider
  // has no usable distance field. It must be close to this very rail segment.
  if (
    !anchor &&
    location &&
    location.distance < 0.65 &&
    time !== undefined &&
    time > times[2 * lastStop + 1] &&
    time < times[2 * lastStop + 2]
  ) {
    anchor = { minute: time, index: lastStop, km: location.at }
  }
  if (anchor) {
    const { minute, index: i, km } = anchor
    const before = minute - times[2 * i + 1]
    if (before < minimumMinutes(t, km, true, false) || km >= trip.legs[i].total) anchor = undefined
    else {
      const remaining = trip.legs[i].total - km
      const planned = times[2 * i + 2] - minute
      const typical = travel(i, remaining / trip.legs[i].total)
      const invalid =
        planned < projectedMinimum(t, i, remaining, false, true) || planned < typical * 0.68
      const soonest = minute + (invalid ? typical : planned)
      const adjust = Math.max(0, soonest - times[2 * i + 2])
      for (let j = 2 * i + 2; j < times.length; j++) times[j] += adjust
    }
  }
  const passed = rows.slice(0, cur + 1).flatMap((r, i) => {
    if (r.stops !== false || !codes[i]) return []
    const call = callAt(i)
    const minute = call.departed ? call.departure : call.arrived ? call.arrival : undefined
    return minute !== undefined ? [{ code: codes[i], minute }] : []
  })
  return {
    stamp,
    station,
    delay,
    delayEvent,
    unresolvedStop,
    checked: now,
    day,
    number: t.num,
    times,
    calls,
    eta,
    cancelled,
    anchor,
    passed,
    coaches: coachesOf(o),
  }
}

function readClock(v: unknown) {
  const match = /^(\d{1,2}):(\d{2})(?::\d\d)?$/.exec(text(v))
  return match && +match[1] < 48 && +match[2] < 60 ? +match[1] * 60 + +match[2] : undefined
}
export function parseSchedule(raw: unknown, num: string, forDay: number): Train {
  const envelope = record(raw)
  const res = envelope.data ?? raw
  const o = record(res)
  if (o.train_number && text(o.train_number) !== num) throw Error('Different service')
  const rows = items(
    Array.isArray(res)
      ? res
      : (o.schedule ?? o.days_schedule ?? o.stations ?? o.route ?? o.train_schedule),
  )
  const stops: Stop[] = []
  for (const r of rows) {
    if (r.stops === false || r.is_stop === false || r.halt === false) continue
    const c = codeOf(r)
    if (!stations[c]) continue
    const a = readClock(
      r.arr_time ?? r.sch_arrival_time ?? r.arrival_time ?? r.arrival ?? r.arr ?? r.sta,
    )
    const b = readClock(
      r.dep_time ?? r.sch_departure_time ?? r.departure_time ?? r.departure ?? r.dep ?? r.std,
    )
    if (a === undefined && b === undefined) continue
    const offset = 1440 * Math.max(0, (numeric(r.day) ?? 1) - 1)
    let arr = (a ?? b!) + offset,
      dep = (b ?? a!) + offset
    const prev = stops.at(-1)
    if (prev && prev[0] === c) continue
    if (prev) {
      while (arr < prev[2]) arr += 1440
    }
    while (dep < arr) dep += 1440
    if (arr > 6 * 1440 || dep - arr > 480) throw Error('Invalid schedule')
    stops.push([c, arr, dep])
  }
  if (
    stops.length < 2 ||
    stops[0][0] !== codeOf(rows[0]) ||
    stops.at(-1)![0] !== codeOf(rows.at(-1)!)
  )
    throw Error('No complete route')
  const base = numbered.get(num)
  const cat = base?.cat || text(o.train_type) || 'MEX'
  const rawName = text(o.train_name ?? o.name) || base?.raw || 'Train ' + num
  const mask = o.running_days === '1111111' ? 127 : (base?.days ?? 1 << ((forDay + 4) % 7))
  const train = makeTrain([num, rawName, cat, mask, stops, []])
  let prior = 0
  for (let i = 0; i < stops.length; i++) {
    const [code, a, d] = stops[i]
    const min = i ? minimumMinutes(train, leg(stops[i - 1][0], code).total, true, true, 95) : 0
    const at = Math.max(a, prior + min)
    prior = Math.max(d, at)
    train.times[2 * i] = at
    train.times[2 * i + 1] = prior
  }
  return { ...train, external: true }
}
export async function fetchSchedule(n: string, day: number) {
  if (!/^\d{5}$/.test(n)) throw Error('Invalid train number')
  return parseSchedule(await request('train/schedule', { train: n }), n, day)
}
export function parseFormation(raw: unknown, t: Train) {
  const o = record(record(raw).data ?? raw)
  const match = items(o.trains).find(
    (r) =>
      text(r.number ?? r.train_number) === t.num &&
      (!r.from_code || r.from_code === t.stops[0][0]) &&
      (!r.to_code || r.to_code === t.stops.at(-1)![0]),
  )
  const coaches = match && coachesOf(match)
  if (!coaches) throw Error('No formation')
  return coaches
}
export async function checkFormation(t: Train, day: number) {
  const body = { from: t.stops[0][0], to: t.stops.at(-1)![0], date: dayString(day) }
  return parseFormation(await request('search/route', body), t)
}
