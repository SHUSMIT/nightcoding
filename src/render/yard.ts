import type { Point } from '../core/catalog'
import type { Plan } from './surface'
import type { Clearance } from './corridor'
import { Solid, type Vec } from './solid'

// Neighbouring lines come from the same vector tiles as the street map.
// Keep the travelled line and the station platforms in the foreground.
// Only nearby rails need individual sleepers and polished steel faces.
export function yard(
  plan: Plan,
  near: Clearance,
  land: (x: number, y: number) => number,
  night: boolean,
  compact: boolean,
) {
  const solid = new Solid(night)
  const pieces: { a: Point; b: Point; score: number; distance: number }[] = []
  for (const [a, b] of plan.railways) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const length = Math.hypot(dx, dy)
    if (
      length < 0.18 ||
      Math.min(a[0], b[0]) > 950 ||
      Math.max(a[0], b[0]) < -950 ||
      Math.min(a[1], b[1]) > 950 ||
      Math.max(a[1], b[1]) < -950
    )
      continue
    const n = Math.ceil(length / 8)
    let prev = a
    for (let j = 1; j <= n; j++) {
      const end: Point = [a[0] + (dx * j) / n, a[1] + (dy * j) / n]
      const x = (prev[0] + end[0]) / 2,
        y = (prev[1] + end[1]) / 2
      const range = Math.hypot(x, y)
      const { distance, stop, flags } = near(x, y)
      if (
        range < 918 &&
        distance > (stop ? 13.6 : 3.3) &&
        !(flags & 3 && distance < 14) &&
        plan.kind(x, y) !== 'water' &&
        (range < 545 || distance < 72)
      ) {
        pieces.push({ a: prev, b: end, score: range + 5.8 * distance, distance })
      }
      prev = end
    }
  }
  if (!pieces.length) return
  const selected = pieces.sort((a, b) => a.score - b.score).slice(0, compact ? 1024 : 2048)
  let sleepers = compact ? 2000 : 4350,
    length = 0
  for (const { a, b, distance } of selected) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy)
    const h0 = land(...a),
      h1 = land(...b)
    if (Math.abs(h1 - h0) > 0.72 + len * 0.15) continue
    length += len
    const point = (s: number, x: number, h: number): Vec => [
      a[0] + dx * s + (x * dy) / len,
      a[1] + dy * s - (x * dx) / len,
      h0 + (h1 - h0) * s + h,
    ]
    const strip = (c: number, x: number, y: number, z: number, u = 0, v = 1, z2 = z) =>
      solid.face(c, point(u, x, z), point(u, y, z2), point(v, y, z2), point(v, x, z))
    strip(0x7c736e, -2.08, 2.08, 0.277)
    if (distance < 55 && sleepers > 0) {
      const count = Math.round(len / (distance < 16 ? 0.73 : 1.56))
      for (let j = 0; j < count && sleepers > 0; j++, sleepers--)
        strip(0xb5a797, -1.45, 1.45, 0.383, j / count, Math.min(1, j / count + 0.22 / len))
    }
    for (const k of [-1, 1]) {
      strip(0x938984, 2.08 * k, 2.42 * k, 0.277, 0, 1, -0.05)
      strip(0x4e4846, k * 0.741, k * 0.936, 0.444)
      strip(0xc0c3c2, k * 0.778, k * 0.899, 0.541)
    }
  }
  if (!length) return
  const mesh = solid.mesh()
  mesh.layers.set(1)
  return { mesh, length }
}
