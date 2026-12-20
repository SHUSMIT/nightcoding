import {
  groups,
  name,
  point,
  stations,
  stationPriority,
  type Point,
  type StationRole,
} from './core/catalog'
import { run, speedText, nextStopIndex, type Run } from './core/motion'
import { drawDelays } from './delayInk'
import { drawMystery } from './mysteryInk'
import type { MysteryMarks } from './core/mystery'
import type { DelayPin } from './core/delays'
import { labels, regions } from './style'
import { trainMarker } from './markers'
import { placeMatches } from './core/placement'

export type Hit = {
  x: number
  y: number
  r: number
  train?: Run
  delay?: DelayPin
  code?: string
  width?: number
  count?: number
  size?: number
}
export type Projection = {
  width: number
  height: number
  zoom: number
  bearing: number
  bounds: [number, number, number, number]
  project: (p: Point) => { x: number; y: number }
}
export type PlaceName = { p: Point; title: string; city: boolean; rank: number }
export type Ink = {
  selected?: Run
  station?: string
  delays?: DelayPin[]
  mystery?: MysteryMarks
  visited?: string[]
  previewLegs?: import('./core/geometry').Leg[]
  me?: Point
  mark?: Point
  radius?: number
  hover?: string
  dark: boolean
  three: boolean
  runs: Run[]
  showNames: boolean
  showStations: boolean
  labels: boolean
  now: number
  places?: PlaceName[]
  captions: { x: number; y: number; label: string }[]
  filtered: boolean
  mobile: boolean
}

export function resize(canvas: HTMLCanvasElement, w: number, h: number) {
  const ratio = Math.min(window.devicePixelRatio, 2)
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.imageSmoothingQuality = 'high'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  return ctx
}
export function hitAt(hits: Hit[], px: number, py: number) {
  let best: Hit | undefined,
    d = Infinity
  for (let k = hits.length - 1; k >= 0; k--) {
    const hit = hits[k]
    const x = Math.max(0, Math.abs(hit.x - px) - (hit.width || 0) / 2)
    const dist = Math.hypot(x, hit.y - py)
    if (dist < hit.r && dist < d) {
      d = dist
      best = hit
    }
  }
  return best
}
function disk(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  edge?: string,
  width = 1.5,
) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  if (edge) {
    c.lineWidth = width
    c.strokeStyle = edge
    c.stroke()
  }
}
function stationSymbol(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  role: StationRole,
  fill: string,
  edge: string,
  halo?: string,
) {
  c.save()
  c.translate(x, y)
  c.beginPath()
  if (role === 'T') c.roundRect(-r, -r, 2 * r, 2 * r, 1.7)
  else if (role === 'J') {
    c.rotate(Math.PI / 4)
    c.roundRect(-r * 0.84, -r * 0.84, 1.68 * r, 1.68 * r, 1.1)
  } else c.arc(0, 0, r, 0, 2 * Math.PI)
  if (halo) {
    c.lineWidth = 4.8
    c.strokeStyle = halo
    c.stroke()
  }
  c.fillStyle = fill
  c.fill()
  c.strokeStyle = edge
  c.lineWidth = role === 'H' ? 1.4 : 2
  c.stroke()
  c.restore()
}
const font = (weight: number, size: number) =>
  weight + ' ' + size + 'px "Inter Variable",system-ui,sans-serif'
