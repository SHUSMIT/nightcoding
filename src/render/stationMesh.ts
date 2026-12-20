import { shadow, waiting } from './travellers'
import type { Point } from '../core/catalog'
import type { Props } from './models'
import type { SitePlan, LayoutShape } from './stationData'
import type { Solid, Vec } from './solid'
import type { Clearance } from './corridor'
import type { LocalTrack } from './track'
import type { Plan } from './surface'

const { atan2, min, max, abs, ceil, hypot, PI } = Math
type PutBoard = (p: Vec, angle: number, scale?: number) => void
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]

// Sweep a thin polygon along its longest chord. The two sides are sampled
// independently, so bends, changes in width and tapered ends remain visible.
function outline(shape: LayoutShape) {
  const { points } = shape
  let span = 0,
    unit: Point = [0, 1]
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const x = points[j][0] - points[i][0],
        y = points[j][1] - points[i][1]
      const length = hypot(x, y)
      if (length > span) {
        span = length
        unit = [x / span, y / span]
      }
    }
  const right: Point = [unit[1], -unit[0]]
  const yaw = atan2(unit[1], unit[0]) - PI / 2
  const coords: Point[] = points.map((p) => [dot(p, right), dot(p, unit)])
  const first = min(...coords.map((p) => p[1]))
  const last = max(...coords.map((p) => p[1]))
  function bounds(at: number) {
    let west = Infinity,
      east = -Infinity
    for (let i = 0; i < coords.length; i++) {
      const a = coords[i],
        b = coords[(i + 1) % coords.length]
      if (a[1] === b[1] || at < min(a[1], b[1]) || at > max(a[1], b[1])) continue
      const x = a[0] + ((b[0] - a[0]) * (at - a[1])) / (b[1] - a[1])
      west = min(west, x)
      east = max(east, x)
    }
    return { west, east }
  }
  const xy = (d: number, x: number): Point => [
    right[0] * x + unit[0] * d,
    right[1] * x + unit[1] * d,
  ]
  return { points, first, last, xy, bounds, unit, right, yaw }
}

