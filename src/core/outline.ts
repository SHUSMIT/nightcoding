// Delta-encoded paths preserve the resolution of the ground truth (1e-4°).
import type { MultiPolygon, MultiLineString } from 'geojson'

type Paths =
  | { type: 'MultiPolygon'; coordinates: number[][][] }
  | { type: 'MultiLineString'; coordinates: number[][] }
export type Outlines = { india: Paths; world: Paths; land: Paths; states: Paths }
export function encodePath(coordinates: number[][]) {
  let x = 0,
    y = 0
  const out: number[] = []
  for (const [lon, lat] of coordinates) {
    const u = Math.round(lon * 10000),
      v = Math.round(lat * 10000)
    if (Math.abs(u / 10000 - lon) > 1e-9 || Math.abs(v / 10000 - lat) > 1e-9)
      throw Error('Outline has higher precision than the delivery format')
    out.push(u - x, v - y)
    x = u
    y = v
  }
  return out
}
export function encodeShape(shape: MultiPolygon | MultiLineString): Paths {
  return shape.type === 'MultiPolygon'
    ? { type: shape.type, coordinates: shape.coordinates.map((p) => p.map(encodePath)) }
    : { type: shape.type, coordinates: shape.coordinates.map(encodePath) }
}
function decodePath(values: number[]) {
  const points: number[][] = []
  let x = 0,
    y = 0
  for (let i = 0; i < values.length; i += 2)
    points.push([(x += values[i]) / 10000, (y += values[i + 1]) / 10000])
  return points
}
export function decodeShape(shape: Paths): MultiPolygon | MultiLineString {
  return shape.type === 'MultiPolygon'
    ? { type: shape.type, coordinates: shape.coordinates.map((p) => p.map(decodePath)) }
    : { type: shape.type, coordinates: shape.coordinates.map(decodePath) }
}
