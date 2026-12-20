import { stations, type Train } from './catalog.ts'
import { leg, pair, route, type Leg } from './geometry.ts'
import { dayString, today } from './time.ts'

// Keep the actual stretch the person chose. A later timetable may change the
// train's stops or retire its number. Never store a location fix or a ticket.
export type RailTrip = { date: string; num: string; stops: string[]; km: number }
export type TravelMap = { legs: Leg[]; ends: string[]; incomplete: boolean }
export const boardingDay = (now = Date.now()) => dayString(today(now))
export const tripKey = (trip: RailTrip) =>
  [trip.date, trip.num, trip.stops[0], trip.stops.at(-1)].join('/')

export function validDate(date: string, latest: string) {
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date < '1853-01-01' ||
    date > latest
  )
    return false
  const ms = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(ms) && dayString(today(ms)) === date
}

export function railTrip(t: Train, from: number, to: number, date: string): RailTrip {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to <= from ||
    to >= t.stops.length
  )
    throw Error('Choose two stops in travel order')
  const { starts } = route(t)
  return {
    num: t.num,
    date,
    stops: t.stops.slice(from, to + 1).map(([code]) => code),
    km: starts[to] - starts[from],
  }
}

// Find the exact sequence, including routes which visit a station twice.
export function tripStart(t: Train, trip: RailTrip) {
  return t.stops.findIndex((_, i) =>
    trip.stops.every((code, offset) => t.stops[i + offset]?.[0] === code),
  )
}

const identifier = (value: unknown) => typeof value === 'string' && /^[A-Z0-9-]{1,12}$/.test(value)

export function readTrips(raw: string | null): RailTrip[] {
  if (raw === null) return []
  const rows: unknown = JSON.parse(raw)
  if (!Array.isArray(rows)) throw Error('Invalid passport')
  const keys = new Set<string>()
  return rows.map((row) => {
    if (
      !row ||
      !identifier(row.num) ||
      !validDate(row.date, '9999-12-31') ||
      !Number.isFinite(row.km) ||
      row.km <= 0 ||
      !Array.isArray(row.stops) ||
      row.stops.length < 2 ||
      !row.stops.every(identifier) ||
      keys.has(tripKey(row))
    )
      throw Error('Invalid journey')
    keys.add(tripKey(row))
    return { date: row.date, num: row.num, stops: row.stops, km: row.km }
  })
}

export function changeTrip(trips: RailTrip[], before?: RailTrip, after?: RailTrip) {
  const next = before ? trips.filter((t) => tripKey(t) !== tripKey(before)) : trips
  if (before && trips.length === next.length)
    throw Error('This journey changed in another tab. Reopen it to edit.')
  if (!after) return next
  if (next.some((t) => tripKey(t) === tripKey(after)))
    throw Error('You already logged this ride on that date.')
  return [after, ...next].sort((a, b) => b.date.localeCompare(a.date))
}

export function summary(trips: RailTrip[], year: string) {
  const rides = year ? trips.filter((t) => t.date.slice(0, 4) === year) : trips
  const visited = new Set<string>()
  let km = 0,
    longest: RailTrip | undefined
  for (const trip of rides) {
    km += trip.km
    if (!longest || trip.km > longest.km) longest = trip
    visited.add(trip.stops[0])
    visited.add(trip.stops.at(-1)!)
  }
  return { rides, km, longest, stations: visited.size }
}

// Limit what the image renderer ever receives. Disclosure belongs to one
// specific journey, even when the log changes in another tab.
export function ticketFigures(trips: RailTrip[], year: string, disclose = '') {
  const { km, rides, stations, longest } = summary(trips, year)
  if (!longest || !year) return
  return {
    year,
    km,
    journeys: rides.length,
    stations,
    longest: longest.km,
    route:
      disclose === tripKey(longest) ? longest.stops[0] + ' → ' + longest.stops.at(-1) : undefined,
  }
}

// Repeated rides add kilometres but a shared leg only needs one line.
export function travelMap(trips: RailTrip[]): TravelMap {
  const ends = new Set<string>()
  const paths = new Map<string, Leg>()
  let incomplete = false
  for (const { stops } of trips) {
    for (const code of [stops[0], stops.at(-1)!]) if (stations[code]) ends.add(code)
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i]
      if (!stations[a] || !stations[b]) {
        incomplete = true
        continue
      }
      const key = pair(a, b)
      if (!paths.has(key)) paths.set(key, leg(a, b))
    }
  }
  return { ends: [...ends], legs: [...paths.values()], incomplete }
}
