import * as T from 'three'

export type Vec = [number, number, number]
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const delta = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scaled = (v: Vec, f: number): Vec => [f * v[0], f * v[1], f * v[2]]
export const normal = (a: Vec): Vec => scaled(a, 1 / (Math.hypot(...a) || 1))
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const colours = new Map<number, T.Color>()
function tint(c: number) {
  let color = colours.get(c)
  if (!color) {
    color = new T.Color(c)
    colours.set(c, color)
  }
  return color
}

// One indexed surface per carriage (shared by its copies) or landscape patch.
// Local axes are right, forward, up. Vertex colours include soft sky fill and
// directional highlights so the same geometry also works in the host map's GL.
export class Solid {
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []
  night: boolean
  constructor(night: boolean) {
    this.night = night
  }
  face(col: number, a: Vec, b: Vec, c: Vec, d?: Vec, intensity = 1) {
    const n = this.positions.length / 3
    const paint = tint(Math.abs(col))
    const light = col < 0 ? 1.12 : intensity
    const r = paint.r * light * (this.night && col >= 0 ? 0.21 : 1)
    const g = paint.g * light * (this.night && col >= 0 ? 0.32 : 1)
    const bl = paint.b * light * (this.night && col >= 0 ? 0.51 : 1)
    this.positions.push(...a, ...b, ...c)
    this.colors.push(r, g, bl, r, g, bl, r, g, bl)
    this.indices.push(n, n + 1, n + 2)
    if (d) {
      this.positions.push(...d)
      this.colors.push(r, g, bl)
      this.indices.push(n, n + 2, n + 3)
    }
  }
  strip(a: Vec[], b: Vec[], col: number, shade = 1) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      this.face(
        col,
        a[i],
        a[j],
        b[j],
        b[i],
        shade * (0.63 + 0.32 * Math.cos((i / a.length - 0.13) * Math.PI * 2)),
      )
    }
  }
  box(col: number, x: number, y: number, z: number, w: number, l: number, h: number) {
    const a = x - w * 0.5,
      b = x + w * 0.5,
      f = y + l * 0.5,
      r = y - l * 0.5,
      u = z + h * 0.5,
      d = z - h * 0.5
    const p: Vec = [a, r, u],
      q: Vec = [b, r, u],
      s: Vec = [b, f, u],
      t: Vec = [a, f, u]
    const p2: Vec = [a, r, d],
      q2: Vec = [b, r, d],
      s2: Vec = [b, f, d],
      t2: Vec = [a, f, d]
    this.face(col, p, q, s, t, 1.08)
    this.face(col, p, p2, q2, q, 0.58)
    this.face(col, s, s2, t2, t, 0.89)
    this.face(col, q, q2, s2, s, 0.53)
    this.face(col, t, t2, p2, p, 0.83)
    this.face(col, p2, q2, s2, t2, 0.24)
  }
  beam(col: number, a: Vec, b: Vec, w: number, h = w) {
    const dir = normal(delta(b, a))
    const side = normal(cross(dir, Math.abs(dir[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1]))
    const top = scaled(cross(side, dir), h / 2)
    const left = scaled(side, w / 2)
    const ring = (p: Vec) => [
      add(add(p, left), top),
      add(delta(p, left), top),
      delta(delta(p, left), top),
      delta(add(p, left), top),
    ]
    this.strip(ring(a), ring(b), col)
  }
  // Tapered cylinder with its axis along the z dimension.
  column(col: number, x: number, y: number, z: number, r: number, h: number, end = r, sides = 8) {
    const ring = (radius: number, level: number) =>
      Array.from({ length: sides }, (_, i): Vec => [
        x + radius * Math.cos((i * Math.PI * 2) / sides),
        y + radius * Math.sin((i * Math.PI * 2) / sides),
        level,
      ])
    const cap = ring(end, z + h)
    this.strip(ring(r, z), cap, col)
    for (let i = 1; i < cap.length - 1; i++)
      this.face(col, cap[0], cap[i], cap[i + 1], undefined, 1.12)
  }
  mesh(fog = true) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog })
    return new T.Mesh(geometry, material)
  }
}
export function release(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>()
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points) {
      if (o instanceof T.InstancedMesh) o.dispose()
      geometries.add(o.geometry)
      if (Array.isArray(o.material)) o.material.forEach((m) => materials.add(m))
      else materials.add(o.material)
    }
  })
  geometries.forEach((g) => g.dispose())
  materials.forEach((m) => {
    if (m instanceof T.MeshBasicMaterial) {
      m.map?.dispose()
      m.alphaMap?.dispose()
    }
    for (const tex of m.userData.textures || []) tex.dispose()
    m.dispose()
  })
  root.clear()
}
export { seed } from './random'
