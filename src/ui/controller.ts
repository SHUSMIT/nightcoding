import {
  createContext,
  useContext,
  useState,
  useRef,
  useMemo,
  useEffect,
  useLayoutEffect,
  useCallback,
} from 'react'
import { type Scenery, type Adventure, type Ride, rideAt, adventures } from '../core/rides'
import { numbered, point, stations, trains, type Train, type Point } from '../core/catalog'
import { active, run, runId, closestDay, inProgress, enabled, type Run } from '../core/motion'
import { timeAt, sights } from '../core/sights'
import { exampleTrains, firstView, viewingLead } from '../core/places'
import { route, clamp } from '../core/geometry'
import { answer, type Question, type Regions } from '../core/questions'
import { instant, realTime, simulation, today, MIN, DAY, start } from '../core/time'
import { useTrainReports } from './useTrainReports'
import { useDelays } from './useDelays'
import { useMystery } from './useMystery'
import { usePassport } from './usePassport'
import type { RailTrip } from '../core/passport'
import { apart, sharedDay } from '../core/mystery'
import { nearestStations } from '../core/explore'
import { useMapClock } from './useMapClock'
import { sheetInset, type Snap } from '../core/framing'
import { type MapAPI, type Pose, type Camera, type MapTarget } from '../MapStage'
import { type MapSettings } from '../palette'
import { useServiceFilters } from './useServiceFilters'
import { readRideOptions, journeyLink, type RideOptions } from '../core/rideLinks'
import { linkKey } from '../core/link'
import { type LoadPhase } from '../core/transfer'
import { prioritizeRoute } from '../core/startup'
import { useAppearance, useStored } from './preferences'

export type Page =
  | { kind: 'explore' }
  | { kind: 'near'; p?: Point; label?: string }
  | { kind: 'saved' }
  | { kind: 'passport' }
  | { kind: 'india' }
  | { kind: 'mystery'; date?: number }
  | { kind: 'delays'; index: number; filter?: 'all' | 'high' | 'low'; query?: string }
  | { kind: 'search'; query: string; scope?: { question: Question; regions?: Regions } }
  | {
      kind: 'station'
      code: string
      comparison?: { index: number; expanded: boolean; recent: boolean }
      filter?: import('../core/board').BoardFilter
      limit?: number
    }
  | { kind: 'train'; t: Train; day: number }
  | { kind: 'between'; a?: string; b?: string }
  | {
      kind: 'rank'
      traffic?: import('../core/explore').StationTraffic
      sort: 'distance' | 'busy' | 'speed' | 'parcel' | 'special'
    }
export type Popup =
  | 'logTrip'
  | 'railTicket'
  | 'invite'
  | 'chapters'
  | 'scenery'
  | 'photograph'
  | 'clue'
  | 'artwork'
  | 'about'
  | 'layers'
  | 'filters'
  | 'clock'
  | 'counts'
  | 'rides'
  | 'share'
  | 'locations'
  | 'shortcuts'
