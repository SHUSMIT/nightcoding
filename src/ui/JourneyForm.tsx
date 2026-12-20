import { useMemo, useState } from 'react'
import { ChevronDown, Search, Trash2 } from 'lucide-react'
import { name, numbered, numberFormat, type Train } from '../core/catalog'
import { search } from '../core/explore'
import { boardingDay, railTrip, tripStart, validDate } from '../core/passport'
import { duration, fmt } from '../core/time'
import { useApp } from './controller'
import { Heading, Row } from './common'
import { PrivacyNote } from './Passport'

function PickTrain({ choose }: { choose: (train: Train) => void }) {
  const { saved, complete, passport } = useApp()
  const [query, setQuery] = useState('')
  const term = query.trim()
  const results = useMemo(() => {
    if (term) return search(term, new Set(), 25).filter((t) => t.group !== 7)
    const ids = new Set([...passport.trips.map((t) => t.num), ...saved])
    return [...ids]
      .map((id) => numbered.get(id))
      .filter((t): t is Train => !!t && t.group !== 7)
      .slice(0, 5)
  }, [saved, term, complete, passport.trips])
  return (
    <>
      <div className="passport-search">
        <Search size={17} />
        <input
          type="search"
          placeholder="Train number, name or route"
          aria-label="Find a train to log"
          autoComplete="off"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) choose(results[0])
          }}
        />
      </div>
      {results.length ? (
        <>
          <Heading title={term ? 'Choose a train' : 'From your journeys and Saved'} />
          <div className="rows">
            {results.map((t) => (
              <Row key={t.num} train={t} meta="" action={() => choose(t)} />
            ))}
          </div>
        </>
      ) : (
        <p className="passport-copy">
          {!complete
            ? 'Loading the timetable…'
            : term
              ? 'No matching passenger train. Try a train number or one of its terminal stations.'
              : 'Try 22691 or Bengaluru Rajdhani. You can choose just the stretch you rode.'}
        </p>
      )}
      <PrivacyNote />
    </>
  )
}

function StopPick({
  train,
  value,
  label,
  start,
  end,
  change,
}: {
  train: Train
  value: number
  label: string
  start: number
  end: number
  change: (index: number) => void
}) {
  return (
    <label>
      {label}
      <span className="passport-select">
        <select value={value} onChange={(e) => change(Number(e.target.value))}>
          {train.stops.slice(start, end).map(([code, arr, dep], offset) => (
            <option key={start + offset} value={start + offset}>
              {name(code)} ({code}) · {fmt(start ? arr : dep)}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
      </span>
    </label>
  )
}

export function JourneyForm() {
  const a = useApp()
  const {
    draft: { num, before },
    save,
  } = a.passport
  const initial = num ? numbered.get(num) : undefined
  const first = before && initial ? tripStart(initial, before) : 0
  const [train, setTrain] = useState(initial)
  const [from, setFrom] = useState(first)
  const [to, setTo] = useState(
    before ? first + before.stops.length - 1 : (initial?.stops.length ?? 1) - 1,
  )
  const [date, setDate] = useState(before?.date ?? boardingDay())
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [searching, setSearching] = useState(!initial && !before)
  const latest = boardingDay()
  const routeAvailable = train && from >= 0
  const trip = routeAvailable && a.tracks ? railTrip(train, from, to, date) : undefined
  const unchanged =
    before && train?.num === before.num && from === first && to === first + before.stops.length - 1
  const next = unchanged ? { ...before, date } : trip
  function submit(remove = false) {
    try {
      if (!remove && (!next?.km || !validDate(date, latest)))
        throw Error('Choose a past or current boarding date and two different stops.')
      save(before, remove ? undefined : next)
      a.openPassport()
      a.notify(remove ? 'Journey removed' : before ? 'Journey updated' : 'Added to Rail Passport')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t save this change.')
    }
  }
  if (searching)
    return (
      <>
        <PickTrain
          choose={(t) => {
            setTrain(t)
            setFrom(0)
            setTo(t.stops.length - 1)
            setSearching(false)
            setError('')
          }}
        />
        {before && (
          <button className="secondary wide" onClick={() => setSearching(false)}>
            Keep previous train
          </button>
        )}
      </>
    )
  if (confirm && before)
    return (
      <div className="passport-form">
        <h2>Remove this journey?</h2>
        <p>
          {name(before.stops[0])} → {name(before.stops.at(-1)!)} · {before.date}
        </p>
        <p className="note">This will remove the ride from your passport and totals.</p>
        {error && <p role="alert">{error}</p>}
        <div className="passport-actions">
          <button className="secondary" onClick={() => setConfirm(false)}>
            Keep journey
          </button>
          <button className="primary remove" onClick={() => submit(true)}>
            Remove journey
          </button>
        </div>
      </div>
    )
  return (
    <form
      className="passport-form"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      onChange={() => setError('')}
    >
      <div className="split passport-train">
        <strong>
          {train?.num || before?.num} · {routeAvailable ? train.name : 'Saved route'}
        </strong>
        <button type="button" className="text-btn" onClick={() => setSearching(true)}>
          Change train
        </button>
      </div>
      {routeAvailable ? (
        <>
          <StopPick
            label="Boarded at"
            train={train}
            value={from}
            start={0}
            end={train.stops.length - 1}
            change={(index) => {
              setFrom(index)
              if (index >= to) setTo(train.stops.length - 1)
            }}
          />
          <StopPick
            label="Got off at"
            train={train}
            value={to}
            start={from + 1}
            end={train.stops.length}
            change={setTo}
          />
        </>
      ) : (
        <p className="note">
          This route has changed since you saved it. You can keep the original stops or choose
          another train.
        </p>
      )}
      <label>
        Boarding date (IST)
        <input
          type="date"
          required
          value={date}
          min="1853-01-01"
          max={latest}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {next ? (
        <div className="passport-estimate">
          <div className="split">
            <b>
              {next.stops[0]} → {next.stops.at(-1)}
            </b>
            <strong>≈ {numberFormat(next.km)} km</strong>
          </div>
          {routeAvailable && (
            <span>{duration(train.stops[to][1] - train.stops[from][2])} · Current timetable</span>
          )}
        </div>
      ) : (
        <p className="note">
          {a.phase === 'no-rails' || a.phase === 'offline'
            ? 'Reload with a connection to get route distances.'
            : 'Loading route distances…'}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        type="submit"
        className="primary wide"
        disabled={!next?.km || !validDate(date, latest)}
      >
        {before ? 'Save changes' : 'Add to Rail Passport'}
      </button>
      {before ? (
        <button
          type="button"
          className="text-btn remove"
          onClick={() => {
            setError('')
            setConfirm(true)
          }}
        >
          <Trash2 size={15} /> Remove journey
        </button>
      ) : (
        <PrivacyNote />
      )}
    </form>
  )
}
