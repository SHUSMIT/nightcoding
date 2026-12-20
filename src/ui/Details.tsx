import { useState } from 'react'
import {
  ArrowRight,
  Box,
  ChevronUp,
  ChevronRight,
  Clock3,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  TrainFront,
  TriangleAlert,
  TicketPlus,
  Play,
} from 'lucide-react'
import { name, stations, numberFormat, unitArt } from '../core/catalog'
import {
  type Run,
  inProgress,
  progress,
  distanceCovered,
  fresh,
  speedText,
  nextStopIndex,
  canReport,
} from '../core/motion'
import { route } from '../core/geometry'
import { duration, relative, clock, fmt, delayLabel, dayLabel } from '../core/time'
import { trainAlbum } from '../core/photos'
import { Cover } from './Photos'
import { TrainArt } from '../TrainArt'
import { Back, More, iconStyle } from './common'
import { useApp } from './controller'
import { enquiryUrl, delayTone, readable, SourceLink } from './detailParts'
import { Equipment } from './Equipment'
import { TrainStats } from './TrainStats'
import { Story } from './Story'

export function TrainTitle({ r, compact = false }: { r: Run; compact?: boolean }) {
  const images = compact ? [] : trainAlbum(r.train)
  return (
    <div className={'train-title' + (compact ? ' compact' : '')} style={iconStyle(r.train)}>
      {images.length ? <Cover frames={images} small /> : <TrainArt group={unitArt(r.train)} />}
      <div className="body">
        <div className="train-id">
          <b className="service">{r.train.num}</b>
          <span>{dayLabel(r.day)}</span>
          {r.train.external && <span>Lookup</span>}
        </div>
        <h1>{r.train.name}</h1>
      </div>
    </div>
  )
}
function Dial({ speed }: { speed: number }) {
  const color = speed > 99 ? '#08b792' : 'var(--blue)'
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 40 40"
      fill="none"
      strokeWidth="4"
      strokeLinecap="round"
      aria-hidden
    >
      <path pathLength="100" d="M8 31a16 16 0 1 1 24 0" stroke="var(--stroke)" />
      {!!speed && (
        <path
          pathLength="100"
          d="M8 31a16 16 0 1 1 24 0"
          strokeDasharray={Math.min(99, speed / 1.6) + ' 100'}
          stroke={color}
        />
      )}
      <path
        d="M20 20 11 28"
        strokeWidth="3"
        transform={'rotate(' + speed * 1.65 + ' 20 20)'}
        stroke={color}
      />
      <circle cx="20" cy="20" r="3" fill={color} />
    </svg>
  )
}
function stopLabel(r: Run, arrived: boolean) {
  if (r.phase === 'waiting') return 'Departs from'
  if (r.phase === 'arrived') return arrived ? 'Arrived at' : 'Est. arrival'
  if (r.phase === 'stopped') {
    if (r.fix?.unresolvedStop === r.index) return 'Last seen at'
    return arrived ? 'Reported at' : 'Expected at'
  }
  return 'Next stop'
}

