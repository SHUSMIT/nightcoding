import { name, point } from './core/catalog'
import { pinName } from './core/mapStations'
import type { DelayPin } from './core/delays'
import type { Hit, Ink, Projection } from './mapInk'

const colours = { high: '#cc4532', usual: '#45698e', low: '#087c67' }

// Reuse the train layer's collision grid and hit testing in both renderers.
// Arrows carry the comparison even when the colours look alike.
export function drawDelays(
  c: CanvasRenderingContext2D,
  view: Projection,
  pins: DelayPin[],
  opts: Ink,
  reserve: (x: number, y: number, w: number, h: number) => boolean,
  hits: Hit[],
) {
  const { zoom, bounds, project, width, height } = view
  const compact = zoom < 5.6
  const radius = compact ? 10.5 : 12
  const w = compact ? 50 : 60
  c.save()
  for (const pin of pins) {
    const { code, level, rate } = pin
    const p = point(code)
    if (p[0] < bounds[0] || p[0] > bounds[2] || p[1] < bounds[1] || p[1] > bounds[3]) continue
    const { x, y } = project(p)
    if (x < w / 2 || x > width - w / 2 || y < radius || y > height - radius) continue
    const text = zoom < 6.8 ? pinName(code, opts.mobile ? 11 : 15) : name(code)
    const caption = compact
      ? '750 10px "Inter Variable",system-ui,sans-serif'
      : '700 12px "Inter Variable",system-ui,sans-serif'
    c.font = caption
    const extent = opts.labels ? Math.max(w, c.measureText(text).width) : w
    if (x < extent / 2 + 2 || x > width - extent / 2 - 2) continue
    if (!reserve(x, y + (opts.labels ? 7 : 0), extent + (compact ? 9 : 13), opts.labels ? 46 : 35))
      continue
    const size = radius + (opts.hover === code ? 1.5 : 0)
    c.save()
    c.shadowColor = '#02143252'
    c.shadowBlur = 5
    c.shadowOffsetY = 2
    c.fillStyle = colours[level]
    c.strokeStyle = '#ffffff'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(x - w / 2, y - size, w, size * 2, size)
    c.fill()
    c.shadowColor = 'transparent'
    c.stroke()
    c.fillStyle = '#ffffff'
    c.strokeStyle = '#ffffff'
    const iconX = compact ? x - 15 : x - 18
    c.beginPath()
    const slope = level === 'high' ? -1 : level === 'low' ? 1 : 0
    c.moveTo(iconX - 4.5, y - 3 * slope)
    c.lineTo(iconX + 4.5, y + 3 * slope)
    c.lineTo(iconX + 4.5 - (slope ? 5.8 : 3.6), y + (slope ? 2.4 * slope : -3.6))
    c.moveTo(iconX + 4.5, y + 3 * slope)
    c.lineTo(iconX + 4.5 - (slope ? 0.9 : 3.6), y + (slope ? -2.6 * slope : 3.6))
    c.stroke()
    c.font = compact
      ? '750 10.5px "Inter Variable", system-ui, sans-serif'
      : '750 12px "Inter Variable",system-ui,sans-serif'
    c.fillText(rate + '%', x + (compact ? 6 : 8), y + 0.5)
    c.restore()
    hits.push({ code, x, y, r: opts.mobile ? 18 : 15, width: w - 23, delay: pin })
    if (opts.labels) {
      const yText = y + size + 9
      c.strokeStyle = opts.dark ? '#101e2f' : '#fff'
      c.lineWidth = 3.5
      c.strokeText(text, x, yText)
      c.fillStyle = opts.dark ? '#e4efff' : '#2b4057'
      c.fillText(text, x, yText)
      hits.push({ code, x, y: yText, width: extent - 14, r: 10, delay: pin })
    }
  }
  c.restore()
}
