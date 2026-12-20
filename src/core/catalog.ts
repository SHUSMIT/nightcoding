import units from './units.json' with { type: 'json' }
export type Point = [number, number]
export type StationRole = '' | 'J' | 'T' | 'H'
export type Station = [
  number,
  number,
  string,
  string?,
  string?,
  string?,
  string?,
  StationRole?,
  string?,
]
export type Stop = [code: string, arrive: number, depart: number]
export type Regional = [
  line: string,
  ac: number,
  cars: number,
  fast: number,
  westernTimetable: number,
]
export type Service = [string, string, string, number, Stop[], number[], Regional?]
export type Network = {
  stations: Record<string, Station>
  trains: Service[]
  asof: string
  since: string
}
export type Train = {
  num: string
  name: string
  raw: string
  cat: string
  motionClass: string
  group: number
  days: number
  stops: Stop[]
  from: string
  to: string
  query: string
  regional?: Regional
  times: Float64Array
  external?: boolean
}

export const groups = [
  { name: 'Vande Bharat', color: '#0873f3', codes: 'VNDB VNDS VNDM' },
  { name: 'Rajdhani', color: '#e43051', codes: 'RAJ' },
  { name: 'Shatabdi', color: '#8751e3', codes: 'SHT JSH' },
  { name: 'Express', color: '#ed8018', codes: 'SUF MEX TEJ DRNT GBR AMTB' },
  { name: 'Passenger', color: '#008c80', codes: 'DMU MEMU PAS' },
  { name: 'Suburban', color: '#0a9bba', codes: 'SUB EMU' },
  { name: 'Special', color: '#d34193', codes: 'TOD TRST' },
  { name: 'Parcel', color: '#82654e', codes: 'PEXP' },
]
export const classes: Record<string, string> = {
  VNDB: 'Vande Bharat',
  VNDS: 'Vande Bharat Sleeper',
  VNDM: 'Namo Bharat Rapid Rail',
  RAJ: 'Rajdhani',
  SHT: 'Shatabdi',
  JSH: 'Jan Shatabdi',
  SUF: 'Superfast',
  MEX: 'Mail & Express',
  TEJ: 'Tejas',
  DRNT: 'Duronto',
  GBR: 'Garib Rath',
  AMTB: 'Amrit Bharat',
  SUB: 'Suburban',
  EMU: 'EMU',
  DMU: 'DEMU',
  MEMU: 'MEMU',
  PAS: 'Passenger',
  TOD: 'Special',
  TRST: 'Tourist',
  PEXP: 'Parcel Express',
}
export const lineName: Record<string, string> = {
  wr: 'Western',
  cr: 'Central',
  hb: 'Harbour',
  th: 'Trans-Harbour',
  uran: 'Uran',
  sr: 'Chennai',
}
export const cityAliases: Record<string, string> = {
  SBC: 'Bangalore Bengaluru City Bangalore City KSR Krantivira Sangolli Rayanna',
  SMVB: 'Bangalore Bengaluru SMVT Sir M Visvesvaraya Baiyappanahalli',
  BNC: 'Bangalore Bengaluru Cantonment',
  BNCE: 'Bangalore Bengaluru East',
  YPR: 'Bengaluru Bangalore Yeshwanthpur Yeswanthpur',
  CRLM: 'Bangalore Bengaluru Karmelaram Carmelaram Sarjapur',
  BLRR: 'Belandur Bellandur Bangalore Bengaluru',
  KJM: 'Bangalore Bengaluru KR Puram Krishnarajapuram',
  YNK: 'Bangalore Bengaluru Yelahanka',
  NDLS: 'Delhi NCR',
  NZM: 'Delhi Nizamuddin',
  DLI: 'New Delhi Purani Dilli',
  ANVT: 'Delhi Anand Vihar',
  DEE: 'Delhi Sarai Rohilla',
  TKJ: 'New Delhi',
  SSB: 'Delhi Shakur Basti',
  GZB: 'Delhi NCR',
  CSMT: 'Mumbai Bombay Victoria Terminus VT CST Chhatrapati Shivaji Maharaj Terminus',
  MMCT: 'Bombay Mumbai Central BCT',
  BCL: 'Mumbai Central Bombay',
  CCG: 'Bombay Mumbai Church Gate',
  LTT: 'Bombay Mumbai Kurla',
  BDTS: 'Bombay Mumbai Bandra',
  DR: 'Mumbai Dadar Central',
  DDR: 'Mumbai Dadar Western',
  ADH: 'Mumbai Andheri',
  BVI: 'Mumbai Borivali',
  TNA: 'Mumbai Thane',
  HWH: 'Calcutta Kolkata Howrah',
  SDAH: 'Calcutta Kolkata Sealdah',
  KOAA: 'Calcutta Kolkata Chitpur',
  SHM: 'Calcutta Kolkata Shalimar',
  MAS: 'Madras Chennai Puratchi Thalaivar Dr MGR Central',
  MASS: 'Chennai Central suburban Moore Market Complex',
  MS: 'Madras Chennai Egmore',
  MSB: 'Chennai Beach Madras',
  TBM: 'Chennai Tambaram',
  VGLJ: 'JHS Jhansi',
  BSB: 'Kashi Banaras Varanasi',
  BNRS: 'Varanasi Manduadih',
  PRYJ: 'Allahabad ALD',
  DDU: 'Mughal Sarai Mughalsarai MGS',
  RKMP: 'Bhopal Habibganj',
  GGM: 'Gurgaon Gurugram',
  MYS: 'Mysore',
  MAO: 'Goa Margao',
  VSG: 'Goa Vasco da Gama',
  ERS: 'Kochi Cochin Ernakulam',
  ERN: 'Kochi Cochin Ernakulam',
  TVC: 'Trivandrum Thiruvananthapuram',
  SC: 'Hyderabad Secunderabad',
  HYB: 'Hyderabad Deccan Nampally',
  KCG: 'Hyderabad Kacheguda',
  PUNE: 'Poona Pune',
  BRC: 'Baroda Vadodara',
  ADI: 'Ahmedabad Amdavad',
  PNBE: 'Patna',
  RJPB: 'Patna Rajendra Nagar',
  DNR: 'Patna Danapur',
  LJN: 'Lucknow',
  AYC: 'Ayodhya Faizabad',
  CPSN: 'Aurangabad',
  AGC: 'Agra Taj Mahal',
  SVDK: 'Katra Vaishno Devi',
  BDGM: 'Budgam badgam Kashmir',
  SINA: 'Srinagar Kashmir',
}
const knownNames: Record<string, string> = {
  '12049': 'Gatimaan Express',
  '12050': 'Gatimaan Express',
  '12841': 'Coromandel Express',
  '12842': 'Coromandel Express',
  '12627': 'Karnataka Express',
  '12628': 'Karnataka Express',
  '12657': 'Chennai–Bengaluru Mail',
  '12658': 'Bengaluru–Chennai Mail',
  '12649': 'Karnataka Sampark Kranti',
  '12650': 'Karnataka Sampark Kranti',
  '12617': 'Mangala Lakshadweep Express',
  '12618': 'Mangala Lakshadweep Express',
  '22503': 'Vivek Express',
  '22504': 'Vivek Express',
  '12431': 'Thiruvananthapuram Rajdhani',
  '12432': 'Thiruvananthapuram Rajdhani',
  '22691': 'Bengaluru Rajdhani',
  '22692': 'Bengaluru Rajdhani',
  '22221': 'Mumbai CSMT Rajdhani',
  '22222': 'Mumbai CSMT Rajdhani',
  '12301': 'Howrah Rajdhani',
  '12302': 'Howrah Rajdhani',
  '12951': 'Mumbai Tejas Rajdhani',
  '12952': 'Mumbai Tejas Rajdhani',
  '12007': 'Mysuru Shatabdi',
  '12008': 'Mysuru Shatabdi',
  '12423': 'Dibrugarh Rajdhani',
  '12424': 'Dibrugarh Rajdhani',
  '22119': 'Mumbai–Madgaon Tejas',
  '22120': 'Madgaon–Mumbai Tejas',
  '00909': 'Rapid Parcel Cargo',
  '00910': 'Rapid Parcel Cargo',
}
export const stations: Network['stations'] = {}
export let trains: Train[] = []
export const numbered = new Map<string, Train>()
export const stationTrains = new Map<string, Train[]>()
export type StationEntry = {
  code: string
  query: string
  rank: number
  dayCalls: number
  level: number
  weight: number
}
export let stationList: StationEntry[] = []
export let stationPriority: StationEntry[] = []
export const roleName = { '': 'Station', J: 'Junction', T: 'Terminal', H: 'Halt' }
export const stationRole = (code: string) => roleName[stations[code]?.[7] || '']
const daysPerWeek = Array.from({ length: 128 }, (_, n) => n.toString(2).split('1').length - 1)
function catalogEntry(code: string): StationEntry {
  // Size reflects service frequency and railway grade, never a passenger count.
  // Use the weekly operating mask so a weekly special isn't weighted like a daily local.
  const services = stationTrains.get(code) || [],
    grade = stations[code][8] || '',
    type = stations[code][7]
  let calls = 0,
    intercity = 0
  for (const t of services) {
    const n = daysPerWeek[t.days & 127]
    calls += n
    if (t.group !== 5) intercity += n
  }
  const dayCalls = Math.round(calls / 7)
  const level =
    grade === 'NSG1' || intercity >= 100 * 7 || dayCalls >= 360
      ? 4
      : grade === 'NSG2' || grade === 'SG1' || dayCalls >= 75 || (type === 'T' && dayCalls >= 20)
        ? 3
        : grade === 'NSG3' || dayCalls >= 25 || type === 'T' || type === 'J'
          ? 2
          : type === 'H'
            ? 0
            : 1
  const weight =
    level * 10000 +
    intercity +
    Math.min(calls, 980) * 0.14 +
    (grade === 'NSG1' ? 260 : 0) +
    (type === 'T' ? 245 : 0)
  return { code, rank: services.length, query: locationQuery(code), dayCalls, level, weight }
}
export let asof = '',
  since = ''
