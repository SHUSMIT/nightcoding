import { useId } from 'react'
import { groups } from './core/catalog'

// Three-quarter nose view. Paint, roof equipment and glazing vary by service.
export function TrainArt({ group: g }: { group: number }) {
  const id = useId()
  const fast = g === 0,
    engine = g === 1 || g === 2 || g === 3 || g >= 6
  const col = groups[g].color,
    paint = [
      '#f6faff',
      '#ee4645',
      '#7151c9',
      '#f0821a',
      '#dbefdb',
      '#e5e6ef',
      '#db4b98',
      '#93b1c1',
    ][g]
  const grad = (n: string) => 'url(#' + id + n + ')'
  return (
    <svg className="train-art" viewBox="0 0 132 78" aria-hidden>
      <defs>
        <linearGradient id={id + 'a'} x2="0.1" y2="1">
          <stop stopColor="white" />
          <stop offset=".3" stopColor={paint} />
          <stop offset=".86" stopColor={paint} />
          <stop offset="1" stopColor="#465366" />
        </linearGradient>
        <linearGradient id={id + 'b'} x2=".95" y2=".2">
          <stop stopColor="#bbcada" />
          <stop offset=".38" stopColor="#f9fdff" />
          <stop offset="1" stopColor="#bccbdd" />
        </linearGradient>
        <linearGradient id={id + 'w'} x2=".4" y2="1">
          <stop stopColor="#0a1d32" />
          <stop offset=".5" stopColor="#3a5970" />
          <stop offset=".51" stopColor="#263c54" />
          <stop offset="1" stopColor="#112332" />
        </linearGradient>
        <linearGradient id={id + 'f'}>
          <stop offset=".72" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={id + 'm'}>
          <path fill={grad('f')} d="M0 0h132v78H0z" />
        </mask>
      </defs>
      <g mask={grad('m')}>
        <path fill="#b1bfcc" opacity=".55" d="M1 66 98 30l35 5-91 39Z" />
        <path fill="#222f40" d="M14 54 125 26v9L42 71 13 67Z" />
        {[38, 49, 62, 84, 93, 110].map((x, i) => (
          <ellipse
            key={x}
            cx={x}
            cy={69 - (x - 38) * 0.441}
            rx={i < 3 ? 4 : 3}
            ry={i < 3 ? 5 : 4}
            fill="#132132"
            stroke="#6d7b88"
          />
        ))}
        <path fill="#c2ccd6" d="M22 20 108 5l24 2v25L44 64 8 55Z" />
        <path fill={grad('a')} d="M42 22 131 6v26L42 67Z" />
        <path fill="#29394d" d="M45 58 131 28v5L43 67Z" />
        <path
          fill={fast ? '#194db7' : g === 4 || g === 5 ? col : '#fff7d5'}
          d="M42 46 132 20v5L43 56Z"
        />
        <path fill={grad('w')} d="M44 29 132 10v9L45 44Z" />
        {Array.from({ length: 10 }, (_, i) => {
          const x = 52 + i * 11 - i * i * 0.31
          return (
            <path
              key={i}
              stroke={paint}
              strokeWidth={i % 4 === 0 ? 3 : 1.4}
              d={'M' + x + ' ' + (26 - (x - 52) * 0.212) + 'v' + (17 - (x - 52) * 0.082)}
            />
          )
        })}
        {[59, 92, 115].map((x) => (
          <g
            key={x}
            transform={
              'translate(' +
              x +
              ' ' +
              (20 - (x - 55) * 0.18) +
              ') skewY(-16) scale(' +
              (1 - (x - 55) * 0.006) +
              ')'
            }
          >
            <rect width="7" height="34" fill={paint} stroke="#536478" strokeWidth=".7" />
            <rect x="1" y="4" width="5" height="12" rx="1" fill="#1e3249" />
          </g>
        ))}
        <path d="m50 14 25-4 12 1-26 5ZM88 8l15-3 10 1-17 3Z" fill="#80909c" />
        {engine && (
          <g transform="translate(48 28) skewY(-11)">
            <rect width="30" height="13" fill="#17283d" />
            <rect x="1" y="1" width="8" height="11" rx="1" fill="#41607b" />
            {Array.from({ length: 6 }, (_, i) => (
              <path key={i} d={'M11 ' + (i * 2 + 1) + 'h18'} stroke="#6c818f" strokeWidth="1" />
            ))}
          </g>
        )}
        {engine && (
          <path
            d="M47 16 58 8 47 4h13M82 10l8-6-6-2h9"
            fill="none"
            stroke="#677387"
            strokeWidth="1.5"
          />
        )}
        {fast ? (
          <g>
            <path
              d="M6 51Q16 19 25 18Q41 16 47 23L49 47Q49 58 41 66L12 67Q0 66 6 51Z"
              fill={grad('b')}
            />
            <path fill="#1761c7" d="M9 44Q20 18 26 18Q40 16 46 23L48 46 36 57 13 54 5 58Z" />
            <path fill={grad('w')} d="M11 43Q20 20 26 20Q37 18 42 23L37 44Q35 49 27 47Z" />
            <path d="M5 54 24 58Q34 60 47 50L40 66 13 67Q3 66 5 54" fill="#f3f7fb" />
            <path d="M6 61 26 64 41 61 37 68 10 68Z" fill="#35557c" />
            <path d="m10 48 6 3m14 2 6-1" stroke="#fff" strokeWidth="3" />
          </g>
        ) : (
          <g>
            <path fill={grad('a')} d="M10 31Q11 19 20 18L39 20Q46 21 46 29L43 63 9 60Z" />
            <path d="M10 29 46 32 45 46 9 43Z" fill={grad('w')} />
            <path
              d="M27 30 26 45M9 48 44 51"
              stroke={engine ? '#fff6d6' : g === 4 || g === 5 ? col : '#eff6ff'}
              strokeWidth="3"
            />
            <path d="m9 57 35 3-3 9-33-3Z" fill="#2a3644" />
            <path d="M11 61 39 64" stroke="#e9ad3a" strokeWidth="2" />
            <circle cx="14" cy="54" r="2" fill="#ffffed" />
            <circle cx="38" cy="56" r="2" fill="#ffffed" />
            <rect x="23" y="57" width="7" height="8" rx="1" fill="#161d25" />
          </g>
        )}
      </g>
    </svg>
  )
}
