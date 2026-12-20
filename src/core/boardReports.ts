import { numbered } from './catalog.ts'
import { DAY, MIN, start } from './time.ts'
import {
  record,
  items,
  text,
  numeric,
  codeOf,
  coachesOf,
  validPlatform,
  timestamp,
} from './reportFields.ts'

export type BoardReport = {
  num: string
  platform?: string
  listed?: string
  coaches?: string[]
  day?: number
  trainName: string
  from: string
  to: string
  arr?: number
  dep?: number
  eta?: number
  etd?: number
  arrived: boolean
  departed: boolean
  cancelled: boolean
  checked?: number
  reportedPlatform?: boolean
}
export const freshBoard = (stamp: number | undefined, now: number) =>
  stamp !== undefined && stamp >= now - 45 * MIN && stamp <= now + 2 * MIN
function stationDelay(raw: unknown) {
  const value = text(raw)
  const pair = /^(-?)(\d{1,2}):([0-5]\d)$/.exec(value)
  if (pair) return (pair[1] ? -1 : 1) * (+pair[2] * 60 + +pair[3])
  if (/^(right time|on time)$/i.test(value)) return 0
  const v = numeric(raw)
  if (v !== undefined && Math.abs(v) < 2880) return v
}
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
function serviceDay(value: unknown) {
  const m = /^(\d{1,2}) ([a-z]{3}) (\d{4})$/i.exec(text(value))
  if (!m || !months.includes(m[2].toLowerCase())) return
  const stamp = Date.UTC(+m[3], months.indexOf(m[2].toLowerCase()), +m[1])
  if (new Date(stamp).getUTCDate() === +m[1]) return stamp / DAY
}
function boardClock(value: unknown, scheduled: number | undefined) {
  if (scheduled === undefined) return
  const m = /^([01]?\d|2[0-3]):([0-5]\d),\s*(\d{1,2}) ([a-z]{3})$/i.exec(text(value))
  if (m) {
    const year = new Date(scheduled).getUTCFullYear()
    for (const candidate of [year, year + 1, year - 1]) {
      const d = serviceDay(m[3] + ' ' + m[4] + ' ' + candidate)
      if (d === undefined) continue
      const at = start(d) + (+m[1] * 60 + +m[2]) * MIN
      if (at >= scheduled - 3 * 60 * MIN && at <= scheduled + 2 * DAY) return at
    }
  }
}
function forecast(scheduled: number | undefined, delay: unknown) {
  if (scheduled === undefined) return
  const diff = stationDelay(delay)
  if (diff !== undefined && diff >= -180 && diff <= 2880) return scheduled + diff * MIN
}
export function readBoard(raw: unknown, code: string, now = Date.now()): BoardReport[] {
  const json = record(raw)
  const data = json.data ?? raw
  const o = record(data)
  const station = codeOf(record(o.station))
  if (station && station !== code) throw Error('Wrong station')
  const rows = items(
    Array.isArray(data) ? data : (o.trains ?? o.trains_list ?? o.departures ?? o.results),
  )
  const result = new Map<string, BoardReport>()
  for (const r of rows) {
    const num = text(r.number ?? r.train_number ?? r.train_no ?? r.trainNumber)
    if (!/^\d{5}[A-Z]?$/.test(num)) continue
    const t = numbered.get(num)
    if (t && !t.stops.some((s) => s[0] === code)) continue
    const matches = [r, record(r.from_stop), record(r.to_stop)].filter((c) => codeOf(c) === code)
    if (!matches.length && (station !== code || r.from_stop || r.to_stop || codeOf(r))) continue
    const stop = matches[0] || r
    const live = record(r.live_data)
    if (live.train_no && text(live.train_no) !== num) continue
    const stamp = timestamp(live.last_update_isodate)
    const day = serviceDay(live.startDate)
    const listed = validPlatform(stop.platform ?? stop.platform_number)
    const coaches = coachesOf(r)
    const from = text(r.from_code ?? live.source_station),
      to = text(r.to_code ?? live.destination_station)
    // A board can include nearby stations and several runs of the same train.
    // Verify arrival and departure separately, including the origin date.
    const scheduled = (value: unknown, field: 1 | 2) => {
      if (day === undefined || !freshBoard(stamp, now)) return
      const at = timestamp(value)
      if (at === undefined) return
      const minutes = (at - start(day)) / MIN
      if (minutes < 0 || minutes >= 7 * 1440) return
      if (t) {
        const visit = t.stops.findIndex((s) => s[0] === code && Math.abs(s[field] - minutes) < 2)
        return visit >= 0 ? { at, visit } : undefined
      }
      const clock = numeric(field === 1 ? stop.arr_time : stop.dep_time)
      if (clock === undefined || clock < 0) return
      if (Math.abs((clock < 1440 ? minutes % 1440 : minutes) - clock) < 2) return { at, visit: 0 }
    }
    // A return leg can visit the same station again on this origin day.
    const inbound = scheduled(live.scheduled_arrival, 1)
    const outbound = scheduled(live.scheduled_departure, 2)
    if (inbound && outbound && inbound.visit !== outbound.visit) continue
    const visit = inbound?.visit ?? outbound?.visit
    const arr = inbound?.at,
      dep = outbound?.at
    const dated = arr !== undefined || dep !== undefined
    if (!t && (!dated || !matches.length || !from || !to)) continue
    if (!dated && !listed && !coaches) continue
    const platform = dated ? validPlatform(live.platform) : undefined
    const arrival = boardClock(live.actArr, arr)
    const departure = boardClock(live.actDep, dep)
    const eta = arrival ?? forecast(arr, live.delay_in_arrival)
    const expected = departure ?? forecast(dep, live.delay_in_departure)
    const etd = expected !== undefined && eta !== undefined && expected < eta ? undefined : expected
    const confirmed = (time: number | undefined) =>
      time !== undefined &&
      stamp !== undefined &&
      time <= Math.min(stamp, now) &&
      live.cancelled !== true &&
      live.eta !== true &&
      text(live.source).toLowerCase() !== 'eta'
    const key = num + '@' + (day ?? '') + '/' + (visit ?? '')
    const entry: BoardReport = {
      num,
      platform: platform ?? listed,
      reportedPlatform: !!platform,
      listed,
      coaches,
      from,
      to,
      day,
      trainName: text(r.name ?? live.train_name) || num,
      arr,
      dep,
      eta,
      etd,
      arrived: live.arrived === true && confirmed(arrival),
      departed: live.departed === true && etd !== undefined && confirmed(departure),
      cancelled: dated && live.cancelled === true,
      checked: dated ? stamp : undefined,
    }
    const previous = result.get(key)
    if (!previous || (entry.checked ?? 0) > (previous.checked ?? 0)) result.set(key, entry)
  }
  if (!result.size) throw Error('No station report')
  return [...result.values()]
}
