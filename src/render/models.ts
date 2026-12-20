import * as T from 'three'
import { Solid, cross, delta, normal, type Vec } from './solid'

import type { Library, Piece } from '../core/modelPacks'
export type { Library }
type Asset = keyof Library

export function surface(
  [points, faces]: Piece,
  night: boolean,
  paint?: (colour: number) => number,
) {
  const solid = new Solid(night),
    vertices: Vec[] = []
  for (let i = 0; i < points.length; i += 3)
    vertices.push([points[i] * 0.001, points[i + 1] * 0.001, points[i + 2] * 0.001])
  for (let i = 0; i < faces.length; i += 4) {
    const a = vertices[faces[i]],
      b = vertices[faces[i + 1]],
      c = vertices[faces[i + 2]]
    const [x, y, z] = normal(cross(delta(b, a), delta(c, a)))
    const light = 0.63 + 0.15 * z + 0.39 * Math.max(0, -0.61 * x + 0.4 * y + 0.68 * z)
    const colour = faces[i + 3]
    solid.face(paint ? paint(colour) : colour, a, b, c, undefined, light)
  }
  return solid.mesh()
}

type Placement = { p: Vec; yaw: number; size: number; shade: number }
export class Props {
  entries = new Map<Asset, Placement[]>()
  constructor(
    public library: Library | undefined,
    readonly night: boolean,
  ) {}
  add(id: Asset, p: Vec, yaw = 0, size = 1, shade = 1) {
    let points = this.entries.get(id)
    if (!points) this.entries.set(id, (points = []))
    points.push({ p, yaw, size, shade })
  }
  // Individual moving objects can use copies of the same geometry.
  single(id: Asset) {
    return this.library?.[id] ? surface(this.library[id], this.night) : undefined
  }
  build() {
    const group = new T.Group(),
      transform = new T.Object3D(),
      color = new T.Color()
    for (const [id, copies] of this.entries) {
      const mesh = this.single(id)
      if (!mesh) continue
      const batch = new T.InstancedMesh(mesh.geometry, mesh.material, copies.length)
      batch.name = id
      if (id === 'shelter' || id === 'footway') batch.userData.cutaway = true
      for (let i = 0; i < copies.length; i++) {
        const { p, yaw, size, shade } = copies[i]
        transform.position.set(...p)
        transform.rotation.z = yaw
        transform.scale.setScalar(size)
        transform.updateMatrix()
        batch.setMatrixAt(i, transform.matrix)
        batch.setColorAt(i, color.setRGB(shade, shade, shade))
      }
      batch.computeBoundingSphere()
      // Small details do not need to be rendered a second time in the sea.
      if (id !== 'lighthouse' && id !== 'tank') batch.layers.set(1)
      group.add(batch)
    }
    return group
  }
}
