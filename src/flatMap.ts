import { resize, railInk, hitAt, motionCues, type Hit } from './mapInk'
import type { MapAPI, MapProps, MapTarget, Pose } from './MapStage'
import type { Point } from './core/catalog'
import { route, clamp } from './core/geometry'
import { instant } from './core/time'
import borders from './overview.json'
import type { MultiPolygon, MultiLineString } from 'geojson'
const unit = Math.PI / 180
const ordinate = (lat: number) => Math.asinh(Math.tan(clamp(lat, -84, 84) * unit)) / unit
const latitude = (v: number) => Math.atan(Math.sinh(v * unit)) / unit
const paths = new Map<string, Path2D>()
function shape(key: keyof typeof borders) {
  if (paths.has(key)) return paths.get(key)!
  const path = new Path2D()
  for (const part of borders[key]) {
    path.moveTo(part[0], part[1])
    for (let j = 2; j < part.length; j += 2) path.lineTo(part[j], part[j + 1])
  }
  paths.set(key, path)
  return path
}
export function overview(key: keyof typeof borders): MultiPolygon | MultiLineString {
  const parts = borders[key].map((row) => {
    const line: number[][] = []
    for (let i = 0; i < row.length; i += 2)
      line.push([row[i] / 100 + 80, latitude(row[i + 1] / 100 + 24)])
    return line
  })
  if (key === 'land' || key === 'india')
    return { type: 'MultiPolygon', coordinates: parts.filter((p) => p.length >= 4).map((p) => [p]) }
  return { type: 'MultiLineString', coordinates: parts }
}
export function atlas(
  canvas: HTMLCanvasElement,
  project: (p: Point) => { x: number; y: number },
  zoom: number,
  dark: boolean,
  angle: number,
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const c = resize(canvas, w, h)
  c.save()
  c.fillStyle = dark ? '#0b233b' : '#acdaf6'
  c.fillRect(0, 0, w, h)
  const ref = project([80, latitude(24)])
  c.translate(ref.x, ref.y)
  c.rotate(-angle * unit)
  const ratio = (512 * 2 ** zoom) / 36000
  c.scale(ratio, -ratio)
  c.fillStyle = dark ? '#283645' : '#f6f5ed'
  c.fill(shape('land'))
  c.fillStyle = dark ? '#203949' : '#f8f8f4'
  c.fill(shape('india'))
  c.strokeStyle = dark ? '#837ba2' : '#9c94a5'
  c.lineWidth = 0.85 / ratio
  c.stroke(shape('borders'))
  c.lineWidth = clamp(zoom * 0.2, 0.7, 1.6) / ratio
  c.setLineDash([3.2 / ratio, 2 / ratio])
  c.stroke(shape('states'))
  c.setLineDash([])
  c.strokeStyle = dark ? '#bcaddf' : '#776696'
  c.lineWidth = clamp(zoom * 0.4, 1.3, 3) / ratio
  c.stroke(shape('india'))
  c.restore()
}

export type FlatController = MapAPI & {
  draw: () => void
  focus: (t: MapTarget) => void
  zoomBy: (d: number) => void
  dispose: () => void
}
type Initial = Pick<Pose, 'zoom' | 'center'> & {
  padding: { left: number; top: number; right: number; bottom: number }
}

