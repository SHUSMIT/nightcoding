import records from './photographs.json' with { type: 'json' }
import { stations, type Train } from './catalog.ts'
export type ImageId = keyof typeof records
export type Photo = {
  caption: string
  author: string
  license: string
  url: string
  credit?: string
  extension?: string
  thumbnail?: string
}
export type Frame = { id: ImageId; subject: string }
export type Album = { frames: Frame[]; index: number }
export const photos: Record<ImageId, Photo> = records
export function imagePath(id: ImageId, small = false) {
  const entry = photos[id]
  const thumbnail = small && entry.thumbnail !== ''
  return (
    '/photos/' +
    (thumbnail ? 'thumb/' : '') +
    id +
    '.' +
    (thumbnail ? entry.thumbnail || 'jpg' : entry.extension || 'jpg')
  )
}
export function licensePath(license: string) {
  if (license === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/'
  const [, kind, version] = license.split(' ')
  return 'https://creativecommons.org/licenses/' + kind.toLowerCase() + '/' + version + '/'
}
export function stationImage(code: string): ImageId | undefined {
  return /^[A-Z0-9]+$/.test(code) && Object.hasOwn(photos, code) ? (code as ImageId) : undefined
}
const service: Record<string, ImageId[]> = {}
function pair(numbers: string, ...ids: ImageId[]) {
  for (const number of numbers.split(' ')) service[number] = ids
}
// Archive photographs, matched to the numbered service or its return working.
// A photograph cannot establish today's locomotive, livery or consist.
pair('20607 20608', 'vb-sbc', 'vb-mysuru', 'vb-mysuru-cab')
pair('20671 20672', 'vb-mdu')
pair('22223 22224', 'vb-shirdi')
pair('20887 20888', 'vb-ranchi')
pair('12007 12008', 'shatabdi-mys')
pair('12027 12028', 'shatabdi')
pair('12005 12006', 'shatabdi-kalka')
pair('12051 12052', 'jan')
pair('22119 22120', 'tejas', 'tejas-e', 'tejas-loco')
pair('12049 12050', 'gatimaan', 'gatimaan-sign')
pair('12301 12302 12305 12306', 'delhi-raj', 'howrah-raj')
pair('12951 12952', 'mumbai-raj', 'mumbai-raj7', 'mumbai-raj-past', 'raj')
pair('22691 22692', 'bengaluru-raj')
pair('12627 12628', 'karnataka', 'karnataka-diesel', 'karnataka-sign')
pair('12649 12650', 'sampark')
pair('12629 12630', 'sampark-diesel')
pair('12841 12842', 'coromandel', 'coromandel-bls')
pair('12903 12904', 'golden', 'lhb')
pair('12273 12274', 'duronto')
pair('12113 12114', 'garib-old')
pair('22503 22504', 'vivek', 'vivek-sign')
pair('20111 20112', 'kanya')
pair('10103 10104', 'mandovi', 'mandovi-view', 'mandovi-stop')
pair('26651 26652', 'vb-ers', 'vb-palakkad')
pair('26751 26752', 'vb-bgm')
pair('22435 22436', 'vb-cnb', 'vb-bsb')
pair('16525 16526', 'cape')
pair('16849 16850', 'rmm-exp')
pair('12503 12504', 'humsafar-smvb')
pair('12621 12622', 'tamil', 'tamil-sign')
// Return both directions. An archive image establishes the route pairing
// without claiming which departure or trainset appears in the photograph.
export function archiveNumbers(id: ImageId) {
  return Object.keys(service).filter((n) => service[n].includes(id))
}
const family: Record<string, ImageId[]> = {
  VNDB: ['vb-mumbai', 'vb-sunset', 'vb-bengaluru', 'vb-srinagar'],
  VNDS: ['sleeper', 'sleeper-pair'],
  VNDM: ['namo'],
  SHT: ['shatabdi', 'shatabdi-asr', 'shatabdi-kalka'],
  JSH: ['jan'],
  TEJ: ['tejas'],
  RAJ: ['mumbai-raj', 'delhi-raj', 'bengaluru-raj', 'raj'],
  DRNT: ['duronto'],
  GBR: ['garib', 'garib-old'],
  AMTB: ['amrit'],
  MEMU: ['dusk-memu', 'memu'],
  DMU: ['demu', 'demu-cab'],
}
const region: Record<string, ImageId[]> = {
  Maharashtra: ['western', 'mumbai-local'],
  'West Bengal': ['howrah-local', 'agarpara'],
  'Tamil Nadu': ['chennai-local', 'chennai-mrts'],
}
function examples(t: Train): ImageId[] {
  if (/HUMSAF/i.test(t.raw)) return ['humsafar', 'humsafar-tundla']
  if (t.cat === 'VNDB') {
    if (t.stops.some(([c]) => c === 'J')) return ['vb-jn', ...family.VNDB]
    if (t.stops.some(([c]) => c === 'SINA')) return ['vb-srinagar', ...family.VNDB]
    if (t.stops.some(([c]) => c === 'BNRS')) return ['vb-banaras', ...family.VNDB]
    if (t.stops.some(([c]) => c === 'SBC')) return ['vb-bengaluru', ...family.VNDB]
  }
  if (t.group === 5 || t.motionClass === 'EMU') {
    const state = stations[t.stops[0][0]]?.[5] || ''
    if (t.regional?.[0] === 'sr' || state === 'Tamil Nadu')
      return t.raw.includes('MRTS') ? ['chennai-mrts', 'chennai-local'] : region['Tamil Nadu']
    if (t.regional?.[1] || (state === 'Maharashtra' && t.name.includes(' AC'))) return ['ac-local']
    return region[state] || ['western', 'chennai-local', 'howrah-local']
  }
  return family[t.motionClass] || []
}
export const enginePhotos: ImageId[] = ['wap7', 'wap7-39231', 'wap7-eluru', 'wap5', 'wap4', 'wdp']
const coaches: Record<string, ImageId[]> = {
  H: ['ac1', 'ac1-double'],
  HA: ['ac1'],
  M: ['ac3e'],
  S: ['sleeper-coach'],
}
export function coachAlbum(code: string) {
  const key = code.replace(/\d+$/, '')
  return frames('Coach example', Object.hasOwn(coaches, key) ? coaches[key] : [])
}
export const landmarkPhotos: ImageId[] = [
  'gateway',
  'qutub',
  'taj',
  'sanchi',
  'palace',
  'howrah',
  'tawang',
]
export const tracksidePhotos: Record<string, ImageId | undefined> = {
  'ghanta-ghar': 'view-ghanta-ghar',
  gurdwara: 'view-gurdwara',
  gate: 'view-gate',
  fort: 'view-fort',
  humayun: 'view-humayun',
  lotus: 'view-lotus',
  akshardham: 'view-akshardham',
  agra: 'view-agra',
  itimad: 'view-itimad',
  'howrah-bridge': 'view-howrah-bridge',
  eden: 'view-eden',
  minar: 'view-minar',
  wankhede: 'view-wankhede',
  patna: 'view-patna',
  palace: 'view-palace',
  gumbaz: 'view-gumbaz',
  meenakshi: 'view-meenakshi',
  alleppey: 'view-alleppey',
  nagapattinam: 'view-nagapattinam',
  'madras-light': 'view-madras-light',
  taj: 'taj',
  sanchi: 'sanchi',
}
export function placeAlbum(id: string): Frame[] {
  const photo = tracksidePhotos[id]
  return photo
    ? frames('Landmark archive', id === 'howrah-bridge' ? [photo, 'howrah'] : [photo])
    : []
}
export const crossingPhotos: Record<string, ImageId[]> = {
  chenab: ['chenab', 'chenab-work', 'vb-srinagar'],
  pamban: ['pamban', 'pamban-old', 'pamban-dusk'],
  mandovi: ['KRMI', 'zuari', 'tejas', 'mandovi-view'],
  vasai: ['vasai', 'western'],
  kaveri: ['kaveri', 'vb-mysuru'],
}
export function frames(subject: string, ids: ImageId[]): Frame[] {
  return ids.map((id) => ({ id, subject }))
}
export function trainAlbum(t: Train): Frame[] {
  const archive = t.external ? [] : service[t.num] || []
  const list = frames('Service archive', archive)
  for (const id of examples(t)) {
    if (!list.some((f) => f.id === id)) list.push({ id, subject: 'Train type' })
  }
  if (t.cat === 'AMTB') list.push({ id: 'wap5', subject: 'Locomotive class' })
  if (!list.length && /GATIMAAN/i.test(t.raw)) return frames('Train type', ['gatimaan'])
  return list
}
export function stationAlbum(code: string): Frame[] {
  const id = stationImage(code)
  return id ? [{ id, subject: 'Station archive' }] : []
}
