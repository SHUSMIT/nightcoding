import type { Train } from './catalog.ts'
import type { Fix } from './motion.ts'

export type Stock = {
  title: string
  kind: string
  style: 'fast' | 'commuter' | 'loco' | 'freight'
  blurb: string
  facts: [string, string][]
  cars?: number
  coaches?: string[]
  source?: string
  sourceName?: string
  reference?: boolean
}
const chair = 'C1 C2 C3 C4 C5 C6 C7 E1 E2 C8 C9 C10 C11 C12 C13 C14'.split(' ')
const tejas = 'EOG B1 B2 B3 B4 B5 B6 B7 B8 B9 B10 B11 PC H1 A1 A2 A3 A4 A5 B12 EOG'.split(' ')
const layouts: Record<string, string[]> = {
  '20607': chair,
  '20608': [...chair].reverse(),
  '12951': tejas,
  '12952': [...tejas].reverse(),
  '12627': 'LPR GEN GEN A2 A1 H1 B5 B4 B3 B2 B1 PC S7 S6 S5 S4 S3 S2 S1 GEN GEN SLRD VP'.split(' '),
}
const western = 'https://wr.indianrailways.gov.in/offerings/custom/Mumbai%20Suburban/preview/523'
const vbManual =
  'https://indianrailways.gov.in/railwayboard/uploads/directorate/eff_res/camtech/mechanical/YearWise/VBE_Trainset%28V2%29_Maintenance_Manual_Volume_II_Chapter1_Introduction_Draft%281%29.pdf'
const pushPull =
  'https://rdso.indianrailways.gov.in/railwayboard/uploads/directorate/stat_econ/2025/IR%20Year%20Book%202023-24-English.pdf'
