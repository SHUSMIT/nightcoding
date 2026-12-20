import * as T from 'three'
import type { Camera } from '../MapStage'
import type { Ride, Scenery } from '../core/rides'
import { instant, type ClockState } from '../core/time'
import type { trainWindow } from './window'
import { run, distanceCovered, type Fix } from '../core/motion'
import { clamp } from '../core/geometry'
import { lookout } from './lookout'
import { headlights } from './headlamps'
import { consist } from './rollingStock'
import { LocalTrack, buildTrack } from './track'
import { overhead, type Overhead } from './optical'
import { atmosphere } from './atmosphere'
import { landscape, terrain, type Elevation } from './country'
import { bridge } from './bridges'
import type { Library, Vehicles } from '../core/modelPacks'
import { surroundings } from './towns'
import { release, add, scaled, type Vec } from './solid'

export type Controls = {
  clock: ClockState
  ts: number
  end: number
  angle: Camera
  rightWindow: boolean
  reset: number
  full: boolean
  ready: () => void
  finish: () => void
  failed: () => void
  busy: () => void
  coverage: (data: Scenery) => void
  fix?: Fix
}
const { sin, cos, PI, abs, max, min, exp } = Math
const rad = PI / 180
type View = { azimuth: number; elevation: number; radius: number; target: number; altitude: number }
const chase: View = { azimuth: -147, elevation: 14, radius: 57, target: -3, altitude: 1.6 }
const face: View = { azimuth: -31, elevation: 10, radius: 47, target: 3, altitude: 2 }
const side: View = { azimuth: -79, elevation: 10, radius: 74, target: -16, altitude: 1 }
const orbit: View = { azimuth: -52, elevation: 16, radius: 61, target: -10, altitude: 1.5 }
const wide: View = { azimuth: -77, elevation: 16, radius: 270, target: -48, altitude: -8 }
const aerial: View = { azimuth: -127, elevation: 39, radius: 248, target: -56, altitude: 2 }
const views = { follow: chase, front: face, side, orbit, aerial, window: side, free: wide }
const shortest = (v: number) => (((v % 360) + 540) % 360) - 180

