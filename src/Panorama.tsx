import { useId } from 'react'
import type { Adventure } from './core/rides'

// Small travel posters drawn in layers. The train and water move independently.
export function Panorama({ kind, dark = false }: { kind: Adventure['kind']; dark?: boolean }) {
  const id = useId()
  const ref = (s: string) => 'url(#' + id + s + ')'
  const alpine = kind === 'alpine',
    city = kind === 'city',
    palm = kind === 'palm',
    sea = kind === 'ocean',
    green = palm || kind === 'valley'
  const [sky, air, furthest, far, near, water, foam] = dark
    ? ['#091733', '#365681', '#445687', '#253963', '#101d3d', '#14325c', '#f9e0bd']
    : alpine
      ? ['#4eacf1', '#ffe1b2', '#c8c1ca', '#8bb2c3', '#345e80', '#59babc', '#ffefce']
      : sea
        ? ['#35b8ee', '#ffeba8', '#77bbce', '#2d9fb5', '#235272', '#0396ac', '#7ffff6']
        : city
          ? ['#6853a2', '#ffd193', '#cc8990', '#995982', '#473765', '#47518c', '#ffd792']
          : ['#68b9cf', '#fce3a2', '#92c08d', '#56a18e', '#1e605b', '#38a797', '#fff7bb']
  const tint = dark ? '#cbd9ff' : alpine ? '#fcfaef' : '#fff3d5'
  return (
    <svg
      viewBox="0 0 720 320"
      className="vista"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor={sky} />
          <stop offset=".49" stopColor={air} />
          <stop offset="1" stopColor={water} />
        </linearGradient>
        <linearGradient id={id + 'river'} x2="0" y2="1">
          <stop stopColor={air} />
          <stop offset=".45" stopColor={water} />
          <stop offset="1" stopColor={near} />
        </linearGradient>
        <linearGradient id={id + 'shade'} x2=".18" y2="1">
          <stop stopColor="#050e23" stopOpacity="0" />
          <stop offset=".45" stopColor="#001533" stopOpacity=".04" />
          <stop offset="1" stopColor="#03122c" stopOpacity=".9" />
        </linearGradient>
        <radialGradient id={id + 'light'}>
          <stop stopColor="#fff7d6" />
          <stop offset="1" stopColor={air} stopOpacity="0" />
        </radialGradient>
        <pattern id={id + 'cars'} width="101" height="32" patternUnits="userSpaceOnUse">
          <rect
            width="100"
            y="2"
            height="25"
            rx="3"
            fill={green ? '#fb902c' : city ? '#e9ecf2' : '#fff9ed'}
          />
          <path d="M0 5h100v10H0z" fill={dark ? '#ffbf61' : '#142f4d'} />
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={i} x={i * 10 + 3} y="5" width="1.7" height="10" fill="#f0eeee" />
          ))}
          <rect
            y="18"
            width="100"
            height="6"
            fill={green ? '#c6311a' : city ? '#7c3884' : sea ? '#a83230' : '#1462c1'}
          />
          <path d="M0 26h100v3H0zM9 28h16v3H9zM74 28h16v3H74z" fill="#203951" />
          <path d="M0 3h4v21H0zm93 0h3v21h-3z" fill="#8492a8" />
        </pattern>
        <g id={id + 'tree'}>
          <path
            fill="currentColor"
            d="M0-67-12-36-7-38-18-19-11-21-24 0H24L11-21 18-19 7-38 12-36Z"
          />
        </g>
        <g id={id + 'palm'} stroke="currentColor" fill="currentColor">
          <path d="M0 0Q-4-33 5-82" strokeWidth="6" fill="none" />
          <path d="M5-80q-22-27-49 3 25-9 47 0-21-5-30 32 17-25 32-31 27 12 32 31 3-25-23-35 27-4 39 2-15-20-39-7 16-18 24-17-26-5-33 17-6-25-32-15 18 4 32 20" />
        </g>
      </defs>
      <rect width="720" height="320" fill={ref('sky')} />
      <circle cx="515" cy="84" r="147" fill={ref('light')} opacity=".49" />
      <circle cx="515" cy="84" r={dark ? 24 : 37} fill={tint} />
      {dark &&
        Array.from({ length: 39 }, (_, i) => (
          <circle
            key={i}
            r={(i % 3) * 0.45 + 0.5}
            cx={(i * 83) % 720}
            cy={(i * 57) % 110}
            fill="white"
            opacity=".7"
          />
        ))}
      <g fill={tint} opacity={dark ? 0.12 : 0.65}>
        <path d="M-12 81h246q-11-6-44-8-9-17-31-8-8-10-28-6-18-18-50 0Q42 49 29 66H-12ZM398 92h253q-12-7-29-7-12-9-37-7-14-12-32 3-37-6-41 3Z" />
        <path d="M273 59q27-11 53-3 19-27 56-11 28-4 43 12Z" />
      </g>
      {city ? (
        <g>
          {Array.from({ length: 33 }, (_, i) => {
            const y = 37 + ((i * 127) % 83)
            return (
              <g key={i} transform={'translate(' + i * 23 + ' ' + y + ')'}>
                <rect width="29" height="143" fill={i % 3 ? furthest : far} />
                {i % 3 === 1 && <path d="M1 0h22v-10H5v-6H3v6H1Z" fill={far} />}
                {Array.from({ length: 7 }, (_, j) => (
                  <path
                    key={j}
                    d={'M4 ' + (j * 9 + 6) + 'h17'}
                    stroke={tint}
                    opacity=".5"
                    strokeWidth="2.5"
                    strokeDasharray="4 3"
                  />
                ))}
              </g>
            )
          })}
        </g>
      ) : (
        !sea && (
          <g>
            <path
              d="M0 172V74L78 28l40 33 29-6 51 36 52-16 36 16 36-21 21 1 48-45 47 44 29 16 41 29 63-61 18 12 81-53 55 50v134Z"
              fill={furthest}
            />
            {alpine && (
              <g fill={tint}>
                <path d="m3 76 75-48 40 33-30-11-5 12-8-16-22 23 2-11ZM342 72l49-46 47 44-28-13-2 6-19-17-23 27 4-12ZM592 65l78-52 51 46-50-22-9 17-11-10-13 10 4-9Z" />
              </g>
            )}
            <path
              fill={far}
              d="M0 65q43-15 137 33l53-12 35 17 58-18 27 6 63-15 29 17 53 5 77 31 88-32 101-43v130H0Z"
            />
            <path
              fill={near}
              opacity=".74"
              d="M0 72l97 29 26-2 79 27 49-8 106 41 76 20 84-22 93-37 52-19 58-7v119H0Z"
            />
          </g>
        )
      )}
      <path fill={ref('river')} d={alpine ? 'M108 320 411 191 645 320Z' : 'M0 154H720V320H0Z'} />
      {!alpine && (
        <g stroke={foam} opacity=".57">
          {Array.from({ length: 50 }, (_, i) => (
            <path
              key={i}
              strokeWidth={1 + (i % 3) * 0.6}
              d={
                'M' +
                ((i * 191) % 747) +
                ' ' +
                (162 + ((i * 59) % 142)) +
                'h' +
                (10 + ((i * 33) % 60))
              }
            />
          ))}
        </g>
      )}
      {alpine ? (
        <g fill="none" stroke="#563b42">
          <path d="M65 296 Q361-15 680 272" strokeWidth="15" />
          <path d="M72 295Q370 34 685 277" strokeWidth="4" />
          {Array.from({ length: 18 }, (_, i) => (
            <path
              key={i}
              strokeWidth="5"
              d={'M' + (79 + i * 34) + ' 119v' + (26 + Math.pow((i - 8.5) / 8.5, 2) * 143)}
            />
          ))}
        </g>
      ) : (
        <g fill="#495875">
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              transform={'translate(' + i * 73 + ' 0)'}
              d="M-12 122h24v20l-6 6v48H-6v-48l-6-6Z"
            />
          ))}
        </g>
      )}
      <path d="M0 119h720v11H0Z" fill={alpine ? '#bf543c' : '#33445b'} />
      <path stroke="#dee7e8" strokeWidth="1.4" d="M0 120h720M0 116h720" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d={'M' + i * 81 + ' 118V77h-3m4 0h18'}
          stroke="#2f4461"
          fill="none"
          strokeWidth="2.5"
        />
      ))}
      <path d="M0 77h720" stroke="#2f4461" opacity=".6" />
      <g className="passing">
        <g transform="translate(-212 86)">
          <rect width="706" height="32" fill={ref('cars')} />
          <path fill={palm ? '#ff9c23' : '#faf7ed'} d="M706 2h44q14 0 27 16l5 6q3 5-9 5h-67Z" />
          <path fill="#123255" d="M710 5h40q11 0 22 10h-62Z" />
          <path
            d="M707 18h69l5 6h-74Z"
            fill={city ? '#893c85' : green || sea ? '#be3a23' : '#145cb9'}
          />
          <path d="M713 5v11m10-11v11m11-11v11m10-11v11" stroke="#eff8fa" strokeWidth="2.2" />
          <circle cx="777" cy="21" r="2.2" fill="#fff3ac" />
        </g>
      </g>
      {sea ? (
        <g fill="#305877">
          <path d="m568 217 56-4-11 10h-31Z" />
          <path d="M593 208v-40l-18 40ZM598 208v-30l18 30Z" fill={tint} />
        </g>
      ) : alpine ? (
        <g>
          <path
            fill="#204666"
            d="M0 101q105 13 188 99t195 120H0ZM720 95q-64-10-120 50t-150 175h270Z"
          />
          <g color="#183653">
            {Array.from({ length: 37 }, (_, i) => (
              <use
                key={i}
                href={'#' + id + 'tree'}
                transform={
                  'translate(' +
                  (i < 18 ? i * 14 : 720 - (i - 18) * 10) +
                  ' ' +
                  (135 + (i % 18) * 10) +
                  ') scale(' +
                  (0.5 + (i % 5) / 5) +
                  ')'
                }
              />
            ))}
          </g>
        </g>
      ) : null}
      {green && (
        <g color="#0d4147">
          <path fill="#0f5754" d="M0 200 87 182l138 75 144 63H0ZM720 185l-96 20-166 115h262Z" />
          <use href={'#' + id + 'palm'} transform="translate(28 230) scale(2)" />
          <use href={'#' + id + 'palm'} transform="translate(677 230) rotate(-16) scale(1.75)" />
          <use href={'#' + id + 'palm'} transform="translate(709 232) scale(2.4)" />
        </g>
      )}
      <path
        d="M229 40q10 0 13 6 6-8 13-7m12-14q6 0 10 5 4-7 10-6m12 15q7 0 10 5 5-7 11-6"
        stroke={near}
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
      <rect width="720" height="320" fill={ref('shade')} />
    </svg>
  )
}
