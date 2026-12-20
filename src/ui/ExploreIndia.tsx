import { useState, useEffect, useRef } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  TrainFront,
  Expand,
  Moon,
  Sun,
} from 'lucide-react'
import { Cover, PhotoArchive } from './Photos'
import { landmarks as tracksideSites, exampleTrains } from '../core/places'
import { frames, landmarkPhotos, placeAlbum } from '../core/photos'
import { adventures } from '../core/rides'
import { Panorama } from '../Panorama'
import { name, numbered } from '../core/catalog'
import { useApp } from './controller'
import { Back, Heading } from './common'

export function RidePreview({ index, onChoose }: { index: number; onChoose?: () => void }) {
  const a = useApp()
  const v = adventures[index]
  return (
    <button
      className="ride-preview"
      aria-label={'Ride ' + v.title + ' in 3D'}
      onClick={onChoose || (() => a.ride(v))}
      disabled={!a.hasRails(v.num) || !numbered.has(v.num)}
    >
      <Panorama kind={v.kind} dark={a.dark} />
      <span className="ride-label">
        <strong>{v.title}</strong>
        <span>{v.place}</span>
      </span>
      <span className="play-poster">
        <Play fill="currentColor" size={12} /> Ride 3D
      </span>
    </button>
  )
}
const mural = (dark: boolean, large = false) =>
  '/art/india-' + (large ? 'by-rail' : 'map') + (dark ? '-night' : '') + '.jpg'
const landmarks = [
  ['Gateway of India', 'Mumbai', 'CSMT', 6, 8, 47],
  ['Qutub Minar', 'Delhi', 'NDLS', 14, 16.8, 45],
  ['Taj Mahal', 'Agra', 'AGC', 25, 27.5, 46],
  ['Sanchi Stupa', 'Sanchi', 'SCI', 40, 41.2, 48],
  ['Mysore Palace', 'Mysuru', 'MYS', 61, 60.2, 44],
  ['Howrah Bridge', 'Kolkata', 'HWH', 82, 78, 44],
  ['Tawang Monastery', 'By road from Bhalukpong', 'BHNG', 98, 93, 39],
] as const
export function Picture() {
  const a = useApp()
  const [night, setNight] = useState(a.dark)
  const [i, select] = useState(0)
  const strip = useRef<HTMLDivElement>(null)
  const [site, place, code, , x] = landmarks[i]
  const step = (n: number) => select((old) => (old + n + landmarks.length) % landmarks.length)
  useEffect(() => {
    const el = strip.current!
    el.scrollTo({
      left: (el.scrollWidth * x) / 100 - el.clientWidth / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [i, a.size.width, a.size.height])
  return (
    <div
      className="picture"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          step(e.key === 'ArrowRight' ? 1 : -1)
        }
      }}
    >
      <div className="picture-strip" ref={strip}>
        <div className="picture-art" style={{ backgroundImage: 'url(' + mural(night) + ')' }}>
          <img
            src={mural(night, true)}
            width="1881"
            height="836"
            alt="Seven Indian landmarks along an illustrated rail journey"
          />
          {landmarks.map(([name, , , , x, y], idx) => (
            <button
              className="picture-pin"
              key={name}
              aria-label={name}
              aria-pressed={idx === i}
              title={name}
              style={{ left: x + '%', top: y + '%' }}
              onClick={() => select(idx)}
            >
              <i>{idx + 1}</i>
            </button>
          ))}
        </div>
      </div>
      <button
        className="picture-mode"
        aria-label={night ? 'Show daytime illustration' : 'Show night illustration'}
        onClick={() => setNight((v) => !v)}
      >
        {night ? <Sun size={16} /> : <Moon size={16} />} {night ? 'Day' : 'Night'}
      </button>
      <div className="picture-info">
        <button className="icon" aria-label="Previous landmark" onClick={() => step(-1)}>
          <ChevronLeft />
        </button>
        <div aria-live="polite">
          <strong>{site}</strong>
          <span>{place}</span>
        </div>
        <button className="icon" aria-label="Next landmark" onClick={() => step(1)}>
          <ChevronRight />
        </button>
        <button className="station-board-link" onClick={() => a.openStation(code)}>
          <TrainFront size={18} />
          <span>
            {name(code)}
            {!name(code).endsWith(code) && ' · ' + code}
          </span>
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )
}

