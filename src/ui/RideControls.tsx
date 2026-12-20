import { useRef, useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  Bird,
  ChevronDown,
  ChevronRight,
  Compass,
  Expand,
  LocateFixed,
  Maximize,
  Minimize,
  Moon,
  Milestone,
  Navigation,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Scan,
  Share,
  Sun,
  Sunset,
  TrainFront,
  PanelsTopLeft,
  ChevronLeft,
} from 'lucide-react'
import { speedText, nextStopIndex } from '../core/motion'
import { clock, fmt, dayLabel, today } from '../core/time'
import { heading } from '../core/geometry'
import { useApp } from './controller'
import { Cover } from './Photos'
import { crossingPhotos, frames, trainAlbum } from '../core/photos'
import { Trackside } from './Trackside'
import { shortName } from '../core/sights'
import { rideBounds } from './ScenicPlayer'

export function RideControls() {
  const a = useApp(),
    r = a.selected!
  const speed = speedText(r)
  const at = r.train.stops[r.index][0]
  const finish = r.phase === 'arrived'
  const mode = a.adventure
  const next = nextStopIndex(r)
  const to = r.train.stops[next][0]
  const n = a.clock.rate
  const ride = a.journey
  const bounds = ride ?? rideBounds(r)
  const done = a.now >= bounds.end - 1
  const free = !ride && a.angle === 'free'
  const [scrubbing, scrub] = useState<number>()
  const playhead = scrubbing ?? Math.max(bounds.ts, Math.min(a.now, bounds.end))
  const seek = (next: number) => {
    const ts = next >= bounds.end - 100 ? bounds.end : next
    a.changeTime(ts, n)
    if (free) a.setCamera('front')
  }
  const pointer = useRef(false)
  const locations =
    a.small || (a.size.width < 650 && a.size.height <= 535)
      ? mode
        ? mode.slug === 'chenab'
          ? 'Reasi'
          : mode.place.split(',')[0]
        : r.train.stops[0][0] + ' → ' + r.train.stops.at(-1)![0]
      : mode
        ? mode.place
        : r.train.from + ' → ' + r.train.to
  const [resume, setResume] = useState(1)
  const lighting = a.dark ? 'View in daylight' : a.sunset ? 'View at night' : 'View at sunset'
  const play = () => {
    if (done) {
      if (free) a.setCamera('front')
      a.changeTime(bounds.ts, resume)
      return
    }
    if (n) setResume(n)
    a.changeRate(n ? 0 : resume)
  }
  const switchSpeed = () => {
    const rate = n || resume
    const target = rate < 1 ? 1 : rate < 2 ? 2 : rate < 4 ? 4 : rate < 8 ? 8 : 1
    setResume(target)
    if (done) {
      if (free) a.setCamera('front')
      a.changeTime(bounds.ts, target)
    } else if (n) a.changeRate(target)
  }
  return (
    <>
      {!a.fullscreen && (
        <>
          <div className="ride-top">
            <button className="surface icon large" onClick={a.leave3D} aria-label="Exit 3D">
              <ArrowLeft size={20} />
            </button>
            <div className="surface ride-name">
              <strong>{mode ? mode.title : r.train.name}</strong>
              <span>
                {r.train.num} · {locations}
              </span>
            </div>
            {!free && (
              <button
                className="surface icon large ride-share"
                disabled={a.preparing}
                title={ride ? 'Share this ride' : 'Share this train'}
                aria-label={ride ? 'Share this ride' : 'Share this train'}
                onClick={a.share}
              >
                <Share size={18} />
              </button>
            )}
          </div>
          {ride && (
            <div className="scene-actions">
              <button
                className="surface find-current"
                title={'Find train ' + r.train.num + ' on the current map'}
                onClick={() => a.findTrainNow(r.train)}
              >
                <LocateFixed size={15} />
                Find train now
              </button>
              <Cover small frames={frames(ride.view.title, crossingPhotos[ride.view.slug])} />
            </div>
          )}
          {!ride && (
            <div className="scene-actions">
              <button
                className="surface find-current open-chapters"
                aria-label="Along the way"
                title="Along the way"
                onClick={() => a.show('chapters')}
              >
                <Milestone size={16} />
                <span>Along the way</span>
                <ChevronDown size={13} />
              </button>
              <Cover small frames={trainAlbum(r.train)} />
              {!a.clock.live && (
                <button
                  className="surface icon large resume-now"
                  aria-label="Find train now"
                  title="Find train now"
                  onClick={() => a.findTrainNow(r.train)}
                >
                  <LocateFixed size={17} />
                </button>
              )}
            </div>
          )}
          {!free && (
            <button
              className="surface icon large ride-light"
              aria-label={lighting}
              title={lighting}
              onClick={() => a.setLighting(a.dark ? 'day' : a.sunset ? 'night' : 'sunset')}
            >
              {a.dark ? <Sun size={19} /> : a.sunset ? <Moon size={19} /> : <Sunset size={19} />}
            </button>
          )}
          {!ride && !free && scrubbing === undefined && <Trackside />}
          <div className="surface camera">
            {a.angle === 'window' && scrubbing === undefined && (
              <div className="surface seat-selector" role="group" aria-label="Window seat">
                <button
                  aria-pressed={!a.rightWindow}
                  onClick={() => a.setCamera('window', false)}
                  aria-label="Left window"
                >
                  <ChevronLeft size={15} />
                  Left
                </button>
                <button
                  aria-pressed={a.rightWindow}
                  onClick={() => a.setCamera('window', true)}
                  aria-label="Right window"
                >
                  Right
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
            {scrubbing !== undefined && (
              <div className="surface scrub-label">
                {dayLabel(today(playhead))} · {clock(playhead)} IST
              </div>
            )}
            <input
              type="range"
              className="ride-timeline"
              aria-label="Ride position"
              min={0}
              max={bounds.end - bounds.ts}
              step={ride ? 100 : 1000}
              style={
                {
                  '--played':
                    Math.min(
                      100,
                      Math.max(0, ((playhead - bounds.ts) * 100) / (bounds.end - bounds.ts || 1)),
                    ) + '%',
                } as CSSProperties
              }
              disabled={a.preparing && !!ride}
              value={playhead - bounds.ts}
              aria-valuetext={clock(playhead) + ' IST'}
              onPointerDown={(e) => {
                pointer.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onLostPointerCapture={(e) => {
                pointer.current = false
                if (scrubbing !== undefined) {
                  scrub(undefined)
                  seek(bounds.ts + Number(e.currentTarget.value))
                }
              }}
              onChange={(e) => {
                const ts = bounds.ts + Number(e.target.value)
                if (pointer.current && !ride) scrub(ts)
                else seek(ts)
              }}
            />
            <div className="telemetry">
              <div
                title={
                  heading(r.bearing) + ' · ' + (Math.round((r.bearing + 360) % 360) % 360) + '°'
                }
              >
                <b>
                  {speed} <small>km/h</small>
                </b>
                <span>{clock(a.now)} IST</span>
              </div>
              <div>
                <b>{shortName(finish ? to : r.halt ? at : to)}</b>
                <span>
                  {done
                    ? 'Ride complete'
                    : finish
                      ? 'Arrived'
                      : r.halt
                        ? 'Departs · ' + fmt(r.times[r.index * 2 + 1])
                        : 'Next · ' + fmt(r.times[next * 2])}
                </span>
              </div>
              <button
                disabled={a.preparing}
                className="icon"
                title={done ? 'Replay' : n ? 'Pause' : 'Play'}
                aria-label={done ? 'Replay ride' : n ? 'Pause ride' : 'Play ride'}
                onClick={play}
              >
                {done ? (
                  <RotateCcw size={18} />
                ) : n ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play size={18} fill="currentColor" />
                )}
              </button>
              <button
                disabled={a.preparing}
                className="text-btn"
                title="Playback speed"
                onClick={switchSpeed}
              >
                {n || resume}×
              </button>
            </div>
            <div className="camera-list">
              {(
                [
                  ['follow', 'Chase', Navigation],
                  ['front', 'Front', TrainFront],
                  ['window', 'Window', PanelsTopLeft],
                  ['side', 'Side', Scan],
                  ['orbit', 'Orbit', Orbit],
                  ['aerial', 'Aerial', Bird],
                  ['free', ride ? 'Wide' : 'Map', ride ? Expand : Compass],
                ] as const
              ).map(([key, title, Icon]) => (
                <button
                  key={key}
                  title={title}
                  aria-label={title}
                  aria-pressed={a.angle === key}
                  onClick={() => a.setCamera(key)}
                >
                  <Icon size={16} />
                  <span>{title}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <button
        className="surface icon large immersive"
        title={a.fullscreen ? 'Show controls' : 'Hide controls'}
        aria-label={a.fullscreen ? 'Show controls' : 'Hide controls'}
        onClick={() => a.setFullscreen(!a.fullscreen)}
      >
        {a.fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
      </button>
    </>
  )
}
