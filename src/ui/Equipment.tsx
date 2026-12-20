import { useState } from 'react'
import { TrainFront, Users } from 'lucide-react'
import { type Run } from '../core/motion'
import { dayLabel } from '../core/time'
import { stock, coachName, WAP7, classSource } from '../core/fleet'
import { trainAlbum, enginePhotos, frames, coachAlbum } from '../core/photos'
import { AlbumStrip, Cover } from './Photos'
import { checkFormation } from '../core/reports'
import { Heading } from './common'
import { useApp } from './controller'
import { SourceLink, Facts } from './detailParts'

const chart = 'https://www.irctc.co.in/online-charts/'

export function Equipment({ r }: { r: Run }) {
  const t = r.train
  const a = useApp()
  const s = stock(t, r.fix)
  const archive = trainAlbum(t)
  const example = frames('Example engine', enginePhotos)
  const gallery =
    s.title === 'WAP-7'
      ? [...frames('Usual class', enginePhotos.slice(0, 3)), ...archive]
      : s.reference && !archive.length
        ? example
        : archive
  const listed = a.formations[t.num]
  const [loading, setLoading] = useState(false)
  const [none, setNone] = useState(false)
  async function check() {
    setLoading(true)
    try {
      const coaches = await checkFormation(t, r.day)
      a.setFormations((prev) => ({ ...prev, [t.num]: coaches }))
    } catch {
      setNone(true)
    } finally {
      setLoading(false)
    }
  }
  const order = s.coaches ?? listed
  const [coach, setCoach] = useState(0)
  const [flip, setFlip] = useState(false)
  const layout = flip ? order?.slice().reverse() : order
  return (
    <div className="equipment">
      <Heading title={s.title}>
        {(s.cars || order) && <span className="badge">{order?.length || s.cars} coaches</span>}
      </Heading>
      <p className="stock-type">{s.kind}</p>
      {!!gallery.length && <AlbumStrip frames={gallery} />}
      <p className="lead">{s.blurb}</p>
      {s.facts.length > 0 && <Facts facts={s.facts} />}
      {s.reference && (
        <details className="reference">
          <summary>Engine guide · WAP-7</summary>
          {!!archive.length && <AlbumStrip frames={example} />}{' '}
          <p className="note">
            A common passenger locomotive in India. This reference doesn’t identify the engine on
            this run.
          </p>
          <Facts facts={WAP7} />
          <SourceLink href={classSource}>IRFCA class guide</SourceLink>
        </details>
      )}
      {!order && !t.regional && t.group !== 7 && (
        <button className="secondary wide" disabled={loading || none} onClick={check}>
          <TrainFront size={15} />
          {loading ? 'Checking formation…' : none ? 'No coach order returned' : 'Check coach order'}
        </button>
      )}
      {layout?.length ? (
        <div>
          <Heading title="Coach order">
            <button
              className="text-btn"
              onClick={() => {
                setFlip(!flip)
                setCoach(layout.length - 1 - coach)
              }}
            >
              Reverse view
            </button>
          </Heading>
          <p className="note">
            {listed && !s.coaches ? 'Listed by Loko. ' : ''}Usual order from {t.from}. Formations
            can change.
          </p>
          <div className="coach-grid">
            {layout.map((c, i) => (
              <button
                key={i}
                aria-pressed={coach === i}
                title={coachName(c)}
                onClick={() => setCoach(i)}
                className={'coach ' + (coach === i ? 'chosen' : '')}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="car-label">
            <Cover frames={coachAlbum(layout[coach])} small />
            <span>
              {layout[coach]} · {coachName(layout[coach])}
            </span>
            <b>
              {flip ? layout.length - coach : coach + 1} of {layout.length}
            </b>
          </div>
        </div>
      ) : null}
      {s.source && <SourceLink href={s.source}>{s.sourceName}</SourceLink>}
      {!s.reference && s.title === 'WAP-7' && (
        <SourceLink href={classSource}>IRFCA · Class guide</SourceLink>
      )}
      {s.style !== 'commuter' && s.style !== 'freight' && (
        <>
          <Heading title="Seats & berths" />
          <p className="lead">
            IRCTC lists vacant reserved berths by coach and segment after charting. Total passengers
            aboard aren’t reported.
          </p>
          <div className="chart-link">
            <Users size={18} />
            <span>
              <b>Train {t.num}</b>
              <small>
                {dayLabel(r.day)} · {t.stops[Math.min(t.stops.length - 2, r.index + 1)][0]}
              </small>
            </span>
            <SourceLink href={chart}>IRCTC charts</SourceLink>
          </div>
          {!layout && (
            <SourceLink href={'https://railcore.tech/tools/coach-position/' + t.num}>
              Look up coach positions
            </SourceLink>
          )}
        </>
      )}
    </div>
  )
}
