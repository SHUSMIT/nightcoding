import { useMemo, useState, useEffect } from 'react'
import {
  Activity,
  ArrowUpRight,
  Bookmark,
  ChevronRight,
  Compass,
  Landmark,
  LocateFixed,
  Route,
  Shuffle,
  Sparkles,
  TrendingUp,
  Tickets,
} from 'lucide-react'
import { PhotoArchive } from './Photos'
import { groups, numbered, numberFormat } from '../core/catalog'
import { highlights } from '../core/explore'
import { useApp } from './controller'
import { Heading, Hint, Row, StationRow, More } from './common'
import { Cities } from './Search'
import { Posters } from './ExploreIndia'
import { Nearby } from './Nearby'
import { DailyPhoto } from './Mystery'
import { PassportLink } from './Passport'

export function Nav() {
  const a = useApp()
  return (
    <nav className="tabs main-tabs">
      {(
        [
          ['explore', Compass, 'Explore'],
          ['near', LocateFixed, 'Nearby'],
          ['saved', Bookmark, 'Saved'],
        ] as const
      ).map(([tab, Icon, title]) => (
        <button
          key={tab}
          className={a.page.kind === tab ? 'chosen' : ''}
          aria-pressed={a.page.kind === tab}
          onClick={() => a.choose({ kind: tab })}
        >
          <Icon size={16} />
          {title}
        </button>
      ))}
    </nav>
  )
}

function Explore() {
  const a = useApp()
  const [limit, setLimit] = useState(8)
  useEffect(() => setLimit(8), [a.allowed, a.cat, a.onlyMoving, a.speed])
  const list = useMemo(() => {
    if (!a.filtered) return highlights(a.runs).slice(0, 5)
    return [...a.runs].sort((x, y) => x.train.num.localeCompare(y.train.num) || x.day - y.day)
  }, [a.runs, a.filtered])
  function surprise() {
    let rides = a.runs.filter((r) => !r.halt && r.match && r.speedKnown)
    if (!rides.length && !a.tracks) rides = a.runs.filter((r) => !r.halt)
    const ride = rides[Math.floor(Math.random() * rides.length)]
    if (ride) a.select(ride.train, ride.day)
    else a.clearFilters()
  }
  return (
    <>
      {!a.filtered && <Posters />}
      {!a.filtered && <DailyPhoto />}
      <Heading
        title={
          a.filtered
            ? a.allowed.length === 1
              ? groups[a.allowed[0]].name
              : 'Matching trains'
            : 'On the move'
        }
      >
        {a.filtered ? (
          <button className="text-btn" onClick={a.clearFilters}>
            Clear filters
          </button>
        ) : (
          <button
            title="Pick a train at random"
            aria-label="Surprise me"
            className="text-btn"
            onClick={surprise}
          >
            <Shuffle size={13} /> Surprise me
          </button>
        )}
      </Heading>
      <div className="rows">
        {list.slice(0, limit).map((r) => (
          <Row key={r.id} r={r} featured />
        ))}
        {!list.length && (
          <Hint
            title="No matching trains"
            action={
              <button className="primary" onClick={a.clearFilters}>
                Show all trains
              </button>
            }
          >
            Try another service type or time.
          </Hint>
        )}
      </div>
      {a.filtered && (
        <More
          count={list.length - limit}
          label={'Show more · ' + numberFormat(list.length - limit) + ' left'}
          onClick={() => setLimit((count) => count + 25)}
        />
      )}
      <Heading title="Around the network" />
      <div className="shortcut-grid">
        {(
          [
            ['speed', 'Fastest now', 'Gauge'],
            ['distance', 'Longest routes', 'Route'],
            ['busy', 'Busy stations', 'Station'],
            ['special', 'Special trains', 'Special'],
          ] as const
        ).map(([sort, label, desc]) => {
          const Icon =
            desc === 'Gauge'
              ? TrendingUp
              : desc === 'Route'
                ? Route
                : desc === 'Special'
                  ? Sparkles
                  : Landmark
          return (
            <button key={sort} onClick={() => a.navigate({ kind: 'rank', sort }, { snap: 'full' })}>
              <Icon size={16} />
              {label}
              <ChevronRight size={13} />
            </button>
          )
        })}
      </div>
      <button className="delay-explore" onClick={() => a.showDelays()}>
        <Activity size={17} /> Station delays
        <span>7-day map</span>
        <ChevronRight size={14} />
      </button>
      <button className="delay-explore" onClick={a.openPassport}>
        <Tickets size={17} /> Rail Passport
        <span>My journeys</span>
        <ChevronRight size={14} />
      </button>
      <PhotoArchive />
      <Heading title="Jump to a city" />
      <Cities />
    </>
  )
}
function Saved() {
  const a = useApp()
  if (!a.saved.length)
    return (
      <Hint
        icon={<Bookmark />}
        title="Keep your favourites here"
        action={
          <button onClick={() => a.find()} className="primary">
            Find a train or station
          </button>
        }
      >
        Tap the bookmark on a train or station to find it here on this device.
      </Hint>
    )
  return (
    <>
      <Heading title="Saved">
        <span className="muted">{a.saved.length}</span>
      </Heading>
      <div className="rows">
        {a.saved.map((id) =>
          id.startsWith('s:') ? (
            <StationRow code={id.slice(2)} key={id} />
          ) : numbered.has(id) ? (
            <Row key={id} train={numbered.get(id)} />
          ) : (
            <button key={id} className="wide-link" onClick={() => a.openId(id)}>
              {id} · Check schedule <ArrowUpRight size={14} />
            </button>
          ),
        )}
      </div>
    </>
  )
}
export function Landing() {
  const a = useApp()
  return a.page.kind === 'near' ? (
    <Nearby />
  ) : a.page.kind === 'saved' ? (
    <>
      <PassportLink />
      <Saved />
    </>
  ) : (
    <Explore />
  )
}
