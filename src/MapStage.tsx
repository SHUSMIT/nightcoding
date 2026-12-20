import type * as GeoJSON from 'geojson'
import type { Map as GLMap, GeoJSONSource } from 'maplibre-gl'
import { phoneOverview } from './core/framing'
import { readBundle } from './core/catalog'
import { decodeShape, type Outlines } from './core/outline'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Minus, Plus, LocateFixed, Compass, MapPinned, MapPinPlus, Navigation2 } from 'lucide-react'
import { type Point, type Train, name, groups, stationRole } from './core/catalog'
import { type Run, run, distanceCovered, speedText } from './core/motion'
import { route, trackLines, bearing, positionAt, clamp, km } from './core/geometry'
import { type ClockState, instant } from './core/time'
import type { TravelMap } from './core/passport'
import { atlas, flatMap, type FlatController } from './flatMap'
import { borderLabels } from './borderLabels'
import { loadViewer } from './loadViewer'
import { hitAt, railInk, motionCues, type Hit } from './mapInk'
import { delayLabels } from './core/delays'
import { palette, updatePalette, type MapSettings } from './palette'

type GL = typeof import('./gl')
export type Camera = 'follow' | 'front' | 'side' | 'orbit' | 'aerial' | 'window' | 'free'
export type Pose = { center: Point; zoom: number; bearing: number; pitch: number }
export type MapTarget =
  | { kind: 'home' }
  | { kind: 'point'; p: Point; z: number; tilt?: boolean; immediate?: boolean; results?: boolean }
  | { kind: 'route'; train: Train }
  | { kind: 'passport'; legs: TravelMap['legs'] }
  | { kind: 'pose'; value: Pose }
  | { kind: 'stay' }
