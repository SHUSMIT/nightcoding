import { useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Expand,
  LockKeyhole,
  Pencil,
  Plus,
  Share,
  Tickets,
  X,
} from 'lucide-react'
import { name, numberFormat } from '../core/catalog'
import { tripKey, type RailTrip } from '../core/passport'
import { dayLabel, today } from '../core/time'
import { useApp } from './controller'
import { Heading, More } from './common'

export function PassportLink() {
  const { openPassport, passport } = useApp()
  const total = passport.trips.length
  return (
    <button className="passport-link" onClick={openPassport}>
      <Tickets size={23} />
      <span className="body">
        <strong>Rail Passport</strong>
        <span>
          {total
            ? numberFormat(total) + (total === 1 ? ' journey' : ' journeys') + ' on your map'
            : 'Map the journeys you’ve taken'}
        </span>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}

export function PassportMapTools() {
  const { passport, back, setView, setSnap } = useApp()
  const legs = passport.map?.legs
  return (
    <div className="map-top passport-tools">
      <div className="surface delay-mode">
        <Tickets size={18} />
        <b>Rail Passport</b>
        {legs?.length ? (
          <button
            className="text-btn"
            onClick={() => {
              if (passport.focused) passport.setSelected('')
              else setView({ kind: 'passport', legs })
              setSnap('half')
            }}
            aria-label={passport.focused ? 'Show all journeys' : 'Fit journeys on map'}
          >
            {passport.focused ? 'Show all' : <Expand size={16} />}
          </button>
        ) : null}
      </div>
      <button className="surface exit-delay" onClick={back} aria-label="Close Rail Passport">
        <X size={17} /> Close
      </button>
    </div>
  )
}

export function Period({
  year,
  years,
  choose,
  all = false,
}: {
  year: string
  years: string[]
  choose: (v: string) => void
  all?: boolean
}) {
  return (
    <label className="passport-period">
      <select
        aria-label={all ? 'Passport year' : 'Ticket year'}
        value={year}
        onChange={(e) => choose(e.target.value)}
      >
        {all && <option value="">All time</option>}
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}

function JourneyRow({ trip }: { trip: RailTrip }) {
  const { passport, openLog, small, setSnap } = useApp()
  const active = passport.focused === trip
  const from = name(trip.stops[0]),
    to = name(trip.stops.at(-1)!)
  const date = dayLabel(today(Date.parse(trip.date))) + ' ' + trip.date.slice(0, 4)
  return (
    <div className={'passport-row' + (active ? ' chosen' : '')}>
      <button
        className="passport-path"
        aria-pressed={active}
        onClick={() => {
          passport.setSelected(active ? '' : tripKey(trip))
          if (small) setSnap('half')
        }}
      >
        <span className="passport-meta">
          <b>{trip.num}</b>
          <span>{date}</span>
          <strong>{numberFormat(trip.km)} km</strong>
        </span>
        <span className="passport-route">
          <span title={from}>{from}</span>
          <ArrowRight size={14} />
          <span title={to}>{to}</span>
        </span>
      </button>
      <button
        className="icon"
        aria-label={'Edit journey ' + trip.num + ' on ' + date}
        title="Edit journey"
        onClick={() => openLog(trip.num, trip)}
      >
        <Pencil size={16} />
      </button>
    </div>
  )
}

export function PassportPanel() {
  const { passport, openLog, show, tracks } = useApp()
  const { years, year, chooseYear, stats, map, error } = passport
  const { rides, km, stations, longest } = stats
  const [limit, setLimit] = useState(20)
  if (error)
    return (
      <p role="alert" className="notice">
        {error}
      </p>
    )
  if (!longest)
    return (
      <>
        <div className="passport-cover empty">
          <span>Rail Passport</span>
          <strong>India by rail</strong>
        </div>
        <h2 className="passport-welcome">Where have you been?</h2>
        <p className="passport-copy">
          Add a train you’ve taken, choose your stops and see your route on the map. Collect a
          ticket for each year.
        </p>
        <button className="primary wide" onClick={() => openLog()}>
          <Plus size={17} /> Add your first journey
        </button>
        <PrivacyNote />
      </>
    )
  return (
    <>
      <div className="passport-cover">
        <div className="split">
          <span>My journeys</span>
          <Period
            years={years}
            year={year}
            choose={(value) => {
              chooseYear(value)
              setLimit(20)
            }}
            all
          />
        </div>
        <strong>
          {numberFormat(km)} <small>km</small>
        </strong>
        <p>
          {numberFormat(rides.length)} {rides.length === 1 ? 'journey' : 'journeys'} <span>·</span>{' '}
          {numberFormat(stations)} {stations === 1 ? 'station' : 'stations'} visited
        </p>
      </div>
      <div className="passport-longest">
        <span>Longest ride</span>
        <b>
          {longest.stops[0]} → {longest.stops.at(-1)}
        </b>
        <strong>{numberFormat(longest.km)} km</strong>
      </div>
      <div className="passport-actions">
        <button className="primary" onClick={() => openLog()}>
          <Plus size={16} /> Add journey
        </button>
        <button className="secondary" onClick={() => show('railTicket')}>
          <Share size={15} /> Share ticket
        </button>
      </div>
      {!tracks && <p className="note">Routes appear when the railway map loads.</p>}
      {map?.incomplete && (
        <p className="note">
          Some stops are missing from today’s map. Their original distances are still included.
        </p>
      )}
      <Heading title="Journey log">
        <span className="passport-hint">Tap a ride to trace it</span>
      </Heading>
      <div className="passport-list">
        {rides.slice(0, limit).map((trip) => (
          <JourneyRow key={tripKey(trip)} trip={trip} />
        ))}
      </div>
      <More count={rides.length - limit} onClick={() => setLimit((n) => n + 20)} />
      <p className="note">
        Visits count distinct stations where you got on or off. Distances follow mapped routes. Each
        ride belongs to the year you boarded.
      </p>
      <PrivacyNote />
    </>
  )
}
export function PrivacyNote() {
  return (
    <p className="passport-privacy">
      <LockKeyhole size={13} /> Saved only in this browser. Clearing site data erases your passport.
    </p>
  )
}
