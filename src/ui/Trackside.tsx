import { useMemo } from 'react'
import { Bird, Landmark, Mountain, TrainFront, PanelsTopLeft, Waves } from 'lucide-react'
import { chapters, trackside, shortName } from '../core/sights'
import { distanceCovered } from '../core/motion'
import { stationAlbum, crossingPhotos, frames, placeAlbum } from '../core/photos'
import { useApp } from './controller'
import { sideName } from './Chapters'
import { Cover } from './Photos'

export function Trackside() {
  const a = useApp()
  const r = a.selected!
  const choices = useMemo(() => chapters(r.train), [r.train])
  const km = distanceCovered(r)
  const s = trackside(r.train, km, choices)
  const seat = a.angle === 'window'
  if (!s || (!seat && !s.view) || a.preparing || a.angle === 'free') return null
  const photo = s.code
    ? stationAlbum(s.code)
    : s.view
      ? placeAlbum(s.view.item.id)
      : s.scene
        ? frames(s.title, crossingPhotos[s.scene] ?? [])
        : []
  const Icon = s.code ? TrainFront : s.view ? Landmark : s.kind === 'tunnel' ? Mountain : Waves
  const onSide = s.view && seat && a.rightWindow === s.view.right
  const installed = s.view && a.scenery?.landmarks?.includes(s.title)
  const status = s.view
    ? sideName(s.view.right)
    : s.kind === 'tunnel'
      ? Math.ceil((s.end - km) * 100) * 10 + ' m to exit'
      : s.kind === 'bridge'
        ? s.at > km
          ? 'Approaching'
          : 'Crossing'
        : s.kind === 'pass'
          ? 'Passing · ' + s.code
          : (Math.abs(km - s.at) < 0.012 ? 'At ' : km < s.at ? 'Arriving · ' : 'Leaving · ') +
            s.code
  const title = s.code ? shortName(s.code) : s.title
  return (
    <div className="surface trackside" key={s.at + title}>
      {photo.length ? (
        <Cover small frames={photo} />
      ) : (
        <span className="place-icon">
          <Icon size={19} />
        </span>
      )}
      <span className="place-name">
        <small>{status}</small>
        <strong title={title}>{title}</strong>
      </span>
      {installed && (
        <button
          type="button"
          title={onSide ? 'See from above' : 'Look through the window'}
          aria-label={onSide ? 'See ' + title + ' from above' : 'Look towards ' + title}
          onClick={() => a.setCamera(onSide ? 'aerial' : 'window', s.view!.right)}
        >
          {onSide ? <Bird size={18} /> : <PanelsTopLeft size={17} />}
          <span>{onSide ? 'Aerial' : 'Look'}</span>
        </button>
      )}
    </div>
  )
}