export type MapAPI = { pose: () => Pose; center: () => Point; zoom: () => number }
export type MapProps = {
  api: RefObject<MapAPI | null>
  target: MapTarget
  runs: Run[]
  passport?: TravelMap
  selected?: Run
  station?: string
  delays?: import('./core/delays').DelayPin[]
  mystery?: import('./core/mystery').MysteryMarks
  me?: Point
  mark?: Point
  radius?: number
  suspended: boolean
  settings: MapSettings
  dark: boolean
  filtered: boolean
  tracks: boolean
  small: boolean
  inset: number
  safeTop: number
  clock: ClockState
  follow: boolean
  three: boolean
  angle: Camera
  placing: boolean
  fullscreen: boolean
  pick: (r: Run) => void
  openStation: (s: string) => void
  dismiss: () => void
  onPlace: (p: Point) => void
  onGesture: () => void
  home: () => void
  locate: () => void
  drop: () => void
  leave3D: () => void
  onError: (v: string) => void
  onReady?: (flat?: boolean) => void
}
const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const duration = (v: number) => (prefersReduced() ? 0 : v)
function padding(p: MapProps) {
  if (p.three) {
    const compact = innerHeight <= 535 && innerWidth >= 540 && !p.small
    return {
      left: 0,
      right: 0,
      top: p.fullscreen ? 0 : compact ? 61 : 116,
      bottom: p.fullscreen ? 0 : compact ? 102 : p.small ? 176 : 154,
    }
  }
  const width = innerWidth > 1050 ? 382 : innerWidth > 855 ? 346 : 316
  // Keep both ends of a route and the selected train away from the row of
  // location controls on the right, including when the panel changes height.
  const fitted =
    p.target.kind === 'route' ||
    p.target.kind === 'passport' ||
    (p.target.kind === 'point' && p.target.results)
  return {
    left: p.small || p.fullscreen ? 0 : Math.min(width + 16, innerWidth * 0.48),
    right: p.small ? (fitted ? 51 : 0) : 24,
    top: p.small ? 56 + p.safeTop : 10,
    bottom: p.small ? Math.min(p.inset + 14, innerHeight * 0.51) : 42,
  }
}
function initial(p: MapProps) {
  const pad = padding(p)
  if (p.small)
    return {
      ...phoneOverview(innerWidth, innerHeight - pad.top - pad.bottom),
      padding: pad,
      bearing: 0,
      pitch: 0,
    }
  const w = Math.max(220, innerWidth - pad.left - pad.right - 120)
  const h = Math.max(235, innerHeight - pad.top - pad.bottom - 80)
  return {
    center: [82.6, 22.9] as Point,
    zoom: Math.max(2.29, Math.log2((Math.min(w / 32.5, h / 34.1) * 360) / 512)),
    padding: pad,
    bearing: 0,
    pitch: 0,
  }
}
function itinerary(sel?: Run, passport?: TravelMap): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  const legs = passport?.legs ?? (sel && route(sel.train).legs)
  legs?.forEach((l, i) => {
    features.push({
      type: 'Feature',
      properties: { matched: l.match, past: !!sel && i < sel.index },
      geometry: { type: 'LineString', coordinates: l.xy },
    })
  })
  return { type: 'FeatureCollection', features }
}
const currentRun = (s: MapProps) => {
  const r = s.selected
  return r ? run(r.train, r.day, instant(s.clock), r.fix) : undefined
}
const accent = (dark: boolean) => (dark ? '#65b1ff' : '#1469ff')
const previous = (dark: boolean) => (dark ? '#4669a3' : '#80abeb')
function addRoute(m: GLMap, dark: boolean) {
  m.addSource('itinerary', { type: 'geojson', data: itinerary(), maxzoom: 16, tolerance: 0.3 })
  m.addLayer({
    id: 'route-casing',
    type: 'line',
    source: 'itinerary',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-width': 8, 'line-color': dark ? '#102440' : '#fff', 'line-opacity': 0.93 },
  })
  m.addLayer({
    id: 'route',
    type: 'line',
    source: 'itinerary',
    filter: ['==', 'matched', true],
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-width': 4.6,
      'line-color': ['case', ['get', 'past'], previous(dark), accent(dark)],
    },
  })
  m.addLayer({
    id: 'route-gap',
    type: 'line',
    source: 'itinerary',
    filter: ['==', 'matched', false],
    layout: { 'line-cap': 'round' },
    paint: { 'line-width': 4, 'line-color': accent(dark), 'line-dasharray': [0.6, 2.1] },
  })
}
function cameraAngle(angle: Camera, sel: Run, now: number) {
  const d = distanceCovered(sel),
    trip = route(sel.train)
  const track = bearing(positionAt(trip, d - 0.048), positionAt(trip, d + 0.115))
  const delta =
    angle === 'side' ? -87 : angle === 'front' ? 158 : angle === 'orbit' ? now * 0.006 - 46 : -44
  return track + delta
}
const cameraZoom = (type: Camera) =>
  type === 'free' ? 12.75 : type === 'front' ? 19.75 : type === 'side' ? 19.2 : 19.42
