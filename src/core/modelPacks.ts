import type { Train } from './catalog.ts'
import { stock } from './fleet.ts'

// These are immutable CPU-side meshes. GL buffers and materials are owned
// by each scene, so a lost context can't affect the next ride.
const names = {
  railway: [
    'shelter',
    'bench',
    'lamp',
    'planter',
    'chai',
    'footway',
    'tank',
    'auto',
    'neem',
    'cedar',
    'palm',
    'bush',
    'backpack',
    'luggage',
    'reader',
    'kurta',
    'trawler',
    'lighthouse',
  ],
  electric: ['wap5', 'wap7', 'lhb'],
  vande: ['vande', 'vandeCoach', 'panto'],
  suburban: ['memu', 'local', 'localCoach', 'panto'],
} as const
export type Piece = [points: number[], faces: number[]]
type Pack = keyof typeof names
type Family = Exclude<Pack, 'railway'>
type Meshes<K extends Pack> = Record<(typeof names)[K][number], Piece>
export type Library = Meshes<'railway'>
export type Vehicles = Partial<Meshes<Family>>

export function family(train: Train): Family {
  const style = stock(train).style
  if (style === 'fast' || train.cat === 'VNDM') return 'vande'
  return style === 'commuter' ? 'suburban' : 'electric'
}

export function drivingCar(train: Train) {
  const series = family(train)
  if (series === 'vande') return 'vande'
  if (series === 'electric') return train.cat === 'AMTB' ? 'wap5' : 'wap7'
  return train.motionClass === 'MEMU' || train.motionClass === 'DMU' ? 'memu' : 'local'
}

type PackRequest<T> = { data?: T; ready: Promise<T | undefined> }
const packs = new Map<Pack, PackRequest<unknown>>()
// Start both downloads while the viewer opens. A slow pack never holds
// up the train, and an unavailable one leaves the built-in models intact.
export function requestPack<K extends Pack>(key: K): PackRequest<Meshes<K>> {
  const cached = packs.get(key) as PackRequest<Meshes<K>> | undefined
  if (cached) return cached
  async function download(retry = false): Promise<Meshes<K> | undefined> {
    try {
      const response = await fetch(
        '/models/' + key + '.bin?v=' + (key === 'railway' ? 2 : 1) + (retry ? '&retry=1' : ''),
        {
          signal: AbortSignal.timeout(retry ? 14500 : 8500),
          cache: retry ? 'reload' : 'default',
        },
      )
      if (!response.ok || !response.body) throw Error('No model pack')
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
      const data = await new Response(stream).json()
      for (const name of names[key]) {
        const part = data[name]
        if (
          !part ||
          !Array.isArray(part[0]) ||
          !Array.isArray(part[1]) ||
          !part[0].length ||
          !part[1].length ||
          part[0].length % 3 ||
          part[1].length % 4
        )
          throw Error('Incomplete model pack')
      }
      return data as Meshes<K>
    } catch {
      if (!retry) return download(true)
      return undefined
    }
  }
  const entry: PackRequest<Meshes<K>> = {
    ready: download().then((data) => {
      if (data) entry.data = data
      else packs.delete(key)
      return data
    }),
  }
  packs.set(key, entry)
  return entry
}
