import { normalize, stationList, stations, point, name, readBundle, type Point } from './catalog.ts'
import { km, route } from './geometry.ts'
import { type Run } from './motion.ts'

export type Regions = Record<string, number[][][]>
type Area = {
  label: string
  center?: Point
  radius?: number
  state?: string
  me?: boolean
  ambiguous?: string[]
}
export type Question = {
  mode: 'fastest' | 'longest' | 'nearby' | 'count' | 'show'
  categories: string[]
  family: string
  location: string
  area?: Area
  limit?: number
}
const familyRules: [RegExp, string, string][] = [
  [/\bvande bharat sleeper(?:s| express)?\b/, 'Vande Bharat Sleeper', 'VNDS'],
  [/\bvande bharat(?:s| express)?\b/, 'Vande Bharat', 'VNDB VNDS'],
  [/\bnamo bharat(?: rapid rail)?\b/, 'Namo Bharat', 'VNDM'],
  [/\brajdhani(?:s| express)?\b/, 'Rajdhani', 'RAJ'],
  [/\bjan shatabdi(?:s| express)?\b/, 'Jan Shatabdi', 'JSH'],
  [/\bshatabdi(?:s| express)?\b/, 'Shatabdi', 'SHT JSH'],
  [/\b(?:suburban|locals?)\b/, 'Suburban', 'SUB EMU'],
  [/\bmemus?\b/, 'MEMU', 'MEMU'],
  [/\bdemus?\b/, 'DEMU', 'DMU'],
  [/\bemus?\b/, 'EMU', 'EMU SUB'],
  [/\btejas(?: express)?\b/, 'Tejas', 'TEJ'],
  [/\bduronto(?: express)?\b/, 'Duronto', 'DRNT'],
  [/\bamrit bharat(?: express)?\b/, 'Amrit Bharat', 'AMTB'],
  [/\bgarib rath(?: express)?\b/, 'Garib Rath', 'GBR'],
  [/\bspecials?\b/, 'Special', 'TRST TOD'],
  [/\bparcel\b/, 'Parcel', 'PEXP'],
  [/\bsuperfast(?: express)?\b/, 'Superfast', 'SUF'],
  [/\bexpress\b/, 'Express', 'MEX SUF'],
  [/\bpassenger\b/, 'Passenger', 'PAS MEMU DMU'],
]
const cities: Record<string, [string, string, number]> = {
  mumbai: ['Mumbai', 'CSMT', 35],
  bengaluru: ['Bengaluru', 'SBC', 25],
  chennai: ['Chennai', 'MAS', 25],
  kolkata: ['Kolkata', 'HWH', 25],
  hyderabad: ['Hyderabad', 'SC', 25],
  pune: ['Pune', 'PUNE', 18],
  'new delhi': ['New Delhi', 'NDLS', 20],
  mysuru: ['Mysuru', 'MYS', 15],
  agra: ['Agra', 'AGC', 15],
  lucknow: ['Lucknow', 'LKO', 18],
  jaipur: ['Jaipur', 'JP', 18],
  ahmedabad: ['Ahmedabad', 'ADI', 20],
  bhopal: ['Bhopal', 'BPL', 18],
  nagpur: ['Nagpur', 'NGP', 18],
  guwahati: ['Guwahati', 'GHY', 18],
  kochi: ['Kochi', 'ERS', 18],
  surat: ['Surat', 'ST', 15],
  patna: ['Patna', 'PNBE', 18],
  varanasi: ['Varanasi', 'BSB', 16],
  kanpur: ['Kanpur', 'CNB', 18],
  indore: ['Indore', 'INDB', 18],
  bhubaneswar: ['Bhubaneswar', 'BBS', 15],
  chandigarh: ['Chandigarh', 'CDG', 16],
  vijayawada: ['Vijayawada', 'BZA', 16],
  coimbatore: ['Coimbatore', 'CBE', 16],
}
const aliases: Record<string, string> = {
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  madras: 'chennai',
  calcutta: 'kolkata',
  mysore: 'mysuru',
  poona: 'pune',
  cochin: 'kochi',
  trivandrum: 'thiruvananthapuram central',
  orissa: 'odisha',
  uttaranchal: 'uttarakhand',
  'jammu kashmir': 'jammu and kashmir',
  'j k': 'jammu and kashmir',
  karnatak: 'karnataka',
  tamilnadu: 'tamil nadu',
  westbengal: 'west bengal',
  'new delhi railway': 'ndls',
  yeshwanthpur: 'yesvantpur',
  karmelaram: 'carmelaram',
  'kr puram': 'krishnarajapuram',
  margao: 'madgaon',
}
export const regionNames = [
  'Andaman and Nicobar',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
]
const states = new Map(regionNames.map((s) => [normalize(s), s]))
let source: Promise<Regions> | undefined
export function regions() {
  source ??= readBundle<Regions>('regions', '1').catch((e) => {
    source = undefined
    throw e
  })
  return source
}
function areaFor(text: string): Area | undefined {
  if (text === 'me' || text === 'my location' || text === 'here')
    return { label: 'Near me', radius: 10, me: true }
  if (
    !text ||
    [
      'india',
      'the country',
      'the whole country',
      'all india',
      'the map',
      'across india',
      'nationwide',
    ].includes(text)
  )
    return { label: 'Across India' }
  const station = /\b(?:station|junction|jn|terminus|terminal)$/.test(text)
  const value = text
    .replace(/(?: railway)? station$| state$/, '')
    .replace(/\s+(?:junction|jn|terminus|terminal)$/, '')
  const key = Object.hasOwn(aliases, value) ? aliases[value] : value
  if (!station) {
    const state = states.get(key)
    if (state) return { label: state, state }
    const city = Object.hasOwn(cities, key) ? cities[key] : undefined
    if (city && stations[city[1]])
      return { label: city[0], center: point(city[1]), radius: city[2] }
  }
  const code = key.toUpperCase()
  const exact = Object.hasOwn(stations, code)
    ? [code]
    : stationList.filter((s) => normalize(name(s.code)) === key).map((s) => s.code)
  if (exact.length > 1) return { label: text, ambiguous: exact }
  if (exact.length === 1) return { label: name(exact[0]), center: point(exact[0]), radius: 3 }
  return
}