type Entry = { page: Page; pose?: Pose; snap: Snap; scroll: number }
export const brand = 'FindTrainRealTime'
const initialPage = (): Page => ({ kind: 'explore' })
export function useDashboard(phase: LoadPhase, priority?: readonly string[]) {
  const tracks = phase === 'ready'
  const hasRails = (num: string) => tracks || !!priority?.includes(linkKey(num) || '')
  const complete = phase !== 'preview' && phase !== 'offline'
  const [page, setPage] = useState<Page>(initialPage)
  const passport = usePassport(page.kind === 'passport', tracks)
  const mystery = useMystery(
    page.kind === 'mystery',
    page.kind === 'mystery' ? page.date : undefined,
  )
  const delays = useDelays(
    page.kind === 'station' || page.kind === 'delays',
    page.kind === 'delays' ? page.index : undefined,
    page.kind === 'delays' ? page.filter : undefined,
  )
  const [snap, setSnap] = useState<Snap>('half')
  const { size, small, settings, setSettings, mapDark, lighting, setLighting, dark } =
    useAppearance()
  const sunset = lighting === 'sunset'
  const takePicture = useRef<(() => HTMLCanvasElement | undefined) | undefined>(undefined)
  const [saved, setSaved] = useStored<string[]>('favourites', [])
  const [recent, setRecent] = useStored<string[]>('recent', [])
  const [menu, show] = useState<Popup>()
  const [album, setAlbum] = useState<import('../core/photos').Album>()
  function openPhotos(frames: import('../core/photos').Frame[], index = 0) {
    if (!frames[index]) return
    setAlbum({ frames, index })
    show('photograph')
  }
  const [rightWindow, setRightWindow] = useState(false)
  const [angle, setAngle] = useState<Camera>('follow')
  const [three, setThree] = useState(false)
  const [follow, setFollow] = useState(false)
  const [view, setView] = useState<MapTarget>({ kind: 'home' })
  useEffect(() => {
    if (passport.map) {
      const { legs } = passport.map
      setView(legs.length ? { kind: 'passport', legs } : { kind: 'home' })
    }
  }, [passport.map, size.width, size.height])
  const [location, setLocation] = useState<Point>()
  const [placing, setPlacing] = useState(false)
  const [locating, setLocating] = useState(false)
  const [radius, setRadius] = useState(5)
  const [message, setMessage] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const [journey, setJourney] = useState<Ride>()
  const fromList = useRef(false)
  const adventure = journey?.view
  const [lens, setLens] = useState(0)
  const [preparing, setPreparing] = useState(false)
  const [scenery, setScenery] = useState<Scenery>()
  const [pendingRide, setPendingRide] = useState<RideOptions & { num: string }>()
  const [historyKey, setHistoryKey] = useState(0)
  const [intro, setIntro] = useState(0)
  const [spotlight, setSpotlight] = useState('')
  const [routeTab, setRouteTab] = useState<'stops' | 'equipment' | 'stats'>('stops')
  const [ready, setReady] = useState(false)
  const [flat, setFlat] = useState(false)
  const api = useRef<MapAPI | null>(null)
  const stack = useRef<Entry[]>([])
  const scrollTo = useRef(0)
  const sheet = useRef<HTMLDivElement>(null)
  const previousDate = useRef(mystery.current)
  useEffect(() => {
    const changed = previousDate.current !== mystery.current
    previousDate.current = mystery.current
    if (!changed || page.kind !== 'mystery' || page.date !== undefined) return
    // A fresh puzzle starts at country scale, even if yesterday's answer was
    // still open in the photo viewer or zoomed all the way into its platform.
    setView({ kind: 'home' })
    setSnap('half')
    show((current) => (current === 'clue' ? undefined : current))
    sheet.current?.scrollTo(0, 0)
  }, [mystery.current, page])
  const toast = useRef(0)
  const notify = useCallback((text: string) => {
    setMessage(text)
    clearTimeout(toast.current)
    toast.current = window.setTimeout(() => setMessage(''), 3400)
  }, [])
  const { fixes, check, checking, fail, formations, setFormations, loadSchedule, resetRequests } =
    useTrainReports(notify)
  const locationId = useRef(0)
  const redirect = useRef(false)
  const [returnPose, setReturnPose] = useState<Pose>()
  const { now, clock, setTime } = useMapClock(three, journey, Boolean(menu || preparing))
  const [clockBefore, setClockBefore] = useState<typeof clock>()
  const [replayFix, setReplayFix] = useState<Run['fix']>()
  const trainPage = page.kind === 'train' ? page : undefined
  const station = page.kind === 'station' ? page.code : undefined
  const mark = page.kind === 'near' ? page.p : undefined
  const report =
    trainPage && !trainPage.t.external && clock.live
      ? fixes[runId(trainPage.t, trainPage.day)]
      : three && !journey
        ? replayFix
        : undefined
  const selected = useMemo(
    () => (trainPage ? run(trainPage.t, trainPage.day, now, report) : undefined),
    [trainPage, now, report, tracks, priority],
  )
  const routeReady = !!selected && hasRails(selected.train.num)
  const all = useMemo(
    () => (three ? [] : active(now, clock.live ? fixes : {})),
    [now, clock.live, fixes, tracks, complete, three, trains, priority],
  )
  const filters = useServiceFilters(all)
  const { listed } = filters
  const scope = page.kind === 'search' ? page.scope : undefined
  const runs = useMemo(
    () =>
      scope
        ? answer(scope.question, listed, scope.regions, location).slice(
            0,
            scope.question.limit ?? Infinity,
          )
        : listed,
    [scope, listed, location],
  )
  const current = instant(clock)
  const day = today(now)
  const mobileInset = sheetInset(size.height, snap, {
    fullscreen,
    three,
    train: Boolean(selected),
    station: Boolean(station),
    mystery: mystery.active,
    passport: passport.active,
  })
  useEffect(
    () => () => {
      clearTimeout(toast.current)
      locationId.current++
    },
    [],
  )
  // Map view can stay open after the WebGL player unmounts. Give it
  // the same end point as the 3D cameras and pause on arrival.
  const mapRideEnd =
    three && angle === 'free' && !journey && selected
      ? start(selected.day) + MIN * selected.times[selected.times.length - 2]
      : undefined
  useEffect(() => {
    if (mapRideEnd !== undefined && now >= mapRideEnd && clock.rate) changeTime(mapRideEnd)
  }, [mapRideEnd, now, clock.rate])
  useLayoutEffect(() => {
    if (sheet.current) sheet.current.scrollTop = scrollTo.current
  }, [historyKey])
  function changeTime(ts: number, rate = 0) {
    // Keep a replay on the exact schedule that the visitor paused or
    // scrubbed. A pending report still belongs to the live map on return.
    if (three && !journey && clock.live) setReplayFix(selected?.fix)
    setTime(simulation(ts, rate), ts)
  }
  function changeRate(rate: number) {
    changeTime(instant(clock), rate)
  }
  function resetTime() {
    setTime(realTime())
    setJourney(undefined)
    setPreparing(false)
    setClockBefore(undefined)
  }
  function updateMap(v: Partial<MapSettings>) {
    setSettings((prev) => ({ ...prev, ...v }))
  }
  function viewRun(t: Train, originDay?: number) {
    const f = clock.live ? fixes : {}
    const d = originDay ?? closestDay(t, now, f)
    return run(t, d, now, t.external ? undefined : f[runId(t, d)])
  }
  function openLog(num?: string, before?: RailTrip) {
    passport.setDraft({ num, before })
    show('logTrip')
  }
  function openPassport() {
    passport.setSelected('')
    navigate({ kind: 'passport' }, { replace: passport.active })
  }
  function bookmark(id: string) {
    const on = saved.includes(id)
    setSaved((items) => (on ? items.filter((x) => x !== id) : [id, ...items]))
    notify(on ? 'Removed from Saved' : 'Added to Saved')
  }
  function remember(id: string) {
    setRecent((list) => [id, ...list.filter((x) => x !== id)].slice(0, 8))
  }
  function endRide() {
    setPendingRide(undefined)
    setReplayFix(undefined)
    setFullscreen(false)
    setThree(false)
    setFollow(false)
    setJourney(undefined)
    setPreparing(false)
    setLighting(undefined)
    if (clockBefore) {
      setTime(clockBefore)
      setClockBefore(undefined)
    }
    setReturnPose(undefined)
  }
  function recordEntry() {
    stack.current.push({
      page,
      pose: api.current?.pose(),
      snap,
      scroll: sheet.current?.scrollTop || 0,
    })
    if (stack.current.length > 24) stack.current.shift()
  }
  function navigate(
    next: Page,
    opts: { replace?: boolean; root?: boolean; snap?: Snap; target?: MapTarget } = {},
  ) {
    redirect.current = true
    if (opts.root) stack.current = []
    else if (!opts.replace) recordEntry()
    endRide()
    resetRequests()
    show(undefined)
    setPlacing(false)
    setPage(next)
    setSnap(opts.snap || 'half')
    setRouteTab('stops')
    setSpotlight('')
    scrollTo.current = 0
    setHistoryKey((x) => x + 1)
    setView(opts.target || { kind: 'stay' })
  }
  function back() {
    if (menu) {
      show(undefined)
      return
    }
    if (placing) {
      setPlacing(false)
      return
    }
    if (three) {
      leave3D()
      return
    }
    const entry = stack.current.pop()
    if (!entry) {
      navigate(initialPage(), {
        root: true,
        target:
          page.kind === 'train' || page.kind === 'station' ? { kind: 'home' } : { kind: 'stay' },
      })
      return
    }
    navigate(entry.page, {
      replace: true,
      snap: entry.snap,
      target: entry.pose ? { kind: 'pose', value: entry.pose } : { kind: 'stay' },
    })
    scrollTo.current = entry.scroll
  }
  function closeDetails() {
    if (menu || placing || three) {
      back()
      return
    }
    // X clears the whole selection, including a train opened from a station.
    // Back still retraces each of those views one at a time.
    while (stack.current.length) {
      const kind = stack.current.at(-1)?.page.kind
      if (kind !== 'station' && kind !== 'train') break
      stack.current.pop()
    }
    back()
  }
  function home() {
    navigate(initialPage(), { root: true, target: { kind: 'home' } })
  }
  function choose(p: Page) {
    if (p.kind === 'explore') {
      home()
      return
    }
    if (p.kind === 'near' && location) {
      navigate(
        { ...p, p: location, label: 'My location' },
        { root: true, target: { kind: 'point', p: location, z: 12 } },
      )
    } else navigate(p, { root: true, snap: p.kind === 'saved' ? 'full' : 'half' })
  }
  function mapAnswer(query: string, question: Question, regions: Regions | undefined, list: Run[]) {
    if (!list.length) return
    const points = list.map((r) => r.position)
    const [w, h] = [
      Math.max(140, size.width - (small ? 154 : 570)),
      Math.max(120, size.height - (small ? sheetInset(size.height, 'half') + 181 : 220)),
    ]
    const center = question.area?.me ? location : question.area?.center
    const west = Math.min(...points.map((p) => p[0])),
      east = Math.max(...points.map((p) => p[0]))
    const north = Math.max(...points.map((p) => p[1])),
      south = Math.min(...points.map((p) => p[1]))
    const p: Point = center ?? [(west + east) / 2, (north + south) / 2]
    const dx = Math.max(0.015, Math.abs(east - p[0]), Math.abs(west - p[0]))
    const dy =
      Math.max(0.015, Math.abs(north - p[1]), Math.abs(south - p[1])) /
      Math.cos((north * Math.PI) / 180)
    const z = clamp(Math.log2((Math.min(w / dx, h / dy) * 180) / 512), 1.8, 12)
    navigate(
      { kind: 'search', query, scope: { question, regions } },
      { snap: 'half', target: { kind: 'point', p, z, results: true } },
    )
  }
  function find(q = '') {
    navigate({ kind: 'search', query: q }, { snap: 'full' })
  }
  function showDelays(index = 6) {
    navigate({ kind: 'delays', index }, { target: { kind: 'home' } })
  }
  function showMystery(date?: number) {
    navigate({ kind: 'mystery', date }, { target: { kind: 'home' }, replace: mystery.active })
  }
  function guessStation(code: string, focus = false) {
    if (!mystery.active || mystery.progress.guess) return openStation(code)
    mystery.choose(code)
    if (focus) setView({ kind: 'point', p: point(code), z: 8.6 })
    if (small) setSnap('half')
    sheet.current?.scrollTo(0, 0)
  }
  function guessPoint(p: Point) {
    if (!mystery.active || mystery.progress.guess) return
    const nearest = nearestStations(p, 1)[0]
    if (!nearest || nearest.distance > 100) {
      notify('Try a point closer to a railway station')
      return
    }
    guessStation(nearest.code)
  }
  function confirmMystery() {
    const { pick, guess } = mystery.progress
    if (!pick || guess) return
    const solution = mystery.puzzle.code
    const dist = apart(pick, solution)
    const [x, y] = point(pick),
      [lng, lat] = point(solution)
    const z = clamp(Math.log2((small ? 11000 : 25000) / Math.max(1, dist)), 2.7, 11)
    setView({ kind: 'point', p: [(x + lng) / 2, (y + lat) / 2], z })
    mystery.submit()
    if (small) setSnap('half')
    sheet.current?.scrollTo(0, 0)
  }
  function openStation(code: string, immediate = false) {
    if (page.kind === 'station' && page.code === code) {
      closeDetails()
      return
    }
    if (!Object.hasOwn(stations, code)) return
    remember('s:' + code)
    navigate(
      {
        kind: 'station',
        code,
        comparison:
          page.kind === 'delays'
            ? { index: delays.index, expanded: true, recent: false }
            : undefined,
      },
      {
        target: { kind: 'point', p: point(code), z: 12.85, immediate },
        snap: page.kind === 'delays' ? 'full' : 'half',
      },
    )
  }
  function select(
    t: Train,
    d?: number,
    map = false,
    focus: 'stops' | 'equipment' | 'stats' = 'stops',
  ) {
    const r = viewRun(t, d)
    if (selected && selected.id === r.id && map) {
      closeDetails()
      return
    }
    remember(t.num)
    navigate(
      { kind: 'train', t, day: r.day },
      {
        replace: map && page.kind === 'train',
        target: map ? { kind: 'stay' } : { kind: 'route', train: t },
      },
    )
    setRouteTab(focus)
  }
  useEffect(() => {
    if (selected && !routeReady) void prioritizeRoute(selected.train.num)
  }, [selected?.train.num, routeReady])
  // A train can be selected on the first, compact map. Check its latest
  // report once the route data is ready. Never poll the report provider.
  useEffect(() => {
    if (routeReady && clock.live && selected && !selected.train.external && inProgress(selected)) {
      void check(selected.train, selected.day)
    }
  }, [routeReady, selected?.id, clock.live])
  function seeStop(code: string) {
    setSpotlight(code)
    setFollow(false)
    setSnap('half')
    setView({ kind: 'point', p: point(code), z: 13.7 })
  }
  function fullRoute() {
    if (!selected) return
    setFollow(false)
    setThree(false)
    setFullscreen(false)
    setSnap('half')
    setSpotlight('')
    setView({ kind: 'route', train: selected.train })
  }
  function focus() {
    if (!selected) return
    if (follow && !three) {
      setFollow(false)
      return
    }
    setSpotlight('')
    setThree(false)
    setFollow(true)
    setSnap('half')
    setView({ kind: 'point', p: selected.position, z: 13.5 })
  }
  function visit(id: string) {
    const train = numbered.get(exampleTrains[id])
    if (!train) return
    select(train)
    setPendingRide({ num: train.num, angle: 'window', mode: 'day', sight: id, returnToList: true })
  }
  function ride(a?: Adventure, options?: RideOptions) {
    if (!a && selected && (!ready || !routeReady)) {
      setPendingRide({ ...options, num: selected.train.num })
      notify('Preparing the 3D ride…')
      return
    }
    if (!hasRails(a?.num ?? selected?.train.num ?? '')) {
      notify('Loading the railway tracks…')
      return
    }
    if (!ready) {
      notify('Preparing the 3D map…')
      return
    }
    if (flat) {
      notify('3D rides need hardware acceleration. The 2D map is available.')
      return
    }
    const data = a ? rideAt(a, now) : undefined
    if (a && !data) {
      notify('This route is unavailable in the current schedule')
      return
    }
    const r = data ? run(data.train, data.day, data.ts) : selected
    if (!r) return
    if (data) {
      navigate({ kind: 'train', t: data.train, day: data.day }, { snap: 'mini' })
      remember(data.train.num)
    }
    const matched =
      options?.sight && !data
        ? sights(r.train).find((s) => s.view?.item.id === options?.sight)?.view
        : undefined
    if (options?.sight && !matched) {
      notify('This landmark is outside the current route. Choose another spot along the way.')
      return
    }
    if (matched)
      options = {
        ...options,
        right: matched.right,
        angle: options?.angle ?? firstView(matched.item.id),
        km: Math.max(0, matched.at - viewingLead(matched.item.id)),
      }
    fromList.current = !!options?.returnToList
    setClockBefore(clock)
    setReplayFix(r.fix)
    if (
      !data &&
      options?.km !== undefined &&
      Number.isFinite(options.km) &&
      options.km >= 0 &&
      options.km <= route(r.train).total + 0.00051
    ) {
      changeTime(timeAt(r, Math.min(options.km, route(r.train).total)), 1)
    } else if (data || !inProgress(r)) {
      const ts = data ? data.ts : start(r.day) + r.times[1] * MIN + 4000
      changeTime(ts, data ? 0 : 2)
    }
    setReturnPose(api.current?.pose())
    setJourney(data)
    setPreparing(true)
    show(undefined)
    setLighting(
      options?.mode ??
        (data && !mapDark && ['city', 'palm'].includes(data.view.kind) ? 'sunset' : undefined),
    )
    setRightWindow(!!options?.right)
    setAngle(options?.angle ?? (data ? 'front' : 'follow'))
    setThree(true)
    setFollow(!data)
    setSpotlight('')
    setSnap('mini')
    setView({ kind: 'stay' })
  }
  function leave3D() {
    let from = returnPose
    endRide()
    setSnap('half')
    if (adventure || fromList.current) {
      fromList.current = false
      const entry = stack.current.pop()
      if (entry?.pose) from = entry.pose
      setPage(entry?.page || initialPage())
      setHistoryKey((x) => x + 1)
      scrollTo.current = entry?.scroll || 0
      setSnap(entry?.snap || 'half')
    }
    setView(
      from
        ? { kind: 'pose', value: from }
        : selected
          ? { kind: 'route', train: selected.train }
          : { kind: 'home' },
    )
  }
  function setCamera(mode: Camera, right?: boolean) {
    if (!selected) return
    if (right !== undefined) setRightWindow(right)
    setAngle(mode)
    setLens((k) => k + 1)
    if (journey) return
    setFollow(true)
    if (mode === 'free') {
      setPreparing(false)
      setView({ kind: 'point', p: selected.position, z: 12.75, tilt: true, immediate: true })
    } else if (angle === 'free') {
      setPreparing(true)
      setView({ kind: 'stay' })
    }
  }
  function gesture() {
    setFollow(false)
    if (three) setAngle('free')
  }
  function dismiss() {
    if (page.kind === 'station' || page.kind === 'train') {
      closeDetails()
      return
    }
    if (
      menu ||
      placing ||
      page.kind === 'search' ||
      page.kind === 'between' ||
      page.kind === 'rank' ||
      page.kind === 'india'
    ) {
      back()
      return
    }
    if (small) setSnap(snap === 'mini' ? 'half' : 'mini')
  }
  function drop() {
    show(undefined)
    setPlacing(!placing)
    setSnap(placing ? 'half' : 'mini')
  }
  function locate(keepSearch = false) {
    if (locating) return
    if (!navigator.geolocation) {
      notify('Place a pin to find trains near you')
      drop()
      return
    }
    setLocating(true)
    const token = ++locationId.current
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (token !== locationId.current) return
        setLocating(false)
        const p: Point = [pos.coords.longitude, pos.coords.latitude]
        setLocation(p)
        if (!keepSearch) pin(p, 'My location')
      },
      () => {
        if (token !== locationId.current) return
        setLocating(false)
        notify('Location unavailable. Choose a point on the map.')
        drop()
      },
      { maximumAge: 60_000, enableHighAccuracy: true, timeout: 9500 },
    )
  }
  function pin(p: Point, label = 'Dropped pin') {
    navigate(
      { kind: 'near', p, label },
      { replace: page.kind === 'near', target: { kind: 'point', p, z: 11.6 } },
    )
  }
  async function missing(n: string, runDay?: number) {
    const t = await loadSchedule(n, runDay ?? day)
    if (!t) return
    select(t, runDay ?? closestDay(t, now))
    notify('Opened the latest available timetable')
  }
  function openId(id: string) {
    if (id.startsWith('s:')) {
      openStation(id.slice(2))
      return
    }
    const t = numbered.get(id)
    if (t) select(t)
    else void missing(id)
  }
  // A scenic crossing has its own clock. Find this service at the actual
  // current instant and prefer an active run over the next departure.
  function findTrainNow(service: Train) {
    const t = numbered.get(service.num) ?? service,
      ts = Date.now()
    const day = closestDay(t, ts, fixes),
      r = run(t, day, ts, fixes[runId(t, day)])
    const moving = inProgress(r)
    remember(t.num)
    navigate(
      { kind: 'train', t, day },
      {
        replace: three,
        target: moving ? { kind: 'point', p: r.position, z: 10.4 } : { kind: 'route', train: t },
      },
    )
    resetTime()
    setFollow(moving)
    if (!moving) notify('Between runs · Showing the next departure')
  }
  function jumpToTrain(r: Run) {
    if (r.phase === 'cancelled') return
    changeTime(start(r.day) + (r.train.times[1] + 0.4) * MIN, 10)
    setView({ kind: 'point', p: point(r.train.stops[0][0]), z: 13 })
    setFollow(true)
    setSnap('half')
  }
  function goNow() {
    resetTime()
    if (selected) {
      const d = closestDay(selected.train, Date.now(), fixes)
      const r = run(selected.train, d, Date.now(), fixes[runId(selected.train, d)])
      setPage({ kind: 'train', t: r.train, day: d })
    }
  }
  useEffect(() => {
    if (redirect.current || (!complete && !priority)) return
    const url = new URL(window.location.href)
    const view = adventures.find((v) => v.slug === url.searchParams.get('ride'))
    if (view) {
      if (!ready || (!hasRails(view.num) && phase !== 'no-rails')) return
      redirect.current = true
      setIntro(adventures.indexOf(view) + 1)
      if (flat || !hasRails(view.num)) {
        const service = numbered.get(view.num)
        if (service) select(service)
        notify('This browser can show the route in 2D.')
        return
      }
      ride(view, readRideOptions(url.searchParams, true))
      return
    }
    redirect.current = true
    const n = url.searchParams.get('train') || '',
      s = url.searchParams.get('station') || ''
    const t = numbered.get(n),
      iso = url.searchParams.get('date')
    const d =
      iso && /^\d{4}-\d\d-\d\d$/.test(iso)
        ? Math.floor(Date.parse(iso + 'T00:00Z') / DAY)
        : undefined
    if (url.searchParams.has('passport')) {
      openPassport()
    } else if (url.searchParams.has('mystery')) {
      showMystery(sharedDay(url.searchParams.get('mystery'), today(Date.now())))
    } else if (url.searchParams.has('delays')) {
      showDelays()
    } else if (t) {
      select(t, d && Number.isFinite(d) && enabled(t, d) && Math.abs(d - day) < 8 ? d : undefined)
      if (url.searchParams.get('view') === '3d') {
        setPendingRide({ num: t.num, ...readRideOptions(url.searchParams, false) })
      }
    } else if (s && Object.hasOwn(stations, s)) openStation(s, true)
    else if (/^\d{5}[A-Z]?$/.test(n)) {
      find(n)
      notify('Service missing from this timetable. Check for a new schedule.')
    }
  }, [complete, phase, ready, flat, priority])
  // Both an early tap and a ride link wait for the same route and map.
  // Leaving the train cancels the intent, even on a very slow connection.
  useEffect(() => {
    if (!pendingRide || !ready || !selected) return
    if (pendingRide.num !== selected.train.num || three || selected.phase === 'cancelled') {
      setPendingRide(undefined)
      return
    }
    if (!routeReady) {
      if (phase !== 'offline' && phase !== 'no-rails') return
      let current = true
      void Promise.resolve(prioritizeRoute(selected.train.num)).then((loaded) => {
        if (!current || loaded) return
        setPendingRide(undefined)
        notify('Couldn’t load the tracks. Tap Ride 3D to retry.')
      })
      return () => {
        current = false
      }
    }
    setPendingRide(undefined)
    setMessage('')
    ride(undefined, pendingRide)
  }, [pendingRide, ready, routeReady, phase, selected?.id, three])
  const shareLink = journeyLink(window.location, {
    adventure,
    selected,
    station,
    angle,
    mode: dark ? 'night' : sunset ? 'sunset' : 'day',
    three,
    rightWindow,
    live: clock.live,
  })
  function share() {
    show('share')
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const writing =
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLTextAreaElement
      if (event.key === 'Escape') {
        if (fullscreen) {
          setFullscreen(false)
          return
        }
        if (!menu && !three && snap === 'full' && small && page.kind !== 'search') {
          setSnap('half')
          return
        }
        if (menu || placing || page.kind !== 'explore' || three) back()
        return
      }
      if (
        writing ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.repeat
      )
        return
      if (menu) return
      if (event.key === '/' && !three) {
        event.preventDefault()
        if (passport.active) openLog()
        else if (page.kind === 'delays' || page.kind === 'mystery') {
          sheet.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus()
        } else if (page.kind !== 'search') find()
      }
      if (event.key === 'f' && selected && !three) focus()
      if (event.key === 'r' && selected && !three) fullRoute()
      if (event.key === '3' && selected) {
        if (three) leave3D()
        else ride()
      }
      if (event.key === 't' && !three) show('clock')
      if (event.key === 'd') {
        if ((three && angle !== 'free') || journey) setLighting(dark ? 'day' : 'night')
        else updateMap({ mode: dark ? 'light' : 'dark' })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return {
    phase,
    passport,
    openPassport,
    openLog,
    delays,
    showDelays,
    mystery,
    showMystery,
    guessStation,
    guessPoint,
    confirmMystery,
    closeDetails,
    now,
    current,
    clock,
    changeTime,
    changeRate,
    resetTime,
    goNow,
    day,
    menu,
    show,
    album,
    openPhotos,
    api,
    view,
    setView,
    settings,
    updateMap,
    dark,
    mapDark,
    sunset,
    setLighting,
    takePicture,
    selected,
    station,
    mark,
    spotlight,
    three,
    follow,
    angle,
    journey,
    lens,
    preparing,
    setPreparing,
    scenery,
    setScenery,
    setCamera,
    visit,
    rightWindow,
    focus,
    fullRoute,
    ride,
    leave3D,
    adventure,
    findTrainNow,
    jumpToTrain,
    fullscreen,
    setFullscreen,
    ...filters,
    small,
    size,
    snap,
    setSnap,
    mobileInset,
    scrollTo,
    sheet,
    page,
    setPage,
    historyKey,
    navigate,
    back,
    choose,
    home,
    find,
    select,
    openStation,
    seeStop,
    openId,
    routeTab,
    setRouteTab,
    location,
    locating,
    locate,
    pin,
    drop,
    placing,
    radius,
    setRadius,
    notify,
    message,
    dismiss,
    gesture,
    share,
    shareLink,
    formations,
    setFormations,
    saved,
    bookmark,
    recent,
    setRecent,
    runs,
    scope,
    mapAnswer,
    all,
    viewRun,
    tracks,
    hasRails,
    routeReady,
    waitingForRide: !!pendingRide && pendingRide.num === selected?.train.num,
    complete,
    checking,
    check,
    fail,
    fixes: clock.live ? fixes : {},
    missing,
    intro,
    setIntro,
    setReady,
    ready,
    flat,
    setFlat,
  }
}
export type Controller = ReturnType<typeof useDashboard>
export const DashboardContext = createContext<Controller | null>(null)
export const useApp = () => useContext(DashboardContext)!
