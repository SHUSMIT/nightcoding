import { useEffect, useRef, useState } from 'react'
import type { Ride } from '../core/rides'
import { distanceCovered, type Run } from '../core/motion'
import { MIN, start } from '../core/time'
import type { Controls, Trip } from '../render/crossing'
import { readBundle } from '../core/catalog'
import type { Elevation } from '../render/country'
import { requestPack, family } from '../core/modelPacks'
import { loadViewer } from '../loadViewer'
import { useApp } from './controller'
import { Panorama } from '../Panorama'

type Issue = 'download' | 'graphics'
const retryKey = 'tr24:retry-ride'

// Browsers can remember a failed dynamic import for the life of a tab.
// Only replace it if the app itself is reachable. Never loop on an outage.
async function recoverDownload(active: () => boolean, link: () => URL) {
  try {
    const last = Number(sessionStorage.getItem(retryKey))
    if (Date.now() - last < 120000 || !navigator.onLine) return false
    const response = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(4500) })
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return false
    if (!active()) return false
    sessionStorage.setItem(retryKey, String(Date.now()))
    location.replace(link())
    return true
  } catch {
    return false
  }
}

export function rideBounds(r: Run) {
  return {
    ts: start(r.day) + r.times[1] * MIN,
    end: start(r.day) + r.times[r.times.length - 2] * MIN,
  }
}
export function ScenicPlayer({ ride }: { ride?: Ride }) {
  const a = useApp(),
    canvas = useRef<HTMLCanvasElement>(null),
    state = useRef(a)
  const started = useRef<Ride | undefined>(undefined)
  const [attempt, retry] = useState(0)
  const [issue, setIssue] = useState<Issue>()
  const selected = a.selected!
  state.current = a
  const render = useRef<(() => void) | undefined>(undefined)
  useEffect(() => {
    render.current?.()
  }, [a.clock, a.angle, a.rightWindow, a.lens, a.fullscreen, selected.fix])
  useEffect(() => {
    let closed = false,
      dispose: (() => void) | undefined
    a.setPreparing(true)
    a.setScenery(undefined)
    setIssue(undefined)
    const route: Trip = ride ?? {
      train: selected.train,
      day: selected.day,
      anchor: distanceCovered(selected) * 1000,
    }
    let failedOnce = false
    const failed = () => {
      if (closed || failedOnce) return
      failedOnce = true
      a.setPreparing(true)
      if (attempt === 0) retry(1)
      else setIssue('graphics')
    }
    const controls = (): Controls => {
      const p = state.current
      // Live reports can revise the end time after the renderer starts.
      // Read the same bounds as the slider without resetting the camera.
      const { ts, end } = ride ?? rideBounds(p.selected ?? selected)
      return {
        ts,
        end,
        clock: p.clock,
        angle: p.angle,
        rightWindow: p.rightWindow,
        full: p.fullscreen,
        reset: p.lens,
        fix: ride ? undefined : p.selected?.fix,
        ready() {
          if (closed) return
          try {
            sessionStorage.removeItem(retryKey)
          } catch {}
          p.setPreparing(false)
          // Changing the light rebuilds the scene. Preserve the playhead
          // and paused state across that transition.
          if (ride && started.current !== ride) {
            started.current = ride
            p.changeTime(ride.ts, ride.view.pace)
          }
        },
        busy() {
          if (!closed) {
            p.setPreparing(true)
            p.setScenery(undefined)
          }
        },
        coverage(data) {
          if (!closed) p.setScenery(data)
        },
        finish() {
          if (!closed) p.changeTime(end, 0)
        },
        failed,
      }
    }
    const elevation = ride
      ? readBundle<Elevation>('elevation/' + ride.view.kind, '2').catch(() => undefined)
      : undefined
    const scenery = requestPack('railway')
    const vehicles = requestPack(family(route.train))
    async function open() {
      const viewer = await loadViewer().catch(() => undefined)
      if (closed) return
      if (!viewer) {
        if (
          !(await recoverDownload(
            () => !closed,
            () => state.current.shareLink,
          )) &&
          !closed
        )
          setIssue('download')
        return
      }
      const height = await elevation
      if (closed || !canvas.current) return
      const player = viewer.crossing(
        canvas.current,
        route,
        a.dark,
        height,
        controls,
        scenery.data,
        ride ? undefined : viewer.trainWindow,
        a.sunset,
        attempt > 0,
        vehicles.data,
      )
      // A slow or missing optional model must not delay a playable frame.
      if (!vehicles.data)
        void vehicles.ready
          .then((pack) => {
            if (!closed && pack) player.equip(pack)
          })
          .catch(() => {})
      if (!scenery.data)
        void scenery.ready
          .then((pack) => {
            if (!closed && pack) player.decorate(pack)
          })
          .catch(() => {})
      dispose = player.dispose
      render.current = player.invalidate
      a.takePicture.current = player.capture
    }
    void open().catch((error) => {
      if (!closed) {
        console.error('Could not start the ride', error)
        failed()
      }
    })
    return () => {
      closed = true
      render.current = undefined
      a.takePicture.current = undefined
      dispose?.()
    }
  }, [ride, a.dark, a.sunset, selected.id, selected.train, attempt])
  return (
    <>
      <canvas
        key={attempt}
        ref={canvas}
        className="journey-world"
        aria-label={
          (ride?.view.caption ?? selected.train.name) +
          '. Drag to rotate the camera and pinch or scroll to zoom.'
        }
      />
      {!issue && a.angle === 'window' && (
        <div className={'coach-window' + (a.dark ? ' dimmed' : '')} aria-hidden="true" />
      )}
      {issue ? (
        <div className="journey-intro ride-recovery" role="alert">
          <div>
            <strong>
              {issue === 'download'
                ? 'The 3D view couldn’t download'
                : 'The 3D view was interrupted'}
            </strong>
            <span>
              {issue === 'download'
                ? 'Check your connection and reload this ride.'
                : 'Try again with lighter graphics, or return to the route.'}
            </span>
            <section>
              <button className="secondary" onClick={a.leave3D}>
                Back to map
              </button>
              <button
                className="primary"
                onClick={() =>
                  issue === 'download' ? location.replace(a.shareLink) : retry((n) => n + 1)
                }
              >
                {issue === 'download' ? 'Reload ride' : 'Try again'}
              </button>
            </section>
          </div>
        </div>
      ) : (
        a.preparing && (
          <div className={'journey-intro' + (ride ? '' : ' local-ride')} role="status">
            {ride ? (
              <Panorama kind={ride.view.kind} dark={a.dark} />
            ) : (
              <img src={'/art/india-map' + (a.dark ? '-night' : '') + '.jpg'} alt="" />
            )}
            <div>
              <span className="load-dot" /> {ride ? 'Preparing the crossing' : 'Loading the view'}
            </div>
          </div>
        )
      )}
    </>
  )
}
