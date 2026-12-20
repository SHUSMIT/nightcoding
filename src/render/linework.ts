import type { Point } from '../core/catalog.ts'

// OpenMapTiles includes an overlap around each tile. Clip a line to its
// home tile before building 3D tracks, including a seam along an edge.
export type Span = [from: Point, to: Point]
export function clipRail(
  from: Point,
  to: Point,
  left: number,
  top: number,
  size: number,
): Span | undefined {
  let lo = 0,
    hi = 1
  const dx = to[0] - from[0],
    dy = to[1] - from[1]
  function trim(start: number, step: number) {
    if (!step) return start >= 0 && start < size
    const a = -start / step,
      b = (size - start) / step
    lo = Math.max(lo, Math.min(a, b))
    hi = Math.min(hi, Math.max(a, b))
    return hi > lo
  }
  if ((!dx && !dy) || !trim(from[0] - left, dx) || !trim(top - from[1], -dy)) return
  const at = (t: number): Point => [from[0] + dx * t, from[1] + dy * t]
  return [at(lo), at(hi)]
}

// A colour sampled from the painted street map is not a reliable test for
// a rail. Labels, overlapping ways and tile antialiasing can hide ballast.
// Rasterise a small, independent clearance mask in local metres.
export function railBuffer(lines: Span[]) {
  const size = 512,
    metres = 4,
    center = size / 2
  const blocked = new Uint8Array(size * size)
  for (const [a, b] of lines) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2))
    for (let j = 0; j <= n; j++) {
      const x = Math.floor((a[0] + (dx * j) / n) / metres) + center
      const y = Math.floor((a[1] + (dy * j) / n) / metres) + center
      if (x <= 0 || x >= size - 1 || y <= 0 || y >= size - 1) continue
      for (let k = -1; k <= 1; k++) {
        const i = (y + k) * size + x
        blocked[i - 1] = blocked[i] = blocked[i + 1] = 1
      }
    }
  }
  return (x: number, y: number) => {
    const col = Math.floor(x / metres) + center,
      row = Math.floor(y / metres) + center
    return col >= 0 && col < size && row >= 0 && row < size && blocked[row * size + col] === 1
  }
}
