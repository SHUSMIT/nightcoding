import * as T from 'three'
import type { LocalTrack } from './track'
import type { Field, Sheet } from './geography'
import { paintBase, span, type Raster, type Request } from './paint'
export type { Footprint } from './paint'
const { min, max, round } = Math

function request(axis: LocalTrack, sheets: Sheet[], compact: boolean, dry: boolean): Request {
  const { x, y } = axis.origin
  return { axis: { origin: { x, y }, units: axis.units }, sheets, compact, dry }
}
function climate(axis: LocalTrack, field: Field) {
  const { lat, lng } = axis.origin.toLngLat()
  return lng < 76.8 && lat > 19.3 && lat < 31 && (field.height?.(0, 0) ?? 0) < 930
}

// Paint roads and footprints away from the animation loop. Send only the
// projection and a few vector tiles, never the train's full network.
export function painter() {
  let job = 0,
    worker: Worker | undefined
  const queued = new Map<number, (r?: Raster) => void>()
  function stop() {
    worker?.terminate()
    worker = undefined
    for (const done of queued.values()) done()
    queued.clear()
  }
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas === 'function') {
    try {
      worker = new Worker(new URL('./land.worker.ts', import.meta.url), { type: 'module' })
      worker.onerror = stop
      worker.onmessage = ({ data }) => {
        queued.get(data.id)?.(data.raster)
        queued.delete(data.id)
      }
    } catch {
      stop()
    }
  }
  function draw(axis: LocalTrack, field: Field, compact: boolean) {
    return new Promise<Raster | undefined>((resolve) => {
      if (!worker || !field.sheets.length) {
        resolve(undefined)
        return
      }
      const id = ++job,
        params = request(axis, field.sheets, compact, climate(axis, field))
      const timeout = window.setTimeout(() => {
        queued.delete(id)
        resolve(undefined)
      }, 1900)
      queued.set(id, (r) => {
        clearTimeout(timeout)
        resolve(r)
      })
      try {
        worker.postMessage({ id, params })
      } catch {
        stop()
      }
    })
  }
  return { draw, stop }
}
export function groundPlan(axis: LocalTrack, field: Field, compact: boolean, prepared?: Raster) {
  const { footprints, railways, image } =
    prepared ?? paintBase(request(axis, field.sheets, compact, climate(axis, field)))
  const pixels = image.data
  const canvas = document.createElement('canvas'),
    n = image.width
  canvas.width = canvas.height = n
  // Reuse alpha as a cartographic detail mask. The shader keeps track,
  // street and shoreline edges sharp, while actual imagery replaces the
  // illustrated farmland. RGB still describes the fallback if tiles fail.
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    const water = b > r + 14 && b > g
    const paving =
      (r === 151 && g === 142) ||
      (r === 180 && g === 168) ||
      (r === 142 && g === 137) ||
      (r === 202 && g === 165) ||
      (r === 219 && g === 197)
    pixels[i + 3] = paving ? 214 : water ? 140 : r === 180 && g === 157 ? 102 : 26
  }
  const ctx = canvas.getContext('2d')!
  ctx.putImageData(image, 0, 0)
  const perMetre = n / span
  ctx.setTransform(perMetre, 0, 0, -perMetre, n / 2, n / 2)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const kind = (x: number, y: number) => {
    const u = round(n * 0.5 + x * perMetre),
      v = round(n * 0.5 - y * perMetre)
    if (min(u, v) < 0 || max(u, v) >= n) return 'outside'
    const i = (v * n + u) * 4,
      r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    // Rail yards and track ballast have their own fill colours. Keep
    // plants and buildings out even when the ground is otherwise empty.
    if (
      (r === 186 && g === 172 && b === 156) ||
      (r === 180 && g === 168 && b === 153) ||
      (r === 151 && g === 142 && b === 128)
    )
      return 'rail'
    return b > r + 14 && b > g
      ? 'water'
      : b > g - 16 && r < 165
        ? 'road'
        : r > g + 14 && b > 120
          ? 'stone'
          : g > r + 30
            ? 'wood'
            : 'field'
  }
  // Fade the atlas to a muted colour at the edge. The rendering distance
  // falls off well before the edge of the underlying terrain mesh.
  const mist = ctx.createRadialGradient(0, 0, span * 0.39, 0, 0, span * 0.5)
  mist.addColorStop(0, '#75916100')
  mist.addColorStop(1, '#759161')
  ctx.fillStyle = mist
  ctx.fillRect(-span / 2, -span / 2, span, span)
  function shadow(x: number, y: number, r: number, h = r, opacity = 0.38) {
    if (r < 0.5) return
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(r, h)
    const shade = ctx.createRadialGradient(0, 0, 0.19, 0, 0, 1)
    shade.addColorStop(0, 'rgba(33,32,22,' + opacity + ')')
    shade.addColorStop(1, 'rgba(33,32,22,0)')
    ctx.fillStyle = shade
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, span, kind, shadow, footprints, railways, ctx }
}
export type Plan = ReturnType<typeof groundPlan>
