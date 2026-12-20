import { type ReactNode, type CSSProperties } from 'react'
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Info,
  Share,
  TrainFront,
  X,
  ChevronDown,
  Clock3,
  MapPin,
} from 'lucide-react'
import { stationImage, trainAlbum, photos } from '../core/photos'
import { Photograph } from './Photos'
import { moment, shortName } from '../core/sights'
import { groups, stations, name, stationRole, type Train, unitArt } from '../core/catalog'
import { type Run, speedText } from '../core/motion'
import { dayLabel, fmt } from '../core/time'
import { Wordmark } from '../Wordmark'
import { TrainArt } from '../TrainArt'
import { brand, useApp } from './controller'

export function Brand() {
  const a = useApp()
  return (
    <button
      className="identity"
      onClick={a.home}
      title="Show all India"
      aria-label={brand + ' home'}
    >
      <img width="45" height="40" src="/radar.svg" alt="" />
      <Wordmark />
    </button>
  )
}
export function Titlebar() {
  const a = useApp()
  return (
    <header className="titlebar">
      <Brand />
      <span className="spacer" />
      <button
        className="icon subtle"
        title="Share FindTrainRealTime"
        aria-label="Share FindTrainRealTime"
        onClick={() => a.show('invite')}
      >
        <Share size={18} />
      </button>
      <button
        className="icon subtle"
        onClick={() => a.show('about')}
        aria-label="About FindTrainRealTime"
        title="About FindTrainRealTime"
      >
        <Info size={19} />
      </button>
    </header>
  )
}
export function Save({ id }: { id: string }) {
  const { saved, bookmark } = useApp()
  const on = saved.includes(id)
  return (
    <button
      className={'icon ' + (on ? 'blue' : '')}
      title={on ? 'Remove from Saved' : 'Save'}
      aria-label={on ? 'Remove from Saved' : 'Save'}
      aria-pressed={on}
      onClick={() => bookmark(id)}
    >
      <Bookmark size={19} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Back({
  label = 'Back',
  id,
  action,
  close,
}: {
  label?: string
  id?: string
  action?: ReactNode
  close?: boolean
}) {
  const a = useApp()
  return (
    <div className="subhead">
      <button onClick={a.back} className="back" aria-label={'Back to previous view'}>
        <ChevronLeft size={19} />
        {label}
      </button>
      <span className="spacer" />
      {action}
      {id && (
        <>
          <button title="Share" aria-label="Share" className="icon" onClick={a.share}>
            <Share size={17} />
          </button>
          <Save id={id} />
        </>
      )}
      {close && (
        <button className="icon close" onClick={a.closeDetails} aria-label="Close details">
          <X size={17} />
        </button>
      )}
    </div>
  )
}
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export function iconStyle(t: Train): CSSProperties {
  return { '--service': groups[t.group].color } as CSSProperties
}
function runSummary(r: Run, today: number) {
  if (r.phase === 'waiting') {
    const date = r.day === today ? 'Today' : dayLabel(r.day)
    return date + ' · ' + fmt(r.train.stops[0][2])
  }
  if (r.phase === 'arrived')
    return r.fix?.calls.at(-1)?.arrived ? 'Arrived' : 'Past estimated arrival'
  if (r.phase === 'cancelled') return 'Cancelled'
  if (r.fix?.unresolvedStop === r.index) return 'Departure unconfirmed'
  if (r.phase === 'stopped') return 'Expected at ' + name(r.train.stops[r.index][0])
  return r.speedKnown ? speedText(r) + ' km/h' : ''
}
export function Row({
  r,
  train,
  day,
  meta,
  footer,
  action,
  art = true,
  featured = false,
}: {
  featured?: boolean
  r?: Run
  train?: Train
  day?: number
  meta?: ReactNode
  footer?: ReactNode
  action?: () => void
  art?: boolean
}) {
  const a = useApp()
  const t = train || r!.train
  const run = r || a.viewRun(t, day)
  const feature = art && trainAlbum(t)[0]
  return (
    <button
      className={'train-row' + (!art ? ' dense' : '') + (featured ? ' featured' : '')}
      onClick={action || (() => a.select(t, day ?? run.day))}
      style={iconStyle(t)}
    >
      {feature ? (
        <span className="photo-thumb" title={feature.subject + ' · ' + photos[feature.id].caption}>
          <Photograph id={feature.id} small alt="" fallback={<TrainArt group={unitArt(t)} />} />
        </span>
      ) : art ? (
        <TrainArt group={unitArt(t)} />
      ) : (
        <i className="side-marker" />
      )}
      <span className="body">
        <span className="row-meta">
          <b className="service">{t.num}</b>
          <span>{meta ?? runSummary(run, a.day)}</span>
        </span>
        <strong>{t.name}</strong>
        <span className="direction">
          <span title={t.from}>{featured ? shortName(t.stops[0][0]) : t.from}</span>
          <ArrowRight size={13} />
          <span title={t.to}>{featured ? shortName(t.stops.at(-1)![0]) : t.to}</span>
        </span>
        {featured && (
          <span className="now-location">
            <MapPin size={12} />
            <span>{moment(run)}</span>
          </span>
        )}
        {footer}
      </span>
      <ChevronRight size={16} className="muted" />
    </button>
  )
}
export function StationRow({
  code,
  meta,
  action,
  rank,
}: {
  code: string
  rank?: number
  meta?: ReactNode
  action?: (c: string) => void
}) {
  const { openStation } = useApp()
  const data = stations[code],
    image = stationImage(code)
  if (!data) return null
  return (
    <button className="station-row" onClick={() => (action ? action(code) : openStation(code))}>
      {rank && <span className="rank-no">{rank}</span>}
      {image ? (
        <span className="photo-thumb">
          <Photograph id={image} small alt="" />
        </span>
      ) : (
        <span className="spot-icon">
          <TrainFront size={19} />
        </span>
      )}
      <span className="body">
        <strong>{name(code)}</strong>
        <span>
          {[stationRole(code), data[5] || data[3]].filter(Boolean).join(' · ') || 'Railway station'}
        </span>
      </span>
      <span className="station-suffix">{meta ?? code}</span>
      <ChevronRight className="muted" size={15} />
    </button>
  )
}
export function Hint({
  children,
  icon,
  title,
  action,
}: {
  children: ReactNode
  icon?: ReactNode
  title?: string
  action?: ReactNode
}) {
  return (
    <div className="hint">
      {icon && <div className="hint-icon">{icon}</div>}
      {title && <h3>{title}</h3>}
      <p>{children}</p>
      {action}
    </div>
  )
}
export function More({
  count,
  onClick,
  label = 'Show more',
}: {
  count: number
  onClick: () => void
  label?: string
}) {
  return count > 0 ? (
    <button className="more" onClick={onClick}>
      {label} <ChevronDown size={15} />
    </button>
  ) : null
}
export function TripDate({ r }: { r: Run }) {
  const a = useApp()
  return (
    <span className="trip-date">
      <Clock3 size={12} /> {r.day === a.day ? 'Today' : dayLabel(r.day)} ·{' '}
      {fmt(r.train.stops[0][2])}
    </span>
  )
}