const smallPlaces = new Set([
  'New Delhi',
  'Mumbai',
  'Kolkata',
  'Bengaluru',
  'Chennai',
  'Hyderabad',
  'Ahmedabad',
  'Guwahati',
  'Kochi',
  'Jaipur',
  'Srinagar',
  'Kathmandu',
  'Dhaka',
])
export function railInk(canvas: HTMLCanvasElement, view: Projection, opts: Ink) {
  const { width: w, height: h, project, bounds, zoom: z, bearing: north } = view
  const { dark, mobile, three, selected: sel } = opts
  const c = resize(canvas, w, h),
    hits: Hit[] = []
  const halo = dark ? '#101d32ec' : '#ffffffef',
    accent = dark ? '#66aeff' : '#1264ed',
    ink = dark ? '#d0dff3' : '#374f68',
    base = dark ? '#17243a' : '#fff'
  const rects: number[][] = []
  function room(x: number, y: number, width: number, height: number, force = false) {
    const x1 = x - width / 2,
      y1 = y - height / 2,
      x2 = x1 + width,
      y2 = y1 + height
    if (!force) {
      for (const b of rects) if (b[2] > x1 && b[0] < x2 && b[3] > y1 && b[1] < y2) return false
    }
    rects.push([x1, y1, x2, y2])
    return true
  }
  const visible = (p: Point) =>
    p[0] >= bounds[0] && p[0] <= bounds[2] && p[1] >= bounds[1] && p[1] <= bounds[3]
  const onScreen = (x: number, y: number, b = 20) => x > -b && x < w + b && y > -b && y < h + b
  function label(title: string, x: number, y: number, color = ink, outline = 3.4) {
    c.lineWidth = outline
    c.strokeStyle = halo
    c.fillStyle = color
    c.strokeText(title, x, y)
    c.fillText(title, x, y)
  }
  if (opts.delays) drawDelays(c, view, opts.delays, opts, room, hits)
  if (opts.mystery) drawMystery(c, view, opts, room, hits)
  // Paint immediately on the fallback map and while MapLibre prepares the
  // new itinerary. Skip sub-pixel points on long journeys at country scale.
  if (opts.previewLegs) {
    const minKm = 36 / 2 ** z
    const matched = new Path2D(),
      gaps = new Path2D()
    for (const leg of opts.previewLegs) {
      const path = leg.match ? matched : gaps
      let last = -Infinity
      for (let i = 0; i < leg.xy.length; i++) {
        if (leg.ds[i] - last < minKm && i + 1 < leg.xy.length) continue
        const { x, y } = project(leg.xy[i])
        if (i === 0) path.moveTo(x, y)
        else path.lineTo(x, y)
        last = leg.ds[i]
      }
    }
    c.lineWidth = 8
    c.strokeStyle = dark ? '#102440' : '#fff'
    c.stroke(matched)
    c.stroke(gaps)
    c.lineWidth = 4.6
    c.strokeStyle = dark ? '#65b1ff' : '#1469ff'
    c.stroke(matched)
    c.setLineDash([3, 6])
    c.stroke(gaps)
    c.setLineDash([])
  }
  // Give boarding and alighting points priority over place names.
  if (opts.visited) {
    const stops = opts.visited
      .filter((code) => visible(point(code)))
      .map((code) => ({
        code,
        ...project(point(code)),
      }))
    for (const { x, y, code } of stops) {
      const r = opts.hover === code ? 8 : 6
      disk(c, x, y, r + 4, accent + '44')
      disk(c, x, y, r, '#ffb532', base, 2.5)
      room(x, y, 16, 16, true)
      hits.push({ code, x, y, r: mobile ? 17 : 13 })
    }
    for (const { x, y, code } of stops) {
      c.font = font(740, mobile ? 12 : 13)
      const title = name(code)
      const width = c.measureText(title).width + 12
      for (const dy of [-20, 20, -38, 38]) {
        if (x < width / 2 || x + width / 2 > w || !room(x, y + dy, width, 18)) continue
        label(title, x, y + dy, ink, 4)
        room(x, y, width + 12, 50, true)
        hits.push({ code, x, y: y + dy, r: 10, width })
        break
      }
    }
  }
  const focus = sel ? project(sel.position) : undefined
  if (focus && !three) room(focus.x, focus.y, 57, 57, true)
  // Filtered runs take priority over all place names, even on a phone
  // or at world zoom. The unfiltered overview keeps its normal spacing.
  const points: { x: number; y: number; train: Run }[] = []
  if (opts.filtered) {
    for (const s of opts.runs) {
      if (s.id === sel?.id || !visible(s.position)) continue
      const train = z > 11 && !s.halt ? run(s.train, s.day, opts.now, s.fix) : s
      const { x, y } = project(train.position)
      if (onScreen(x, y, 0)) points.push({ x, y, train })
    }
  }
  const matches = placeMatches(points, { width: w, height: h, zoom: z, mobile, selected: focus })
  for (const { x, y, size } of matches) room(x, y, size * 0.65, size * 0.61, true)
  if (z < 5.65 && opts.labels) {
    for (const [lon, lat, title, sea] of regions) {
      if (title === 'INDIA' && z > 5) continue
      if (z < 2.7 && sea && title !== 'Indian Ocean') continue
      if (z < 2.45 && ['AFGHANISTAN', 'MYANMAR', 'PAKISTAN'].includes(title)) continue
      if (
        mobile &&
        z < 3.7 &&
        ['BHUTAN', 'AFGHANISTAN', 'MYANMAR', 'PAKISTAN', 'TAJIKISTAN'].includes(title)
      )
        continue
      if (z < 3.3 && ['BHUTAN', 'NEPAL', 'BANGLADESH', 'SRI LANKA'].includes(title)) continue
      const { x, y } = project([lon, lat])
      c.font = sea
        ? 'italic ' + (mobile || z < 3.5 ? 12 : 16) + 'px Georgia'
        : font(650, mobile ? 9 : 11)
      c.letterSpacing = sea ? '1px' : mobile ? '1.4px' : '2.1px'
      if (!room(x, y, c.measureText(title).width + 4, 16)) continue
      if (sea) {
        c.fillStyle = dark ? '#5586b2' : '#4a88b6'
        c.fillText(title, x, y)
      } else label(title, x, y, dark ? '#a1aec6' : '#776d81', 3)
    }
    c.letterSpacing = '0px'
    for (const [lon, lat, title, min] of labels) {
      if (z < 2.8 || z < (min || 0) || (mobile && z < 3.9 && !smallPlaces.has(title))) continue
      const { x, y } = project([lon, lat])
      if (!onScreen(x, y)) continue
      c.font = font(620, mobile ? 11 : 13)
      const width = c.measureText(title).width + 5
      const side = width / 2 + 13
      const offsets = opts.filtered
        ? [
            [0, 0],
            [0, -18],
            [0, 18],
            [-side, 0],
            [side, 0],
            [-side, -14],
            [side, -14],
            [-side, 14],
            [side, 14],
            [0, -27],
            [0, 27],
          ]
        : [[0, 0]]
      for (const [dx, dy] of offsets) {
        if (dx && (x + dx - width / 2 < 5 || x + dx + width / 2 > w - 5)) continue
        if (!room(x + dx, y + dy, width, 17)) continue
        label(title, x + dx, y + dy)
        break
      }
    }
  }
  if (z >= 4 && z < 8.5 && opts.labels) {
    for (const [lon, lat, title] of [
      [77.8, 35.55, 'LADAKH'],
      [74.5, 33.4, 'JAMMU & KASHMIR'],
    ] as const) {
      if (z < 5.3 && title !== 'LADAKH') continue
      const { x, y } = project([lon, lat])
      c.letterSpacing = '1px'
      c.font = font(630, 10)
      if (room(x, y, c.measureText(title).width, 16))
        label(title, x, y, dark ? '#acb3cc' : '#796f85')
      c.letterSpacing = '0px'
    }
  }
  for (const { x, y, label: title } of opts.captions) {
    c.letterSpacing = '1.2px'
    c.font = font(700, 11)
    label(title, x, y, dark ? '#d3bee9' : '#5c5085', 4)
    room(x, y, c.measureText(title).width + 14, 27, true)
    c.letterSpacing = '0px'
  }
  if (opts.mark && opts.radius) {
    const p = opts.mark,
      { x, y } = project(p)
    const d = opts.radius / 111.195
    const rx = Math.abs(project([p[0] + d / Math.cos((p[1] * Math.PI) / 180), p[1]]).x - x)
    if (rx > 6 && rx < 8000) {
      c.setLineDash([5, 6])
      disk(c, x, y, rx, '#207afe12', dark ? '#7eb6ffc4' : '#518fedb4', 1.4)
      c.setLineDash([])
    }
  }
  if (sel && !three) {
    const stops = sel.train.stops
    stops.forEach(([code], i) => {
      if (sel.fix?.calls[i]?.skipped) return
      const p = point(code)
      if (!visible(p)) return
      const { x, y } = project(p)
      const end = i === 0 || i === stops.length - 1
      if (z < 6.2 && !end && Math.abs(i - sel.index) > 1) return
      stationSymbol(c, x, y, end ? 5.5 : 3.7, stations[code][7] || '', base, accent)
      if (end || z > 7.5) hits.push({ x, y, code, r: mobile ? 16 : 12 })
    })
  }
  // Reserve a little space for the largest hubs before packing trains. This
  // keeps their hit targets stable as moving trains arrive and leave.
  const drawn = new Set<string>()
  const stationMinimum = z < 5.55 ? 5 : z < 6.9 ? 4 : z < 8.45 ? 3 : z < 9.5 ? 2 : z < 10.5 ? 1 : 0
  function station(code: string, level = 1, active = false, stop = false) {
    if (drawn.has(code)) return
    const p = point(code)
    if (!visible(p)) return
    const { x, y } = project(p)
    if (!onScreen(x, y, 70)) return
    if (!active && focus && Math.hypot(focus.x - x, focus.y - y) < 37) return
    const role = stations[code][7] || '',
      major = level >= 3,
      hover = opts.hover === code
    if (active) {
      disk(c, x, y, 14, accent + '33')
      stationSymbol(c, x, y, 7, role, accent, '#fff')
      hits.push({ code, x, y, r: mobile ? 20 : 15 })
      room(x, y, 25, 25, true)
    } else if (!stop) {
      const marker = level === 4 ? 5.8 : major ? 5 : level === 2 ? 4.2 : level === 1 ? 3.5 : 2.5
      if (!room(x, y, major ? 19 : 14, major ? 19 : 14)) return
      stationSymbol(
        c,
        x,
        y,
        marker + (hover ? 1 : 0),
        role,
        major ? '#ffce48' : base,
        major ? '#263746' : dark ? '#a2bed8' : '#506780',
        major ? halo : undefined,
      )
      hits.push({ code, x, y, r: mobile ? 17 : 12 })
    }
    drawn.add(code)
    const short = z < 8.6 && !active && !stop
    if (!(active || stop) && (z < 7.3 || !opts.labels)) return
    const t = short ? code : name(code)
    c.font = font(
      active || stop || major ? 735 : 625,
      active ? 14 : short ? 10 : major ? 12.5 : 11.5,
    )
    const wide = c.measureText(t).width + 8
    for (const offset of active ? [-30, 30] : short ? [-15, 15] : [-17, 17, -31, 31]) {
      if (!room(x, y + offset, wide + 4, short ? 13 : 16, active)) continue
      label(t, x, y + offset, active || stop ? accent : ink, 3.8)
      hits.push({ code, x, y: y + offset, r: 10, width: wide })
      break
    }
  }
  function stationPass(hubs: boolean) {
    if (
      !opts.showStations ||
      stationMinimum > 4 ||
      (opts.mystery && (z < 6.9 || opts.mystery.options.length || opts.mystery.solution))
    )
      return
    const gap = z < 6.9 ? 100 : z < 8.45 ? 63 : z < 9.5 ? 40 : 24
    const hubsSeen: { x: number; y: number }[] = []
    for (const { code, level } of stationPriority) {
      if (level < stationMinimum || (hubs && level < 3)) break
      if (!hubs && level >= 3) continue
      const [lng, lat] = stations[code]
      if (lng < bounds[0] || lng > bounds[2] || lat < bounds[1] || lat > bounds[3]) continue
      if (hubs) {
        const p = project([lng, lat])
        if (hubsSeen.some((b) => Math.abs(b.x - p.x) < gap && Math.abs(b.y - p.y) < gap * 0.68))
          continue
        station(code, level)
        if (drawn.has(code)) hubsSeen.push(p)
      } else station(code, level)
    }
  }
  const minor: (() => void)[] = []
  if (!three) {
    if (opts.station) station(opts.station, 4, true)
    if (sel) {
      const s = sel.train.stops
      station(s[0][0], 3, false, true)
      station(s.at(-1)![0], 3, false, true)
      if (z > 6.3) station(s[nextStopIndex(sel)][0], 2, false, true)
    }
    stationPass(true)
    // The station symbol, city name and train icons share collision boxes
    // between national and street scale. Large place names can move above or
    // below a station without shifting the station's geographic position.
    if (z >= 5.65 && z < 10.5 && opts.labels) {
      const places = opts.places?.length
        ? opts.places
        : labels.map(([x, y, title]) => ({ p: [x, y] as Point, title, city: true, rank: 0 }))
      const placed = new Set<string>()
      function place(t: PlaceName) {
        if (placed.has(t.title) || !visible(t.p)) return
        const { x, y } = project(t.p)
        if (!onScreen(x, y)) return
        c.font = font(t.city ? 660 : 520, t.city ? (mobile ? 12.5 : 14) : 12)
        const width = c.measureText(t.title).width
        for (const dy of t.city ? [0, -19, 19] : [0]) {
          if (!room(x, y + dy, width + 14, 21)) continue
          label(t.title, x, y + dy, t.city ? ink : dark ? '#b1bfd1' : '#566d83', 3.8)
          placed.add(t.title)
          return
        }
      }
      for (const t of places) if (t.city) place(t)
      // Town names fill any leftover gaps after the train pass.
      for (const t of places) if (!t.city) minor.push(() => place(t))
    }
  }
  for (const { point, x, y } of matches) {
    if (Math.hypot(x - point.x, y - point.y) < 5) continue
    const color = groups[point.train.train.group].color
    c.globalAlpha = sel ? 0.35 : 0.84
    c.beginPath()
    c.moveTo(point.x, point.y)
    c.lineTo(x, y)
    c.lineWidth = 2.8
    c.strokeStyle = halo
    c.stroke()
    c.lineWidth = 1.3
    c.strokeStyle = color
    c.stroke()
    disk(c, point.x, point.y, 2.1, color, base, 1)
    c.globalAlpha = 1
  }
  function symbol(r: Run, x: number, y: number, size: number, count = 1) {
    const hover = opts.hover === r.id
    c.globalAlpha = sel && !hover ? 0.29 : 1
    hits.push({ x, y, r: mobile ? 21 : 18, train: r, count, size })
    if (count > 1) {
      const radius = (mobile ? 9.6 : 11) + (hover ? 2 : count >= 100 ? 1.6 : 0)
      const color = groups[r.train.group].color
      disk(c, x, y, radius + 1.6, halo)
      disk(c, x, y, radius, dark ? '#112137' : '#fff', color, 2)
      c.fillStyle = dark ? '#f8fbff' : '#152742'
      c.font = font(780, count >= 100 ? 9.5 : mobile ? 10.5 : 11.5)
      c.fillText(String(count), x, y + 0.35)
    } else {
      const texture = trainMarker(r.train.group, r.bearing - north)
      c.drawImage(texture, x - size / 2, y - size / 2, size, size)
    }
    if (count === 1 && opts.showNames && z >= 6.2) {
      c.font = font(720, 11)
      if (room(x, y + 23, 48, 15)) label(r.train.num, x, y + 23, ink, 3.2)
    }
    c.globalAlpha = 1
  }
  let over: (typeof matches)[number] | undefined
  for (const item of matches) {
    if (opts.hover === item.point.train.id) over = item
    else symbol(item.point.train, item.x, item.y, item.size, item.neighbours.length + 1)
  }
  if (over) symbol(over.point.train, over.x, over.y, over.size * 1.28, over.neighbours.length + 1)
  if (!opts.filtered)
    for (const s of opts.runs) {
      if (s.id === sel?.id || z < 2.5 || (s.train.group === 5 && z < 6.1)) continue
      if (!visible(s.position)) continue
      const r = z > 11 && !s.halt ? run(s.train, s.day, opts.now, s.fix) : s
      const { x, y } = project(r.position)
      if (!onScreen(x, y)) continue
      const hover = opts.hover === r.id
      const size = hover
        ? 71
        : z < 3
          ? 32
          : mobile
            ? z < 4
              ? 39
              : z < 7
                ? 47
                : 60
            : z < 5
              ? 50
              : z < 9
                ? 57
                : 69
      const padding = z < 3 ? 21 : mobile ? (z < 4 ? 25 : 32) : z < 5 ? 34 : z < 9 ? 40 : 46
      if (!room(x, y, padding, padding - 4)) continue
      symbol(r, x, y, size)
    }
  if (!three) {
    if (sel && z >= 9)
      for (const [i, [code]] of sel.train.stops.entries()) {
        if (!sel.fix?.calls[i]?.skipped) station(code, 1, false, true)
      }
    stationPass(false)
    for (const draw of minor) draw()
  }
  if (opts.me) {
    const { x, y } = project(opts.me)
    disk(c, x, y, 24, '#126bff26')
    disk(c, x, y, 8, '#1675ff', '#fff', 3)
  }
  if (opts.mark && !opts.station && (!opts.me || opts.me !== opts.mark)) {
    const { x, y } = project(opts.mark)
    disk(c, x, y, 10, '#2335572b')
    c.save()
    c.translate(x, y)
    c.fillStyle = accent
    c.strokeStyle = '#fff'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(4, -4, 13, -13, 13, -22)
    c.arc(0, -22, 13, 0, Math.PI, true)
    c.bezierCurveTo(-13, -13, -4, -4, 0, 0)
    c.fill()
    c.stroke()
    disk(c, 0, -22, 4.8, '#fff')
    c.restore()
  }
  if (sel && focus && onScreen(focus.x, focus.y, 65)) {
    const { x, y } = focus
    if (!three) {
      disk(c, x, y, 32, '#1b74ff28')
      disk(c, x, y, 26, base, accent, 3)
      c.drawImage(trainMarker(sel.train.group, sel.bearing - north), x - 36, y - 36, 72, 72)
      const text =
        sel.train.num + (sel.halt || !sel.speedKnown ? '' : '  ·  ' + speedText(sel) + ' km/h')
      c.font = font(710, 11)
      const wid = c.measureText(text).width + 19,
        ty = y > 130 ? y - 47 : y + 47
      c.fillStyle = dark ? '#1979ed' : '#143056'
      c.beginPath()
      c.roundRect(x - wid / 2, ty - 11, wid, 23, 9)
      c.fill()
      c.fillStyle = '#fff'
      c.fillText(text, x, ty + 0.4)
      hits.push({ x, y: ty, width: wid, r: 12, train: sel })
    }
    hits.push({ x, y, r: three ? 17 : 29, train: sel })
  }
  return hits
}

