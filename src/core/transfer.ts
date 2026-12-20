import type { Network, Service, Regional, Stop } from './catalog.ts'

// Column layout for delivery. Running minutes are small deltas. Separating
// the repetitive stop patterns from the per-day forecasts improves gzip.
type Header = [string, string, string, number, Regional?]
export type Packed = {
  stations: Network['stations']
  asof: string
  since: string
  headers: Header[]
  paths: number[][]
  deltas: number[][]
  shifts: number[][]
}
export function compact(source: Network): Packed {
  const index = new Map(Object.keys(source.stations).map((v, i) => [v, i]))
  const res: Packed = {
    stations: source.stations,
    asof: source.asof,
    since: source.since,
    headers: [],
    paths: [],
    deltas: [],
    shifts: [],
  }
  for (const [n, label, cat, days, stops, shifts, regional] of source.trains) {
    res.headers.push(regional ? [n, label, cat, days, regional] : [n, label, cat, days])
    res.paths.push(stops.map(([c]) => index.get(c)!))
    res.deltas.push(stops.flatMap(([, a, b], i) => [a - (i ? stops[i - 1][2] : 0), b - a]))
    res.shifts.push(shifts)
  }
  return res
}
export function expand(data: Packed): Network {
  const list = Object.keys(data.stations)
  const trains = data.headers.map(([n, title, cat, days, suffix], i): Service => {
    const deltas = data.deltas[i]
    let dt = 0
    const stops = data.paths[i].map((code, k): Stop => {
      const at = dt + deltas[2 * k]
      dt = at + deltas[2 * k + 1]
      return [list[code], at, dt]
    })
    const result: Service = [n, title, cat, days, stops, data.shifts[i]]
    if (suffix) result.push(suffix)
    return result
  })
  return { trains, stations: data.stations, since: data.since, asof: data.asof }
}

export type LoadPhase = 'preview' | 'timetable' | 'ready' | 'no-rails' | 'offline'
