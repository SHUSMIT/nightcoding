import { enabled } from './motion.ts'
import { stationTrains, type Train } from './catalog.ts'
import { DAY, MIN, start, today } from './time.ts'
import type { BoardReport } from './reports.ts'

// Mirrors scripts/station_delays.py. Cancelled calls have no arrival time.
// Keep raw coverage separate from arrivals with a like-for-like reference.
export type LateService = [number: string, scheduled: number, delay: number]
export type DelayRow = [
  scheduled: number,
  cancelled: number,
  reported: number,
  late: number,
  comparable: number,
  comparableLate: number,
  expectedLate: number,
  examples?: LateService[],
]
export type DelayArchive = {
  timetable: string
  sourceDate: string
  fromDate: string
  throughDate: string
  dates: string[]
  stations: Record<string, DelayRow[]>
  profiles: Record<string, ([count: number, late: number] | null)[]>
}

// A partially updated asset must never take the timetable or the map down.
// Check the shape once at load time. Detailed consistency checks run on build.
export function validArchive(a: DelayArchive, timetable: string) {
  if (
    a?.timetable !== timetable ||
    !Array.isArray(a.dates) ||
    a.dates.length !== 7 ||
    !a.stations ||
    !a.profiles
  )
    return false
  const prior = Date.parse(a.throughDate)
  if (
    !a.dates.every(
      (date, i) => typeof date === 'string' && Date.parse(date) === prior + (i + 1) * DAY,
    ) ||
    !(Date.parse(a.fromDate) <= prior - 20 * DAY && Date.parse(a.sourceDate) >= prior + 9 * DAY)
  )
    return false
  const weeks = Object.values(a.stations)
  return (
    weeks.length > 0 &&
    weeks.every(
      (week) =>
        Array.isArray(week) &&
        week.length === 7 &&
        week.every(
          (row) =>
            Array.isArray(row) &&
            row.length >= 7 &&
            (row[7] === undefined ||
              (Array.isArray(row[7]) &&
                row[7].every((example) => Array.isArray(example) && example.length === 3))),
        ),
    )
  )
}
export const delayLabels = {
  high: 'More delays than usual',
  usual: 'Close to usual',
  low: 'Fewer delays than usual',
  sparse: 'Too few reports',
}
export type DelayLevel = keyof typeof delayLabels
export type DelayPin = {
  code: string
  level: Exclude<DelayLevel, 'sparse'>
  rate: number
  diff: number
}

export function compareDelays(row: DelayRow) {
  const [scheduled, cancelled, reported, late, comparable, matchedLate, expectedLate, examples] =
    row
  const enough = comparable >= 10 && comparable * 10 >= (scheduled - cancelled) * 7
  const share = enough ? matchedLate / comparable : reported ? late / reported : undefined
  const usual = enough ? expectedLate / comparable : undefined
  // Compare the two displayed whole percentages so the label agrees with them.
  const change =
    usual !== undefined && share !== undefined
      ? Math.round(share * 100) - Math.round(usual * 100)
      : undefined
  const level: DelayLevel =
    change === undefined ? 'sparse' : change >= 15 ? 'high' : change <= -15 ? 'low' : 'usual'
  return {
    level,
    scheduled,
    cancelled,
    reported,
    comparable,
    examples,
    total: enough ? comparable : reported,
    late: enough ? matchedLate : late,
    rate: share === undefined ? undefined : Math.round(share * 100),
    usual: usual === undefined ? undefined : Math.round(usual * 100),
    diff: change,
  }
}

export function delayPins(
  archive: DelayArchive,
  index: number,
  order: readonly { code: string }[],
) {
  const pins: DelayPin[] = []
  for (const { code } of order) {
    const row = archive.stations[code]?.[index]
    if (!row) continue
    const { level, rate, diff } = compareDelays(row)
    if (level !== 'sparse' && rate !== undefined && diff !== undefined)
      pins.push({ code, level, rate, diff })
  }
  return pins
}

// Use only already-checked reports. The station board also contains future
// ETAs, platform hints and rows for other days. None are confirmed arrivals.
export function recentDelays(
  code: string,
  now: number,
  reports: BoardReport[],
  profiles: DelayArchive['profiles'],
  services: Train[] = stationTrains.get(code) || [],
): DelayRow {
  const row: DelayRow = [0, 0, 0, 0, 0, 0, 0]
  const examples: LateService[] = []
  for (const train of services) {
    if (train.regional || train.group === 5 || train.group === 7 || train.motionClass === 'EMU')
      continue
    for (let i = 1; i < train.stops.length; i++) {
      const [station, due] = train.stops[i]
      if (station !== code) continue
      const origin = today(now - due * MIN)
      const at = start(origin) + due * MIN
      if (!enabled(train, origin) || now - at >= 120 * MIN || at > now) continue
      row[0]++
      const match = reports.find(
        (r) =>
          r.num === train.num &&
          r.day === origin &&
          r.arr !== undefined &&
          Math.abs(r.arr - at) < 2 * MIN &&
          r.checked !== undefined &&
          r.checked >= now - 15 * MIN &&
          r.checked <= now + 2 * MIN,
      )
      if (!match) continue
      if (match.cancelled) {
        row[1]++
        continue
      }
      if (
        !match.arrived ||
        match.eta === undefined ||
        match.eta > now ||
        match.eta > match.checked! ||
        match.eta < at - 180 * MIN
      )
        continue
      const delay = Math.round((match.eta - match.arr!) / MIN)
      row[2]++
      if (delay > 15) row[3]++
      const profile = profiles[train.num]?.[i]
      if (!profile || profile[0] < 3) continue
      row[4]++
      row[6] += profile[1] / profile[0]
      if (delay > 15) {
        row[5]++
        examples.push([train.num, due, delay])
      }
    }
  }
  row[7] = examples.sort((a, b) => b[2] - a[2]).slice(0, 3)
  return row
}
