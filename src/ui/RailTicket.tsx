import { useEffect, useMemo, useState } from 'react'
import { Copy, Download, Share } from 'lucide-react'
import { numberFormat } from '../core/catalog'
import { summary, ticketFigures, tripKey } from '../core/passport'
import { publicUrl } from '../core/publicUrl'
import type { CardInfo } from './postcard'
import { Period } from './Passport'
import { useApp } from './controller'

type Figures = NonNullable<CardInfo['passport']>
const href = publicUrl('/?passport=1')

function TicketImage({ passport, dark }: { passport: Figures; dark: boolean }) {
  const [card, setCard] = useState<{ file: File; url: string }>()
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let active = true
    let url: string | undefined
    import('./postcard')
      .then(({ postcard }) => postcard({ href, day: 0, dark, passport }, null))
      .then((blob) => {
        if (!active) return
        const file = new File([blob], 'FindTrainRealTime-' + passport.year + '-Rail-Passport.png', {
          type: 'image/png',
        })
        url = URL.createObjectURL(file)
        setCard({ file, url })
      })
      .catch(() => {
        if (active)
          setError('Couldn’t draw your ticket. Reopen it with a connection to load the artwork.')
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [passport, dark])

  async function share(file: File) {
    try {
      await navigator.share({ files: [file], title: 'My ' + passport.year + ' by rail' })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setError('Use Save PNG to share the file instead.')
    }
  }
  async function copy(file: File) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      setCopied(true)
      setError('')
    } catch {
      setError('Couldn’t copy the image. Save the PNG instead.')
    }
  }
  const description = [
    passport.year + ' Rail Passport',
    numberFormat(passport.km) + ' km',
    passport.journeys + ' journeys',
    passport.stations + ' stations',
    'Longest ride ' + numberFormat(passport.longest) + ' km',
    passport.route,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <>
      {card ? (
        <>
          <img src={card.url} className="rail-ticket" alt={description} />
          <div className="passport-actions">
            {navigator.canShare?.({ files: [card.file] }) ? (
              <button className="primary" onClick={() => void share(card.file)}>
                <Share size={16} /> Share
              </button>
            ) : typeof ClipboardItem !== 'undefined' &&
              typeof navigator.clipboard?.write === 'function' ? (
              <button className="primary" onClick={() => void copy(card.file)} aria-live="polite">
                <Copy size={16} /> {copied ? 'Copied' : 'Copy image'}
              </button>
            ) : null}
            <a className="secondary" href={card.url} download={card.file.name}>
              <Download size={16} /> Save PNG
            </a>
          </div>
        </>
      ) : (
        !error && (
          <div className="rail-ticket" role="status">
            Drawing ticket…
          </div>
        )
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}

export function RailTicket() {
  const { passport, dark } = useApp()
  const [period, setPeriod] = useState(passport.year || passport.years[0])
  const [include, setInclude] = useState('')
  const year = passport.years.includes(period) ? period : passport.years[0]
  const figures = useMemo(
    () => ticketFigures(passport.trips, year, include),
    [passport.trips, year, include],
  )

  if (!figures) return <p>No journeys in this passport.</p>
  return (
    <>
      <div className="split passport-options">
        <Period
          year={year}
          years={passport.years}
          choose={(y) => {
            setInclude('')
            setPeriod(y)
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={!!figures.route}
            onChange={(e) => {
              const { longest } = summary(passport.trips, year)
              setInclude(e.target.checked && longest ? tripKey(longest) : '')
            }}
          />{' '}
          Show longest route
        </label>
      </div>
      <TicketImage key={JSON.stringify([figures, dark])} passport={figures} dark={dark} />
      <p className="note">
        Only the image above is shared. The QR opens Rail Passport on the viewer’s device. Your
        journey log stays here.
      </p>
    </>
  )
}
