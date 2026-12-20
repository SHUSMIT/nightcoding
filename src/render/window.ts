import * as T from 'three'
import type { Train } from '../core/catalog'
import { route } from '../core/geometry'
import { sceneWindow } from './sections'
import { LocalTrack } from './track'
import { neighbourhood, type District } from './neighbourhood'
import { fetchField, type Field } from './geography'
import type { Library } from './models'
import { painter } from './surface'
import { release } from './solid'
import { loadPlatforms, type PlatformAtlas } from './stationData'
import { loadArchitecture, type Architecture } from './architecture'
import { overhead } from './optical'

// Keep the active landscape plus the next piece of line. Only fetch a
// neighbourhood once scrubbing has settled, never the entire itinerary.
export function trainWindow(
  scene: T.Scene,
  train: Train,
  night: boolean,
  compact: boolean,
  models: Library | undefined,
  invalidate: () => void,
  failed: () => void,
) {
  const paint = painter()
  let atlas: PlatformAtlas | undefined
  const layouts = loadPlatforms().then((data) => (atlas = data))
  const trip = route(train)
  const anchor = (d: number) => sceneWindow(trip, d).anchor
  let current: District | undefined, next: District | undefined
  let requested: number | undefined,
    latest = 0
  let generation = 0,
    closed = false,
    timer: number | undefined,
    fallback: number | undefined
  function display(part: District) {
    if (current) {
      scene.remove(current.root)
      release(current.root)
    }
    current = part
    scene.add(part.root)
    invalidate()
  }
  function load(at: number, immediate: boolean) {
    window.clearTimeout(timer)
    window.clearTimeout(fallback)
    requested = at
    const id = ++generation
    if (next) {
      release(next.root)
      next = undefined
    }
    const axis = new LocalTrack(train, at)
    timer = window.setTimeout(
      () => {
        if (closed || id !== generation) return
        const imagery = overhead(axis, compact)
        let buildings: Architecture = []
        const local = loadArchitecture(axis)
          .then((value) => (buildings = value))
          .catch(() => [])
        const district = (field: Field, raster?: Awaited<ReturnType<typeof paint.draw>>) => ({
          ...neighbourhood(axis, field, night, compact, models, raster, atlas, buildings),
          imagery,
        })
        let partial: Field = { sheets: [] }
        const simple = () => {
          if (closed || id !== generation || anchor(latest) !== at || current?.axis.anchor === at)
            return
          try {
            display(district(partial))
          } catch {
            failed()
          }
        }
        fallback = window.setTimeout(simple, immediate ? 1350 : 1750)
        fetchField(axis, (value) => {
          partial = value
        })
          .then(async (field) => {
            if (axis.stations.length) await layouts
            await local
            if (closed || id !== generation) return
            const raster = await paint.draw(axis, field, compact)
            if (closed || id !== generation) return
            window.clearTimeout(fallback)
            requested = undefined
            if (
              current?.axis.anchor === at &&
              !field.sheets.length &&
              !field.height &&
              !atlas &&
              !buildings.length
            )
              return
            const part = district(field, raster)
            if (anchor(latest) === at) display(part)
            else next = part
          })
          .catch(() => {
            if (closed || id !== generation) return
            window.clearTimeout(fallback)
            requested = undefined
            partial = { sheets: [] }
            simple()
          })
      },
      immediate ? 0 : 105,
    )
  }
  function position(distance: number) {
    latest = distance
    const { anchor: at, until, section } = sceneWindow(trip, distance)
    if (at !== current?.axis.anchor) {
      if (next?.axis.anchor === at) {
        display(next)
        next = undefined
      } else if (at !== requested) load(at, !current && requested === undefined)
    } else if (until - distance < 260 && requested === undefined && until < trip.total * 1000) {
      const ahead = anchor(until)
      if (ahead !== at && next?.axis.anchor !== ahead) load(ahead, false)
    }
    return current &&
      current.axis.section.start === section.start &&
      Math.abs(distance - current.axis.anchor) < 600
      ? current
      : undefined
  }
  function dispose() {
    closed = true
    paint.stop()
    generation++
    window.clearTimeout(timer)
    window.clearTimeout(fallback)
    if (next) release(next.root)
  }
  function setModels(library: Library, tint: (root: T.Object3D) => void) {
    if (closed || models) return
    models = library
    for (const part of [current, next]) {
      if (part?.decorate) tint(part.decorate(library))
    }
    invalidate()
  }
  return { position, dispose, setModels }
}
