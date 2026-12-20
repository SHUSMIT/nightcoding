import { clamp } from '../core/geometry'
import { type LocalTrack } from './track'
import { type Vec, Solid, add, scaled, seed } from './solid'
import type { Plan } from './surface'

type Strip = { a: Vec; x: number; y: number; z: number; ratio: number; flags: number; at: number }
const { min, max, floor, sqrt, sin, cos } = Math
const key = (i: number, j: number) => i * 8192 + j

// Index short spans of the actual line. This keeps the earthwork under the
// train even on tight curves, including where a station lies at a tile edge.
export function clearance(axis: LocalTrack) {
  const cells = new Map<number, Strip[]>(),
    span = 48
  const mid = axis.anchor,
    step = 12
  for (let d = mid - 1584; d < mid + 1584; d += step) {
    if (d + step < axis.trackStart || d > axis.trackEnd) continue
    const a = axis.point(d),
      b = axis.point(d + step)
    const x = b[0] - a[0],
      y = b[1] - a[1],
      ratio = 1 / Math.max(0.001, x * x + y * y)
    const strip = { a, x, y, z: b[2] - a[2], ratio, flags: axis.flags(d + step / 2), at: d }
    for (
      let i = floor((min(a[0], b[0]) - 72) / span);
      i <= floor((max(a[0], b[0]) + 72) / span);
      i++
    )
      for (
        let j = floor((min(a[1], b[1]) - 72) / span);
        j <= floor((max(a[1], b[1]) + 72) / span);
        j++
      ) {
        const index = key(i, j)
        let segments = cells.get(index)
        if (!segments) cells.set(index, (segments = []))
        segments.push(strip)
      }
  }
  const stops = axis.stations.map((x) => x.at)
  return (x: number, y: number) => {
    const strips = cells.get(key(floor(x / span), floor(y / span)))
    let best = 72 * 72,
      at = -Infinity,
      level = 0,
      flags = 0
    if (strips)
      for (const s of strips) {
        const dx = x - s.a[0],
          dy = y - s.a[1]
        const u = clamp((dx * s.x + dy * s.y) * s.ratio)
        const sq = (dx - u * s.x) ** 2 + (dy - u * s.y) ** 2
        if (sq < best) {
          best = sq
          at = s.at + step * u
          level = s.a[2] + u * s.z
          flags = s.flags
        }
      }
    const distance = sqrt(best)
    const stop = distance < 48 && stops.some((d) => at >= d - 360 && at <= d + 256)
    return { distance, flags, at, stop, level }
  }
}
export type Clearance = ReturnType<typeof clearance>

export function earthworks(
  axis: LocalTrack,
  plan: Plan,
  near: Clearance,
  elevation?: (x: number, y: number) => number,
) {
  const altitude = axis.grade?.datum ?? elevation?.(0, 0) ?? 0
  const offset = axis.origin.y * 65536
  return (x: number, y: number) => {
    const { distance, flags, stop, level } = near(x, y)
    const water = plan.kind(x, y) === 'water'
    const over = flags & 1 && !stop
    const tunnel = !!(flags & 2)
    const cut = stop ? 23 : tunnel ? 18 : 11
    if (distance < cut && !over) return level - 0.62
    const base = elevation
      ? elevation(x, y) - altitude
      : 1.8 * sin(x * 0.008 + y * 0.006 + offset) * cos(y * 0.005 - x * 0.01)
    const natural = water ? min(level - 4.8, base) : base - 0.62
    // The distance index stops at 72 m. All ground beyond the rail bed
    // must keep its original relief, including mountains and deep valleys.
    if (distance >= 72) return natural
    if (over && distance < 10) return min(level - 5.8, natural)
    const u = clamp((distance - cut) / (72 - cut))
    const t = u * u * (3 - 2 * u)
    const delta = natural - (level - 0.62)
    const bank = clamp(delta, -(distance - cut) * 0.4, (distance - cut) * (tunnel ? 0.55 : 0.37))
    const slope = level - 0.62 + t * (bank + (delta - bank) * t)
    return over ? min(slope, level - 6.5 + (distance - 10) * 0.4 + t * t * max(0, delta)) : slope
  }
}

export function trail(axis: LocalTrack, plan: Plan, night: boolean, from: number, to: number) {
  const s = new Solid(night),
    ctx = plan.ctx,
    rng = seed(561)
  // Track bed and low ballast at ground level. The tunnel is shown in
  // cutaway so that following the train never moves the lens into solid rock.
  const path = new Path2D()
  let bridge = false,
    inside = false
  for (let d = from; d < to; d += 8) {
    const flags = axis.flags(d + 4),
      a = axis.frame(d),
      b = axis.frame(d + 8)
    const v = axis.tangent(d),
      r: Vec = [v[1], -v[0], 0]
    const p = a(0, 0)
    if (d === from) path.moveTo(p[0], p[1])
    if (flags & 1 || bridge) path.moveTo(p[0], p[1])
    else path.lineTo(p[0], p[1])
    if (flags & 1) {
      const under = a(0, -7)
      bridge = true
      if (plan.kind(p[0], p[1]) === 'water') {
        const bank = add(under, scaled(r, 12)),
          bank2 = add(under, scaled(r, -12))
        ctx.beginPath()
        ctx.moveTo(bank[0], bank[1])
        ctx.lineTo(bank2[0], bank2[1])
        ctx.lineWidth = 11
        ctx.strokeStyle = '#419fa9'
        ctx.stroke()
      }
    } else {
      bridge = false
      for (const k of [-1, 1]) {
        s.face(
          0xa99e8d,
          a(k * 2.71, -0.53),
          a(k * 3.52, -0.62),
          b(k * 3.52, -0.62),
          b(k * 2.71, -0.53),
        )
      }
    }
    const tunnel = !!(flags & 2)
    if (tunnel) {
      for (const k of [-1, 1]) {
        s.face(
          0x907d67,
          a(12 * k, -0.69),
          a(12 * k, 2.2),
          b(12 * k, 2.2),
          b(12 * k, -0.69),
          0.77 + rng() * 0.16,
        )
        s.beam(0x606d70, a(12 * k, 2.22), b(12 * k, 2.22), 0.28)
      }
    }
    if (inside !== tunnel) {
      for (const k of [-1, 1]) {
        s.beam(0x797673, a(k * 5, -0.6), a(k * 5, 6.2), 1.48)
        s.beam(0x777870, a(k * 5, 6), a(k * 2.6, 8.7), 1.39)
        s.beam(0xe8debb, a(k * 5, 4.21), a(k * 5, 4.6), 1.55)
      }
      s.beam(0x727374, a(-2.94, 8.6), a(2.94, 8.6), 1.37)
    }
    inside = tunnel
  }
  ctx.strokeStyle = '#958570'
  ctx.lineWidth = 8
  ctx.stroke(path)
  return s.mesh()
}
