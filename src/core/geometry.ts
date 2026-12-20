import { point, stations, type Point, type Train } from './catalog.ts'

export type Rails = {
  routes: Record<string, number[]>
  lines: string[]
  flags: number[]
  boxes: Record<string, [number, number, number, number]>
}
export type Leg = { xy: Point[]; ds: number[]; total: number; match: boolean; mask: number[] }
export type Route = { legs: Leg[]; starts: number[]; total: number; matched: number; train: Train }
const cos = (v: number) => Math.cos((v * Math.PI) / 180)
export const km = (a: Point, b: Point) =>
  111.195 * Math.hypot((b[0] - a[0]) * cos((a[1] + b[1]) / 2), b[1] - a[1])
export const bearing = (p: Point, q: Point) =>
  (Math.atan2((q[0] - p[0]) * cos(p[1]), q[1] - p[1]) * 180) / Math.PI
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
]
export const pair = (a: string, b: string) => (a < b ? a + '-' + b : b + '-' + a)
export function heading(degrees: number) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][((Math.round(degrees / 45) % 8) + 8) % 8]
}
let rails: Rails | undefined
const decoded = new Map<number, Point[]>()
const cache = new Map<string, Leg>()
let profiles = new WeakMap<Train, Route>()
export const trackReady = () => !!rails
export const boxes = () => rails?.boxes
export function installRails(data: Rails | undefined) {
  rails = data
  cache.clear()
  decoded.clear()
  profiles = new WeakMap()
}
function decode(id: number) {
  if (decoded.has(id)) return decoded.get(id)!
  const str = rails!.lines[id - 1]
  let i = 0,
    x = 0,
    y = 0
  const path: Point[] = []
  function next() {
    let bits = 0,
      b,
      shift = 0
    do {
      b = str.charCodeAt(i++) - 63
      bits |= (b & 31) << shift
      shift += 5
    } while (b >= 32)
    return bits & 1 ? -(bits + 1) / 2 : bits / 2
  }
  while (i < str.length) path.push([(x += next()) / 1e5, (y += next()) / 1e5])
  decoded.set(id, path)
  return path
}
export function leg(a: string, b: string): Leg {
  const key = a + '-' + b
  const stored = cache.get(key)
  if (stored) return stored
  const seq = rails?.routes[pair(a, b)]
  const xy: Point[] = [],
    mask: number[] = [],
    ds: number[] = []
  function append(p: Point, flags: number) {
    const delta = xy.length ? km(p, xy.at(-1)!) : 0
    if (xy.length && delta < 0.0001) return
    if (xy.length) mask.push(flags)
    xy.push(p)
    ds.push((ds.at(-1) || 0) + delta)
  }
  if (seq) {
    const forward = a < b
    for (let i = 0; i < seq.length; i++) {
      const e = forward ? seq[i] : -seq[seq.length - 1 - i]
      const part = decode(Math.abs(e)),
        flags = rails!.flags[Math.abs(e) - 1] || 0
      for (let j = 0; j < part.length; j++) append(part[e > 0 ? j : part.length - 1 - j], flags)
    }
  }
  if (xy.length < 2) {
    xy.length = ds.length = 0
    append(point(a), 0)
    const q = point(b)
    xy.push(q)
    ds.push(km(xy[0], q))
    mask.push(0)
  }
  const result = {
    xy,
    ds,
    total: ds.at(-1)!,
    match: !!seq && !mask.some((flags) => !!(flags & 32)),
    mask,
  }
  cache.set(key, result)
  return result
}
export function indexAt(distances: number[], v: number) {
  let a = 0,
    b = distances.length - 1
  while (b - a > 1) {
    const m = (a + b) >> 1
    if (distances[m] <= v) a = m
    else b = m
  }
  return a
}
export function along(l: Leg, d: number) {
  const i = indexAt(l.ds, d)
  return mix(l.xy[i], l.xy[i + 1], clamp((d - l.ds[i]) / (l.ds[i + 1] - l.ds[i] || 1)))
}
export function route(train: Train): Route {
  const stored = profiles.get(train)
  if (stored) return stored
  const starts = [0],
    legs: Leg[] = []
  let total = 0,
    matched = 0
  for (let i = 1; i < train.stops.length; i++) {
    const part = leg(train.stops[i - 1][0], train.stops[i][0])
    legs.push(part)
    total += part.total
    starts.push(total)
    if (part.match) matched += part.total
  }
  const value = { train, legs, starts, total, matched }
  profiles.set(train, value)
  return value
}
export function positionAt(trip: Route, km: number): Point {
  const k = indexAt(trip.starts, km)
  return along(trip.legs[k], km - trip.starts[k])
}
export function trackFlags(trip: Route, km: number) {
  const k = indexAt(trip.starts, km)
  return trip.legs[k].mask[indexAt(trip.legs[k].ds, km - trip.starts[k])]
}
export function trackLines() {
  const list: Point[][] = []
  if (!rails) return list
  for (let i = 1; i <= rails.lines.length; i++) {
    const line = decode(i)
    if (line.length >= 2) list.push(line)
  }
  return list
}
export function nearestOn(l: Leg, p: Point) {
  const x = cos(p[1])
  let best = Infinity,
    at = 0
  for (let i = 1; i < l.xy.length; i++) {
    const a = l.xy[i - 1],
      b = l.xy[i]
    const dx = (b[0] - a[0]) * x,
      dy = b[1] - a[1],
      px = (p[0] - a[0]) * x,
      py = p[1] - a[1]
    const t = clamp((dx * px + dy * py) / (dx * dx + dy * dy || 1))
    const d = (dx * t - px) ** 2 + (dy * t - py) ** 2
    if (d < best) {
      best = d
      at = l.ds[i - 1] + (l.ds[i] - l.ds[i - 1]) * t
    }
  }
  return { distance: Math.sqrt(best) * 111.195, at }
}
export function routeFacts(t: Train) {
  let bridges = 0,
    tunnels = 0,
    narrow = 0,
    electric = 0,
    last = 0,
    longest = 0,
    gap = 0
  const trip = route(t)
  for (const l of trip.legs) {
    for (let j = 0; j < l.mask.length; j++) {
      const v = l.mask[j],
        length = l.ds[j + 1] - l.ds[j]
      if (v & 1 && !(last & 1)) bridges++
      if (v & 2 && !(last & 2)) tunnels++
      if (v & 4) electric += length
      if (v & 8) narrow += length
      if (v & 2) {
        gap += length
        longest = Math.max(gap, longest)
      } else gap = 0
      last = v
    }
  }
  const states = [...new Set(t.stops.map(([c]) => stations[c]?.[5]).filter(Boolean))]
  return { bridges, tunnels, narrow, electric, states, longest }
}
