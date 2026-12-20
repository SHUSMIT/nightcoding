import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  LocateFixed,
  Map as MapIcon,
  Search,
  Compass,
  ChevronRight,
} from 'lucide-react'
import { answer, regions, type Question, type Regions } from '../core/questions'
import { clock } from '../core/time'
import { km, route } from '../core/geometry'
import { numberFormat } from '../core/catalog'
import { speedText } from '../core/motion'
import { useApp } from './controller'
import { Heading, Hint, Row, More, StationRow } from './common'

export function Suggestions({ choose }: { choose: (query: string) => void }) {
  return (
    <div className="question-examples">
      <Heading title="Ask the map" />
      {[
        'Fastest train in Goa right now',
        'Vande Bharat trains in Maharashtra',
        'How many trains are near Bengaluru?',
      ].map((q) => (
        <button key={q} onClick={() => choose(q)}>
          <Compass size={15} />
          <span>{q}</span>
          <ArrowUpRight size={14} />
        </button>
      ))}
    </div>
  )
}

export function QuestionResults({
  q,
  query,
  choose,
}: {
  q: Question
  query: string
  choose: (s: string) => void
}) {
  const a = useApp()
  const [data, setData] = useState<Regions | undefined>(a.scope?.regions)
  const [error, setError] = useState(false)
  const [limit, setLimit] = useState(10)
  const area = q.area
  useEffect(() => {
    let cancelled = false
    if (area?.state && !data && !error) {
      regions()
        .then((value) => {
          if (!cancelled) setData(value)
        })
        .catch(() => {
          if (!cancelled) setError(true)
        })
    }
    return () => {
      cancelled = true
    }
  }, [area?.state, data, error])
  const matches = useMemo(
    () => (a.scope ? a.runs : answer(q, a.listed, data, a.location).slice(0, q.limit ?? Infinity)),
    [a.scope, a.runs, a.listed, q, data, a.location],
  )
  if (!area)
    return (
      <>
        <Hint icon={<Search />} title="Try a station code, city or state">
          I couldn’t match “{q.location}” to an area on the map.
        </Hint>
        <Suggestions choose={choose} />
      </>
    )
  if (area.ambiguous)
    return (
      <>
        <Heading title="Choose a station" />
        {area.ambiguous.map((code) => (
          <StationRow
            key={code}
            code={code}
            action={() => choose(query.toLowerCase().replace(q.location, code))}
          />
        ))}
      </>
    )
  if (area.me && !a.location)
    return (
      <Hint
        title="Search within 10 km"
        action={
          <button className="primary wide" onClick={() => a.locate(true)} disabled={a.locating}>
            <LocateFixed size={16} />
            {a.locating ? 'Locating…' : 'Use my location'}
          </button>
        }
      >
        Your location is matched on this device.
      </Hint>
    )
  if (area.state && error)
    return (
      <Hint
        title="Couldn’t load state boundaries"
        action={
          <button className="text-btn" onClick={() => setError(false)}>
            Retry
          </button>
        }
      >
        Check your connection or try a station code.
      </Hint>
    )
  if (!a.complete || !a.tracks || (area.state && !data)) {
    if (a.phase === 'no-rails' || a.phase === 'offline')
      return (
        <Hint
          title="Track data unavailable"
          action={
            <button className="text-btn" onClick={() => window.location.reload()}>
              Reload the map
            </button>
          }
        >
          Check your connection to search by location.
        </Hint>
      )
    return (
      <div className="question-loading" role="status">
        <i className="load-dot" /> Checking the rail network…
      </div>
    )
  }
  const mode = {
    fastest: 'Fastest now',
    longest: 'Longest routes',
    count: 'In service',
    show: 'In service',
    nearby: 'Closest trains',
  }[q.mode]
  const areaName = area.radius
    ? 'Within ' + area.radius + ' km of ' + (area.me ? 'you' : area.label)
    : area.label
  const count = numberFormat(matches.length) + ' ' + (matches.length === 1 ? 'train' : 'trains')
  const title = q.mode === 'count' ? count : mode
  return (
    <>
      <div className="answer-detail">
        <div className="split">
          <strong>{title}</strong>
          <time>{clock(a.now)} IST</time>
        </div>
        <p>{[q.family, areaName, q.mode !== 'count' ? count : ''].filter(Boolean).join(' · ')}</p>
        {q.mode === 'fastest' && <p>Ranked by current speed where available.</p>}
        {q.mode === 'longest' && <p>Ranked by end-to-end route distance.</p>}
        {!!matches.length &&
          (!a.scope ? (
            <button className="text-btn" onClick={() => a.mapAnswer(query, q, data, matches)}>
              <MapIcon size={15} />
              Show on map
              <ChevronRight size={14} />
            </button>
          ) : (
            <button className="text-btn" onClick={a.back}>
              <Search size={15} />
              Edit search
            </button>
          ))}
      </div>
      {a.filtered && (
        <button className="text-btn reset-questions" onClick={a.clearFilters}>
          Clear active map filters
        </button>
      )}
      {!!matches.length ? (
        <div className="rows">
          {matches.slice(0, limit).map((r, i) => {
            const ref = area.me ? a.location : area.center
            const unit =
              q.mode === 'longest'
                ? numberFormat(route(r.train).total) + ' km'
                : ref && q.mode !== 'fastest'
                  ? km(ref, r.position).toFixed(1) + ' km away'
                  : r.speedKnown
                    ? speedText(r) + ' km/h'
                    : undefined
            return (
              <Row
                key={r.id}
                r={r}
                featured
                meta={unit}
                footer={
                  i === 0 && q.mode === 'fastest' ? (
                    <span className="match-badge">Fastest</span>
                  ) : undefined
                }
              />
            )
          })}
          <More count={matches.length - limit} onClick={() => setLimit((n) => n + 12)} />
        </div>
      ) : (
        <Hint
          title={
            q.mode === 'fastest' ? 'No moving trains with a speed here' : 'No matching trains here'
          }
        >
          Try another area or change the map time.
        </Hint>
      )}
      <p className="note">
        Based on the map clock, published stops and available reports. Positions between stations
        are projected along the track.
      </p>
    </>
  )
}
