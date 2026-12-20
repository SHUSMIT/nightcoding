import { clamp } from '../core/geometry'
import type { LocalTrack } from './track'

// Same public sources as the main map. Cache a handful of recently viewed
// cells, retaining no location history between page loads.
const openMap = 'https://tiles.openfreemap.org'
const terrarium = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
const scale = (z: number) => 2 ** z
const terrainZoom = 12,
  streetZoom = 14
type DataTile<T> = { x: number; y: number; tile: T }
type TileIndex = { x: number; y: number; z: number }
type Elevation = Float32Array
export type Sheet = DataTile<Uint8Array>
export type Field = { sheets: Sheet[]; height?: (x: number, y: number) => number }
function ids(axis: LocalTrack, z: number, r: number) {
  const { origin, units } = axis,
    resolution = scale(z)
  const size = r * units,
    items: TileIndex[] = []
  for (let x = Math.floor((origin.x - size) * resolution); x <= (origin.x + size) * resolution; x++)
    for (
      let y = Math.floor((origin.y - size) * resolution);
      y <= (origin.y + size) * resolution;
      y++
    )
      items.push({ x, y, z })
  return items
}
function recent<T>(size: number, get: (id: TileIndex) => Promise<T>) {
  const cache = new Map<string, Promise<DataTile<T> | undefined>>()
  return (id: TileIndex) => {
    const { x, y, z } = id,
      key = [z, x, y].join('/')
    const stored = cache.get(key)
    if (stored) {
      cache.delete(key)
      cache.set(key, stored)
      return stored
    }
    const request = get(id)
      .then((tile) => ({ x, y, tile }))
      .catch(() => {
        if (cache.get(key) === request) cache.delete(key)
        return undefined
      })
    if (cache.size >= size) cache.delete(cache.keys().next().value!)
    cache.set(key, request)
    return request
  }
}
async function fetchTile(url: string, retry = false): Promise<Response> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(retry ? 7300 : 4600) })
    if (response.ok) return response
    if (response.status < 500) return Promise.reject(Error('Missing map tile'))
  } catch {
    // A stalled read should not permanently turn this window into generic scenery.
  }
  if (!retry && navigator.onLine) return fetchTile(url, true)
  throw Error('No map tile')
}

let tileJSON: Promise<string> | undefined
async function source() {
  if (!tileJSON)
    tileJSON = fetchTile(openMap + '/planet')
      .then((r) => r.json())
      .then((data) => {
        const path: string = data.tiles[0]
        if (!path.startsWith(openMap + '/')) throw Error('Unexpected map host')
        return path
      })
      .catch((e) => {
        tileJSON = undefined
        throw e
      })
  return tileJSON
}
const streets = recent(10, async ({ x, y, z }) => {
  const path = (await source())
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y))
  const data = await (await fetchTile(path)).arrayBuffer()
  return new Uint8Array(data)
})
const relief = recent(12, async ({ x, y, z }) => {
  const file = await (await fetchTile([terrarium, z, x, y].join('/') + '.png')).blob()
  const bitmap = await createImageBitmap(file, { colorSpaceConversion: 'none' })
  const surface = document.createElement('canvas')
  surface.width = surface.height = 256
  const ctx = surface.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const raw = ctx.getImageData(0, 0, 256, 256).data
  const metres = new Float32Array(256 * 256)
  for (let i = 0; i < metres.length; i++)
    metres[i] = raw[i * 4] * 256 + raw[i * 4 + 1] + raw[i * 4 + 2] / 256 - 32768
  return metres
})

function heights(axis: LocalTrack, tiles: DataTile<Elevation>[]) {
  const resolution = scale(terrainZoom) * 256
  const px = axis.origin.x * resolution,
    py = axis.origin.y * resolution,
    step = axis.units * resolution
  const lookup = (x: number, y: number) => tiles.find((t) => t.x === x >> 8 && t.y === y >> 8)
  const primary = lookup(px, py)
  if (!primary) return
  function cell(x: number, y: number) {
    const block = lookup(x, y) ?? primary!
    const col = clamp(x - block.x * 256, 0, 255),
      row = clamp(y - block.y * 256, 0, 255)
    return block.tile[row * 256 + col]
  }
  return (x: number, y: number) => {
    const u = px + step * x - 0.5,
      v = py - step * y - 0.5,
      a = Math.floor(u),
      b = Math.floor(v),
      f = u - a,
      g = v - b
    return (
      (cell(a, b) * (1 - f) + cell(a + 1, b) * f) * (1 - g) +
      (cell(a, b + 1) * (1 - f) + cell(a + 1, b + 1) * f) * g
    )
  }
}
// The terrain grid extends a little over 3.2 km each way, wider than
// the detailed street map. Include the neighbouring DEM cells right up
// to the horizon so ridges don't turn into flat streaks at tile edges.
export async function fetchField(axis: LocalTrack, progress?: (f: Field) => void): Promise<Field> {
  const reliefTiles: DataTile<Elevation>[] = []
  const map: Sheet[] = []
  const snapshot = () => ({ sheets: [...map], height: heights(axis, [...reliefTiles]) })
  await Promise.all([
    ...ids(axis, terrainZoom, 3420).map(async (id) => {
      const tile = await relief(id)
      if (tile) {
        reliefTiles.push(tile)
        progress?.(snapshot())
      }
    }),
    ...ids(axis, streetZoom, 940).map(async (id) => {
      const tile = await streets(id)
      if (tile) {
        map.push(tile)
        progress?.(snapshot())
      }
    }),
  ])
  // Reproducible layer order at the overlap between adjacent tiles.
  map.sort((a, b) => a.y - b.y || a.x - b.x)
  return snapshot()
}
export type Projection = { origin: { x: number; y: number }; units: number }
export function extent(axis: Projection, { x, y }: Sheet) {
  const metre = 1 / (scale(streetZoom) * axis.units)
  return {
    left: x * metre - axis.origin.x / axis.units,
    top: axis.origin.y / axis.units - y * metre,
    metre,
  }
}
