import { type CSSProperties } from 'react'
import { name, stations, stationRole, stationTrains, numberFormat } from '../core/catalog'
import { stationAlbum } from '../core/photos'
import { Cover } from './Photos'

// A station without an archive image gets a deliberately illustrated platform.
// This scene is decorative and doesn't imply a particular station layout.
function Platform() {
  return (
    <svg
      className="station-scene"
      viewBox="0 0 342 124"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="station-sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--station-sky)" />
          <stop offset="1" stopColor="var(--station-haze)" />
        </linearGradient>
        <linearGradient id="platform" x1="0" x2=".8" y1=".9" y2="0">
          <stop stopColor="#314563" />
          <stop offset="1" stopColor="#738399" />
        </linearGradient>
      </defs>
      <rect width="342" height="124" fill="url(#station-sky)" />
      <circle cx="280" cy="37" r="20" fill="#ffe7ac" />
      <path d="M0 69 45 60Q86 25 180 66T291 61L353 51V91H0Z" fill="#7a98ae" opacity=".42" />
      <path
        d="m0 60 18-7v11h14V43l14-3v19h19v-6h26v20h98V61h15v-9h19v15h12v-9h15v9h22V48h15v13h12v-8h10V42h21v15h16v43H0Z"
        fill="#526d83"
        opacity=".72"
      />
      <path d="M0 79H350V113H0Z" fill="#435262" />
      <path d="M0 82H284L106 124H0Z" fill="url(#platform)" />
      <path d="M0 105 276 80M84 126 283 80" stroke="#f4de9b" strokeWidth="3" />
      <path d="M147 130 285 80M251 127 288 80M350 112 294 80" stroke="#cfcdc3" strokeWidth="2.3" />
      <path d="M306 84 344 82V118Z" fill="#617789" />
      <g stroke="#324863" strokeWidth="2">
        <path d="M303 87V9M307 87V9M303 17 273 24H304M305 39 287 24M314 11 205 0M305 18 341 10M246 77V28M248 77V28M247 31 267 38H247" />
        <path
          d="M317 32 224 0M265 38 97-4M13 19 265 38 288 54 285 24 348 8M292 70 289 26 209-8"
          strokeWidth=".9"
        />
      </g>
      <g fill="#293e59">
        <path d="M-2 0H88L23 13H-2Z M6 12H11V89H6Z M6 30 43 7H53L7 36Z" />
        <path d="M319 66H349V114L322 93Q318 90 319 66Z" fill="#214774" />
        <path d="M319 59Q319 53 348 52V61L319 68Z" fill="#b8d0da" />
        <path d="M322 69 329 68V81H322ZM333 67 345 64V81L333 82Z" fill="#f6dc95" />
        <path d="M319 84H343V89L319 87Z" fill="#e97748" />
      </g>
    </svg>
  )
}
export function Nameboard({ code }: { code: string }) {
  const label = name(code)
  const native = stations[code]?.[6] || ''
  return (
    <div
      className="enamel"
      style={
        {
          '--board-type':
            (label.length > 29 ? 13 : label.length > 21 ? 15 : label.length > 15 ? 17 : 20) + 'px',
          '--board-native': (native.length > 38 ? 12 : native.length > 24 ? 14 : 16) + 'px',
        } as CSSProperties
      }
    >
      {native && native !== label && (
        <div className="enamel-native" dir="auto">
          {native}
        </div>
      )}
      <h1>{label}</h1>
    </div>
  )
}
export function StationSign({ code }: { code: string }) {
  const images = stationAlbum(code)
  const [, , , zone, division, state, , , grade] = stations[code]
  const services = stationTrains.get(code)?.length || 0
  const type = stationRole(code)
  const area = [
    state,
    zone && zone + ' zone',
    division && division !== code && division !== zone && division + ' div.',
  ].filter(Boolean)
  return (
    <section className="station-head">
      <div className={'station-hero' + (images.length ? ' photographed' : '')}>
        {images.length ? <Cover frames={images} /> : <Platform />}
        <div className="enamel-wrap">
          <Nameboard code={code} />
        </div>
      </div>
      <div className="station-facts">
        <b>{code}</b>
        <span title={grade ? 'Railway grade ' + grade : undefined}>
          <i className={'station-symbol ' + type.toLowerCase()} />
          {type}
        </span>
        <span>
          {numberFormat(services)} {services === 1 ? 'service' : 'services'}
        </span>
      </div>
      {!!area.length && <p className="station-area">{area.join(' · ')}</p>}
    </section>
  )
}