export function stationMesh(
  site: SitePlan,
  axis: LocalTrack,
  near: Clearance,
  s: Solid,
  overhead: Solid,
  props: Props,
  plan: Plan,
  board: PutBoard,
  compact: boolean,
) {
  const z = site.center[2]
  const parts = site.shapes.filter((v) => v.role === 'line' || v.role === 'platform').map(outline)
  const covers = site.shapes.filter((v) => v.role === 'canopy').map(outline)
  const bridges = site.shapes.filter((v) => v.role === 'footway')
  let boarding = 0,
    made = 0
  for (const { first, last, bounds, xy, right, yaw, unit } of parts) {
    if (last - first < 10) continue
    // The service path is a matched through-line, not a platform
    // assignment. Reserve clearance where it crosses a mapped edge.
    const section = (at: number) => {
      let { west, east } = bounds(at)
      if (!isFinite(west) || !isFinite(east)) return
      const middle = (west + east) / 2
      const line = near(...xy(at, middle))
      if (line.distance < (east - west) / 2 + 2.8) {
        const track = axis.point(line.at)
        const alignment = axis.tangent(line.at)
        if (abs(alignment[0] * unit[0] + alignment[1] * unit[1]) < 0.88) return
        const x = track[0] * right[0] + track[1] * right[1]
        if (middle < x) east = min(east, x - 2.18)
        else west = max(west, x + 2.18)
      }
      if (east - west < 0.75 || east - west > 58) return
      const center = (west + east) / 2
      const spread = (east - west) / 2
      function point(x: number, height = 0.84): Vec {
        return [...xy(at, center + x), z + height]
      }
      return { spread, point, center, distance: line.distance }
    }
    const central = section((first + last) / 2)
    if (!central) continue
    const close = central.distance < (compact ? 33 : 48)
    const roof = covers.some((cover) => {
      const xy = central.point(0)
      const p: Point = [xy[0], xy[1]]
      const d = dot(cover.unit, p)
      if (d < cover.first - 85 || d > cover.last + 85) return false
      const cross = cover.bounds(max(cover.first + 0.1, min(cover.last - 0.1, d)))
      const x = dot(cover.right, p)
      return x > cross.west - 1 && x < cross.east + 1
    })
    const size = last - first
    const steps = ceil(size / (close ? 5.2 : 10))
    let built = 0
    for (let j = 0; j < steps; j++) {
      const a = section(first + max(0.3, (j * size) / steps))
      const b = section(min(last - 0.3, first + ((j + 1) * size) / steps))
      if (!a || !b || abs(a.center - b.center) > 6) continue
      built++
      const floor = j % 6 === 0 ? 0xc2b6a7 : 0xc9bcae
      s.face(floor, a.point(-a.spread), a.point(a.spread), b.point(b.spread), b.point(-b.spread))
      for (const sign of [-1, 1]) {
        const u = sign * a.spread,
          v = sign * b.spread
        const edge = j % 2 ? 0xf8efe4 : 0xb6402b
        s.face(0x8c7d72, a.point(u, -1.5), a.point(u, 0.67), b.point(v, 0.67), b.point(v, -1.5))
        s.face(edge, a.point(u, 0.62), a.point(u, 0.86), b.point(v, 0.86), b.point(v, 0.62))
        const strip = (colour: number, x: number, y: number) =>
          s.face(
            colour,
            a.point(u - sign * x, 0.856),
            b.point(v - sign * x, 0.856),
            b.point(v - sign * y, 0.856),
            a.point(u - sign * y, 0.856),
          )
        strip(edge, 0, 0.25)
        if (min(a.spread, b.spread) > 1.47) strip(0xffbc25, 0.82, 1.08)
        if (close && min(a.spread, b.spread) > 2) strip(0xab9989, 1.29, 1.36)
        if (j === 0 || j === steps - 1) {
          const p = j === 0 ? a : b
          s.face(
            0x847469,
            p.point(-p.spread),
            p.point(p.spread),
            p.point(p.spread, -1.5),
            p.point(-p.spread, -1.5),
          )
        }
      }
      if (close) s.beam(0xa19689, a.point(-a.spread, 0.85), a.point(a.spread, 0.85), 0.023)
    }
    if (!built) continue
    made++
    if (!close || size < 32) continue
    const nearest = central.distance - central.spread < 20
    if (nearest) {
      const count = max(1, ceil(size / 155))
      for (let n = 0; n <= count && boarding < (compact ? 15 : 22); n++) {
        const cross = section(first + 9 + (n * (size - 18)) / count)
        if (!cross || cross.spread < 1.22 || cross.distance > 32) continue
        const edge = n === 0 || n === count
        const across = edge && cross.spread > 3.65
        board(cross.point(0), yaw + (across ? 0.45 : PI / 2), across ? 0.85 : 0.72)
        boarding++
      }
    }
    for (let at = first + 23, n = 0; at < last - 17; at += 31, n++) {
      const p = section(at)
      if (!p || p.spread < 1.43 || p.distance < 3.6) continue
      const [x, y] = p.point(0)
      if (near(x, y).distance < 3.1) continue
      if (!roof && (at < first + size * 0.32 || at > last - size * 0.32))
        props.add('lamp', p.point(0), yaw, 0.89)
      if (p.spread < 2 || !nearest) continue
      props.add('bench', p.point(0), yaw + (n % 2 ? PI : 0))
      shadow(s, p.point(0), 1.34, 0.5, yaw)
      // Allow enough space for luggage and the tactile edge. Scenery only,
      // independent of the timetable and the number of seats on the train.
      if (p.distance < (compact ? 17 : 23) && p.spread > 2.35) {
        const pos = section(at - 7)
        if (pos && pos.spread > 2.3) {
          const [x, y] = pos.point(0)
          const line = axis.point(near(x, y).at)
          const toward = (line[0] - x) * right[0] + (line[1] - y) * right[1] > 0 ? 1 : -1
          const key = Math.floor(site.here) + n * 89 + made * 1079
          const offset = toward * (pos.spread - 1.96)
          waiting(s, props, pos.point(offset), yaw - toward * 1.44, key)
          const friend = section(at - 5.78)
          if (friend && friend.spread > 2.6 && key % 3 !== 1)
            waiting(
              s,
              props,
              friend.point(toward * (friend.spread - 2.45)),
              yaw - toward * 2.16,
              key + 425,
            )
        }
      }
      const next = section(at + 4)
      if (!next || next.spread < 2.2) continue
      if (n % 5 === 2 && next.spread > 3)
        props.add('chai', next.point(0), yaw + (n % 2 ? PI : 0), 0.94)
      else props.add('planter', next.point(0), yaw)
    }
    // Where only a platform is mapped, add a small, illustrative canopy.
    if (!roof && central.spread > 3.7 && size > 94) {
      const bays = min(8, Math.floor(size / 42))
      for (let k = 0; k < bays; k++) {
        const p = section((first + last) / 2 + (k - (bays - 1) / 2) * 16)
        if (p && p.spread > 3.6 && p.distance > 4.5) props.add('shelter', p.point(0), yaw)
      }
    }
  }
  if (made) {
    for (const { first, last, bounds, xy } of covers) {
      const steps = max(1, ceil((last - first) / 11))
      let a: Vec[] = []
      for (let k = 0; k <= steps; k++) {
        const at = max(first + 0.38, min(last - 0.38, first + (k * (last - first)) / steps))
        const { west, east } = bounds(at)
        if (!Number.isFinite(west) || !Number.isFinite(east)) continue
        const mid = (west + east) * 0.5
        const [x, y] = xy(at, mid)
        const clearance = near(x, y).distance
        const height = clearance < 10 || east - west > 15 ? 8.5 : 6.25
        const b: Vec[] = [
          [...xy(at, west), z + height],
          [x, y, z + height + 0.91],
          [...xy(at, east), z + height],
        ]
        if (a.length) {
          for (let i = 0; i < 2; i++)
            overhead.face(i ? 0x5794bd : 0x3376ac, a[i], a[i + 1], b[i + 1], b[i])
          overhead.beam(0xbdd3d8, a[1], b[1], 0.15)
          for (const i of [0, 2]) overhead.beam(0xecf0eb, a[i], b[i], 0.12, 0.31)
        }
        if (clearance > 3.6 && east - west > 2 && clearance < 67) {
          overhead.column(0x355c84, x, y, z + 0.74, 0.14, height - 0.52)
          overhead.column(0xe8e8d5, x, y, z + 1.8, 0.147, 1.1)
          overhead.beam(0xe6e4d4, b[0], b[2], 0.14)
          for (const side of [-1, 1]) {
            const p = (n: number): Vec => [...xy(at, mid + side * n), z + height - 0.135]
            const space = min(2.93, (east - west) * 0.42)
            overhead.beam(-0xffebb4, p(space * 0.32), p(space), 0.091, 0.116)
          }
          for (const i of [0, 2]) overhead.beam(0x5284b5, [x, y, z + height - 1.31], b[i], 0.11)
          plan.shadow(x, y, 9.2, 5.3, 0.42)
        }
        a = b
      }
    }
  }
  // Only use footbridges that cross the railway. Street footpaths beside
  // the station should never turn into floating elevated corridors.
  const footways: Point[] = []
  for (const { points } of bridges) {
    const start = points[0],
      end = points.at(-1)!
    const mid: Point = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]
    if (near(...mid).distance > 70) continue
    const dx = end[0] - start[0],
      dy = end[1] - start[1]
    const length = hypot(dx, dy)
    if (abs(dx * site.right[0] + dy * site.right[1]) < length * 0.72 || length < 14) continue
    if (footways.some((p: Point) => hypot(p[0] - mid[0], p[1] - mid[1]) < 7)) continue
    footways.push(mid)
    const pos = (d: number, side: number, h: number): Vec => [
      start[0] + (dx * d + dy * side) / length,
      start[1] + (dy * d - dx * side) / length,
      z + h,
    ]
    overhead.beam(0x99a7b6, pos(0, 0, 8.35), pos(length, 0, 8.35), 3.8, 0.47)
    for (const hand of [-1, 1]) {
      const p = (x: number, h: number) => pos(x, hand * 1.79, h)
      for (const h of [8.69, 9.14, 9.63]) overhead.beam(0xd3dbde, p(0, h), p(length, h), 0.092)
      overhead.face(
        0x3474aa,
        p(0, 11.32),
        p(length, 11.32),
        pos(length, 0, 11.79),
        pos(0, 0, 11.79),
      )
      for (let x = 0; x < length; x += 4) {
        overhead.beam(0x4f6894, p(x, 8.52), p(x, 11.36), 0.14)
        if (x % 16 === 0 && near(...xyOf(p(x, 0))).distance > 3.4)
          overhead.beam(0xd0cdba, p(x, -0.6), p(x, 8.23), 0.29)
      }
    }
  }
  return { platforms: made, bridges: footways.length }
}
function xyOf([x, y]: Vec): Point {
  return [x, y]
}