// Keep the 3D tour's own projection separate from the interactive world map.
// The camera is in local east/north/up metres. Every car follows the same
// measured alignment as the map even across curves and while scrubbing.
export type Trip = Pick<Ride, 'train' | 'day' | 'anchor'> & { view?: Ride['view'] }
export function crossing(
  canvas: HTMLCanvasElement,
  ride: Trip,
  night: boolean,
  dem: Elevation | undefined,
  props: () => Controls,
  models?: Library,
  ordinary?: typeof trainWindow,
  sunset = false,
  economical = false,
  vehicles?: Vehicles,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: !economical,
    alpha: false,
    powerPreference: economical ? 'default' : 'high-performance',
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  // Clip foreground roofs and bridges in chase views. The same geometry
  // remains intact from inside the carriage and when seen from above.
  renderer.localClippingEnabled = !!ordinary
  const cutaway = new T.Plane(new T.Vector3(0, 0, 1), 1e6)
  const normal = new T.Vector3(),
    edge = new T.Vector3()
  function dress(group: T.Object3D) {
    colour(group)
    group.traverse((o) => {
      if (o.userData.cutaway && o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial)
        o.material.clippingPlanes = [cutaway]
    })
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(44, 1, 0.35, 13200)
  camera.up.set(0, 0, 1)
  let width = 0,
    height = 0,
    frame = 0,
    disposed = false,
    loaded = false,
    finished = false,
    time = 0
  const compact = economical || innerWidth < 750 || navigator.hardwareConcurrency <= 4
  let axis = new LocalTrack(ride.train, ride.anchor)
  const kind = ride.view?.kind ?? 'valley',
    alpine = kind === 'alpine'
  const initialReport = props().fix
  let train = consist(ride.train, night, vehicles, initialReport)
  canvas.dataset.model = train.group.name
  canvas.dataset.scenery = models ? 'detailed' : 'standard'
  scene.add(train.group)
  const district = ordinary?.(scene, ride.train, night, compact, models, invalidate, () =>
    props().failed(),
  )
  const world = district ? undefined : landscape(axis, kind, dem)
  const heading = axis.tangent(ride.anchor, 24)
  const light = atmosphere(
    scene,
    kind,
    night,
    world?.sea ?? -20,
    world?.side ?? [heading[1], -heading[0], 0],
    compact,
    !!district,
    sunset,
  )
  function colour(root: T.Object3D) {
    if (!sunset) return
    root.traverse((item) => {
      if (item instanceof T.Mesh && item.material instanceof T.MeshBasicMaterial)
        if (item.material.userData.drape) item.material.color.setRGB(1.02, 0.949, 0.89)
        else item.material.color.setRGB(1.15, 0.864, 0.681)
    })
  }
  const lamps = night ? headlights() : undefined
  let town: ReturnType<typeof surroundings> | undefined
  let land = world?.land
  let regionRoot: T.Group | undefined
  let installed: string[] | undefined
  let plateId = 0
  let activeYear: Overhead['year'] | undefined
  function drape(
    landscape: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>,
    job: Promise<Overhead | undefined>,
    coverage: Scenery,
  ) {
    const id = ++plateId
    activeYear = undefined
    canvas.dataset.satellite = 'none'
    job
      .then((image) => {
        if (disposed || plateId !== id || !image) return
        landscape.material.userData.drape(image)
        activeYear = image.year
        canvas.dataset.satellite = String(activeYear)
        props().coverage({ ...coverage, satellite: activeYear })
        invalidate()
      })
      .catch(() => {
        /* This enhancement is optional on constrained devices. */
      })
  }
  const scenicCoverage = {
    elevation: !!dem,
    streets: false,
    buildings: 0,
    illustratedBuildings: 0,
    tracks: false,
  }
  if (world) {
    const x = ride.anchor
    const extent = alpine ? [-1408, 1040] : kind === 'ocean' ? [-1856, 900] : [-1200, 1100]
    const start = Math.floor((x + extent[0]) / 48) * 48
    const tracks = buildTrack(axis, night, start, x + extent[1], true)
    town = surroundings(world, night, compact, models)
    const ground = terrain(world, night, compact, sunset)
    drape(ground, overhead(axis, compact), scenicCoverage)
    scene.add(ground, town.group, bridge(axis, world, night), tracks)
    lamps?.illuminate(tracks)
    lamps?.illuminate(ground)
    // The sub-pixel rail details are invisible in the rippled reflection.
    tracks.layers.set(1)
  }
  colour(scene)
  let loading = false
  camera.layers.enable(1)
  const shadowMaterial = new T.MeshBasicMaterial({
    color: 0x111827,
    transparent: true,
    opacity: 0.39,
    depthWrite: false,
  })
  const shadowPlane = new T.PlaneGeometry(4.37, 23.04)
  const shadows = train.offsets.map(() => {
    const shade = new T.Mesh(shadowPlane, shadowMaterial)
    shade.layers.set(1)
    scene.add(shade)
    return shade
  })
  function position(distance: number) {
    for (let i = 0; i < train.offsets.length; i++) {
      const car = train.group.children[i],
        d = distance - train.offsets[i],
        direction = axis.tangent(d, 7.5)
      const at = axis.point(d)
      car.position.set(...at)
      if (i === 0) lamps?.follow(at, direction, train.group.name.startsWith('wap') ? 9.8 : 11.8)
      const angle = -Math.atan2(direction[0], direction[1])
      const reverse = train.reverseTail && i === train.offsets.length - 1
      car.rotation.set(
        Math.asin(direction[2]) * (reverse ? -1 : 1),
        0,
        angle + (reverse ? PI : 0),
        'ZXY',
      )
      const shadow = shadows[i]
      shadow.position.set(at[0] + direction[1] * 0.64, at[1] - direction[0] * 0.64, at[2] - 0.15)
      shadow.rotation.set(Math.asin(direction[2]), 0, angle, 'ZXY')
    }
  }
  let last = 0,
    previous = props().angle,
    reset = props().reset
  let yaw = 0,
    pitch = 0,
    mult = 1,
    rotation = 0,
    lastClock = -1
  let quality = min(window.devicePixelRatio, economical ? 0.9 : compact ? 1.32 : 1.67)
  let rendered = 0,
    interval = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let shot = { ...views[previous] }
  const target = new T.Vector3()
  let center = 0
  function animate(now: number) {
    try {
      paint(now)
    } catch (error) {
      console.error('Could not render the ride', error)
      props().failed()
    }
  }
  function invalidate() {
    if (!disposed && !frame && !document.hidden) frame = requestAnimationFrame(animate)
  }
  const controls = new AbortController(),
    opts = { signal: controls.signal }
  const pointers = new Map<number, [number, number]>()
  const span = () => {
    const [a, b] = [...pointers.values()]
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, [e.clientX, e.clientY])
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      invalidate()
      const before = span()
      pointers.set(e.pointerId, [e.clientX, e.clientY])
      if (pointers.size > 1) {
        const after = span()
        if (before > 1 && after > 1) mult = clamp((mult * before) / after, 0.56, 3.5)
      } else {
        const dx = e.clientX - p[0],
          dy = e.clientY - p[1]
        if (props().angle === 'window') {
          yaw = clamp(yaw - dx * 0.22, -68, 68)
          pitch = clamp(pitch + dy * 0.18, -40, 44)
        } else {
          yaw -= dx * 0.34
          pitch = clamp(pitch + dy * 0.18, -16, 61)
        }
      }
    },
    opts,
  )
  const up = (e: PointerEvent) => pointers.delete(e.pointerId)
  canvas.addEventListener('pointercancel', up, opts)
  canvas.addEventListener('pointerup', up, opts)
  canvas.addEventListener('lostpointercapture', up, opts)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      invalidate()
      mult = clamp(mult * exp(clamp(e.deltaY, -200, 200) * 0.0027), 0.56, 3.5)
    },
    { ...opts, passive: false },
  )
  canvas.addEventListener(
    'dblclick',
    () => {
      yaw = pitch = 0
      mult = 1
      invalidate()
    },
    opts,
  )
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      if (!disposed) {
        e.preventDefault()
        props().failed()
      }
    },
    opts,
  )
  function lensAngle() {
    return clamp(45 + max(0, 1 - camera.aspect) * 52, 45, 71)
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    const pixelBudget = economical ? 1450000 : compact ? 2300000 : 4100000
    renderer.setPixelRatio(min(quality, Math.sqrt(pixelBudget / (width * height))))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.fov = lensAngle()
    camera.updateProjectionMatrix()
  }
  const status = (now: number) => {
    if (!loaded || document.hidden) return
    const dt = now - last
    if (dt < 1 || dt > 250) return
    interval += dt
    if (++rendered >= 42) {
      const average = interval / rendered
      if (average > 37 && quality > 0.82) {
        quality = max(0.82, quality * 0.8)
        resize()
      }
      rendered = 0
      interval = 0
    }
  }
  function paint(now: number) {
    frame = 0
    if (disposed || document.hidden) return
    const c = props()
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize()
    if (!width || !height) return
    const deltaT = min(90, max(0, now - last)) * 0.001
    const moment = clamp(instant(c.clock), c.ts, c.end)
    status(now)
    last = now
    if (previous !== c.angle || c.reset !== reset) {
      previous = c.angle
      reset = c.reset
      yaw = pitch = rotation = 0
      mult = 1
    }
    if (moment < c.end) finished = false
    if (moment === c.end && !finished) {
      finished = true
      c.finish()
    }
    if (!reduced && c.angle === 'orbit' && !pointers.size && c.clock.rate) rotation += deltaT * 8
    const setting = views[c.angle],
      panorama = c.angle === 'free'
    const aspect = camera.aspect,
      portrait = aspect < 0.85
    let distance = distanceCovered(run(ride.train, ride.day, moment, c.fix)) * 1000
    const reference = distance
    if (district) {
      const region = district.position(distance)
      if (!region) {
        if (loaded && !loading) {
          loading = true
          regionRoot = undefined
          c.busy()
        }
        return
      }
      if (loading) {
        loading = false
        c.ready()
      }
      if (regionRoot !== region.root) {
        regionRoot = region.root
        installed = region.coverage.landmarks
        c.coverage(region.coverage)
        drape(region.ground, region.imagery, region.coverage)
        lamps?.illuminate(region.root)
        dress(region.root)
        axis = region.axis
        lastClock = -1
      }
      land = region.land
      // At a reversal the opposite end takes the lead. Keep the middle of
      // the train beside the same station marker across the change of cab.
      const length = train.offsets.at(-1)!
      if (axis.bufferStart || axis.bufferEnd || axis.section.turns) {
        // The marker at a stub terminal is close to the buffer. Hold the
        // whole consist on the platform side, then smoothly return to the
        // normal reference as the last coach clears the yard.
        const centre = axis.section.turns ? length / 2 : 0
        const ramp = (metres: number) => {
          const t = clamp(metres / Math.max(1450, length * 4.6))
          return 1 - t * t * (3 - 2 * t)
        }
        distance +=
          centre +
          (axis.bufferStart ? (length - centre) * ramp(distance) : 0) -
          (axis.bufferEnd ? centre * ramp(axis.section.end - distance) : 0)
      }
    }
    if (lastClock !== moment) {
      position(distance)
      lastClock = moment
    }
    const windowSeat = c.angle === 'window'
    const damping = !windowSeat && loaded && !reduced ? 1 - exp(-deltaT * 6.9) : 1
    const destination =
      district && c.angle === 'follow'
        ? { ...setting, radius: 43, elevation: 12, azimuth: -135, target: -5 }
        : district && c.angle === 'front'
          ? { ...setting, radius: 31, elevation: 9, azimuth: -31, target: 4.7 }
          : district && c.angle === 'side'
            ? { ...setting, radius: 62, elevation: 16 }
            : panorama && alpine
              ? sunset
                ? { ...setting, radius: 703, altitude: -67, elevation: 6, azimuth: 106 }
                : { ...setting, radius: 754, altitude: -64, elevation: 11, azimuth: -81 }
              : !district && alpine && sunset && c.angle === 'front'
                ? { ...setting, azimuth: 40 }
                : !district && alpine && sunset && c.angle === 'side'
                  ? { ...setting, azimuth: 91 }
                  : panorama && kind === 'ocean'
                    ? { ...setting, radius: 296, altitude: 4, elevation: 14 }
                    : setting
    const az = destination.azimuth + yaw + rotation
    shot.azimuth += shortest(az - shot.azimuth) * damping
    shot.elevation += (clamp(destination.elevation + pitch, 4, 74) - shot.elevation) * damping
    const focusOffset =
      portrait && !panorama
        ? max(c.angle === 'aerial' ? -37 : -3, destination.target)
        : destination.target
    const targetRadius =
      destination.radius *
      mult *
      (portrait ? (panorama ? (alpine ? 1.42 : 1.04) : 1.18 * max(1, 0.456 / aspect)) : 1)
    shot.radius += (max(21, targetRadius) - shot.radius) * damping
    shot.target += (focusOffset - shot.target) * damping
    shot.altitude += (destination.altitude - shot.altitude) * damping
    const targetCenter = panorama ? (alpine ? 0.91 : kind === 'ocean' ? 0.82 : 0.24) : 0
    center += (targetCenter - center) * damping
    const moving =
      abs(shortest(az - shot.azimuth)) > 0.03 ||
      abs(shot.elevation - clamp(destination.elevation + pitch, 4, 74)) > 0.03 ||
      abs(shot.radius - max(21, targetRadius)) > 0.012 ||
      abs(shot.target - focusOffset) > 0.01 ||
      abs(shot.altitude - destination.altitude) > 0.01 ||
      abs(center - targetCenter) > 0.00006
    const focal = distance + shot.target
    // Bring the span into view as the locomotive approaches, but keep
    // the front of the train visible even at the ends of a portrait ride.
    // The part of the frame behind the cab can show more of the coaches.
    const halfWidth = shot.radius * Math.tan((camera.fov * rad) / 2) * aspect
    const offset = shot.target + (ride.anchor - focal) * center
    const limit =
      halfWidth * (panorama && alpine ? (offset > 0 ? 1.38 : 0.94) : offset > 0 ? 0.23 : 0.55)
    const aim = axis.point(distance + limit * Math.tanh(offset / limit))
    const forward = axis.tangent(focal, 42),
      right: Vec = [forward[1], -forward[0], 0]
    aim[2] += shot.altitude
    const azimuth = shot.azimuth * rad,
      elevation = shot.elevation * rad,
      radius = shot.radius
    const horizontal = add(scaled(right, sin(azimuth)), scaled(forward, cos(azimuth)))
    const eye = add(aim, scaled(horizontal, radius * cos(elevation)))
    eye[2] = max(
      aim[2] + radius * sin(elevation),
      (land?.(eye[0], eye[1]) ?? 0) + (district ? 5.1 : 10),
      district ? aim[2] - shot.altitude + (c.angle === 'front' ? 6.6 : 9) : 7.5,
    )
    const pos = distance - train.offsets[1]
    const sight =
      district && (windowSeat || c.angle === 'aerial')
        ? lookout(axis, reference, pos, installed, land)
        : undefined
    if (windowSeat) {
      // An eye just outside the glass of the first passenger coach. Align to
      // that carriage's chord, not the direction at the head of the train.
      // A fixed height above the rails preserves nearby parallax at low speed.
      const seat = axis.point(pos)
      const facing = axis.tangent(pos, 7.5)
      const hand = c.rightWindow ? 1 : -1
      const inside = district && (axis.flags(pos) & 2) !== 0
      const pointing = sight?.bend(c.rightWindow, facing)
      const look =
        clamp((inside ? 38 : district ? 73 : 81) + (pointing?.turn ?? 0) + yaw * hand, 22, 148) *
        rad
      const tilt =
        (pitch + (pointing?.tilt ?? 0) - (district ? 2 : alpine ? 11 : kind === 'ocean' ? 6 : 4)) *
        rad
      const sway = reduced ? 0 : 0.014 * sin(pos * 0.24) + 0.004 * sin(pos * 0.98)
      const dx = hand * facing[1],
        dy = -hand * facing[0]
      const x = seat[0] + dx * (1.79 + sway)
      const y = seat[1] + dy * (1.79 + sway)
      const z = seat[2] + 2.39 + sway * 0.38
      camera.position.set(x, y, z)
      target.set(
        x + 52 * (sin(look) * dx + cos(look) * facing[0]),
        y + 52 * (sin(look) * dy + cos(look) * facing[1]),
        z + 52 * Math.tan(tilt),
      )
      camera.fov = clamp(
        (portrait ? 82 : 54) * (pointing?.zoom ?? 1) * clamp(mult, 0.54, 1.32),
        22,
        96,
      )
    } else {
      sight?.panorama(eye, aim, yaw, pitch, mult, portrait)
      camera.position.set(...eye)
      target.set(...aim)
      camera.fov = lensAngle()
    }
    camera.lookAt(target)
    if (district) {
      if (windowSeat || c.angle === 'aerial' || panorama) cutaway.constant = 1e6
      else {
        camera.getWorldDirection(normal)
        edge.copy(camera.position).addScaledVector(normal, camera.position.distanceTo(target) * 0.9)
        cutaway.setFromNormalAndCoplanarPoint(normal, edge)
      }
      if (windowSeat) camera.layers.enable(2)
      else camera.layers.disable(2)
    }
    const lift = c.full
      ? 0
      : windowSeat
        ? min(height * 0.043, 33)
        : min(height * 0.078, portrait ? 66 : 48)
    camera.setViewOffset(width, height, 0, lift, width, height)
    time = (moment - c.ts) / 1000
    town?.update(time)
    light.update(time, renderer, camera, target, quality)
    renderer.render(scene, camera)
    if (!loaded) {
      loaded = true
      if (world) c.coverage({ ...scenicCoverage, satellite: activeYear })
      c.ready()
    }
    if ((!windowSeat && moving) || (c.clock.rate && !finished)) invalidate()
  }
  const observer = new ResizeObserver(invalidate)
  observer.observe(canvas)
  document.addEventListener('visibilitychange', invalidate, opts)
  resize()
  invalidate()
  function capture() {
    if (!loaded || loading || disposed || !width || !height) return
    const view = document.createElement('canvas')
    const portrait = height > width
    view.width = portrait ? 1080 : 1920
    view.height = portrait ? 1350 : Math.round(1920 / clamp(width / height, 1.35, 1.96))
    const ctx = view.getContext('2d')
    if (!ctx) return
    const lens = camera.clone()
    lens.clearViewOffset()
    lens.aspect = view.width / view.height
    lens.fov = portrait && props().angle !== 'window' ? 55 : camera.fov
    lens.updateProjectionMatrix()
    try {
      renderer.setPixelRatio(1)
      renderer.setSize(view.width, view.height, false)
      light.update(time, renderer, lens, target, 1)
      renderer.render(scene, lens)
      ctx.drawImage(canvas, 0, 0)
      if (activeYear) view.dataset.satellite = String(activeYear)
      return view
    } finally {
      resize()
      invalidate()
    }
  }
  return {
    invalidate,
    capture,
    equip(library: Vehicles) {
      if (disposed || vehicles) return
      const replacement = consist(ride.train, night, library, initialReport)
      vehicles = library
      scene.remove(train.group)
      release(train.group)
      train = replacement
      colour(train.group)
      scene.add(train.group)
      canvas.dataset.model = train.group.name
      lastClock = -1
      invalidate()
    },
    decorate(library: Library) {
      if (disposed || models) return
      models = library
      if (district) district.setModels(library, dress)
      if (world && town) {
        const next = surroundings(world, night, compact, library)
        scene.remove(town.group)
        release(town.group)
        town = next
        colour(town.group)
        scene.add(town.group)
      }
      canvas.dataset.scenery = 'detailed'
      invalidate()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      controls.abort()
      observer.disconnect()
      district?.dispose()
      light.dispose()
      release(scene)
      if (!renderer.getContext().isContextLost()) renderer.resetState()
      renderer.dispose()
      if (!canvas.isConnected) renderer.forceContextLoss()
    },
  }
}
