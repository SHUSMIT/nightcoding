import { installNetwork, readBundle, type Network } from './catalog'
import { installRails, type Rails } from './geometry'
import { expand, type LoadPhase, type Packed } from './transfer'
import { linkKey, mergeLink, mergeRails, type LinkData } from './link'
import { adventures } from './rides'

type Snapshot = { asof: string; version: string; timetable: number[]; tracks: number[] }
type Report = (phase: LoadPhase, priority?: readonly string[]) => void
let requestRoute: ((num: string) => Promise<boolean> | undefined) | undefined
export function prioritizeRoute(num: string) {
  return requestRoute?.(num)
}

// Restart just the stalled part. A slow link still making progress can finish.
async function part(url: string, size: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const abort = new AbortController()
    let timeout = 0
    const reset = () => {
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => abort.abort(), [9000, 16000, 30000][attempt])
    }
    reset()
    try {
      const response = await fetch(url, {
        cache: attempt ? 'reload' : 'default',
        signal: abort.signal,
      })
      if (!response.ok || !response.body) throw Error('No data')
      const buffer = new Uint8Array(size)
      const reader = response.body.getReader()
      let length = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer.set(value, length)
        length += value.byteLength
        reset()
      }
      if (length !== size) throw Error('Missing data')
      return buffer.buffer
    } catch (e) {
      abort.abort()
      if (attempt === 2) throw e
    } finally {
      window.clearTimeout(timeout)
    }
  }
  throw Error('Could not load the railway map')
}
async function readParts<T>(
  sizes: number[],
  category: 't' | 'r',
  version: string,
  onProgress: (loaded: number) => void,
) {
  const data: ArrayBuffer[] = []
  let index = 0
  async function next() {
    while (index < sizes.length) {
      const i = index++
      data[i] = await part('/data/map/' + category + i + '.bin?v=' + version, sizes[i])
      onProgress(sizes[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, sizes.length) }, next))
  const stream = new Blob(data).stream().pipeThrough(new DecompressionStream('gzip'))
  return (await new Response(stream).json()) as T
}

export async function boot(progress: Report, percent: (n: number) => void) {
  async function snapshot(retry = false): Promise<Snapshot> {
    const response = await fetch('/data/snapshot.json', {
      cache: retry ? 'reload' : 'default',
      signal: AbortSignal.timeout(retry ? 15000 : 8000),
    })
    if (!response.ok) throw Error('No map manifest')
    return response.json()
  }
  const meta = await snapshot().catch(() => snapshot(true))
  const version = meta.version || meta.asof
  if (!meta.timetable || !meta.tracks) {
    const data = await readBundle<Network>('services', version)
    installNetwork(data)
    progress('timetable')
    const rails = await readBundle<Rails>('alignments', version).catch(() => undefined)
    installRails(rails)
    progress(rails ? 'ready' : 'no-rails')
    return
  }
  let done = 0
  const total = [...meta.timetable, ...meta.tracks].reduce((v, n) => v + n, 0)
  const count = (bytes: number) => {
    done += bytes
    percent(Math.min(99, Math.floor((100 * done) / total)))
  }
  const params = new URLSearchParams(location.search)
  const requested =
    adventures.find((a) => a.slug === params.get('ride'))?.num ?? params.get('train') ?? ''
  let phase: LoadPhase = 'preview'
  let preview: Network | undefined, priority: Network | undefined
  let partial: Rails | undefined
  const ready = new Set<string>()
  const pending = new Map<string, Promise<boolean>>()
  function publish() {
    if (phase === 'preview' || phase === 'offline') {
      const first = preview && priority ? mergeLink(preview, priority) : (preview ?? priority)
      if (!first) return
      installNetwork(first)
    }
    progress(phase, ready.size ? [...ready] : undefined)
  }
  // Selecting a train during the national download gets the same fast
  // path as a direct link. A late extract must never replace the full map.
  function request(num: string) {
    const key = linkKey(num)
    if (!key) return
    if (ready.has(key) || phase === 'ready') return Promise.resolve(true)
    if (pending.has(key)) return pending.get(key)
    const complete = () => phase === 'ready'
    async function fetchRoute() {
      for (let attempt = 0; attempt < 2 && !complete(); attempt++) {
        try {
          const data = await readBundle<LinkData>('links/' + key, version, attempt)
          if (
            complete() ||
            data.version !== version ||
            data.network.asof !== meta.asof ||
            !data.network.trains.some((t) => t[0] === num)
          )
            return
          if (phase === 'preview' || phase === 'offline')
            priority = priority ? mergeLink(priority, data.network) : data.network
          partial = mergeRails(partial, data.rails)
          installRails(partial)
          ready.add(key!)
          publish()
          return
        } catch {
          // The national download continues even if this small extract fails.
        }
      }
    }
    const entry = fetchRoute()
      .then(() => complete() || ready.has(key))
      .finally(() => pending.delete(key))
    pending.set(key, entry)
    return entry
  }
  requestRoute = request
  const entry = request(requested)
  const first = readBundle<Network>('map/start', version)
    .then((data) => {
      if (phase !== 'preview' || data.asof !== meta.asof) return
      preview = data
      publish()
    })
    .catch(() => {})
  try {
    // Do not let a missing cover map delay the full timetable.
    await Promise.race([
      first,
      ...(entry ? [entry] : []),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1400)),
    ])
    const packed = await readParts<Packed>(meta.timetable, 't', version, count)
    const data = expand(packed)
    if (data.asof !== meta.asof) throw Error('Different snapshots')
    phase = 'timetable'
    installNetwork(data)
    publish()
  } catch (e) {
    await Promise.all([first, entry])
    if (!preview && !priority) throw e
    phase = 'offline'
    publish()
    return
  }
  try {
    const rails = await readParts<Rails>(meta.tracks, 'r', version, count)
    installRails(rails)
    phase = 'ready'
    requestRoute = undefined
    ready.clear()
    priority = undefined
    partial = undefined
  } catch {
    phase = 'no-rails'
  }
  publish()
}
