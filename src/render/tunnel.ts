import type { LocalTrack } from './track'
import { Solid, type Vec } from './solid'

type Frame = ReturnType<LocalTrack['frame']>
const { PI, cos, sin } = Math

// External views use cutaways. From the passenger seat, follow the measured
// tunnel interval with a vaulted lining and softly lit cable ducts. Use the
// global chainage for the lamp and joint spacing across streaming boundaries.
export function lining(axis: LocalTrack, from: number, to: number) {
  const s = new Solid(false)
  function section(row: Frame, inset = 0) {
    const arch: Vec[] = [row(4.55 - inset, -0.65)]
    for (let i = 0; i <= 10; i++) {
      const a = (PI * i) / 10
      arch.push(row((4.55 - inset) * cos(a), 3.67 + (4.53 - inset) * sin(a)))
    }
    arch.push(row(inset - 4.55, -0.65))
    return arch
  }
  for (let d = from; d < to; d += 8) {
    if (!(axis.flags(d + 4) & 2)) continue
    const a = axis.frame(d),
      b = axis.frame(d + 8)
    const ring = section(a),
      end = section(b),
      rib = section(a, 0.088)
    const bay = Math.floor(d / 8)
    for (let i = 0; i + 1 < ring.length; i++) {
      const shade = 0.71 + 0.24 * cos(0.95 * i) + 0.1 * sin(72.7 * bay)
      s.face(0x323847, ring[i], ring[i + 1], end[i + 1], end[i], shade)
      if (bay % 2 === 0) s.beam(0x4b5160, rib[i], rib[i + 1], 0.135)
    }
    for (const sign of [-1, 1]) {
      const p = (x: number, z: number, y = 0) => a(x * sign, z, y)
      const beam = (c: number, x: number, z: number, width: number, h = width) =>
        s.beam(c, p(x, z), b(sign * x, z), width, h)
      beam(0x55575e, 4.12, 0.03, 0.77, 0.52)
      beam(0x606171, 4.37, 1.01, 0.16)
      beam(0x141d29, 4.37, 1.27, 0.16)
      beam(0x7d817c, 4.31, 1.6, 0.051)
      if ((bay + sign) % 4 !== 0) continue
      s.beam(0x151f31, p(4.34, 3.31, -0.8), p(4.34, 3.31, 0.8), 0.28, 0.32)
      s.beam(-0xffdda7, p(4.15, 3.31, -0.65), p(4.15, 3.31, 0.65), 0.105, 0.18)
      // Bake a warm pool into the lining. Localised light avoids repeated
      // whole-screen flashes at accelerated playback speeds.
      const x = 4.42
      const point = (side: number, level: number) => p(x, 3.28 + level, side)
      const ramp = [-3, -0.72, 0, 0.72, 3]
      const vertical = [-2.49, -0.46, 0, 0.32]
      for (let i = 1; i < ramp.length; i++)
        for (let j = 1; j < vertical.length; j++) {
          const u = ramp[i - 1],
            v = ramp[i],
            y = vertical[j - 1],
            z = vertical[j]
          const vertices = [
            [u, y],
            [v, y],
            [v, z],
            [u, z],
          ]
          const offset = s.colors.length
          s.face(0x30323e, point(u, y), point(v, y), point(v, z), point(u, z))
          vertices.forEach(([a, b], n) => {
            const factor = 0.22 / (1 + a * a + 3 * b * b)
            s.colors[offset + n * 3] += factor
            s.colors[offset + n * 3 + 1] += factor * 0.57
            s.colors[offset + n * 3 + 2] += factor * 0.18
          })
        }
    }
  }
  if (!s.indices.length) return
  const mesh = s.mesh(false)
  mesh.layers.set(2)
  return mesh
}