export function MapStage(props: MapProps) {
  const base = useRef<HTMLCanvasElement>(null),
    backup = useRef<FlatController | undefined>(undefined)
  const node = useRef<HTMLDivElement>(null),
    main = useRef<HTMLCanvasElement>(null),
    indicators = useRef<HTMLCanvasElement>(null)
  const [gl, setGL] = useState<GL>()
  const lastFlatTarget = useRef<MapTarget>(props.target)
  const takeover = useRef<{ pose: Pose; target: MapTarget } | undefined>(undefined)
  const map = useRef<GLMap | undefined>(undefined),
    state = useRef(props)
  state.current = props
  const [ready, setReady] = useState(false),
    [broken, setBroken] = useState(false)
  const [tilt, setTilt] = useState(0)
  const [tip, setTip] = useState<Hit>()
  const draw = useRef<() => void>(() => {})
  const paintedPassport = useRef<TravelMap | undefined>(undefined)
  const lastUser = useRef(0),
    isAuto = useRef(true),
    paused = useRef(false)
  const [scale, setScale] = useState<{ width: number; label: string }>()
  const frame = useRef<Run | undefined>(undefined)
  const previousTheme = useRef(props.dark)
  useEffect(() => {
    let closed = false
    import('./gl')
      .then((value) => {
        if (!closed) setGL(value)
      })
      .catch(() => {
        if (closed) return
        setBroken(true)
        state.current.onReady?.(true)
        state.current.onError('The basic map is available. Reload for street detail and 3D.')
      })
    return () => {
      closed = true
    }
  }, [])
  useEffect(() => {
    const s = state.current
    const parent = node.current!
    function flat() {
      const fallback = flatMap(
        parent,
        base.current!,
        main.current!,
        indicators.current!,
        () => state.current,
        () => initial(state.current),
      )
      props.api.current = fallback
      backup.current = fallback
      draw.current = fallback.draw
      fallback.focus(s.target)
      lastFlatTarget.current = s.target
      return () => {
        takeover.current = { pose: fallback.pose(), target: lastFlatTarget.current }
        fallback.dispose()
        backup.current = undefined
        props.api.current = null
      }
    }
    if (!gl) return flat()
    let m: GLMap
    const saved = takeover.current
    previousTheme.current = s.dark
    try {
      m = new gl.Map({
        container: parent,
        style: palette(s.dark),
        ...initial(s),
        ...saved?.pose,
        minZoom: 1.25,
        maxZoom: 20,
        maxPitch: 77,
        renderWorldCopies: false,
        attributionControl: false,
        canvasContextAttributes: { antialias: true },
        dragRotate: true,
        maxTileCacheSize: 260,
        fadeDuration: 140,
      })
    } catch {
      setBroken(true)
      state.current.onReady?.(true)
      return flat()
    }
    map.current = m
    m.jumpTo({ ...initial(s), ...saved?.pose })
    const api: MapAPI = {
      pose: () => ({
        center: m.getCenter().toArray(),
        bearing: m.getBearing(),
        pitch: m.getPitch(),
        zoom: m.getZoom(),
      }),
      center: () => m.getCenter().toArray(),
      zoom: () => m.getZoom(),
    }
    props.api.current = api
    const canvas = main.current!,
      motion = indicators.current!
    let countryIndex: [number, number, string][] = []
    let captions: ReturnType<typeof borderLabels> = []
    let hits: Hit[] = [],
      hover = '',
      sample = 0,
      raf = 0,
      rafPaint = 0,
      angle = 0
    const placeBorders = () => {
      if (map.current !== m || !m.isStyleLoaded() || m.isMoving() || state.current.three) return
      captions = borderLabels(m, countryIndex)
      draw.current()
    }
    let detailed = false,
      neighbours = false
    const refine = () => {
      if (map.current !== m || state.current.three) return
      const bounds = m.getBounds()
      if (
        !detailed &&
        (m.getZoom() > 5.2 ||
          bounds.getWest() < 21 ||
          bounds.getEast() > 146 ||
          bounds.getNorth() > 59 ||
          bounds.getSouth() < -12 ||
          state.current.tracks)
      ) {
        detailed = true
        readBundle<Outlines>('boundaries', '1')
          .then((data) => {
            if (map.current !== m) return
            for (const key of ['india', 'world', 'states', 'land'] as const) {
              const source = m.getSource(key) as GeoJSONSource | undefined
              if (source) source.setData(decodeShape(data[key]))
            }
          })
          .catch(() => {
            detailed = false
          })
      }
      if (!neighbours && m.getZoom() >= 6.6) {
        neighbours = true
        readBundle<typeof countryIndex>('neighbours', '1')
          .then((data) => {
            countryIndex = data
            placeBorders()
          })
          .catch(() => {
            neighbours = false
          })
      }
    }
    m.on('moveend', refine)
    m.on('idle', refine)
    let landscape = false,
      landReady = false,
      prevPaint = '',
      placesDirty = true,
      placesRead = 0
    let places: import('./mapInk').PlaceName[] = []
    function placeIndex() {
      if (!m.getSource('osm')) return
      const next: typeof places = []
      const seen = new Set<string>()
      for (const feature of m.querySourceFeatures('osm', { sourceLayer: 'place' })) {
        const props = feature.properties
        if (
          feature.geometry.type !== 'Point' ||
          (props.class !== 'city' && props.class !== 'town') ||
          Number(props.rank) > 20
        )
          continue
        const p = feature.geometry.coordinates as Point,
          title = props['name:en'] || props.name_en || props.name
        const key = title + '@' + p[0].toFixed(2) + ',' + p[1].toFixed(2)
        if (typeof title !== 'string' || !title || seen.has(key)) continue
        seen.add(key)
        next.push({ title, p, city: props.class === 'city', rank: Number(props.rank) || 0 })
      }
      places = next.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title))
      placesRead = performance.now()
      placesDirty = false
    }
    m.on('moveend', () => {
      placesDirty = true
      placesRead = 0
    })
    m.on('sourcedata', (e) => {
      if (e.sourceId === 'land' && e.isSourceLoaded) landReady = true
      if (e.sourceId === 'osm') placesDirty = true
      if (!landscape && e.sourceId === 'osm' && e.tile?.state === 'loaded' && m.getLayer('paper')) {
        m.setLayoutProperty('paper', 'visibility', 'visible')
        landscape = true
      }
    })
    m.on('style.load', () => {
      addRoute(m, state.current.dark)
      setReady(true)
      state.current.onReady?.()
    })
    m.on('webglcontextlost', () =>
      state.current.onError('Graphics interrupted. Restoring the map…'),
    )
    m.on('idle', placeBorders)
    function paint() {
      const p = state.current
      const w = parent.clientWidth,
        h = parent.clientHeight
      if (!w || !h || map.current !== m || p.suspended) return
      const z = m.getZoom()
      if (!landscape && !landReady && base.current && z < 8) {
        const key = [p.dark, w, h, z, m.getCenter().toArray(), m.getBearing(), p.inset].join(',')
        if (key !== prevPaint) atlas(base.current, (pt) => m.project(pt), z, p.dark, m.getBearing())
        prevPaint = key
      } else if (base.current?.width) {
        base.current.width = 0
        prevPaint = ''
      }
      const box = m.getBounds()
      const three = p.three && z >= 16.4 && !!m.getLayer('miniature')
      if (three && p.follow && z > 16) {
        if (hits.length) hits = []
        if (canvas.width) canvas.width = 0
        if (motion.width) motion.width = 0
        return
      }
      if (
        z >= 5.65 &&
        z < 10.5 &&
        p.settings.labels &&
        placesDirty &&
        performance.now() - placesRead > 350
      )
        placeIndex()
      const now = instant(p.clock)
      hits = railInk(
        canvas,
        {
          width: w,
          height: h,
          zoom: z,
          bearing: m.getBearing(),
          bounds: [box.getWest(), box.getSouth(), box.getEast(), box.getNorth()],
          project: (v) => m.project(v),
        },
        {
          selected: p.selected ? currentRun(p) : undefined,
          runs: p.runs,
          station: p.station,
          delays: p.delays,
          visited: p.passport?.ends,
          previewLegs:
            p.passport && (paintedPassport.current !== p.passport || !m.isSourceLoaded('itinerary'))
              ? p.passport.legs
              : undefined,
          mystery: p.mystery,
          me: p.me,
          mark: p.mark,
          radius: p.radius,
          mobile: p.small,
          dark: p.dark,
          three,
          hover,
          places,
          captions,
          now,
          showStations: !!p.mystery || (!p.delays && !p.passport && p.settings.stations),
          filtered: p.filtered,
          showNames: p.settings.labels,
          labels: p.settings.labels,
        },
      )
      if (z >= 10 && motion.width) motion.width = 0
      rafPaint = performance.now()
    }
    draw.current = paint
    m.on('render', paint)
    function followTick(now: number) {
      if (map.current !== m) return
      raf = requestAnimationFrame(followTick)
      if (document.hidden || state.current.suspended) return
      const p = state.current
      const z = m.getZoom()
      if (
        p.follow &&
        p.selected &&
        !paused.current &&
        !m.isMoving() &&
        now > lastUser.current + 100
      ) {
        const r = currentRun(p)!
        frame.current = r
        const orbit = p.angle === 'orbit' && !prefersReduced()
        const target =
          p.three && p.angle !== 'free' ? cameraAngle(p.angle, r, orbit ? now : 0) : m.getBearing()
        const delta = ((target - m.getBearing() + 540) % 360) - 180
        const turn = p.three ? clamp(delta * 0.11, -1.7, 1.7) : 0
        const dist = km(m.getCenter().toArray(), r.position)
        if (dist > 0.000025 || Math.abs(turn) > 0.006) {
          m.jumpTo({ center: r.position, bearing: m.getBearing() + turn })
        }
      }
      if (now - sample < (p.three ? 34 : 55)) return
      sample = now
      if (z < 10) {
        if (!prefersReduced() && p.clock.rate > 0 && !p.three)
          motionCues(
            motion,
            parent.clientWidth,
            parent.clientHeight,
            hits,
            p.selected?.id,
            z,
            m.getBearing(),
            p.dark,
            now,
          )
        else if (motion.width) motion.width = 0
      } else if (!m.isMoving() && now - rafPaint > (z >= 15 ? 38 : 230) && p.clock.rate > 0) {
        paint()
        if (p.three) m.triggerRepaint()
      }
    }
    raf = requestAnimationFrame(followTick)
    const updateScale = () => {
      if (map.current !== m) return
      const geo = m.getCenter(),
        z = m.getZoom()
      const mpp = (Math.cos((geo.lat * Math.PI) / 180) * 40075017) / (512 * 2 ** z)
      const count = mpp * 72,
        step = 10 ** Math.floor(Math.log10(count))
      const n = [5, 2, 1].map((a) => step * a).find((v) => v <= count) || step
      angle = m.getBearing()
      setTilt((old) => (Math.abs(old - angle) > 1 ? angle : old))
      const label = n < 1000 ? Math.round(n) + ' m' : (n / 1000).toLocaleString('en-IN') + ' km'
      setScale((old) =>
        old?.label === label && Math.abs(old.width - n / mpp) < 2 ? old : { label, width: n / mpp },
      )
    }
    updateScale()
    m.on('zoomend', updateScale)
    m.on('rotateend', () => {
      if (!state.current.follow) updateScale()
    })
    m.on('movestart', () => {
      captions = []
      if (hover) {
        hover = ''
        setTip(undefined)
      }
    })
    const gesture = () => {
      lastUser.current = performance.now()
      isAuto.current = false
      paused.current = true
      state.current.onGesture()
    }
    m.on('dragstart', gesture)
    m.on('rotatestart', (e) => {
      if (e.originalEvent) gesture()
    })
    m.on('zoomstart', (e) => {
      if (e.originalEvent) isAuto.current = false
    })
    m.on('click', (e) => {
      if (performance.now() - lastUser.current < 120) return
      const p = state.current
      setTip(undefined)
      hover = ''
      if (p.placing) return p.onPlace(e.lngLat.toArray())
      if (p.three) return
      const hit = hitAt(hits, e.point.x, e.point.y)
      if (hit?.train && (hit.count ?? 0) > 1) {
        isAuto.current = false
        p.onGesture()
        m.easeTo({
          center: hit.train.position,
          zoom: Math.min(m.getMaxZoom(), m.getZoom() + 2.25),
          padding: padding(p),
          duration: duration(420),
        })
        return
      }
      if (hit?.train) return p.pick(hit.train)
      if (hit?.code) return p.openStation(hit.code)
      if (p.mystery && !p.mystery.solution) return p.onPlace(e.lngLat.toArray())
      p.dismiss()
    })
    m.doubleClickZoom.disable()
    m.on('dblclick', (e) => {
      if (!hitAt(hits, e.point.x, e.point.y) && !state.current.placing)
        m.easeTo({ around: e.lngLat, zoom: m.getZoom() + 1, duration: duration(250) })
    })
    m.on('contextmenu', (e) => {
      e.preventDefault()
      if (
        !state.current.three &&
        !state.current.delays &&
        !state.current.mystery &&
        !state.current.passport
      )
        state.current.onPlace(e.lngLat.toArray())
    })
    m.on('mousemove', (e) => {
      const p = state.current
      const hit = p.placing || p.three ? undefined : hitAt(hits, e.point.x, e.point.y)
      m.getCanvas().style.cursor = p.placing ? 'crosshair' : hit ? 'pointer' : ''
      const key = hit?.train?.id || hit?.code || ''
      if (hover !== key) {
        hover = key
        setTip(hit)
        paint()
      }
    })
    m.on('mouseout', () => {
      hover = ''
      setTip(undefined)
      paint()
    })
    const onResize = () => {
      if (map.current !== m) return
      m.resize()
      if (isAuto.current && !state.current.selected && !state.current.station)
        m.jumpTo(initial(state.current))
      paint()
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      props.api.current = null
      map.current = undefined
      m.remove()
    }
  }, [gl])
  useEffect(() => {
    const m = map.current
    if (!ready || !m) return
    const dark = props.dark
    if (previousTheme.current !== dark) {
      updatePalette(m, dark)
      previousTheme.current = dark
      m.setPaintProperty('route-casing', 'line-color', dark ? '#102440' : '#fff')
      m.setPaintProperty('route', 'line-color', [
        'case',
        ['get', 'past'],
        previous(dark),
        accent(dark),
      ])
      m.setPaintProperty('route-gap', 'line-color', accent(dark))
    }
    function visibility(id: string, show: boolean) {
      if (m?.getLayer(id)) m.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none')
    }
    visibility('terrain', props.settings.relief)
    visibility('hypsometry', props.settings.relief)
    visibility('skyline', props.settings.buildings)
    visibility('roadNames', props.settings.labels)
    visibility('places', props.settings.labels)
    for (const id of ['route', 'route-casing', 'route-gap']) visibility(id, true)
    if (props.tracks && props.settings.rail && !m.getSource('rail-lines')) {
      m.addSource('rail-lines', {
        type: 'geojson',
        maxzoom: 9,
        tolerance: 1.4,
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'MultiLineString', coordinates: trackLines() },
        },
      })
      m.addLayer(
        {
          id: 'lines',
          source: 'rail-lines',
          type: 'line',
          maxzoom: 10,
          paint: {
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.56, 6, 1.12, 9, 2],
            'line-color': '#768ea5',
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.34, 6, 0.61, 9, 0.64],
          },
        },
        'states',
      )
    }
    visibility('lines', props.settings.rail)
    visibility('tracks', props.settings.rail)
    visibility('ties', props.settings.rail)
    visibility('riverNames', props.settings.labels)
    visibility('nations', props.settings.labels)
    if (m.getLayer('lines')) m.setPaintProperty('lines', 'line-color', dark ? '#6785a7' : '#7e94ad')
  }, [props.tracks, props.settings, ready, props.three, props.dark])
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const src = m.getSource('itinerary') as GeoJSONSource | undefined
    const passport = props.passport
    const loaded = () => {
      paintedPassport.current = passport
      draw.current()
    }
    if (passport) m.once('idle', loaded)
    else paintedPassport.current = undefined
    src?.setData(itinerary(props.selected, passport))
    return () => {
      m.off('idle', loaded)
    }
  }, [
    props.passport,
    props.selected?.id,
    props.selected?.index,
    ready,
    props.tracks,
    props.selected?.train,
    props.selected?.match,
  ])
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !props.three) return
    let disposed = false
    if (!m.getLayer('miniature'))
      loadViewer()
        .then(({ miniature }) => {
          if (disposed || map.current !== m || m.getLayer('miniature')) return
          m.addLayer(
            miniature(
              () =>
                state.current.three && m.getZoom() >= 16.4 ? currentRun(state.current) : undefined,
              () => state.current.dark,
            ),
          )
        })
        .catch(() => {
          if (!disposed) {
            state.current.onError('3D view could not load. You can still follow on the map.')
            state.current.leave3D()
          }
        })
    return () => {
      disposed = true
    }
  }, [props.three, ready])
  useEffect(() => {
    const m = map.current
    if (backup.current) {
      backup.current.focus(props.target)
      lastFlatTarget.current = props.target
      return
    }
    if (!ready || !m || !gl) return
    const { LngLatBounds, MercatorCoordinate } = gl
    const p = state.current,
      t = p.target
    paused.current = false
    isAuto.current = t.kind === 'home'
    const saved = takeover.current
    takeover.current = undefined
    if (saved?.target === t) {
      const start = initial(p)
      if (
        t.kind === 'home' &&
        (Math.abs(saved.pose.zoom - start.zoom) > 0.01 ||
          km(saved.pose.center, start.center) > 0.01)
      )
        isAuto.current = false
      if (t.kind !== 'point' || !t.tilt) return
    }
    const pad = padding(p)
    m.stop()
    if (t.kind === 'stay' || p.suspended) return
    if (t.kind === 'home') {
      m.easeTo({ ...initial(p), duration: duration(530) })
      return
    }
    if (t.kind === 'pose') {
      m.easeTo({ ...t.value, padding: pad, duration: duration(480) })
      return
    }
    if (t.kind === 'route' || t.kind === 'passport') {
      const bounds = new LngLatBounds()
      const legs = t.kind === 'passport' ? t.legs : route(t.train).legs
      for (const l of legs) for (const a of l.xy) bounds.extend(a)
      // Fit in the space between the inspector and the controls. Computing
      // this directly avoids reusing the previous view's padding a second time.
      const nw = MercatorCoordinate.fromLngLat(bounds.getNorthWest())
      const se = MercatorCoordinate.fromLngLat(bounds.getSouthEast())
      const center = new MercatorCoordinate((nw.x + se.x) / 2, (nw.y + se.y) / 2).toLngLat()
      const availableWidth = Math.max(100, innerWidth - pad.left - pad.right - (p.small ? 97 : 164))
      const availableHeight = Math.max(
        100,
        innerHeight - pad.top - pad.bottom - (p.small ? 108 : 202),
      )
      const zoom = clamp(
        Math.log2(
          Math.min(
            availableWidth / Math.max(0.000001, se.x - nw.x),
            availableHeight / Math.max(0.000001, se.y - nw.y),
          ) / 512,
        ),
        1.6,
        13,
      )
      // From street scale a linear centre change can pan the selected
      // train off screen before the camera zooms out. Use the same flight
      // path as Follow so the two actions work in both directions.
      const levels = Math.abs(m.getZoom() - zoom)
      const frame = { center, zoom, padding: pad, pitch: 0, bearing: 0 }
      if (levels > 2 && !prefersReduced()) {
        m.flyTo({ ...frame, duration: clamp(levels * 128, 680, 1170), curve: 1.28 })
      } else m.easeTo({ ...frame, duration: duration(680) })
      return
    }
    const center = t.tilt && p.selected ? p.selected.position : t.p
    const angle =
      t.tilt && p.selected && p.angle !== 'free'
        ? cameraAngle(p.angle, p.selected, p.angle === 'orbit' ? performance.now() : 0)
        : 0
    const durationMs = duration(Math.min(1250, Math.max(420, Math.abs(m.getZoom() - t.z) * 95)))
    const options = {
      center,
      zoom: t.tilt ? cameraZoom(p.angle) : t.z,
      padding: pad,
      pitch: t.tilt
        ? p.angle === 'free'
          ? 28
          : p.angle === 'front'
            ? 72
            : p.angle === 'side'
              ? 69
              : 68
        : 0,
      bearing: angle,
      duration: durationMs,
    }
    if (t.immediate) {
      m.jumpTo(options)
      return
    }
    if (Math.abs(t.z - m.getZoom()) > 3 && !prefersReduced()) m.flyTo({ ...options, curve: 1.28 })
    else m.easeTo(options)
  }, [props.target, ready])
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const p = state.current
    if (m.isMoving() || p.suspended) return
    if (p.target.kind === 'home' && isAuto.current)
      m.easeTo({ ...initial(p), duration: duration(260) })
    else if (p.follow || p.station || p.target.kind === 'route' || p.target.kind === 'passport')
      m.easeTo({ padding: padding(p), duration: duration(260) })
  }, [props.inset, props.small, props.fullscreen])
  useEffect(() => {
    draw.current()
  }, [props])
  const zoomBy = (delta: number) => {
    if (backup.current) {
      backup.current.zoomBy(delta)
      return
    }
    const m = map.current
    if (!m) return
    m.easeTo({ zoom: m.getZoom() + delta, duration: duration(250) })
    isAuto.current = false
  }
  return (
    <>
      <div
        ref={node}
        className={'map-root' + (props.placing ? ' placing' : '')}
        aria-label="Interactive railway map of India"
      />
      <canvas className="map-ink" ref={base} aria-hidden />
      <canvas className="map-ink" ref={indicators} aria-hidden />
      <canvas className="map-ink" ref={main} aria-hidden />

      {tip && !props.small && (
        <div
          className="map-tip"
          style={{
            left: clamp(tip.x, 142, innerWidth - 142),
            top: tip.y < 98 ? tip.y + 106 : tip.y - 32,
          }}
        >
          {tip.train && (tip.count ?? 0) > 1 ? (
            <>
              <b>{tip.count} trains in this area</b>
              <span>Click to zoom in</span>
            </>
          ) : tip.train ? (
            <>
              <b>
                <span style={{ color: groups[tip.train.train.group].color }}>
                  {tip.train.train.num}
                </span>{' '}
                {tip.train.train.name}
              </b>
              <span>
                {tip.train.train.from} → {tip.train.train.to}
              </span>
              <span>
                {tip.train.id === props.selected?.id
                  ? 'Click to deselect'
                  : !tip.train.speedKnown
                    ? 'Speed unavailable'
                    : tip.train.halt
                      ? 'Expected at ' + name(tip.train.train.stops[tip.train.index][0])
                      : speedText(tip.train) + ' km/h'}
              </span>
            </>
          ) : (
            <>
              <b>{name(tip.code!)}</b>
              <span>
                {tip.delay
                  ? tip.delay.rate + '% late · ' + delayLabels[tip.delay.level]
                  : tip.code + ' · ' + stationRole(tip.code!)}
              </span>
            </>
          )}
        </div>
      )}
      <div className="map-controls">
        {!props.three && (
          <div className="surface tool-stack">
            <button aria-label="Show all India" title="Show all India" onClick={props.home}>
              <MapPinned />
            </button>
            {!props.delays && !props.mystery && !props.passport && (
              <>
                <button aria-label="My location" title="My location" onClick={props.locate}>
                  <LocateFixed />
                </button>
                <button
                  aria-label="Drop a pin"
                  title="Identify trains near a point"
                  className={props.placing ? 'on' : ''}
                  onClick={props.drop}
                >
                  <MapPinPlus />
                </button>
              </>
            )}
          </div>
        )}
        {!broken && (!props.small || Math.abs(tilt) > 3) && !props.three && (
          <button
            aria-label="Face north"
            title="Face north"
            className="surface north"
            onClick={() => map.current?.resetNorthPitch({ duration: duration(320) })}
          >
            <Compass style={{ transform: 'rotate(' + (-tilt - 45) + 'deg)' }} />
          </button>
        )}
        <div className="surface tool-stack zoom-tools">
          <button aria-label="Zoom in" onClick={() => zoomBy(1)}>
            <Plus />
          </button>
          <button aria-label="Zoom out" onClick={() => zoomBy(-1)}>
            <Minus />
          </button>
        </div>
      </div>
      {scale && !props.small && !props.three && (
        <span className="map-scale" style={{ width: scale.width }}>
          {scale.label}
        </span>
      )}
      {props.placing && (
        <div className="surface placing-note">
          <Navigation2 size={16} /> Click the map to identify passing trains{' '}
          <button onClick={props.drop}>Cancel</button>
        </div>
      )}
    </>
  )
}
