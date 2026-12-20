import { stationList, stations, type Point } from './catalog.ts'
import { clamp, positionAt, trackFlags, type Leg, type Route } from './geometry.ts'
import { landmarks, type Landmark } from './places.ts'
import waters from './waters.json' with { type: 'json' }

type Candidate =
  | { kind: 'station'; point: Point; code: string }
  | { kind: 'landmark'; point: Point; item: Landmark }
  | { kind: 'water'; point: Point; name: string }

type Near = { at: number; distance: number; flags: number }
export type Passage = { at: number; code: string; passing: boolean }
export type Viewpoint = Near & { item: Landmark; right: boolean }

const grid = new Map<number, Candidate[]>()
let network: typeof stationList | undefined
const key = (x: number, y: number) => x * 4096 + y
const cell = (v: number) => Math.floor(v * 10)

function index() {
  if (stationList === network) return
  network = stationList
  grid.clear()
  function add(value: Candidate) {
    const [x, y] = value.point
    const k = key(cell(x), cell(y))
    const entries = grid.get(k)
    if (entries) entries.push(value)
    else grid.set(k, [value])
  }
  for (const { code } of stationList) {
    const [x, y] = stations[code]
    add({ kind: 'station', point: [x, y], code })
  }
  for (const item of landmarks) add({ kind: 'landmark', point: item.point, item })
  for (const [name, points] of Object.entries(waters))
    for (const [x, y] of points) add({ kind: 'water', point: [x, y], name })
}

// Project onto each matched segment, including long straight sections with
// no vertices near the attraction. Never infer a pass from a station chord.
function nearest(line: Leg, offset: number) {
  const results = new Map<Candidate, Near>()
  for (let j = 0; j < line.xy.length - 1; j++) {
    const a = line.xy[j],
      b = line.xy[j + 1]
    const west = Math.min(a[0], b[0]),
      east = Math.max(a[0], b[0])
    const south = Math.min(a[1], b[1]),
      north = Math.max(a[1], b[1])
    const across = Math.cos(((a[1] + b[1]) * Math.PI) / 360) * 111.195
    const dx = (b[0] - a[0]) * across,
      dy = (b[1] - a[1]) * 111.195
    const length2 = dx * dx + dy * dy
    if (!length2) continue
    for (let i = cell(west - 0.023); i <= cell(east + 0.023); i++) {
      for (let h = cell(south - 0.019); h <= cell(north + 0.019); h++) {
        const candidates = grid.get(key(i, h))
        if (!candidates) continue
        for (const entry of candidates) {
          const limit =
            entry.kind === 'landmark' ? entry.item.range : entry.kind === 'station' ? 84 : 42
          const [x, y] = entry.point
          if (
            x < west - limit / 88500 ||
            x > east + limit / 88500 ||
            y < south - limit / 111000 ||
            y > north + limit / 111000
          )
            continue
          const u = (x - a[0]) * across,
            v = (y - a[1]) * 111.195
          const t = clamp((dx * u + dy * v) / length2)
          const distance = 1000 * Math.hypot(dx * t - u, dy * t - v)
          if (distance >= limit || (results.get(entry)?.distance ?? Infinity) <= distance) continue
          const at = offset + line.ds[j] + (line.ds[j + 1] - line.ds[j]) * t
          results.set(entry, { at, distance, flags: line.mask[j] })
        }
      }
    }
  }
  return results
}

// East/north dot product with the right normal. Use the same running
// direction as the passenger coach, including after a reversal.
export function rightOfTrack(trip: Route, at: number, point: Point) {
  const a = positionAt(trip, clamp(at - 0.008, 0, trip.total))
  const b = positionAt(trip, clamp(at + 0.008, 0, trip.total))
  return (point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0]) > 0
}

function catalogue(trip: Route) {
  index()
  const stops: Passage[] = trip.train.stops.map(([code], i) => ({
    at: trip.starts[i],
    code,
    passing: false,
  }))
  const places = new Map<Landmark, Near>()
  const waters: { at: number; name: string }[] = []
  const candidates: (Passage & { distance: number })[] = []
  trip.legs.forEach((line, i) => {
    if (!line.match) return
    for (const [entry, near] of nearest(line, trip.starts[i])) {
      const { at, flags, distance } = near
      if (entry.kind === 'landmark') {
        // A stop can split a sighting. Choose the actual closest point
        // before testing for a tunnel on either side of that boundary.
        if ((places.get(entry.item)?.distance ?? Infinity) > distance) places.set(entry.item, near)
      } else if (entry.kind === 'water') {
        if (flags & 1) waters.push({ at, name: entry.name })
      } else if (!(flags & 3) && at - trip.starts[i] > 0.38 && trip.starts[i + 1] - at > 0.38) {
        if (entry.code === stops[i].code || entry.code === stops[i + 1].code) continue
        candidates.push({ at, code: entry.code, passing: true, distance })
      }
    }
  })
  // Parallel routes can have two timetable codes in the same complex.
  // Keep the closer one and never add a second call at that station.
  const passes: typeof candidates = []
  for (const stop of candidates.sort((a, b) => a.at - b.at)) {
    const previous = passes.at(-1)
    if (previous && stop.at - previous.at < 0.32) {
      if (previous.distance > stop.distance) passes[passes.length - 1] = stop
    } else passes.push(stop)
  }
  const stations: Passage[] = [...stops, ...passes].sort((a, b) => a.at - b.at)
  const views: Viewpoint[] = []
  for (const [item, info] of places) {
    if (info.flags & 2 || trackFlags(trip, info.at) & 2 || info.distance < 8) continue
    views.push({ ...info, item, right: rightOfTrack(trip, info.at, item.point) })
  }
  return { stations, waters, views: views.sort((a, b) => a.at - b.at) }
}

const cache = new WeakMap<Route, ReturnType<typeof catalogue>>()
export function alongside(trip: Route) {
  const found = cache.get(trip)
  if (found) return found
  const value = catalogue(trip)
  cache.set(trip, value)
  return value
}