const press = (id: string) => 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=' + id
export const classSource = 'https://irfca.org/members/sites/shanky/wam01/wap05/wap05.html'
export const WAP7: [string, string][] = [
  ['Builder', 'Chittaranjan Locomotive Works and others'],
  ['Traction', '25 kV AC · three-phase'],
  ['Power', '6,350 hp'],
  ['Bogie layout', 'Co-Co · 6 powered axles'],
  ['Weight', '123 tonnes'],
]
export function stock(t: Train, fix?: Fix): Stock {
  const coaches = fix?.coaches || layouts[t.num],
    cars = coaches?.length || t.regional?.[2] || undefined
  if (t.cat === 'VNDB') {
    const jammu = ['26401', '26402', '26403', '26404'].includes(t.num)
    return {
      title: 'Vande Bharat',
      kind: 'Electric trainset',
      style: 'fast',
      coaches,
      cars: cars || (jammu ? 20 : undefined),
      blurb:
        'Motors are spread along the train. A cab at each end lets it reverse without moving a locomotive.',
      facts: [
        ['Design', 'Integral Coach Factory, Chennai'],
        ['Power', '25 kV AC · distributed'],
        ['Classes', 'Chair Car & Executive Chair'],
        ...(cars === 16 ? [['Motor cars', '8 of 16'] as [string, string]] : []),
      ],
      source: layouts[t.num]
        ? 'https://vandebharatexpress.info/trains/' + t.num + '/'
        : jammu
          ? press('2256953')
          : vbManual,
      sourceName: layouts[t.num]
        ? 'Vande Bharat Express guide'
        : jammu
          ? 'Ministry of Railways'
          : 'Indian Railways · Trainset manual',
    }
  }
  if (t.cat === 'VNDS')
    return {
      title: 'Vande Bharat Sleeper',
      kind: 'Overnight trainset',
      style: 'fast',
      cars: cars || 16,
      coaches,
      blurb:
        'The sleeper version pairs distributed traction with three classes of air-conditioned berths.',
      facts: [
        ['Design', 'BEML & Integral Coach Factory'],
        ['Standard layout', '11 × 3A · 4 × 2A · 1 × 1A'],
        ['Design capacity', '823 passengers'],
      ],
      source: press('2211160'),
      sourceName: 'Ministry of Railways',
    }
  if (t.cat === 'AMTB')
    return {
      title: 'WAP-5 pair',
      kind: 'Amrit Bharat · push-pull',
      style: 'loco',
      cars,
      coaches,
      blurb:
        'Two locomotives work together, one pulling from the front and the other pushing from the rear.',
      facts: [
        ['Design', 'Chittaranjan Locomotive Works'],
        ['Bogie layout', 'Bo-Bo · 4 powered axles per loco'],
        ['Traction', '25 kV AC'],
        ['Configuration', 'Unreserved & sleeper coaches'],
      ],
      source: pushPull,
      sourceName: 'Indian Railways · Year Book',
    }
  if (t.group === 5 || ['DMU', 'MEMU', 'EMU', 'VNDM'].includes(t.motionClass)) {
    const d = t.motionClass === 'DMU',
      m = t.motionClass === 'MEMU',
      metro = t.cat === 'VNDM',
      wr = t.regional?.[4]
    const ac = t.regional?.[1]
    const facts: [string, string][] = [
      ['Power', d ? 'Diesel engines on board' : 'Overhead electric'],
      ['Driving cabs', 'At both ends'],
    ]
    if (wr && cars)
      facts.push(['Motor cars', cars === 12 ? '4 in a 12-car rake' : '5 in a 15-car rake'])
    if (ac) facts.push(['Air conditioning', ac === 2 ? 'Weekdays only' : 'AC service'])
    return {
      title: metro
        ? 'Namo Bharat Rapid Rail'
        : d
          ? 'DEMU'
          : m
            ? 'MEMU'
            : ac
              ? 'AC EMU'
              : 'Suburban EMU',
      kind: d
        ? 'Diesel electric multiple unit'
        : m
          ? 'Mainline electric multiple unit'
          : 'Electric multiple unit',
      style: 'commuter',
      facts,
      coaches,
      cars,
      blurb: d
        ? 'Onboard diesel engines supply electricity to traction motors. Driving cabs let the train change direction at a terminus.'
        : 'Powered and unpowered cars run as a single train. The motors along the formation help it pick up speed between closely spaced stops.',
      source: wr ? western : undefined,
      sourceName: 'Western Railway · Suburban timetable',
    }
  }
  if (t.cat === 'PEXP')
    return {
      title: 'Parcel Express',
      kind: 'Non-passenger service',
      style: 'freight',
      facts: [
        ['Traffic', 'Time-tabled parcels'],
        [
          'Route',
          t.num.startsWith('009')
            ? 'Western Dedicated Freight Corridor'
            : 'Indian Railways network',
        ],
      ],
      blurb:
        'Parcel vans carry consignments between terminals. The assigned locomotive and load can change from run to run.',
    }
  const linked = ['12627', '12951', '12952', '22692'].includes(t.num)
  return linked
    ? {
        title: 'WAP-7',
        kind: 'Usual locomotive · LHB coaches',
        style: 'loco',
        cars,
        coaches,
        facts: WAP7,
        blurb:
          'Two three-axle bogies put power through all six axles. The engine assigned to a particular departure can change.',
        source: 'https://trainmate.in/train-coach/' + t.num,
        sourceName: 'TrainMate · Regular formation',
      }
    : {
        title: 'Locomotive & coaches',
        kind: 'Conventional train',
        style: 'loco',
        coaches,
        cars,
        reference: true,
        facts: [],
        blurb:
          'The locomotive working this departure hasn’t been confirmed. You can explore an example passenger engine below.',
      }
}
export function coachName(code: string) {
  const names: Record<string, string> = {
    GEN: 'General seating',
    GN: 'General seating',
    LPR: 'Luggage & power car',
    EOG: 'Generator car',
    SLRD: 'Luggage, guard & accessible seating',
    PC: 'Pantry car',
    VP: 'Parcel van',
    ENG: 'Locomotive',
    LOCO: 'Locomotive',
    C: 'AC Chair Car',
    E: 'Executive Chair Car',
    H: 'First AC',
    A: 'AC two-tier',
    B: 'AC three-tier',
    M: 'AC three-tier economy',
    S: 'Sleeper',
    D: 'Second sitting',
    HA: 'First AC & AC two-tier',
  }
  return names[code.replace(/\d+$/, '')] || 'Coach'
}