export const name = (code: string) => stations[code]?.[2] || code
export const point = (code: string): Point => [stations[code][0], stations[code][1]]
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,'’()\-–/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
export const numberFormat = (v: number) => Math.round(v).toLocaleString('en-IN')
export function locationQuery(code: string) {
  const [, , label, zone, division, state, native] = stations[code]
  return normalize(
    [
      code,
      label,
      cityAliases[code],
      native,
      zone,
      division,
      state,
      stationRole(code),
      stations[code]?.[7] === 'J' ? 'jn' : stations[code]?.[7] === 'T' ? 'terminus' : '',
    ].join(' '),
  )
}
const formatTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/\b[a-z]/g, (x) => x.toUpperCase())
    .replace(/\b(Exp|Express|Ex|Expres|Expess|Expr|Expreses)\b/gi, 'Express')
    .replace(/\b(Sf|Sup|Suf)\b/gi, 'Superfast')
    .replace(/\bAc\b/gi, 'AC')
    .replace(/\bSpl\b/gi, 'Special')
    .replace(/\bIrctc\b/gi, 'IRCTC')
    .replace(/\bSup(erfast)? Express\b/gi, 'Superfast Express')
    .replace(/\bSuperfast Superfast\b/g, 'Superfast')
    .replace(/\b(Memu|Emu|Dmu|Demu|Uts|MRTS)\b/gi, (x) => x.toUpperCase())
    .replace(/\b(Pass|Pas|Pgr)\b/gi, 'Passenger')
