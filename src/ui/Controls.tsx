import { useEffect, useRef } from 'react'
import {
  ChevronDown,
  Clock3,
  Keyboard,
  Layers,
  Pause,
  Play,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { groups, numberFormat } from '../core/catalog'
import { clock } from '../core/time'
import { adventures } from '../core/rides'
import { useApp, type Popup } from './controller'
import { Wordmark } from '../Wordmark'
import { SharePanel } from './Share'
import { PhotoViewer } from './Photos'
import { Chapters } from './Chapters'
import { RidePreview, Picture, WindowSeats } from './ExploreIndia'
import { DelayMapTools } from './Delays'
import { MysteryMapTools, InspectClue } from './Mystery'
import { PassportMapTools } from './Passport'
import { JourneyForm } from './JourneyForm'
import { RailTicket } from './RailTicket'
import { MapLayers, Filters, Counts, TimeControls } from './MapOptions'
import { About, Shortcuts, SceneInfo } from './About'

function Count() {
  const a = useApp()
  if (!a.complete)
    return (
      <span className="count">
        <i className="load-dot" /> Loading
      </span>
    )
  return (
    <button
      className="count"
      aria-label="Train counts and coverage"
      onClick={() => a.show('counts')}
    >
      <i className={a.clock.live ? 'pulse' : 'soft-dot'} />
      <b>{numberFormat(a.runs.length)}</b>
      {(a.filtered || a.scope) && !a.small ? 'matching ' : ''}
      {a.runs.length === 1 ? 'train' : 'trains'}
      {!a.small && !a.filtered && !a.scope
        ? a.clock.live
          ? ' in service now'
          : ' in service'
        : ''}
      <ChevronDown size={13} />
    </button>
  )
}
export function Footer() {
  const a = useApp()
  return (
    <div className="panel-footer">
      <Count />
      <button
        className="icon subtle"
        title="Keyboard shortcuts"
        aria-label="Keyboard shortcuts"
        onClick={() => a.show('shortcuts')}
      >
        <Keyboard size={17} />
      </button>
    </div>
  )
}
export function MapTop({ loading }: { loading?: number }) {
  const a = useApp()
  if (a.passport.active) return <PassportMapTools />
  if (a.delays.pins) return <DelayMapTools />
  if (a.mystery.active) return <MysteryMapTools />
  return (
    <div className="map-top">
      {a.small && (
        <div className="surface pocket">
          <button
            onClick={() => a.show('about')}
            className="mini-brand"
            aria-label="About FindTrainRealTime"
          >
            <img alt="" src="/radar.svg" width="33" height="31" />
          </button>
          <div className="pocket-details">
            <Wordmark />
            <Count />
          </div>
          {loading !== undefined && (
            <span
              className="pocket-progress"
              role="progressbar"
              aria-label={a.complete ? 'Loading track detail' : 'Loading all trains'}
              aria-valuenow={loading}
            >
              <i style={{ width: Math.max(4, loading) + '%' }} />
            </span>
          )}
        </div>
      )}
      <div className="tools">
        <button
          className={'surface time-tool' + (!a.clock.live ? ' preview' : '')}
          title="Map time"
          aria-label="Map time"
          onClick={() => a.show('clock')}
        >
          {a.clock.live ? (
            <Clock3 size={17} />
          ) : !a.clock.rate ? (
            <Pause size={15} />
          ) : (
            <Play size={14} fill="currentColor" />
          )}
          <strong>{clock(a.now)}</strong>
          {!a.small && a.clock.live && <span>IST</span>}
          {!a.clock.live && <span>{a.clock.rate ? a.clock.rate + '×' : 'Preview'}</span>}
          <ChevronDown size={14} />
        </button>
        <button
          aria-label="Filters"
          title="Filters"
          className={'surface icon large' + (a.filtered ? ' applied' : '')}
          onClick={() => a.show('filters')}
        >
          <SlidersHorizontal size={20} />
        </button>
        <button
          aria-label="Map layers and theme"
          title="Map layers and theme"
          className="surface icon large"
          onClick={() => a.show('layers')}
        >
          <Layers size={21} />
        </button>
      </div>
    </div>
  )
}
export function Legend() {
  const a = useApp()
  return (
    <div className="surface legend" aria-label="Filter by train type">
      {groups.map((g, i) => (
        <button
          key={g.name}
          onClick={() => a.setOnly(i)}
          className={
            a.allowed.length === 1 && a.allowed[0] === i
              ? 'chosen'
              : a.allowed.includes(i)
                ? ''
                : 'dim'
          }
          aria-pressed={a.allowed.length === 1 && a.allowed[0] === i}
        >
          <i style={{ background: g.color }} />
          {g.name}
        </button>
      ))}
      {a.filtered && (
        <button className="icon" onClick={a.clearFilters} aria-label="Reset filters">
          <X size={15} />
        </button>
      )}
    </div>
  )
}
export function Credit() {
  const a = useApp()
  const scene = a.three && (!!a.journey || a.angle !== 'free')
  return (
    <div className="credits">
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        © OpenStreetMap{!a.small ? ' contributors' : ''}
      </a>{' '}
      ·{' '}
      <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
        OpenFreeMap
      </a>{' '}
      ·{' '}
      {scene && a.scenery?.satellite && !a.small && a.size.width >= 805 && (
        <>
          {a.scenery.satellite === 2016 ? (
            <a href="https://cloudless.eox.at" target="_blank" rel="noreferrer">
              {a.size.width >= 1150
                ? 'EOxCloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)'
                : 'EOxCloudless 2016'}
            </a>
          ) : a.size.width >= 1100 ? (
            'Contains modified Copernicus Sentinel data 2025'
          ) : (
            'Copernicus 2025'
          )}{' '}
          ·{' '}
        </>
      )}
      {scene ? (
        <button className="scene-source" onClick={() => a.show('scenery')}>
          About this view
        </button>
      ) : (
        <button onClick={() => a.show('about')}>Credits</button>
      )}
    </div>
  )
}

const names: Record<Popup, string> = {
  invite: 'Share FindTrainRealTime',
  chapters: 'Along the way',
  scenery: 'About this view',
  photograph: 'Photography',
  clue: 'Photo clue',
  logTrip: 'Add journey',
  railTicket: 'Share ticket',
  artwork: 'India by rail',
  about: 'About',
  layers: 'Map & appearance',
  filters: 'Filters',
  clock: 'Map time',
  counts: 'In service',
  rides: 'Scenic rides',
  share: 'Share',
  locations: 'Nearby',
  shortcuts: 'Keyboard shortcuts',
}
export function Dialog() {
  const a = useApp(),
    menu = a.menu!
  const dialog = useRef<HTMLDialogElement>(null)
  const title = menu === 'logTrip' && a.passport.draft.before ? 'Edit journey' : names[menu]
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => {
      node.close()
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      className={'surface dialog ' + menu + (menu === 'invite' ? ' share' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        a.show(undefined)
      }}
      onClick={(e) => {
        if (e.target === dialog.current) a.show(undefined)
      }}
    >
      <div className="dialog-inner">
        <header className="split">
          <h1>{title}</h1>
          <button className="icon close" onClick={() => a.show(undefined)} aria-label="Close menu">
            <X size={18} />
          </button>
        </header>
        <div className="dialog-body" key={menu}>
          {menu === 'logTrip' ? (
            <JourneyForm />
          ) : menu === 'railTicket' ? (
            <RailTicket />
          ) : menu === 'scenery' ? (
            <SceneInfo />
          ) : menu === 'chapters' ? (
            <Chapters />
          ) : menu === 'photograph' && a.album ? (
            <PhotoViewer album={a.album} />
          ) : menu === 'clue' ? (
            <InspectClue key={a.mystery.day} />
          ) : menu === 'artwork' ? (
            <Picture />
          ) : menu === 'filters' ? (
            <Filters />
          ) : menu === 'layers' ? (
            <MapLayers />
          ) : menu === 'about' ? (
            <About />
          ) : menu === 'counts' ? (
            <Counts />
          ) : menu === 'clock' ? (
            <TimeControls />
          ) : menu === 'shortcuts' ? (
            <Shortcuts />
          ) : menu === 'rides' ? (
            <>
              {adventures.map((v, i) => (
                <RidePreview index={i} key={v.num} />
              ))}
              <WindowSeats />
            </>
          ) : menu === 'share' || menu === 'invite' ? (
            <SharePanel />
          ) : null}
        </div>
      </div>
    </dialog>
  )
}
