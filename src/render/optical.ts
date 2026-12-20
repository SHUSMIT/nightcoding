import type { Projection } from './geography'
import catalog from './imagery.json'

// Two versions of real, north-up, optical imagery. Prefer our local 2025
// Copernicus coverage. Elsewhere, use the CC BY 4.0 2016 layer only. No keys,
// offline packs, or requests for an entire route. Cache just a few nearby tiles.
const available = new Set(catalog)
const publicWMTS = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/'
export const opticalWidth = 6800

export type SourceYear = 2016 | 2025
export type Overhead = { canvas: HTMLCanvasElement; year: SourceYear }
type Plate = { x: number; y: number; url: string; distance: number }
type Layer = { year: SourceYear; size: number; x: number; y: number; plates: Plate[] }

const cache = new Map<string, Promise<HTMLImageElement | undefined>>()
let lastPublic = 0
function acquire(url: string) {
  const known = cache.get(url)
  if (known) {
    cache.delete(url)
    cache.set(url, known)
    return known
  }
  const task = (async () => {
    if (url.startsWith(publicWMTS)) {
      // Stagger small foreground requests on the shared public service.
      const now = performance.now()
      const start = Math.max(lastPublic + 115, now)
      lastPublic = start
      if (start > now) await new Promise((done) => setTimeout(done, start - now))
    }
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4800),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/'))
      throw Error('Unavailable imagery')
    const blob = await response.blob()
    if (blob.size > 2_000_000) throw Error('Unexpected satellite tile')
    const src = URL.createObjectURL(blob)
    try {
      const img = new Image()
      img.src = src
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(src)
    }
  })().catch(() => {
    if (cache.get(url) === task) cache.delete(url)
    return undefined
  })
  cache.set(url, task)
  while (cache.size > 10) cache.delete(cache.keys().next().value!)
  return task
}

function coverage({ origin, units }: Projection, year: SourceYear): Layer {
  const local = year === 2025
  const n = local ? 4096 : 8192
  const x = origin.x * n,
    y = origin.y * n
  const size = opticalWidth * units * n
  const plates: Plate[] = []
  const extent = size / 2
  for (let u = Math.floor(x - extent); u < x + extent; u++)
    for (let v = Math.floor(y - extent); v < y + extent; v++) {
      if (local && !available.has(u * n + v)) continue
      const dx = Math.max(0, Math.abs(x - u - 0.5) - 0.5)
      const dy = Math.max(0, Math.abs(y - v - 0.5) - 0.5)
      const distance = Math.hypot(dx, dy)
      if (distance > extent) continue
      const url = local
        ? '/earth/25q4/' + u + '-' + v + '.webp'
        : publicWMTS + '13/' + v + '/' + u + '.jpg'
      plates.push({ x: u, y: v, url, distance })
    }
  plates.sort((a, b) => a.distance - b.distance)
  return { year, x, y, size, plates }
}

async function stitch(
  { year, x, y, size, plates }: Layer,
  compact: boolean,
): Promise<Overhead | undefined> {
  if (!plates.length || plates[0].distance !== 0) return
  const samples = await Promise.all(plates.map((cell) => acquire(cell.url)))
  if (!samples[0]) return
  const canvas = document.createElement('canvas')
  const width = year === 2025 ? (compact ? 640 : 768) : 448
  canvas.width = canvas.height = width
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // Web Mercator y increases south, our world y increases north. The
  // CanvasTexture upload flips the canvas once, right side up in world UVs.
  const factor = width / size
  for (let i = 0; i < plates.length; i++) {
    const img = samples[i]
    if (!img) continue
    const tile = plates[i]
    const u = Math.round(width / 2 + (tile.x - x) * factor)
    const v = Math.round(width / 2 + (tile.y - y) * factor)
    const right = Math.round(width / 2 + (tile.x + 1 - x) * factor)
    const bottom = Math.round(width / 2 + (tile.y + 1 - y) * factor)
    ctx.drawImage(img, u, v, right - u, bottom - v)
  }
  return { canvas, year }
}

export async function overhead(axis: Projection, compact: boolean) {
  try {
    return (
      (await stitch(coverage(axis, 2025), compact)) ?? (await stitch(coverage(axis, 2016), compact))
    )
  } catch {
    // Stale catalogue, missing CORS or a lost connection must never block a ride.
    return undefined
  }
}
