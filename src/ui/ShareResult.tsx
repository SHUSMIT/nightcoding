import { useEffect, useState } from 'react'
import { Copy, Download, Share, X } from 'lucide-react'
import { dayString, dayLabel } from '../core/time'
import { cycle, hintLabel, puzzleLink } from '../core/mystery'
import { publicUrl } from '../core/publicUrl'
import { useApp } from './controller'

type Result = { day: number; score: string; hints: number }
export function ShareResult({ day, score, hints }: Result) {
  const a = useApp()
  const [expanded, toggle] = useState(false)
  const [manual, setManual] = useState(false)
  const [failed, setFailed] = useState(false)
  const [card, setCard] = useState<{ url: string; file: File }>()
  const url = publicUrl(puzzleLink(day))
  const title = 'Mystery station · FindTrainRealTime'
  const text =
    '🚆 ' +
    title +
    ' · ' +
    dayLabel(day) +
    '\n' +
    score +
    ' · ' +
    hintLabel(hints) +
    '\nCan you recognise it?'
  useEffect(() => {
    if (!expanded) return
    let active = true
    let src: string | undefined
    setFailed(false)
    setCard(undefined)
    import('./postcard')
      .then(({ postcard }) =>
        postcard({ day, href: url, dark: a.dark, mystery: { score, hints } }, null),
      )
      .then((blob) => {
        if (!active) return
        const file = new File([blob], 'FindTrainRealTime-mystery-' + dayString(day) + '.png', {
          type: 'image/png',
        })
        src = URL.createObjectURL(file)
        setCard({ url: src, file })
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [expanded, hints, score, day, url, a.dark])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text + '\n' + url)
      a.notify('Result copied without the answer')
    } catch {
      setManual(true)
    }
  }
  async function share() {
    try {
      const payload =
        card && navigator.canShare?.({ files: [card.file] })
          ? { title, text, url, files: [card.file] }
          : { title, text, url }
      await navigator.share(payload)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setManual(true)
    }
  }

  return (
    <>
      <button
        className="primary share-result"
        aria-expanded={expanded}
        onClick={() => {
          toggle(!expanded)
          if (!expanded && a.small) a.setSnap('full')
        }}
      >
        {expanded ? <X size={15} /> : <Share size={15} />}{' '}
        {expanded ? 'Close share' : 'Share result'}
      </button>
      {expanded && (
        <div className="mystery-share">
          <div className="result-preview">
            {card ? (
              <a href={card.url} download={card.file.name} aria-label="Download result preview">
                <img
                  src={card.url}
                  alt={'FindTrainRealTime result · ' + score + ' · ' + hintLabel(hints)}
                />
              </a>
            ) : (
              <span role="status">{failed ? 'Image unavailable' : 'Drawing ticket…'}</span>
            )}
            <div>
              <strong>Challenge a friend</strong>
              <p>The answer stays hidden. The link works for {cycle} days from the puzzle date.</p>
            </div>
          </div>
          <div className="result-links">
            {typeof navigator.share === 'function' && (
              <button onClick={() => void share()}>
                <Share size={15} /> Share
              </button>
            )}
            <button onClick={() => void copy()}>
              <Copy size={15} /> Copy
            </button>
            {card && (
              <a href={card.url} download={card.file.name}>
                <Download size={15} /> Save PNG
              </a>
            )}
          </div>
          {manual && (
            <textarea
              readOnly
              onFocus={(e) => e.target.select()}
              aria-label="Copy this result"
              value={text + '\n' + url}
            />
          )}
        </div>
      )}
    </>
  )
}
