import { name, stationList, point, stations, type Point, type Train } from './catalog.ts'
import { km, route, leg, nearestOn, indexAt, trackFlags, type Route } from './geometry.ts'
import { type Run, distanceCovered, passingMinute, nextStopIndex } from './motion.ts'
import { alongside, type Viewpoint } from './alongside.ts'
import { adventures } from './rides.ts'
import { viewingLead } from './places.ts'
import { start, MIN, duration } from './time.ts'

const titles = {
  chenab: 'Chenab Bridge',
  pamban: 'Pamban Bridge',
  mandovi: 'Mandovi backwaters',
  vasai: 'Vasai Creek',
  kaveri: 'Kaveri',
}
export type Sight = {
  at: number
  end: number
  title: string
  kind: 'bridge' | 'tunnel' | 'station' | 'pass' | 'landmark'
  view?: Viewpoint
  water?: string
  code?: string
  scene?: string
  index?: number
}
function crossing(point: Point) {
  return adventures.find(
    (v) =>
      Math.abs(v.point[1] - point[1]) < 0.022 &&
      Math.abs(v.point[0] - point[0]) < 0.022 &&
      km(point, [...v.point]) < Math.max(0.54, Math.abs(v.from) / 1000, Math.abs(v.to) / 1000),
  )
}
const briefNames: Record<string, string> = {
  SSPN: 'Puttaparthi',
  SVDK: 'Katra',
  SMVB: 'SMVT Bengaluru',
  VGLJ: 'Jhansi',
  DDU: 'DDU Junction',
  MAS: 'Chennai Central',
  TVC: 'Thiruvananthapuram',
  CPSN: 'Sambhajinagar',
  SC: 'Secunderabad',
  MCTM: 'Udhampur',
  MBDP: 'Pratapgarh',
  HYB: 'Hyderabad',
  VSG: 'Vasco da Gama',
  LTT: 'Mumbai LTT',
  CSMT: 'Mumbai CSMT',
  DBRG: 'Dibrugarh',
  BNC: 'Bengaluru Cantt',
  NZM: 'Nizamuddin',
  KJM: 'KR Puram',
  KOP: 'Kolhapur',
  CAPE: 'Kanniyakumari',
}
export function shortName(code: string) {
  return briefNames[code] || name(code).replace(/ Junction$| Terminal$| Terminus$/i, '')
}
let index: typeof stationList | undefined
const square = (x: number, y: number) => x * 10000 + y
const nearby = new Map<number, string[]>()
export function nearestName([lon, lat]: Point, radius = 12) {
  if (index !== stationList) {
    index = stationList
    nearby.clear()
    for (const { code } of stationList) {
      const [x, y] = stations[code],
        k = square(Math.floor(x * 5), Math.floor(y * 5))
      if (!nearby.has(k)) nearby.set(k, [])
      nearby.get(k)!.push(code)
    }
  }
  const x = Math.floor(lon * 5),
    y = Math.floor(lat * 5)
  let best = radius,
    code = ''
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      for (const c of nearby.get(square(x + dx, y + dy)) || []) {
        const distance = km([lon, lat], point(c))
        if (distance < best) {
          best = distance
          code = c
        }
      }
    }
  return code
}
function nextLabel(r: Run) {
  const next = nextStopIndex(r),
    mins = r.times[next * 2] - r.mins
  const station = shortName(r.train.stops[next][0])
  return (
    (mins <= 6 ? 'Approaching ' : 'Next · ') + station + (mins > 1.4 ? ' · ' + duration(mins) : '')
  )
}
// Surface brief moments along a photographed route. Details here describe the
// map position. A short culvert is not promoted as a landmark.
export function moment(r: Run) {
  const from = shortName(r.train.stops[r.index][0])
  if (r.phase === 'arrived')
    return (
      (r.fix?.calls.at(-1)?.arrived ? 'Arrived at ' : 'Expected at ') +
      shortName(r.train.stops.at(-1)![0])
    )
  if (r.fix?.unresolvedStop === r.index) return 'Last seen at ' + from
  if (r.halt) return 'Expected at ' + from
  if (!r.match) return nextLabel(r)
  const line = leg(r.train.stops[r.index][0], r.train.stops[r.index + 1][0])
  const i = indexAt(line.ds, r.km)
  const flags = line.mask[i]
  if (flags & 1) {
    const span = crossing(r.position)
    if (span) return 'Crossing ' + titles[span.slug]
  }
  if (flags & 2 && line.ds[i + 1] - line.ds[i] > 0.08)
    return 'In a tunnel · towards ' + shortName(r.train.stops[nextStopIndex(r)][0])
  const mins = r.mins - r.times[r.index * 2 + 1]
  if (mins <= 4) return (r.fix?.calls[r.index]?.skipped ? 'Passing ' : 'Leaving ') + from
  if (r.times[r.index * 2 + 2] - r.mins > 10) {
    const spot = nearestName(r.position)
    if (spot) {
      const nearby = shortName(spot),
        state = stations[spot]?.[5]
      return 'Near ' + nearby + (state && nearby.length + state.length <= 21 ? ' · ' + state : '')
    }
  }
  return nextLabel(r)
}
const known = new WeakMap<Route, Sight[]>()
export function sights(t: Train) {
  const trip = route(t)
  const cached = known.get(trip)
  if (cached) return cached
  const items: Sight[] = []
  const { stations: platforms, views, waters } = alongside(trip)
  for (const s of platforms)
    if (s.passing)
      items.push({ kind: 'pass', code: s.code, title: name(s.code), at: s.at, end: s.at })
  for (const view of views)
    items.push({ kind: 'landmark', view, title: view.item.title, at: view.at, end: view.at })
  for (let i = 0; i < trip.legs.length; i++) {
    const line = trip.legs[i]
    if (line.match)
      for (let j = 0; j < line.mask.length; j++) {
        const mask = line.mask[j] & 3
        if (!mask) continue
        const at = trip.starts[i] + line.ds[j]
        while (j + 1 < line.mask.length && (line.mask[j + 1] & 3) === mask) j++
        const end = trip.starts[i] + line.ds[j + 1]
        const bridge = !!(mask & 1)
        const near = bridge
          ? adventures.find((v) => {
              const p = [...v.point] as Point
              if (km(line.xy[j + 1], p) > end - at + 0.3) return false
              const here = nearestOn(line, p)
              const pos = trip.starts[i] + here.at
              return here.distance < 0.15 && pos >= at - 0.15 && pos <= end + 0.15
            })
          : undefined
        const water = bridge
          ? waters.find((w) => w.at >= at - 0.016 && w.at <= end + 0.016)?.name
          : undefined
        if (!near && end - at < (bridge ? (water ? 0.08 : 0.21) : 0.1)) continue
        items.push({
          at,
          end,
          kind: bridge ? 'bridge' : 'tunnel',
          title: near
            ? titles[near.slug]
            : water
              ? water + ' bridge'
              : bridge
                ? 'Rail bridge'
                : 'Tunnel',
          water,
          scene: near?.slug,
        })
      }
    const code = t.stops[i + 1][0]
    items.push({
      at: trip.starts[i + 1],
      end: trip.starts[i + 1],
      kind: 'station',
      title: name(code),
      code,
      index: i + 1,
    })
  }
  items.sort((a, b) => a.at - b.at)
  known.set(trip, items)
  return items
}
export function ahead(r: Run) {
  const here = distanceCovered(r)
  return sights(r.train).filter((s) => s.end >= here - 0.025)
}
export function timeAt(r: Run, distance: number) {
  const trip = route(r.train)
  const i = indexAt(trip.starts, distance)
  return (
    start(r.day) +
    MIN * passingMinute(r.train, i, distance - trip.starts[i], r.times, r.fix?.anchor, r.fix?.calls)
  )
}