export function motionCues(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  hits: Hit[],
  selected: string | undefined,
  z: number,
  north: number,
  dark: boolean,
  now: number,
) {
  const c = resize(canvas, w, h)
  if (z >= 10) return
  for (const { x, y, train: r, count, size } of hits) {
    if (!r || (count && count > 1) || r.halt || (selected && r.id !== selected)) continue
    const phase = (now / 2600 + (Number.parseInt(r.train.num) % 97) / 97) % 1
    if (phase > 0.79) continue
    const fade = Math.sin((phase * Math.PI) / 0.79)
    c.save()
    c.translate(x, y)
    c.rotate(((r.bearing - north) * Math.PI) / 180)
    c.translate(
      0,
      -(
        (r.id === selected ? 31 : size ? size * 0.335 : w < 720 ? 14 : z < 5 ? 15 : 19) +
        phase * 18
      ),
    )
    c.globalAlpha = 0.88 * fade
    c.beginPath()
    c.moveTo(-3, 1.7)
    c.lineTo(0, -1.5)
    c.lineTo(3, 1.7)
    c.lineWidth = 4
    c.strokeStyle = dark ? '#0a1529' : 'white'
    c.stroke()
    c.lineWidth = 2.1
    c.strokeStyle = groups[r.train.group].color
    c.stroke()
    c.restore()
  }
}
