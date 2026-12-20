import { groups } from './core/catalog'

// Render a tiny orthographic locomotive for each heading. The roof follows
// the track while the shadow and the direction of the light stay fixed.
const cache = new Map<number, HTMLCanvasElement>()
export function trainMarker(group: number, heading: number) {
  const step = ((Math.round(heading / 5) % 72) + 72) % 72
  const key = group * 72 + step
  const saved = cache.get(key)
  if (saved) return saved

  const tile = document.createElement('canvas')
  tile.width = tile.height = 168
  const ctx = tile.getContext('2d')!
  const theta = (step * Math.PI) / 36
  const sn = Math.sin(theta),
    cs = Math.cos(theta)
  const paint = groups[group].color
  const ink = '#142e47'
  const white = '#f6fbff'
  const express = group === 0
  const cabin = express ? 6 : 8
  const side = sn >= 0 ? 1 : -1
  const light = ctx.createLinearGradient(0, -15, 2, 14)
  light.addColorStop(0, '#ffffff80')
  light.addColorStop(0.6, '#ffffff12')
  light.addColorStop(1, '#00052c26')
  type Vertex = [number, number, number]
  const screen = ([x, y, z]: Vertex): [number, number] => [
    x * sn + y * cs,
    (-x * cs + y * sn) * 0.89 - z + 3.7,
  ]
  function face(color: string | CanvasGradient, ...points: Vertex[]) {
    ctx.beginPath()
    ctx.moveTo(...screen(points[0]))
    for (const p of points.slice(1)) ctx.lineTo(...screen(p))
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = 0.32
    ctx.strokeStyle = color
    ctx.stroke()
  }
  ctx.scale(3, 3)
  ctx.translate(28, 28)
  ctx.lineJoin = 'round'
  function wall(x1: number, x2: number, y: number, z1: number, z2: number, col: string) {
    face(col, [x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2])
  }
  function roof(x1: number, x2: number, w: number, z: number, col: string | CanvasGradient) {
    face(col, [x1, -w, z], [x1, w, z], [x2, w, z], [x2, -w, z])
  }
  const flank = side * 5.7
  for (const x of [-11, 8]) {
    wall(x - 3, x + 3, flank * 0.83, -2, 1, ink)
    wall(x - 2, x + 2, flank * 0.84, -1.7, -0.35, '#50637a')
  }
  if (cs > 0) {
    face(ink, [-16, -5.6, 0], [-16, 5.6, 0], [-16, 5.6, 8], [-16, -5.6, 8])
    face(paint, [-16, -5.3, 2], [-16, 5.3, 2], [-16, 5.3, 7], [-16, -5.3, 7])
  }
  wall(-16, cabin, flank, 0, 8, paint)
  face(paint, [cabin, flank, 0], [14, flank, 0], [16, flank, 3], [cabin, flank, 8])
  wall(-16, 14, flank, 0, 1.2, ink)
  wall(-16, 14, flank, 2, 3.3, white)
  for (const x of [-14, -9, -4, 1]) wall(x, x + 3.7, flank, 4.1, 7, ink)
  face(ink, [cabin - 2, flank, 7.5], [cabin, flank, 7.5], [14, flank, 4], [cabin - 2, flank, 4])
  if (cs < 0) {
    face(paint, [14, -5.7, 0], [14, 5.7, 0], [16, 5, 3], [16, -5, 3])
    face(ink, [14, -5.7, 0], [14, 5.7, 0], [15, 5.4, 1], [15, -5.4, 1])
  }
  // Slanted windscreen and the projecting nose make the heading legible.
  roof(-16, cabin, 5.7, 8, paint)
  roof(-16, cabin, 5.7, 8, light)
  roof(-14, cabin - 1, 3.3, 8.15, express ? white : '#f4f8fb')
  roof(-11, 2, 2.2, 8.3, '#859bae')
  for (const x of [-10, -7, -4, -1]) roof(x, x + 1, 2.4, 8.4, '#d5e0e7')
  roof(3, cabin - 2, 3.3, 8.3, paint)
  face(paint, [cabin, -5.7, 8], [cabin, 5.7, 8], [17, 4.6, 3], [17, -4.6, 3])
  face(ink, [cabin, -4.9, 8.1], [cabin, 4.9, 8.1], [14, 4.3, 4.5], [14, -4.3, 4.5])
  if (!express)
    face('#c1d3de', [cabin, -0.4, 8.1], [cabin, 0.4, 8.1], [14, 0.4, 4.5], [14, -0.4, 4.5])
  for (const y of [-3, 3])
    face('#fff9cf', [14, y - 1, 4], [14, y + 1, 4], [16, y + 1, 3], [16, y - 1, 3])
  const result = document.createElement('canvas')
  result.width = result.height = 168
  const out = result.getContext('2d')!
  for (let i = 0; i < 16; i++)
    out.drawImage(tile, Math.sin((i * Math.PI) / 8) * 4.1, Math.cos((i * Math.PI) / 8) * 4.1)
  out.globalCompositeOperation = 'source-in'
  out.fillStyle = '#ffffff'
  out.fillRect(0, 0, 168, 168)
  out.globalCompositeOperation = 'source-over'
  out.drawImage(tile, 0, 0)
  ctx.resetTransform()
  ctx.clearRect(0, 0, 168, 168)
  ctx.shadowColor = '#132d4e6b'
  ctx.shadowBlur = 7
  ctx.shadowOffsetY = 5
  ctx.drawImage(result, 0, 0)
  if (cache.size > 224) cache.delete(cache.keys().next().value!)
  cache.set(key, tile)
  return tile
}
