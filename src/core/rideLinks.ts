import type { Camera } from '../MapStage'
import type { Adventure } from './rides.ts'
import { distanceCovered, type Run } from './motion.ts'
import { dayString } from './time.ts'

export type RideOptions = {
  mode?: 'day' | 'night' | 'sunset'
  angle?: Camera
  right?: boolean
  km?: number
  sight?: string
  returnToList?: boolean
}

const cameraModes: readonly Camera[] = ['front', 'side', 'orbit', 'aerial', 'window']

export function readRideOptions(params: URLSearchParams, scenic: boolean): RideOptions {
  const mode = params.get('light')
  const camera = params.get('camera')
  const angle = cameraModes.find((value) => value === camera)
  const options = {
    mode: mode === 'day' || mode === 'night' || mode === 'sunset' ? mode : undefined,
    right: params.get('side') === 'right',
  } as const
  if (scenic) {
    return {
      ...options,
      angle: camera === 'follow' || camera === 'free' ? camera : (angle ?? 'front'),
    }
  }
  const raw = params.get('km')?.trim()
  const km = raw ? Number(raw) : NaN
  return {
    ...options,
    angle,
    sight: params.get('sight') || undefined,
    km: Number.isFinite(km) && km >= 0 ? km : undefined,
  }
}

type JourneyLink = {
  adventure?: Adventure
  selected?: Run
  station?: string
  angle: Camera
  mode: NonNullable<RideOptions['mode']>
  three: boolean
  rightWindow: boolean
  live: boolean
}

// Start with a clean URL. A pin, browser location or private search should
// never travel with a station, train or scenic ride link.
export function journeyLink(location: Pick<URL, 'origin' | 'pathname'>, state: JourneyLink) {
  const { adventure, selected, station, angle, mode, three, rightWindow, live } = state
  const url = new URL(location.pathname, location.origin)
  const params = url.searchParams
  if (adventure) {
    params.set('ride', adventure.slug)
    params.set('light', mode)
    if (angle !== 'front') params.set('camera', angle)
  } else if (selected) {
    params.set('train', selected.train.num)
    params.set('date', dayString(selected.day))
    if (three && angle !== 'free') {
      params.set('view', '3d')
      params.set('light', mode)
      if (angle !== 'follow') params.set('camera', angle)
    }
  }
  if (three && angle !== 'free') {
    if (angle === 'window') params.set('side', rightWindow ? 'right' : 'left')
    // Only an explicit replay is shared at a frozen point on the route.
    if (!adventure && selected && !live) params.set('km', distanceCovered(selected).toFixed(3))
  }
  if (station) params.set('station', station)
  return url
}
