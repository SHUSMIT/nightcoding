import { useMemo, useState } from 'react'
import { LocateFixed, MapPin, MapPinPlus, LoaderCircle } from 'lucide-react'
import { name, point } from '../core/catalog'
import { km } from '../core/geometry'
import { clock, MIN, relative } from '../core/time'
import { passages, spottingScore, nearestStations } from '../core/explore'
import { useApp } from './controller'
import { Heading, Hint, Row, StationRow, More } from './common'

export function Nearby() {
  const a = useApp()
  const [which, setWhich] = useState<'earlier' | 'now' | 'later'>('now')
  const p = a.mark
  const timeslot = Math.floor(a.now / (MIN / 4))
  const list = useMemo(
    () => (p ? passages(p, a.radius, a.now, a.fixes, 60, 120) : []),
    [p, a.radius, timeslot, a.fixes, a.tracks],
  )
  const stations = useMemo(() => (p ? nearestStations(p, 3) : []), [p])
  const [limit, setLimit] = useState(12)
  const nearby = p
    ? a.all
        .map((r) => ({ r, d: km(p, r.position) }))
        .filter((v) => v.d <= a.radius)
        .sort((x, y) => x.d - y.d)
    : []
  if (!p)
    return (
      <>
        <Heading title="What just passed?" />
        <p className="lead">
          Find trains passing a stretch of track, including services that don’t stop nearby.
        </p>
        <button className="primary wide" disabled={a.locating} onClick={() => a.locate()}>
          {a.locating ? <LoaderCircle className="spin" size={17} /> : <LocateFixed size={17} />}{' '}
          {a.locating ? 'Finding your location' : 'Use my location'}
        </button>
        <button className="secondary wide" onClick={a.drop}>
          <MapPinPlus size={17} /> Choose a point on the map
        </button>
        <p className="note">Your location stays on this device.</p>
        <Heading title="Try a location" />
        <div className="rows">
          {['BVI', 'SBC', 'NDLS', 'TBM', 'HWH'].map((c) => (
            <StationRow key={c} code={c} action={() => a.pin(point(c), name(c))} />
          ))}
        </div>
      </>
    )
  const filtered = list.filter((v) =>
    which === 'earlier' ? v.until < a.now : which === 'later' ? v.at > a.now : true,
  )
  if (which === 'earlier') filtered.reverse()
  if (which === 'now') filtered.sort((x, y) => spottingScore(x, a.now) - spottingScore(y, a.now))
  const title = a.page.kind === 'near' ? a.page.label : 'Nearby'
  return (
    <>
      <Heading title={title || 'Nearby'}>
        <button onClick={a.drop} className="text-btn">
          <MapPinPlus size={14} /> Move pin
        </button>
      </Heading>
      <div className="radius">
        <span>Within</span>
        <div className="segmented">
          {[1, 3, 5, 10, 25].map((r) => (
            <button
              key={r}
              className={a.radius === r ? 'chosen' : ''}
              onClick={() => a.setRadius(r)}
            >
              {r} km
            </button>
          ))}
        </div>
      </div>
      <div className="segmented full">
        {(
          [
            ['earlier', 'Just passed'],
            ['now', 'Likely matches'],
            ['later', 'Coming up'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={key === which ? 'chosen' : ''}
            onClick={() => {
              setWhich(key)
              setLimit(12)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="note">
        Estimated times at the nearest point on each route. Unreported delays can change the order.
      </p>
      <div className="rows">
        {filtered.slice(0, limit).map((v) => (
          <Row
            key={v.id}
            train={v.t}
            day={v.day}
            meta={relative((v.at - a.now) / MIN)}
            footer={
              <span className="crossing">
                <MapPin size={12} />
                {v.distance?.toFixed(1)} km from pin · ≈{clock(v.at)}
              </span>
            }
          />
        ))}
        <More count={filtered.length - limit} onClick={() => setLimit((n) => n + 12)} />
        {!filtered.length && (
          <Hint
            title={a.tracks ? 'No close passes in this window' : 'Loading the rail network'}
            action={
              a.radius < 25 ? (
                <button className="text-btn" onClick={() => a.setRadius(a.radius < 10 ? 10 : 25)}>
                  Widen search
                </button>
              ) : undefined
            }
          >
            Check a wider area or move the pin nearer a rail line.
          </Hint>
        )}
      </div>
      {nearby.length > 0 && (
        <>
          <Heading title="Estimated nearby" />
          {nearby.slice(0, 6).map(({ r, d }) => (
            <Row key={r.id} r={r} meta={d.toFixed(1) + ' km away'} art={false} />
          ))}
        </>
      )}
      <Heading title="Closest stations" />
      {stations.map(({ code, distance }) => (
        <StationRow key={code} code={code} meta={distance.toFixed(1) + ' km'} />
      ))}
    </>
  )
}
