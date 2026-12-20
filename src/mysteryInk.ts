import { name, point, stationPriority, stations } from './core/catalog'
import { overviewStations, pinName } from './core/mapStations'
import type { Hit, Ink, Projection } from './mapInk'

// Pin the selection before placing city names, just as we do for a route.
// A dashed connector is the distance between guesses, never a rail alignment.
export function drawMystery(
  c: CanvasRenderingContext2D,
  view: Projection,
  opts: Ink,
  reserve: (x: number, y: number, w: number, h: number, force?: boolean) => boolean,
  hits: Hit[],
) {
  const { pick, solution, options } = opts.mystery!
  const { project, width, height, zoom } = view
  c.save()
  if (solution && pick && solution !== pick) {
    const a = project(point(solution)),
      b = project(point(pick))
    c.save()
    c.strokeStyle = opts.dark ? '#e1edff' : '#405974'
    c.setLineDash([4, 5])
    c.lineWidth = 2.2
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.lineTo(b.x, b.y)
    c.stroke()
    c.restore()
  }
  const choices = solution ? [solution, pick] : [pick, ...options]
  const overview = !solution && !options.length && zoom < 6.9
  if (overview) choices.push(...overviewStations)
  if (overview)
    for (const s of stationPriority) {
      if (s.level < (zoom < 4.8 ? 4 : 3)) break
      choices.push(s.code)
    }
  const drawn = new Set<string>()
  for (const code of choices) {
    if (!code || !stations[code] || drawn.has(code)) continue
    drawn.add(code)
    const { x, y } = project(point(code))
    if (x < 0 || x > width || y < 0 || y > height) continue
    const chosen = pick === code,
      answer = code === solution
    const option = options.indexOf(code)
    const focus = chosen || answer || option >= 0
    const colour = answer
      ? '#008366'
      : chosen
        ? '#1265dc'
        : option >= 0
          ? '#b95816'
          : opts.dark
            ? '#284059'
            : '#fff'
    const ink = focus || opts.dark ? '#fff' : '#29435d'
    const size = focus ? 13 : 10
    c.font = (focus ? '750 11px' : '680 10.5px') + ' "Inter Variable", system-ui, sans-serif'
    const title =
      (option >= 0 ? 'ABCD'[option] + '  ·  ' : '') +
      (option >= 0 && opts.mobile
        ? code
        : focus && !opts.mobile
          ? name(code)
          : pinName(code, opts.mobile ? 12 : 16))
    const w = c.measureText(title).width + size * 1.55
    const sign = solution && chosen && !answer ? 1 : -1
    const yy = y + sign * (size + 9)
    const xx = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, x))
    if (!reserve(xx, yy - sign * 4, w + (focus ? 5 : 12), size * 2 + 17, focus)) continue
    c.save()
    c.fillStyle = colour
    c.strokeStyle = focus ? '#fff' : opts.dark ? '#829dbb' : '#99abc0'
    c.lineWidth = focus ? 1.75 : 1.2
    c.shadowColor = '#02132752'
    c.shadowBlur = 6
    c.shadowOffsetY = 2
    c.beginPath()
    c.roundRect(xx - w / 2, yy - size, w, 2 * size, size)
    c.fill()
    c.shadowColor = 'transparent'
    c.stroke()
    c.beginPath()
    c.arc(x, y, focus ? 4 : 3, 0, Math.PI * 2)
    c.fillStyle = focus ? colour : '#f9c542'
    c.fill()
    c.stroke()
    c.fillStyle = ink
    c.fillText(title, xx, yy + 0.4)
    c.restore()
    hits.push(
      { code, x: xx, y: yy, r: opts.mobile ? 18 : 15, width: w - 17 },
      { code, x, y, r: 12 },
    )
  }
  c.restore()
}