const fromTheTrain = [
  ['howrah-bridge', 'Howrah'],
  ['ghanta-ghar', 'Ludhiana'],
  ['palace', 'Bengaluru'],
  ['alleppey', 'Alappuzha'],
  ['humayun', 'New Delhi'],
  ['gurdwara', 'Ludhiana'],
] as const

export function WindowSeats() {
  const a = useApp()
  return (
    <section className="window-examples">
      <Heading title="Window seats" />
      <p className="lead">
        Tap a photo to see the real place, or choose a train to ride past it in 3D.
      </p>
      <div className="rows places">
        {fromTheTrain.map(([id, city]) => {
          const place = tracksideSites.find((p) => p.id === id)!
          const train = exampleTrains[id]
          return !numbered.has(train) ? null : (
            <div key={id} className="landmark-entry">
              <Cover small frames={placeAlbum(id)} />
              <button
                type="button"
                className="station-row"
                onClick={() => a.visit(id)}
                aria-label={'Ride past ' + place.title + ' on train ' + train}
              >
                <span className="body">
                  <strong>{place.title}</strong>
                  <span>
                    {city} · {train}
                  </span>
                </span>
                <Play size={16} className="blue" fill="currentColor" />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function India() {
  const a = useApp()
  return (
    <>
      <Back label="Explore" />
      <button
        className="picture-open"
        aria-label="Explore the full illustration"
        onClick={() => a.show('artwork')}
      >
        <img
          className="india-mural"
          src={mural(a.dark)}
          alt="Vande Bharat crossing a valley below seven of India’s landmarks"
        />
        <span>
          <Expand size={15} /> Full view
        </span>
      </button>
      <Heading title="India by rail" />
      <p className="lead">
        Explore the station boards behind the landmarks. For Tawang, the journey continues by road
        from Bhalukpong.
      </p>
      <div className="rows places">
        {landmarks.map(([site, place, code], i) => (
          <div className="landmark-entry" key={site}>
            <Cover
              frames={[
                ...frames('India by rail', landmarkPhotos.slice(i)),
                ...frames('India by rail', landmarkPhotos.slice(0, i)),
              ]}
              small
            />
            <button className="station-row" onClick={() => a.openStation(code)}>
              <span className="body">
                <strong>{site}</strong>
                <span>{place}</span>
              </span>
              <span className="station-suffix">{code}</span>
              <ChevronRight size={15} className="muted" />
            </button>
          </div>
        ))}
      </div>
      <WindowSeats />
      <PhotoArchive />
      <Heading title="Scenic rides" />
      <div className="ride-grid">
        {adventures.map((v, i) => (
          <RidePreview index={i} key={v.num} />
        ))}
      </div>
    </>
  )
}
export function Posters() {
  const a = useApp()
  const n = adventures.length + 1
  const touch = useRef(0)
  const next = (d: number) => a.setIntro((i) => (i + d + n) % n)
  return (
    <div className="poster-block">
      <Heading title={a.intro === 0 ? 'Explore India' : 'Scenic rides'}>
        <span className="poster-arrows">
          <button aria-label="Previous scenic ride" onClick={() => next(-1)}>
            <ChevronLeft size={16} />
          </button>
          <button aria-label="Next scenic ride" onClick={() => next(1)}>
            <ChevronRight size={16} />
          </button>
        </span>
      </Heading>
      <div
        key={a.intro}
        className="poster-swipe"
        onTouchStart={(e) => {
          touch.current = e.touches[0].clientX
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current
          if (Math.abs(dx) > 50) next(dx < 0 ? 1 : -1)
        }}
      >
        {a.intro === 0 ? (
          <button
            className="ride-preview mural"
            aria-label="Explore India by rail"
            onClick={() => a.navigate({ kind: 'india' }, { snap: 'full' })}
          >
            <img className="vista" src={mural(a.dark)} alt="" />
            <span className="ride-label">
              <strong>India by rail</strong>
              <span>Seven iconic landmarks</span>
            </span>
            <span className="play-poster">
              Explore <ArrowRight size={13} />
            </span>
          </button>
        ) : (
          <RidePreview index={a.intro - 1} />
        )}
      </div>
      <div className="dots">
        {[{ num: 'panorama', title: 'India by rail' }, ...adventures].map((v, i) => (
          <button
            key={v.num}
            aria-label={'Preview ' + v.title}
            aria-pressed={a.intro === i}
            onClick={() => a.setIntro(i)}
          />
        ))}
      </div>
    </div>
  )
}