function displayName(num: string, raw: string, cat: string, stops: Stop[], regional?: Regional) {
  if (regional) return raw
  if (knownNames[num]) return knownNames[num]
  if (['VNDB', 'VNDS', 'VNDM', 'SHT', 'JSH', 'DRNT', 'GBR', 'AMTB', 'PEXP'].includes(cat)) {
    const suffix = ['VNDS', 'VNDM', 'PEXP'].includes(cat) ? '' : ' Express'
    return classes[cat] + suffix
  }
  if (cat === 'RAJ') return raw.includes('TEJAS') ? 'Tejas Rajdhani' : 'Rajdhani Express'
  if (cat === 'TEJ') return (raw.includes('IRCTC') ? 'IRCTC ' : '') + 'Tejas Express'
  if (cat === 'SUB') {
    const city = stations[stops[0][0]]?.[5]
    const line =
      city === 'West Bengal'
        ? 'Kolkata'
        : city === 'Tamil Nadu'
          ? 'Chennai'
          : city === 'Telangana'
            ? 'Hyderabad'
            : city === 'Maharashtra'
              ? num.startsWith('99')
                ? 'Pune'
                : 'Mumbai'
              : 'Suburban'
    return raw.includes('MRTS')
      ? 'Chennai MRTS'
      : line + (raw.includes(' AC') ? ' AC' : '') + ' Local'
  }
  if (cat === 'EMU') return 'EMU Local'
  if (cat === 'MEMU') return raw.includes('SPL') ? 'MEMU Special' : 'MEMU Passenger'
  if (cat === 'DMU') return raw.includes('SPL') ? 'DEMU Special' : 'DEMU Passenger'
  const endpoints = [stops[0][0], stops.at(-1)![0]]
  const words = raw.replace(/[-–/]/g, ' ').trim().split(/\s+/g)
  const destination = words.some((t) => endpoints.includes(t))
  const clean = words.filter((t) => !endpoints.includes(t) && t !== 'TOD').join(' ')
  const title = formatTitle(clean)
  if (
    !title ||
    /^(Superfast|Express|Superfast Express|Special|Passenger|Fast Passenger|Mail|Superfast Mail|Intercity|AC Express|Weekly Special)$/.test(
      title,
    )
  ) {
    const kind = title === 'Superfast' ? 'Superfast Express' : title || classes[cat] || 'Express'
    return (destination || !title ? name(endpoints[1]) + ' ' : '') + kind
  }
  return title
}
// A MEMU Express keeps its published Express category and filters. Its
// propulsion and speed profile follow the multiple unit named in the service.
const unitNames = Object.entries(units)
export function motionClass(cat: string, label: string) {
  if (!['MEX', 'TOD', 'PAS', 'SUF', 'TRST'].includes(cat)) return cat
  const tokens = label.toUpperCase().split(/[^A-Z0-9]+/)
  return unitNames.find(([, names]) => names.some((n) => tokens.includes(n)))?.[0] || cat
}
export function unitArt(t: Train) {
  return t.motionClass === 'EMU' ? 5 : ['MEMU', 'DMU', 'PAS'].includes(t.motionClass) ? 4 : t.group
}
export function makeTrain([num, raw, cat, days, stops, shifts, regional]: Service): Train {
  const start = stops[0][0],
    end = stops.at(-1)![0]
  const title = displayName(num, raw, cat, stops, regional)
  const group = groups.findIndex((g) => g.codes.split(' ').includes(cat))
  const times = new Float64Array(stops.length * 2)
  for (let i = 0; i < stops.length; i++) {
    times[2 * i] = stops[i][1] + (shifts[2 * i] || 0) / 10
    times[2 * i + 1] = stops[i][2] + (shifts[2 * i + 1] || 0) / 10
  }
  return {
    num,
    name: title,
    cat,
    motionClass: motionClass(cat, raw),
    group: group < 0 ? 3 : group,
    days,
    raw,
    stops,
    from: name(start),
    to: name(end),
    times,
    regional,
    query: normalize(
      [
        num,
        title,
        raw,
        cat,
        classes[cat],
        start,
        end,
        name(start),
        name(end),
        cityAliases[start],
        cityAliases[end],
        regional ? (regional[0] === 'sr' ? 'Chennai EMU' : 'Mumbai EMU') : '',
      ].join(' '),
    ),
  }
}
export function installNetwork(data: Network) {
  for (const k of Object.keys(stations)) delete stations[k]
  Object.assign(stations, data.stations)
  trains = data.trains.map(makeTrain)
  asof = data.asof
  since = data.since
  numbered.clear()
  stationTrains.clear()
  for (const t of trains) {
    numbered.set(t.num, t)
    for (const [c] of t.stops) {
      let arr = stationTrains.get(c)
      if (!arr) {
        arr = []
        stationTrains.set(c, arr)
      }
      if (arr.at(-1) !== t) arr.push(t)
    }
  }
  stationList = Object.keys(stations)
    .map(catalogEntry)
    .sort((a, b) => b.rank - a.rank)
  stationPriority = stationList.slice().sort((a, b) => b.weight - a.weight)
}
export async function readBundle<T>(path: string, version: string, retry = 0) {
  const selected = path.startsWith('links/')
  const response = await fetch(
    '/data/' + path + '.bin?v=' + encodeURIComponent(version) + (retry ? '&retry=' + retry : ''),
    {
      priority: selected ? 'high' : 'auto',
      cache: retry ? 'reload' : 'default',
      signal: AbortSignal.timeout(
        path.startsWith('elevation/')
          ? 5000
          : selected
            ? retry
              ? 14500
              : 7300
            : path === 'map/start'
              ? 12000
              : 120000,
      ),
    },
  )
  if (!response.ok || !response.body) throw Error('Could not download the train data')
  const unpacked = response.body.pipeThrough(new DecompressionStream('gzip'))
  return (await new Response(unpacked).json()) as T
}
export type StopStats = [
  arrival: number | null,
  count: number,
  departure: number | null,
  depCount: number,
  onTime: number,
  p80: number | null,
]
export type Interval = [median: number, lower: number, count: number]
export type Performance = {
  stops: StopStats[]
  history: [string, number][]
  legs?: (Interval | null)[]
}
const reports = new Map<string, Promise<Record<string, Performance>>>()
export async function performanceFor(num: string) {
  const id = num.slice(0, 2)
  if (!reports.has(id)) {
    if (reports.size > 6) reports.delete(reports.keys().next().value!)
    reports.set(
      id,
      readBundle<Record<string, Performance>>('history/' + id, asof + '-leg2').catch((e) => {
        reports.delete(id)
        throw e
      }),
    )
  }
  return (await reports.get(id)!)?.[num]
}