// An interactive 2D map for people who have hardware acceleration disabled.
export function flatMap(
  node: HTMLDivElement,
  base: HTMLCanvasElement,
  ink: HTMLCanvasElement,
  arrows: HTMLCanvasElement,
  props: () => MapProps,
  initial: () => Initial,
): FlatController {
  const p = initial()
  let center = p.center,
    zoom = p.zoom,
    hits: Hit[] = [],
    raf = 0,
    time = 0
  const origin = () => {
    const { padding: q } = initial()
    return [(node.clientWidth + q.left - q.right) / 2, (node.clientHeight + q.top - q.bottom) / 2]
  }
  const toPoint = (x: number, y: number): Point => {
    const [cx, cy] = origin(),
      scale = (512 * 2 ** zoom) / 360
    return [center[0] + (x - cx) / scale, latitude(ordinate(center[1]) - (y - cy) / scale)]
  }
  function draw() {
    const a = props(),
      w = node.clientWidth,
      h = node.clientHeight
    if (a.follow && a.selected) center = a.selected.position
    const [cx, cy] = origin(),
      scale = (512 * 2 ** zoom) / 360
    const project = ([x, y]: Point) => ({
      x: cx + (x - center[0]) * scale,
      y: cy + (ordinate(center[1]) - ordinate(y)) * scale,
    })
    atlas(base, project, zoom, a.dark, 0)
    hits = railInk(
      ink,
      {
        width: w,
        height: h,
        zoom,
        bearing: 0,
        project,
        bounds: [...toPoint(0, h), ...toPoint(w, 0)],
      },
      {
        captions: [],
        dark: a.dark,
        showStations: !!a.mystery || (!a.delays && !a.passport && a.settings.stations),
        visited: a.passport?.ends,
        previewLegs: a.passport?.legs ?? (a.selected && route(a.selected.train).legs),
        delays: a.delays,
        mystery: a.mystery,
        filtered: a.filtered,
        labels: a.settings.labels,
        showNames: a.settings.labels,
        now: instant(a.clock),
        runs: a.runs,
        mobile: a.small,
        station: a.station,
        selected: a.selected,
        three: false,
        me: a.me,
        mark: a.mark,
        radius: a.radius,
      },
    )
  }
  const pose = (): Pose => ({ center, zoom, pitch: 0, bearing: 0 })
  function focus(t: MapTarget) {
    if (t.kind === 'point') {
      center = t.p
      zoom = Math.min(t.z, 14)
    }
    if (t.kind === 'home') {
      const home = initial()
      center = home.center
      zoom = home.zoom
    }
    if (t.kind === 'pose') {
      center = t.value.center
      zoom = t.value.zoom
    }
    if (t.kind === 'route' || t.kind === 'passport') {
      let left = Infinity,
        right = -Infinity,
        top = -Infinity,
        bottom = Infinity
      for (const l of t.kind === 'passport' ? t.legs : route(t.train).legs)
        for (const [x, y] of l.xy) {
          left = Math.min(x, left)
          right = Math.max(x, right)
          bottom = Math.min(y, bottom)
          top = Math.max(y, top)
        }
      center = [(left + right) / 2, latitude((ordinate(top) + ordinate(bottom)) / 2)]
      const { padding: q } = initial()
      zoom = clamp(
        Math.log2(
          Math.max(
            100,
            Math.min(
              (innerWidth - q.left - q.right - 100) / (right - left),
              (innerHeight - q.top - q.bottom - 98) / (ordinate(top) - ordinate(bottom)),
            ) * 360,
          ) / 512,
        ),
        1.5,
        12,
      )
    }
    draw()
  }
  let last: { x: number; y: number; drift: boolean } | undefined
  const press = (e: PointerEvent) => {
    if (e.button !== 0) return
    node.setPointerCapture(e.pointerId)
    last = { x: e.clientX, y: e.clientY, drift: false }
  }
  const move = (e: PointerEvent) => {
    if (!last) return
    const dx = last.x - e.clientX,
      dy = last.y - e.clientY
    if (!last.drift && Math.hypot(dx, dy) < 4) return
    if (!last.drift) props().onGesture()
    const [x, y] = origin()
    center = toPoint(x + dx, y + dy)
    last = { x: e.clientX, y: e.clientY, drift: true }
    draw()
  }
  const cancel = () => {
    last = undefined
  }
  const tap = (e: PointerEvent) => {
    if (!last || e.button !== 0) return
    const moved = last.drift
    cancel()
    if (moved) return
    const a = props()
    if (a.placing) {
      a.onPlace(toPoint(e.clientX, e.clientY))
      return
    }
    const hit = hitAt(hits, e.clientX, e.clientY)
    if (hit?.train && (hit.count ?? 0) > 1) {
      a.onGesture()
      center = hit.train.position
      zoomBy(2.25)
    } else if (hit?.train) a.pick(hit.train)
    else if (hit?.code) a.openStation(hit.code)
    else if (a.mystery && !a.mystery.solution) a.onPlace(toPoint(e.clientX, e.clientY))
    else a.dismiss()
  }
  const zoomBy = (d: number) => {
    zoom = clamp(zoom + d, 1.8, 14)
    draw()
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    zoomBy(-clamp(e.deltaY / 300, -1, 1))
  }
  const menu = (e: MouseEvent) => {
    e.preventDefault()
    if (!props().delays && !props().mystery && !props().passport)
      props().onPlace(toPoint(e.clientX, e.clientY))
  }
  const abort = new AbortController(),
    opts = { signal: abort.signal }
  node.style.touchAction = 'none'
  node.addEventListener('pointerdown', press, opts)
  node.addEventListener('pointerup', tap, opts)
  node.addEventListener('pointercancel', cancel, opts)
  node.addEventListener('pointermove', move, opts)
  node.addEventListener('wheel', wheel, { ...opts, passive: false })
  node.addEventListener('contextmenu', menu, opts)
  window.addEventListener('resize', draw, opts)
  const animate = (now: number) => {
    raf = requestAnimationFrame(animate)
    if (now - time < 80 || document.hidden) return
    time = now
    if (zoom >= 10 || !props().clock.rate) {
      if (arrows.width) arrows.width = 0
      return
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      motionCues(
        arrows,
        node.clientWidth,
        node.clientHeight,
        hits,
        props().selected?.id,
        zoom,
        0,
        props().dark,
        now,
      )
  }
  raf = requestAnimationFrame(animate)
  return {
    pose,
    center: () => center,
    zoom: () => zoom,
    draw,
    focus,
    zoomBy,
    dispose() {
      abort.abort()
      cancelAnimationFrame(raf)
      node.style.touchAction = ''
    },
  }
}
