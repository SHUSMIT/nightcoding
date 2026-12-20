import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ChevronUp, X } from 'lucide-react'
import { ScenicPlayer } from './ui/ScenicPlayer'
import { MapStage } from './MapStage'
import { DashboardContext, useApp, useDashboard } from './ui/controller'
import { Landing, Nav } from './ui/Discover'
import { HomeSearch, FindPanel, Between } from './ui/Search'
import { Ranked } from './ui/Rankings'
import { India } from './ui/ExploreIndia'
import { TrainTitle, TrainPanel } from './ui/Details'
import { MapTop, Legend, Footer, Dialog, Credit } from './ui/Controls'
import { DelayPanel, DelayKey } from './ui/Delays'
import { MysteryPanel } from './ui/Mystery'
import { PassportPanel } from './ui/Passport'
import { StationPanel } from './ui/StationPanel'
import { RideControls } from './ui/RideControls'
import { Titlebar } from './ui/common'
import { name } from './core/catalog'
import { clamp } from './core/geometry'
import { type LoadPhase } from './core/transfer'

function Panel() {
  const a = useApp()
  const { page, small, snap, selected, mobileInset } = a
  const reduced = small && snap === 'mini'
  const home = page.kind === 'explore' || page.kind === 'near' || page.kind === 'saved'
  const [height, drag] = useState(0)
  const first = useRef({ y: 0, stamp: 0, dragged: false })
  function begin(e: PointerEvent<HTMLButtonElement>) {
    first.current = { y: e.clientY, stamp: performance.now(), dragged: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const delta = first.current.y - e.clientY
    if (!first.current.dragged && Math.abs(delta) < 4) return
    first.current.dragged = true
    drag(clamp(mobileInset + delta, 84, a.size.height - 50))
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    drag(0)
    if (!first.current.dragged) return
    const dy = first.current.y - e.clientY
    const fast = Math.abs(dy) / (performance.now() - first.current.stamp) > 0.25
    if (Math.abs(dy) > 42 || fast) {
      const large = Math.abs(dy) > a.size.height * 0.45
      const next =
        dy > 0
          ? snap === 'half' || large
            ? 'full'
            : 'half'
          : snap === 'half' || large
            ? 'mini'
            : 'half'
      a.setSnap(next)
    }
  }
  return (
    <aside
      aria-label="Train explorer"
      className={
        'surface panel ' +
        page.kind +
        ' ' +
        (small ? snap : 'desktop') +
        (height ? ' dragging' : '')
      }
      style={{ height: small ? height || mobileInset : undefined }}
    >
      {small ? (
        <button
          className="handle"
          aria-label={snap === 'full' ? 'Collapse panel' : 'Expand panel'}
          aria-expanded={snap === 'full'}
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={() => drag(0)}
          onClick={(e) => {
            if (e.detail && first.current.dragged) return
            a.setSnap(snap === 'full' ? 'half' : snap === 'half' ? 'full' : 'half')
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') a.setSnap(snap === 'half' ? 'mini' : 'half')
            if (e.key === 'ArrowUp') a.setSnap(snap === 'half' ? 'full' : 'half')
          }}
        >
          <i />
        </button>
      ) : (
        home && <Titlebar />
      )}
      {reduced && !home ? (
        <div className="mini-content">
          <button className="expand-mini" onClick={() => a.setSnap('half')}>
            {selected ? (
              <TrainTitle r={selected} compact />
            ) : (
              <strong>
                {a.station
                  ? name(a.station)
                  : page.kind === 'passport'
                    ? 'Rail Passport'
                    : page.kind === 'mystery'
                      ? 'Mystery station'
                      : page.kind === 'delays'
                        ? 'Station delays'
                        : page.kind === 'between'
                          ? 'Between stations'
                          : page.kind === 'search'
                            ? page.scope
                              ? a.runs.length + ' matching trains'
                              : 'Search'
                            : 'Explore'}
              </strong>
            )}{' '}
            <ChevronUp size={16} />
          </button>
          <button
            className="icon close"
            aria-label="Close details"
            onClick={selected || a.station ? a.closeDetails : a.back}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <>
          {home && (
            <>
              <HomeSearch />
              {!reduced && <Nav />}
            </>
          )}
          {!reduced && (
            <div className="sheet" ref={a.sheet}>
              <div key={a.historyKey} className="sheet-page">
                {home ? (
                  <Landing />
                ) : page.kind === 'india' ? (
                  <India />
                ) : page.kind === 'search' ? (
                  <FindPanel />
                ) : page.kind === 'between' ? (
                  <Between />
                ) : page.kind === 'delays' ? (
                  <DelayPanel />
                ) : page.kind === 'mystery' ? (
                  <MysteryPanel key={a.mystery.day} />
                ) : page.kind === 'passport' ? (
                  <PassportPanel />
                ) : page.kind === 'station' ? (
                  <StationPanel />
                ) : page.kind === 'train' ? (
                  <TrainPanel />
                ) : (
                  <Ranked />
                )}
              </div>
            </div>
          )}
          {home && !small && <Footer />}
        </>
      )}
    </aside>
  )
}
export function App({
  phase,
  percent,
  priority,
}: {
  phase: LoadPhase
  percent: number
  priority?: readonly string[]
}) {
  const tracks = phase === 'ready'
  const a = useDashboard(phase, priority)
  const studio = a.three && (!!a.journey || a.angle !== 'free')
  return (
    <DashboardContext.Provider value={a}>
      <main
        className={
          'radar' +
          (a.small ? ' mobile' : '') +
          (a.three ? ' ride' : '') +
          (a.fullscreen ? ' cinema' : '') +
          (studio ? ' voyage' : '') +
          (a.snap === 'full' && a.small ? ' expanded-sheet' : '')
        }
        style={{ '--inset': a.mobileInset + 'px' } as CSSProperties}
      >
        <MapStage
          api={a.api}
          target={a.view}
          runs={a.delays.pins || a.mystery.active || a.passport.active ? [] : a.runs}
          passport={a.passport.map}
          delays={a.delays.markers}
          mystery={a.mystery.marks}
          selected={studio ? undefined : a.selected}
          suspended={studio}
          station={a.station || a.spotlight || undefined}
          me={a.mystery.active || a.delays.pins || a.passport.active ? undefined : a.location}
          mark={a.mark}
          radius={a.mark ? a.radius : undefined}
          settings={a.settings}
          dark={a.mapDark}
          filtered={!!a.scope || a.filtered}
          tracks={tracks}
          small={a.small}
          safeTop={a.size.safeTop}
          inset={a.mobileInset}
          clock={a.clock}
          follow={a.follow}
          three={a.three && !studio}
          angle={a.angle}
          placing={a.placing}
          fullscreen={a.fullscreen}
          pick={(r) => a.select(r.train, r.day, true)}
          openStation={a.mystery.active ? a.guessStation : a.openStation}
          dismiss={a.dismiss}
          onPlace={(p) => (a.mystery.active ? a.guessPoint(p) : a.pin(p))}
          onGesture={a.gesture}
          home={
            a.delays.pins || a.mystery.active || a.passport.active
              ? () => a.setView({ kind: 'home' })
              : a.home
          }
          locate={() => a.locate()}
          drop={a.drop}
          leave3D={a.leave3D}
          onError={a.notify}
          onReady={(flat) => {
            a.setReady(true)
            a.setFlat(!!flat)
          }}
        />
        {studio && <ScenicPlayer ride={a.journey} />}
        {a.three ? (
          <RideControls />
        ) : (
          <>
            <MapTop loading={phase === 'preview' || phase === 'timetable' ? percent : undefined} />
            {!a.small &&
              !a.mystery.active &&
              !a.passport.active &&
              (a.delays.pins ? <DelayKey /> : <Legend />)}
            <Panel />
          </>
        )}
        <Credit />
        {!tracks && !a.three && (!a.small || phase === 'offline' || phase === 'no-rails') && (
          <div role="status" className="surface data-stage">
            {phase === 'offline' || phase === 'no-rails' ? (
              <>
                {phase === 'offline' ? 'Partial timetable' : 'Limited track detail'}{' '}
                <button onClick={() => location.reload()}>Retry</button>
              </>
            ) : (
              <>
                <span className="load-dot" />
                {phase === 'preview' ? 'Loading all trains' : 'Loading track detail'}{' '}
                <b>{percent}%</b>
              </>
            )}
          </div>
        )}
        <div className={'status' + (a.message ? ' shown' : '')} role="status" aria-live="polite">
          {a.message}
        </div>
        {a.menu && <Dialog />}
      </main>
    </DashboardContext.Provider>
  )
}
