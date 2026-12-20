import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Play,
  Landmark,
  Mountain,
  TrainFront,
  Milestone,
  Waves,
  PanelsTopLeft,
} from 'lucide-react'
import { chapters, rideChapter, shortName, type Sight } from '../core/sights'
import { distanceCovered } from '../core/motion'
import { clock, today } from '../core/time'
import { crossingPhotos, imagePath, stationImage, tracksidePhotos } from '../core/photos'
import { halls, firstView } from '../core/places'
import { rightOfTrack } from '../core/alongside'
import { route } from '../core/geometry'
import { useApp } from './controller'

export function sideName(right: boolean) {
  return right ? 'Right window' : 'Left window'
}
export function stationSide(s: Sight, train: Parameters<typeof route>[0]) {
  const hall = halls.find((h) => h.code === s.code)
  return hall && rightOfTrack(route(train), s.at, hall.point)
}
function summary(s: Sight) {
  if (s.view) {
    const d = s.view.distance
    return (
      sideName(s.view.right) +
      ' · ' +
      (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m') +
      ' away'
    )
  }
  const km = Math.round(s.at).toLocaleString('en-IN') + ' km'
  if (s.code) return (s.kind === 'pass' ? 'Passes · ' : '') + s.code + ' · ' + km
  const len = s.end - s.at
  return (len < 1 ? Math.round(len * 1000) + ' m' : len.toFixed(1) + ' km') + ' · ' + km
}
const tabs = [
  ['all', 'All', (s: Sight) => !!s],
  ['stop', 'Stops', (s: Sight) => s.kind === 'station'],
  ['view', 'Sights', (s: Sight) => !!(s.view || s.scene || s.water)],
  ['crossing', 'Crossings', (s: Sight) => s.kind === 'bridge' || s.kind === 'tunnel'],
] as const
export function Chapters() {
  const a = useApp(),
    r = a.selected!
  const [filter, pick] = useState<(typeof tabs)[number][0]>('all')
  const list = useRef<HTMLDivElement>(null)
  const entries = useMemo(
    () => chapters(r.train).map((item) => ({ ...item, schedule: rideChapter(r, item) })),
    [r.train, r.day, r.times],
  )
  const shown = entries.filter(tabs.find(([mode]) => mode === filter)![2])
  const position = distanceCovered(r)
  const upcoming = shown.find((s) => s.end >= position - 0.024) ?? shown.at(-1)
  useLayoutEffect(() => {
    const root = list.current
    if (!root) return
    function center() {
      const focus = root?.querySelector<HTMLButtonElement>('[aria-current="step"]')
      if (root && focus) root.scrollTop = Math.max(0, focus.offsetTop - 66)
    }
    // Dialog focus management can reset a nested scroll view on iOS.
    center()
    const frame = requestAnimationFrame(center)
    return () => cancelAnimationFrame(frame)
  }, [filter])
  const jump = (s: Sight) => {
    const { enter } = rideChapter(r, s)
    a.show(undefined)
    const side = s.view?.right ?? (s.code ? stationSide(s, r.train) : undefined)
    const seat =
      side !== undefined || s.kind === 'tunnel' || s.kind === 'pass' || a.angle === 'window'
    a.setCamera(s.view ? firstView(s.view.item.id) : seat ? 'window' : 'front', side)
    a.changeTime(enter, seat ? 1 : Math.min(4, a.clock.rate || 1))
  }
  const available = tabs.filter(([, , match]) => entries.some(match))
  return (
    <div className="chapters">
      <div className="chapter-route">
        <b>{r.train.num}</b>
        <span>{shortName(r.train.stops[0][0])}</span>
        <ArrowRight size={15} />
        <span>{shortName(r.train.stops.at(-1)![0])}</span>
      </div>
      {available.length > 2 && (
        <div className="segmented full" aria-label="Choose points along the route">
          {available.map(([mode, label]) => (
            <button
              key={mode}
              aria-pressed={mode === filter}
              onClick={() => pick(mode)}
              className={filter === mode ? 'chosen' : ''}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <p className="note">
        {filter === 'view' && shown.some((s) => s.view)
          ? 'Choose a place for a window or aerial view. Switch views as you pass.'
          : filter === 'all' && shown.some((s) => s.kind === 'pass')
            ? 'Jump to a place. “Passes” means the train goes by without stopping.'
            : 'Choose a place to join the train as it approaches.'}
      </p>
      <div ref={list} className="chapter-list">
        {shown.map((s) => {
          const photo = s.code
            ? stationImage(s.code)
            : s.view
              ? tracksidePhotos[s.view.item.id]
              : s.scene
                ? crossingPhotos[s.scene]?.[0]
                : undefined
          const Icon = s.view
            ? Landmark
            : s.kind === 'pass'
              ? Milestone
              : s.code
                ? TrainFront
                : s.kind === 'bridge'
                  ? Waves
                  : Mountain
          const offset = today(s.schedule.at) - r.day
          return (
            <button
              className="chapter"
              key={s.at + '-' + s.kind + '-' + (s.view?.item.id ?? s.code ?? s.title)}
              onClick={() => jump(s)}
              aria-current={s === upcoming ? 'step' : undefined}
            >
              <span className={'chapter-cover ' + s.kind}>
                {photo ? (
                  <img loading="lazy" alt="" src={imagePath(photo, true)} />
                ) : (
                  <Icon size={20} />
                )}
              </span>
              <span className="chapter-place">
                <strong>{s.title}</strong>
                <small>{summary(s)}</small>
              </span>
              <span className="chapter-time">
                {clock(s.schedule.at)}
                {offset > 0 && <sup>+{offset}</sup>}
              </span>
              {s.view ? <PanelsTopLeft size={16} /> : <Play size={14} fill="currentColor" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
