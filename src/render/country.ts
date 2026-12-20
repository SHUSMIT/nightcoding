import { MercatorCoordinate } from 'maplibre-gl'
import * as T from 'three'
import { ground } from './ground'
import { type Point } from '../core/catalog'
import { clamp } from '../core/geometry'
import type { SceneName } from '../core/rides'
import { add, delta, scaled, normal, type Vec } from './solid'
import type { LocalTrack } from './track'
import crossings from './crossings.json'

export type Elevation = { size: number; step: number; height: number[]; origin: Point }
const { sin, cos, hypot, min, max, abs } = Math
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const seaAt: Record<SceneName, number> = {
  alpine: -359,
  ocean: -9.8,
  palm: -17,
  city: -10,
  valley: -11,
}
type Land = (x: number, y: number) => number
function local(axis: LocalTrack, p: number[]): Vec {
  const m = MercatorCoordinate.fromLngLat([p[0], p[1]])
  return [(m.x - axis.origin.x) / axis.units, (axis.origin.y - m.y) / axis.units, 0]
}
function riverDistance(path: Vec[]) {
  const legs = path.slice(1).map((b, i) => {
    const a = path[i],
      v = delta(b, a),
      factor = 1 / (dot(v, v) || 1)
    return { a, v, factor }
  })
  return (x: number, y: number) => {
    let distance = Infinity
    for (const { a, v, factor } of legs) {
      const dx = x - a[0],
        dy = y - a[1]
      const along = clamp((dx * v[0] + dy * v[1]) * factor)
      distance = min(distance, (dx - v[0] * along) ** 2 + (dy - v[1] * along) ** 2)
    }
    return Math.sqrt(distance)
  }
}
function heightField(axis: LocalTrack, base: number, grid?: Elevation) {
  if (!grid)
    return (x: number, y: number) =>
      min(480, -384 + hypot(x, y) * 0.82) + 34 * sin(0.012 * x + 0.003 * y)
  const { size, origin, step, height } = grid,
    offset = local(axis, origin),
    center = (size - 1) / 2
  return (x: number, y: number) => {
    const u = clamp((x - offset[0]) / step + center, 0, size - 1.01)
    const v = clamp((offset[1] - y) / step + center, 0, size - 1.01)
    const i = Math.floor(u),
      j = Math.floor(v),
      t = j * size + i,
      fx = u - i,
      fy = v - j
    const low = height[t] * (1 - fx) + height[t + 1] * fx
    const high = height[t + size] * (1 - fx) + height[t + size + 1] * fx
    return low * (1 - fy) + high * fy - base
  }
}
export function landscape(axis: LocalTrack, kind: SceneName, grid?: Elevation) {
  const tang = axis.tangent(axis.anchor, 100),
    side: Vec = [tang[1], -tang[0], 0]
  const lines = crossings[kind].map((p) => local(axis, p))
  const river = riverDistance(lines)
  const sea = seaAt[kind]
  const pos = (x: number, y: number, z = 0): Vec => [
    side[0] * x + tang[0] * y,
    side[1] * x + tang[1] * y,
    z,
  ]
  const project = (p: Vec): Vec => [dot(p, side), dot(p, tang), p[2]]
  const dem = heightField(axis, kind === 'alpine' ? 885 : kind === 'valley' ? 668 : 0, grid)
  // Land nearest the track is kept under the deck, even where the 38 m DEM
  // grid includes the bridge or averaged elevations from the opposite bank.
  const land: Land = (x, y) => {
    const lateral = x * side[0] + y * side[1]
    const along = x * tang[0] + y * tang[1]
    const track = abs(lateral)
    const d = kind === 'ocean' ? 0 : river(x, y)
    const wave = sin(x * 0.008 + y * 0.001) * cos(y * 0.006 - x * 0.003)
    if (kind === 'alpine') {
      const sample = dem(x, y)
      // Blend the distant edge of the elevation tile into a continuous
      // ridgeline. A separate backdrop can intersect the real valley.
      const radius = hypot(x, y)
      const theta = Math.atan2(x, y)
      const blend = clamp((radius - 2790) / 1330)
      const crest =
        240 +
        100 * sin(theta * 5) +
        88 * cos(theta * 11) +
        52 * sin(theta * 27) +
        0.05 * max(0, radius - 2500)
      const remote = sample * (1 - blend) + crest * blend
      const bank = sea + (d - 65) * 0.85 + 0.00155 * (d - 65) * max(0, d - 65)
      const headroom = -9 + max(0, track - 9) * 0.62
      const bankEffect = clamp(1 - (radius - 840) / 1320)
      const riverBed = remote + min(0, bank - remote) * bankEffect
      return min(riverBed, headroom + max(0, radius - 1100) * 0.29) + min(track / 30, 1) * 3 * wave
    }
    const fold = sin(x * 0.0061 - y * 0.0014) * sin(0.0041 * y) + 0.32 * sin(x * 0.014 + y * 0.006)
    if (kind === 'ocean') {
      const shore = max(along - 475, -1570 - along) - min(170, track * 0.31) + wave * 61
      const island = shore > 0 && grid ? clamp(shore / 125) * max(0, dem(x, y)) * 0.72 : 0
      return sea + clamp(shore * 0.17, -11, 6) + min(1, abs(shore) / 250) * fold * 1.9 + island
    }
    const metro = kind === 'city',
      goa = kind === 'palm'
    const width = metro ? 515 : goa ? 327 : 139
    const mid = (metro ? 84 : goa ? 46 : 16) * wave
    const half = metro ? 693 : goa ? 474 : 236
    const inland = d - width + mid
    const corridor = clamp(1 - (track - 80) / 340)
    const bank = inland + corridor * min(0, abs(along) - half + 34 + track * 0.27 - inland)
    const relief = grid
      ? max(0, dem(x, y)) * (goa ? 1.12 : 1)
      : (0.45 + 0.52 * fold + 0.24 * wave) * (metro ? 45 : goa ? 143 : 61)
    const h =
      sea +
      clamp(bank * 0.15, -9, metro ? 6 : goa ? 8 : 5) +
      clamp(bank / 128) * (relief + fold * (metro ? 1.2 : 3))
    const dist = hypot(x, y)
    return min(h, -1.2 + max(0, track - 13) * 0.19 + 0.19 * max(0, dist - 1050))
  }
  return { tang, side, lines, land, sea, pos, project, kind }
}
export type Country = ReturnType<typeof landscape>

