import { useMemo } from 'react'
import { trains, numberFormat, type Train } from '../core/catalog'
import { route } from '../core/geometry'
import { dayLabel } from '../core/time'
import { busiestStations } from '../core/explore'
import { useApp } from './controller'
import { Back, Row, StationRow } from './common'

let longest: { t: Train; d: number }[] | undefined
function getLongest() {
  if (!longest)
    longest = trains
      .filter((t) => t.stops.at(-1)![1] - t.stops[0][2] > 36 * 60)
      .map((t) => ({ t, d: route(t).total }))
      .sort((a, b) => b.d - a.d)
      .slice(0, 25)
  return longest
}
function StationRanking() {
  const a = useApp()
  const traffic = (a.page.kind === 'rank' && a.page.traffic) || 'mainline'
  const ranked = useMemo(() => busiestStations(a.day, traffic), [a.day, traffic, trains])
  return (
    <>
      <div className="segmented full traffic-mode">
        {(
          [
            ['mainline', 'Mainline'],
            ['suburban', 'Suburban'],
            ['all', 'All'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            className={traffic === k ? 'chosen' : ''}
            aria-pressed={traffic === k}
            onClick={() => a.setPage({ kind: 'rank', sort: 'busy', traffic: k })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="ranking-label">
        <span>{dayLabel(a.day, true)} · Scheduled stops</span>
        <span>Trains</span>
      </div>
      <div className="rows ranking-list">
        {ranked.map((r, i) => (
          <StationRow code={r.code} key={r.code} rank={i + 1} meta={numberFormat(r[traffic])} />
        ))}
      </div>
      <p className="note">
        Includes origins and destinations. Mainline includes MEMU and DEMU services. Suburban
        includes EMU locals. Parcel trains are excluded.
      </p>
    </>
  )
}
export function Ranked() {
  const a = useApp()
  const sort = a.page.kind === 'rank' ? a.page.sort : 'speed'
  const title = {
    speed: 'Fastest now',
    busy: 'Busy stations',
    distance: 'Longest routes',
    special: 'Special trains',
    parcel: 'Parcel trains',
  }[sort]
  const list =
    sort === 'speed'
      ? [...a.all]
          .filter((r) => !r.halt && r.match && r.speedKnown)
          .sort((a, b) => b.speed - a.speed)
          .slice(0, 25)
      : []
  const others =
    sort === 'special' || sort === 'parcel'
      ? trains
          .filter((t) => t.group === (sort === 'parcel' ? 7 : 6))
          .sort((x, y) => Number(a.running.has(y.num)) - Number(a.running.has(x.num)))
      : []
  return (
    <>
      <Back label="Explore" />
      <h1>{title}</h1>
      {sort === 'busy' ? (
        <StationRanking />
      ) : (
        <>
          <p className="lead">
            {
              {
                speed:
                  'Ranked by projected speed along the mapped route. Conflicting reports are excluded.',
                distance: 'Longest mapped services with a journey over 36 hours.',
                special: 'Specials with a repeated pattern in recent schedules.',
                parcel: 'Scheduled parcel services. Other freight trains are outside this feed.',
              }[sort]
            }
          </p>
          <div className="rows">
            {sort === 'distance' &&
              a.tracks &&
              getLongest().map((r) => (
                <Row key={r.t.num} train={r.t} meta={numberFormat(r.d) + ' km'} />
              ))}
            {list.map((r) => (
              <Row key={r.id} r={r} />
            ))}
            {others.map((t) => (
              <Row key={t.num} train={t} />
            ))}
          </div>
        </>
      )}
    </>
  )
}