// Let a direct question use the regular train-number lookup and remote
// schedule check. Do not strip a location, requested date or second number.
export function numberQuery(term: string) {
  const match = term.match(
    /^(?:(?:where(?:'s| is)|track|find|locate|show(?: me)?|running status of)\s+)?(?:train\s*(?:no\.?|number|#)?\s*)?(\d{5}[a-z]?)(?:\s+(?:right now|now|running status|status))?\s*\??$/i,
  )
  return match?.[1].toUpperCase() ?? term
}

export function parseRoutePair(input: string): [string, string] | undefined {
  let text = normalize(input.replace(/[?!.]+$/g, ''))
  text = text
    .replace(/^(?:(?:please\s+)?(?:tell|show|find|suggest|recommend|give)\s+(?:me\s+)?)/, '')
    .replace(/^(?:what|which)\s+/, '')
    .replace(/^(?:is|are)\s+(?:there\s+)?/, '')
    .replace(/^(?:how\s+(?:do|can)\s+i\s+(?:get|travel|go)\s+)/, '')
    .replace(/^(?:i\s+(?:want|need)\s+to\s+(?:get|travel|go)\s+)/, '')
    .replace(/^(?:the\s+)?(?:fastest|quickest|direct|available|best)\s+/, '')
    .replace(/^(?:trains?|services?|route)\s+/, '')
    .replace(/^from\s+/, '')
  const match = text.match(/^(.+?)\s+(?:to|->|→)\s+(.+?)(?:\s+(?:trains?|services?|route))?$/i)
  if (!match) return
  const origin = normalize(match[1])
  const destination = normalize(match[2])
  if (!origin || !destination || origin === destination) return
  return [origin, destination]
}

// Deliberately finite vocabulary. Unrecognised geography, qualifiers or future
// times must never silently become a nationwide, current-time search.
export function parseQuestion(input: string): Question | undefined {
  let text = normalize(input.replace(/[?!"’]/g, ' ').replaceAll('&', ' and '))
  if (!text || text.length > 160) return
  text = text.replace(/\b(closest|nearest)( trains?)? to (me|my location)\b/, '$1$2 near $3')
  if (
    !/\b(fastest|longest|quickest|nearest|closest|how many|show|which|passing|running|currently|now|near|around|in|at|through|across|inside|within|by)\b/.test(
      text,
    )
  )
    return
  if (
    /\b(tomorrow|yesterday|tonight|from|between|next|before|after|delayed|late|seats|fare|price|pm|am|to|today|this morning|schedule|timetable|yday)\b/.test(
      text,
    )
  )
    return
  const fastest = /\b(fastest|quickest)\b/.test(text),
    longest = /\blongest\b/.test(text)
  const nearest = /\b(nearest|closest)\b/.test(text),
    count = /\bhow many\b/.test(text)
  if ([fastest, longest, nearest, count].filter(Boolean).length > 1) return
  const top = text.match(/\btop (\d{1,2})\b/)
  if (top && Number(top[1]) === 0) return
  const rule = familyRules.find(([r]) => r.test(text))
  if (!rule && !fastest && !longest && !nearest && !/\btrains?\b/.test(text)) return
  if (rule) text = text.replace(rule[0], ' ')
  text = text
    .replace(
      /\b(?:please|can you|show me|tell me|find me|give me|what s|whats|what is|what are|what|which|how many|top \d{1,2}|trains?|show|find|fastest|longest|quickest|nearest|closest|right now|at the moment|currently|now|are|is|there|running|passing|going|travelling|traveling|moving|operating|right away)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
  text = text
    .replace(
      /^(?:the |a )?(?:passing )?(?:through|in|near|around|by|at|across|over|within|inside|via) /,
      '',
    )
    .replace(/^(?:the|a)$/, '')
    .replace(/^the (?!country|map)/, '')
  if (/^(?:near|around|in|at|by|through|across|via|within|inside)$/.test(text)) return
  if (!text && nearest) text = 'me'
  const area = areaFor(text)
  if (
    !area &&
    !fastest &&
    !longest &&
    !count &&
    !nearest &&
    !rule &&
    !/\b(trains? (?:in|passing|near|at|through))\b/i.test(input)
  )
    return
  return {
    mode: count ? 'count' : fastest ? 'fastest' : longest ? 'longest' : nearest ? 'nearby' : 'show',
    family: rule?.[1] || '',
    categories: rule?.[2].split(' ') || [],
    location: text,
    area,
    limit: top ? Number(top[1]) : undefined,
  }
}

// Build a narrow band of possible ring crossings per latitude. The index only
// serves point-in-polygon queries and is never used to draw country borders.
type RegionIndex = { contains: (p: Point) => boolean; bounds: [number, number, number, number] }
const prepared = new WeakMap<number[][][], RegionIndex>()
export function regionIndex(paths: number[][][]): RegionIndex {
  const cached = prepared.get(paths)
  if (cached) return cached
  const rows = new Map<number, number[]>()
  const bounds: [number, number, number, number] = [180, 90, -180, -90]
  for (const rings of paths)
    for (const ring of rings) {
      let x = 0,
        y = 0
      for (let i = 0; i < ring.length; i += 2) {
        const a = x / 1e4,
          b = y / 1e4
        x += ring[i]
        y += ring[i + 1]
        const c = x / 1e4,
          d = y / 1e4
        bounds[0] = Math.min(bounds[0], c)
        bounds[1] = Math.min(bounds[1], d)
        bounds[2] = Math.max(bounds[2], c)
        bounds[3] = Math.max(bounds[3], d)
        if (!i || b === d) continue
        for (let k = Math.floor(Math.min(b, d) * 10); k <= Math.floor(Math.max(b, d) * 10); k++) {
          const row = rows.get(k) ?? []
          row.push(a, b, c, d)
          rows.set(k, row)
        }
      }
    }
  function contains([x, y]: Point) {
    if (x < bounds[0] || x > bounds[2] || y < bounds[1] || y > bounds[3]) return false
    const row = rows.get(Math.floor(y * 10))
    if (!row) return false
    let inside = false
    for (let i = 0; i < row.length; i += 4) {
      const ax = row[i],
        ay = row[i + 1],
        bx = row[i + 2],
        by = row[i + 3]
      if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside
    }
    return inside
  }
  const result = { contains, bounds }
  prepared.set(paths, result)
  return result
}
export function answer(q: Question, all: Run[], regions?: Regions, location?: Point) {
  const area = q.area,
    center = area?.me ? location : area?.center
  const polygon = area?.state && regions?.[area.state]
  if (!area || area.ambiguous || (area.state && !polygon) || (area.me && !center)) return []
  const test = polygon ? regionIndex(polygon).contains : undefined
  const found = all.filter((r) => {
    if (
      q.categories.length &&
      !q.categories.includes(r.train.cat) &&
      !q.categories.includes(r.train.motionClass)
    )
      return false
    if ((test || center) && !r.match && !r.halt) return false
    if (q.mode === 'fastest' && (r.halt || !r.match || !r.speedKnown || r.speed <= 0)) return false
    if (test && !test(r.position)) return false
    if (center && km(center, r.position) > (area.radius || 10)) return false
    return true
  })
  return found
    .map((r) => ({
      r,
      value:
        q.mode === 'longest'
          ? route(r.train).total
          : q.mode === 'fastest'
            ? r.speed
            : center
              ? -km(center, r.position)
              : 0,
    }))
    .sort(
      (a, b) =>
        b.value - a.value ||
        Number(a.r.halt) - Number(b.r.halt) ||
        a.r.train.num.localeCompare(b.r.train.num),
    )
    .map((v) => v.r)
}