export function terrain(w: Country, night: boolean, compact: boolean, evening = false) {
  const sun = normal(add(scaled(w.side, 0.8), [w.tang[0] * 0.55, w.tang[1] * 0.55, 0.67]))
  const mountains = w.kind === 'alpine',
    beach = w.kind === 'ocean'
  const wood = new T.Color(mountains ? 0x36685a : 0x25674a),
    grass = new T.Color(mountains ? 0x91aa57 : 0x95b751)
  const bronze = new T.Color(mountains ? 0xab8f65 : 0xb8a969)
  const scrub = new T.Color(mountains ? 0x517148 : 0x66873d)
  const stone = new T.Color(0x8f826f),
    slate = new T.Color(0x53575c),
    sand = new T.Color(beach ? 0xffe5b2 : 0xc8b183)
  const rings = [0]
  for (let i = 0; i < (compact ? 86 : 109); i++) {
    const v = rings.at(-1)!
    rings.push(v + max(mountains ? 14 : 9, (compact ? 1.061 : 1.046) ** i * 4.2))
  }
  const coords = [
    ...rings
      .slice(1)
      .reverse()
      .map((n) => -n),
    ...rings,
  ]
  return ground({
    coords,
    land: w.land,
    night,
    sun: evening ? normal([-0.942, -0.335, mountains ? 0.24 : 0.13]) : sun,
    dusk: evening && mountains,
    tint(x, y, z, nz, col) {
      const h = z - w.sea
      const patches =
        0.5 +
        0.24 * cos(0.013 * x + 0.002 * y) +
        0.17 * sin(0.009 * y - 0.004 * x) +
        0.13 * cos(0.029 * y + 0.011 * x)
      const forest = clamp(
        0.31 + patches - 0.26 * cos(0.004 * x + 0.006 * y) + clamp((h - 400) / 400) * 0.34,
      )
      col.copy(grass).lerp(wood, forest)
      const dry = clamp(0.14 + 0.27 * sin(y * 0.003 - x * 0.005) + 0.33 * (0.48 - patches))
      col.lerp(bronze, dry)
      if (mountains) {
        const cliff = clamp((0.875 - nz + 0.1 * (patches - 0.5)) / 0.21)
        col.lerp(scrub, clamp((0.92 - nz) / 0.15)).lerp(stone, cliff)
        col.lerp(slate, clamp((0.72 - nz) / 0.41) * 0.74)
      }
      col.lerp(
        sand,
        clamp((beach ? 7 : mountains ? 18 : 4) - h, 0, beach ? 4 : mountains ? 9 : 3) /
          (beach ? 4 : mountains ? 9 : 3),
      )
    },
  })
}
