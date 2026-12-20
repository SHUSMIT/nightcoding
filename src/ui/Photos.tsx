import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Expand,
  Images,
  ImageOff,
} from 'lucide-react'
import {
  type Frame,
  type Album,
  type ImageId,
  imagePath,
  photos,
  licensePath,
} from '../core/photos'
import { useApp } from './controller'

const framing: Partial<Record<ImageId, string>> = {
  'vb-sbc': '81% 50%',
  'vb-mysuru': '24% 50%',
  'dusk-memu': '43% 54%',
  memu: '74% 54%',
  'mumbai-raj': '78% 50%',
  shatabdi: '30% 54%',
  jan: '52% 55%',
  sampark: '60% 52%',
  'vb-mumbai': '25% 58%',
  'vb-shirdi': '70% 52%',
  western: '24% 50%',
  demu: '39% 57%',
  'vb-srinagar': '46% 50%',
  sleeper: '30% 52%',
  amrit: '22% 50%',
  wap7: '68% 53%',
  'chennai-local': '23% 55%',
  'delhi-raj': '20% 50%',
  garib: '32% 48%',
  CSMT: '50% 41%',
  LKO: '50% 55%',
  HWH: '50% 41%',
  SBC: '55% 50%',
  YPR: '42% 55%',
}
export function Photograph({
  id,
  small = false,
  alt,
  priority = false,
  fallback,
}: {
  id: ImageId
  small?: boolean
  alt?: string
  priority?: boolean
  fallback?: ReactNode
}) {
  const [failure, setFailure] = useState('')
  const src = imagePath(id, small)
  if (failure === src)
    return (
      <>
        {fallback || (
          <span className="photo-fallback">
            <ImageOff size={17} />
          </span>
        )}
      </>
    )
  return (
    <img
      className="photo-pixel"
      draggable={false}
      src={src}
      alt={alt ?? photos[id].caption}
      title={
        photos[id].caption +
        ' · ' +
        photos[id].author +
        ' / Wikimedia Commons · ' +
        photos[id].license
      }
      style={{ objectPosition: framing[id] }}
      decoding="async"
      fetchPriority={priority ? 'high' : 'low'}
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailure(src)}
    />
  )
}

const photoCount = Object.keys(photos).length
export function PhotoArchive() {
  return (
    <a className="photo-archive" href="/photos/credits.html" target="_blank" rel="noreferrer">
      <span className="photo-stack" aria-hidden="true">
        {(['CSMT', 'pamban-old', 'vb-sunset'] as const).map((id) => (
          <Photograph key={id} id={id} small alt="" />
        ))}
      </span>
      <span>
        Browse the photo archive<small>{photoCount} photographs</small>
      </span>
      <ArrowUpRight size={16} />
    </a>
  )
}

export function Cover({
  frames,
  small = false,
  children,
  className = '',
}: {
  frames: Frame[]
  small?: boolean
  children?: ReactNode
  className?: string
}) {
  const a = useApp()
  if (!frames.length) return null
  const { id, subject } = frames[0],
    caption = photos[id].caption
  return (
    <button
      className={'photo-cover ' + className + (small ? ' photo-chip' : '')}
      onClick={() => a.openPhotos(frames)}
      title={caption + ' · ' + subject}
      aria-label={'View photos · ' + subject + ' · ' + caption}
    >
      <Photograph id={id} small={small} alt="" />
      {children}
      <span className="photo-count">
        {small ? (
          <Camera size={13} />
        ) : frames.length > 1 ? (
          <>
            <Images size={14} />
            {frames.length}
          </>
        ) : (
          <Expand size={15} />
        )}
      </span>
    </button>
  )
}

export function AlbumStrip({ frames }: { frames: Frame[] }) {
  const a = useApp()
  const [pick, setPick] = useState(0)
  if (!frames.length) return null
  const index = Math.min(pick, frames.length - 1)
  const f = frames[index]
  return (
    <figure className="photo-strip">
      <div className="photo-stage">
        <button
          onClick={() => a.openPhotos(frames, index)}
          aria-label={'Enlarge photo · ' + photos[f.id].caption}
        >
          <Photograph id={f.id} />
          <span className="photo-count">
            <Expand size={14} />
          </span>
        </button>
        {frames.length > 1 && (
          <div className="photo-pager">
            <button
              aria-label="Previous photo"
              onClick={() => setPick((index + frames.length - 1) % frames.length)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {index + 1} / {frames.length}
            </span>
            <button aria-label="Next photo" onClick={() => setPick((index + 1) % frames.length)}>
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      <figcaption>
        <b>{f.subject}</b> · {photos[f.id].caption}
      </figcaption>
    </figure>
  )
}

export function PhotoViewer({ album }: { album: Album }) {
  const [i, select] = useState(album.index)
  const { frames } = album,
    n = frames.length
  const finger = useRef<[number, number] | null>(null)
  const { subject, id } = frames[i]
  const p = photos[id]
  function step(delta: number) {
    select((v) => (v + n + delta) % n)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        step(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [n])
  return (
    <div className="photograph-inner">
      <div
        className="photo-canvas"
        onTouchStart={(e) => {
          const p = e.touches[0]
          finger.current = e.touches.length === 1 ? [p.clientX, p.clientY] : null
        }}
        onTouchEnd={(e) => {
          if (!finger.current) return
          const p = e.changedTouches[0],
            dx = p.clientX - finger.current[0],
            dy = p.clientY - finger.current[1]
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
          finger.current = null
        }}
      >
        <Photograph id={id} key={id} priority />
      </div>
      <div className="photo-foot">
        <div className="photo-tools">
          <b>{subject}</b>
          {n > 1 && (
            <nav aria-label="Browse photographs">
              <button className="icon" aria-label="Previous photo" onClick={() => step(-1)}>
                <ChevronLeft size={19} />
              </button>
              <span>
                {i + 1} / {n}
              </span>
              <button className="icon" aria-label="Next photo" onClick={() => step(1)}>
                <ChevronRight size={19} />
              </button>
            </nav>
          )}
        </div>
        <strong aria-live="polite">{p.caption}</strong>
        <div className="photo-credits">
          <a href={p.url} target="_blank" rel="noreferrer">
            {p.license === 'CC0' ? '' : '© '}
            {p.author} / Wikimedia Commons <ArrowUpRight size={12} />
          </a>
          <a href={licensePath(p.license)} target="_blank" rel="noreferrer">
            {p.license} <ArrowUpRight size={12} />
          </a>
          <a href={'/photos/credits.html#' + id} target="_blank" rel="noreferrer">
            View in archive <ArrowUpRight size={12} />
          </a>
        </div>
      </div>
    </div>
  )
}