// The stop time is the arrival. The segment interpolation at the same
// coordinate starts at departure, which can be hours later on a long halt.
export function rideChapter(r: Run, s: Sight) {
  const ts = start(r.day)
  const at =
    s.index === undefined
      ? timeAt(r, s.at)
      : ts + MIN * r.times[s.index * 2 + (s.index === 0 ? 1 : 0)]
  const lead = s.view
    ? viewingLead(s.view.item.id)
    : s.index === 0
      ? 0
      : s.kind === 'station'
        ? 0.067
        : 0.065
  const enter = lead ? Math.min(at, timeAt(r, Math.max(0, s.at - lead))) : at
  return { at, enter: Math.max(ts + r.times[1] * MIN, enter, at - 22000) }
}
export function chapters(t: Train): Sight[] {
  const code = t.stops[0][0]
  return [{ at: 0, end: 0, title: name(code), kind: 'station', index: 0, code }, ...sights(t)]
}

// Radius of the look-around cue, measured along the line. A lighthouse
// across the water stays in view for longer than a building beside the rails.
export function approach(distance: number) {
  return Math.min(0.57, Math.max(0.2, distance * 0.00088))
}

export function trackside(train: Train, km: number, entries = chapters(train)) {
  const near = entries.filter((s) => km > s.at - 0.6 && km < s.end + 0.6)
  const tunnel = near.find((s) => s.kind === 'tunnel' && km >= s.at && km < s.end)
  if (tunnel || trackFlags(route(train), km) & 2) return tunnel
  const view = near
    .filter((s) => s.view && Math.abs(km - s.at) < approach(s.view.distance))
    .sort((a, b) => Math.abs(km - a.at) - Math.abs(km - b.at))[0]
  if (view) return view
  const crossing = near.find((s) => (s.scene || s.water) && km > s.at - 0.09 && km < s.end + 0.035)
  if (crossing) return crossing
  return near.find((s) => s.code && Math.abs(km - s.at) < (s.kind === 'pass' ? 0.166 : 0.255))
}