function Journey({ r }: { r: Run }) {
  const a = useApp()
  const t = r.train,
    trip = route(t),
    stops = t.stops
  const pct = progress(r),
    covered = distanceCovered(r)
  const next = nextStopIndex(r),
    atStop = r.phase === 'stopped'
  const event = atStop ? r.times[r.index * 2 + 1] : r.times[next * 2]
  const when = atStop ? r.index : next,
    code = stops[when][0]
  const finish = r.phase === 'arrived'
  const call = r.fix?.calls[when]
  const arrival = call?.arrived ? call.arrival : undefined
  const cancelled = r.phase === 'cancelled'
  const delay = r.fix?.delay
  const unconfirmed = r.fix?.unresolvedStop === r.index
  const report = r.fix && fresh(r.fix, a.now)
  // This delay belongs to the most recent observed event. The next station
  // and the destination can each have a different predicted delay.
  const observation =
    report && r.fix
      ? 'Last reported ' +
        (r.fix.delayEvent ?? 'time') +
        ' at ' +
        (stations[r.fix.station] ? name(r.fix.station) : r.fix.station)
      : undefined
  const loading = a.checking === r.id
  const failure = a.fail?.id === r.id ? a.fail : undefined
  // A late train may still be running after its projected arrival. A manual
  // check is available for that dated run without polling other services.
  const justFinished = finish && arrival === undefined && r.mins - event <= 12 * 60
  const liveButton = a.routeReady && a.clock.live && canReport(t) && (inProgress(r) || justFinished)
  return (
    <>
      <div className="journey">
        <div className="trip-ends">
          <button onClick={() => a.openStation(stops[0][0])}>{t.from}</button>
          <ArrowRight size={16} />
          <button onClick={() => a.openStation(stops.at(-1)![0])}>{t.to}</button>
        </div>
        <div className="progress-line">
          <i style={{ width: pct * 100 + '%' }} />
        </div>
        <div className="trip-sub">
          <span>{fmt(stops[0][2])}</span>
          <span>
            {!cancelled && numberFormat(covered) + ' of '}
            {numberFormat(trip.total)} km
          </span>
          <span>
            {fmt(stops.at(-1)![1])}
            {stops.at(-1)![1] > 1439 ? <sup> +{Math.floor(stops.at(-1)![1] / 1440)}</sup> : null}
          </span>
        </div>
      </div>
      {!cancelled && (
        <div className="dashboard-stats">
          <button
            className="speed"
            onClick={() => {
              a.setRouteTab('stats')
              a.setSnap('full')
            }}
            title={
              r.speedKnown
                ? 'Modelled speed · View speed profile'
                : 'Speed unavailable · View recent performance'
            }
          >
            <Dial speed={r.speedKnown ? r.speed : 0} />
            <span>
              <b>{speedText(r)}</b>
              <small>km/h</small>
            </span>
          </button>
          <button onClick={() => a.seeStop(code)} className="next-stop">
            <small>{stopLabel(r, arrival !== undefined)}</small>
            <b>{name(code)}</b>
            <span>
              {atStop && unconfirmed ? (
                'Departure unconfirmed'
              ) : (
                <>
                  {atStop ? 'Est. dep. ' : ''}
                  {finish && arrival !== undefined ? fmt(arrival) : readable(event)}
                  {!finish ? ' · ' + relative(event - r.mins).toLowerCase() : ''}
                </>
              )}
            </span>
          </button>
          {report && delay !== undefined ? (
            <div className={'arrival ' + delayTone(delay)} title={observation}>
              <b>{delay === 0 ? 'On time' : (delay > 0 ? '+' : '−') + Math.abs(delay) + 'm'}</b>
              <small>Last report</small>
            </div>
          ) : (
            <div className="arrival">
              <b>{numberFormat(trip.total - covered)}</b>
              <small>km left</small>
            </div>
          )}
        </div>
      )}
      <div className="actions">
        <button onClick={a.fullRoute}>
          <Route /> Route
        </button>
        <button
          disabled={!inProgress(r)}
          className={a.follow ? 'pressed' : ''}
          onClick={a.focus}
          title={a.follow ? 'Stop following' : 'Follow train'}
        >
          <Navigation fill={a.follow ? 'currentColor' : 'none'} />{' '}
          {a.follow ? 'Following' : 'Follow'}
        </button>
        <button
          disabled={a.waitingForRide || cancelled}
          aria-busy={a.waitingForRide}
          className="solid"
          onClick={() => a.ride()}
        >
          {a.waitingForRide ? <RefreshCw className="spin" /> : <Box />} Ride 3D
        </button>
      </div>
      {a.spotlight && (
        <button className="wide-link" onClick={() => a.openStation(a.spotlight)}>
          <TrainFront size={15} />
          {name(a.spotlight)} board <ChevronRight size={16} />
        </button>
      )}
      {r.phase === 'waiting' && (
        <button className="wide-link" onClick={() => a.jumpToTrain(r)}>
          <Play size={15} />
          Preview from departure{' '}
          <span>
            {dayLabel(r.day)} · {fmt(stops[0][2])}
          </span>
        </button>
      )}
      {cancelled && (
        <p className="notice">
          <TriangleAlert size={16} /> This run was reported cancelled.
        </p>
      )}
      <div className="report">
        {loading ? (
          <>
            <RefreshCw className="spin" size={13} /> Checking the latest report…
          </>
        ) : failure?.changed ? (
          <>
            <TriangleAlert size={13} />
            <span>Route mismatch · verify stops on NTES</span>
          </>
        ) : r.fix ? (
          <>
            <i className={report ? 'pulse' : 'soft-dot'} />{' '}
            <span className="report-source" title="Train status via Loko · Where Is My Train">
              {report ? (r.fix.eta ? 'Update' : 'Reported') : 'Projected since'}
              {r.fix.station && <span> · {name(r.fix.station)}</span>}
              {' · '}
              <time dateTime={new Date(r.fix.stamp).toISOString()}>{clock(r.fix.stamp)} IST</time>
            </span>
          </>
        ) : (
          <>
            <Clock3 size={13} />
            <span>
              {!a.clock.live
                ? 'Time preview'
                : t.regional
                  ? 'Regional timetable'
                  : t.external
                    ? 'Fetched schedule'
                    : failure
                      ? 'No fresh report · estimated'
                      : 'Estimated · timetable & past runs'}
            </span>
          </>
        )}
        {liveButton && !loading && (
          <button
            aria-label="Refresh running status"
            title="Refresh running status"
            onClick={() => a.check(t, r.day, true)}
          >
            <RefreshCw size={14} />
          </button>
        )}
      </div>
      {a.routeReady && trip.legs.some((l) => !l.match) && (
        <div className="notice gap">
          <i /> Dotted sections connect stops where the exact track is unknown.
        </div>
      )}
    </>
  )
}
function StopTable({ r }: { r: Run }) {
  const a = useApp()
  const stops = r.train.stops
  const [past, setPast] = useState(false)
  const [expanded, toggle] = useState(-1)
  const earlier = r.index > 2 && !past ? r.index : 0
  const [limit, setLimit] = useState(25)
  const startRow = Math.max(0, earlier - 1)
  const nextIndex = r.phase === 'stopped' ? r.index : nextStopIndex(r)
  const recent = fresh(r.fix, a.now)
  const marker =
    r.phase === 'stopped'
      ? r.fix?.calls[nextIndex]?.arrived
        ? 'Reported'
        : 'Expected'
      : r.phase === 'waiting'
        ? 'Origin'
        : 'Next'
  return (
    <div>
      <div className="stops-caption">
        <span>{stops.length} stations</span>
        <span>Schedule</span>
        <span>{r.phase === 'cancelled' ? 'Cancelled' : recent ? 'Running' : 'Expected'}</span>
      </div>
      {startRow > 0 && (
        <button className="more earlier" onClick={() => setPast(true)}>
          <ChevronUp size={15} /> Show {startRow} earlier stops
        </button>
      )}
      <div className="time-list">
        {stops.slice(startRow, startRow + limit).map(([code, arr, dep], index) => {
          const i = startRow + index
          const c = r.fix?.calls[i]
          const next = i === nextIndex && (inProgress(r) || r.phase === 'waiting') && !c?.skipped
          const inactive = c?.skipped || r.phase === 'cancelled'
          const first = i === 0,
            last = i === stops.length - 1
          const passed = r.mins >= r.times[2 * i + 1]
          const arrival =
            !first &&
            (!passed ||
              last ||
              (r.phase === 'stopped' && i === r.index) ||
              !r.fix ||
              i === r.fix.unresolvedStop)
          const scheduled = arrival ? (c?.scheduledArrival ?? arr) : (c?.scheduledDeparture ?? dep)
          const measured = arrival ? c?.arrived : c?.departed
          const actual = arrival ? c?.arrival : c?.departure
          const running =
            measured && actual !== undefined ? actual : r.times[2 * i + (arrival ? 0 : 1)]
          const delay = measured ? Math.trunc(running - scheduled) : Math.round(running - scheduled)
          const offset = Math.floor(scheduled / 1440)
          const open = i === expanded
          return (
            <div
              key={code + '-' + i}
              className={
                'stop-row' +
                (next ? ' next' : '') +
                (passed ? ' passed' : '') +
                (open ? ' expanded' : '')
              }
            >
              <button
                aria-expanded={open}
                className="stop-button"
                onClick={() => toggle(open ? -1 : i)}
              >
                <span className="station-name">
                  <i />
                  <b>{name(code)}</b>
                  <small>
                    {code} {offset > 0 ? ' · Day ' + (offset + 1) : ''}
                    {recent && !inactive && c?.platform ? ' · PF ' + c.platform : ''}
                    {next && ' · ' + marker}
                  </small>
                </span>
                <span className="scheduled">
                  {readable(scheduled)}
                  <small>{arrival ? 'Arr' : 'Dep'}</small>
                </span>
                <span className={'runtime ' + (measured ? 'confirmed' : '')}>
                  {c?.skipped ? (
                    'Skipped'
                  ) : r.phase === 'cancelled' ? (
                    '—'
                  ) : (
                    <>
                      {measured ? fmt(running) : readable(running)}
                      <small className={delayTone(delay)}>
                        {measured ? '✓ ' : ''}
                        {delayLabel(delay, true)}
                      </small>
                    </>
                  )}
                </span>
              </button>
              {open && (
                <div className="stop-more">
                  <div className="facts">
                    <span>Service date</span>
                    <b>{dayLabel(r.day + offset, true)}</b>
                    {!inactive && !first && (
                      <>
                        <span>Arrival</span>
                        <b>
                          {fmt(c?.scheduledArrival ?? arr)} →{' '}
                          {c?.arrived ? fmt(c.arrival!) : readable(r.times[2 * i])}{' '}
                          {c?.arrived ? 'reported' : 'expected'}
                        </b>
                      </>
                    )}
                    {!inactive && !last && (
                      <>
                        <span>Departure</span>
                        <b>
                          {fmt(c?.scheduledDeparture ?? dep)} →{' '}
                          {c?.departed ? fmt(c.departure!) : readable(r.times[2 * i + 1])}{' '}
                          {c?.departed ? 'reported' : 'expected'}
                        </b>
                      </>
                    )}
                    {!inactive && !first && !last && (
                      <>
                        <span>Scheduled halt</span>
                        <b>{dep > arr ? duration(dep - arr) : 'Brief stop'}</b>
                      </>
                    )}
                    <span>Distance</span>
                    <b>{numberFormat(route(r.train).starts[i])} km</b>
                  </div>
                  <div className="split">
                    <button
                      className="text-btn"
                      onClick={() => {
                        a.seeStop(code)
                        toggle(-1)
                      }}
                    >
                      <MapPin size={13} /> Show on map
                    </button>
                    <button className="text-btn" onClick={() => a.openStation(code)}>
                      Station board <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <More count={stops.length - limit - startRow} onClick={() => setLimit((v) => v + 40)} />
      <p className="note">
        Times in IST. A check mark means a reported time. Other times use the timetable, past runs
        or the latest prediction.
      </p>
      <SourceLink href={enquiryUrl}>Check National Train Enquiry System</SourceLink>
    </div>
  )
}

export function TrainPanel() {
  const a = useApp(),
    r = a.selected!
  const tab = a.routeTab
  return (
    <>
      <Back
        label="Back"
        id={r.train.num}
        close
        action={
          !r.train.external &&
          r.train.group !== 7 && (
            <button
              className="text-btn log-ride"
              title="Add to Rail Passport"
              aria-label="Add to Rail Passport"
              onClick={() => a.openLog(r.train.num)}
            >
              <TicketPlus size={16} /> Log ride
            </button>
          )
        }
      />
      <TrainTitle r={r} />
      <Journey r={r} />
      <nav className="tabs sticky-tabs">
        {(
          [
            ['stops', 'Stops'],
            ['equipment', 'Train & coaches'],
            ['stats', 'Stats'],
          ] as const
        ).map(([id, label]) => (
          <button
            className={id === tab ? 'chosen' : ''}
            key={id}
            onClick={() => {
              a.setRouteTab(id)
              if (a.small) a.setSnap('full')
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 'stops' ? (
        <>
          <Story train={r.train} day={r.day} />
          <StopTable r={r} />
        </>
      ) : tab === 'stats' ? (
        <TrainStats r={r} />
      ) : (
        <Equipment r={r} />
      )}
    </>
  )
}
