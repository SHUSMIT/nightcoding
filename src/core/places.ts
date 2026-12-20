import type { Point } from './catalog.ts'

// Real locations, primarily from OSM ways and nodes. The coordinates and
// orientation are geographic. Heights, details and visible range are models.
// The long axis of a model is measured anticlockwise from east in degrees.
export type Landmark = {
  id: string
  title: string
  point: Point
  heading: number
  width: number
  depth: number
  height: number
  range: number
  code?: string
}
const place = (
  id: string,
  title: string,
  point: Point,
  heading: number,
  width: number,
  depth: number,
  height: number,
  range: number,
  code?: string,
): Landmark => ({ id, title, point, heading, width, depth, height, range, code })

// Footprint centres of station halls can be well away from the timetable
// point on the platforms. Keep the two separate.
export const halls = [
  place('katra', 'Katra station', [74.935081, 32.983001], 16.4, 140, 24, 14, 620, 'SVDK'),
  place('jammu', 'Jammu Tawi', [74.879812, 32.705687], 112.2, 112, 19, 14, 490, 'JAT'),
  place('delhi', 'New Delhi', [77.221775, 28.641776], 99.4, 139, 22, 17, 570, 'NDLS'),
  place('old-delhi', 'Old Delhi', [77.227969, 28.660873], -5.3, 338, 27, 22, 680, 'DLI'),
  place('charbagh', 'Lucknow Charbagh', [80.923813, 26.831022], 3.6, 422, 34, 35, 730, 'LKO'),
  place('chennai', 'Chennai Central', [80.275479, 13.082299], 9.4, 112, 13, 34, 650, 'MAS'),
  place('mumbai', 'Mumbai CSMT', [72.835403, 18.939863], 95.8, 105, 64, 45, 700, 'CSMT'),
  place('howrah', 'Howrah station', [88.342902, 22.583144], 65.2, 256, 27, 24, 640, 'HWH'),
  place('bengaluru', 'KSR Bengaluru', [77.569533, 12.978215], 81, 160, 18, 14, 490, 'SBC'),
  place('secunderabad', 'Secunderabad', [78.501956, 17.433817], 14.4, 201, 21, 19, 540, 'SC'),
]
export const landmarks = [
  place('bahu', 'Bahu Fort', [74.880306, 32.726189], -3, 117, 96, 18, 600),
  place('ghanta-ghar', 'Ludhiana Clock Tower', [75.848312, 30.916522], 12, 13, 13, 30, 530),
  place('gurdwara', 'Gurdwara Dukh Niwaran Sahib', [75.854096, 30.905229], 8, 52, 38, 24, 430),
  place('gate', 'Ajmeri Gate', [77.224004, 28.646253], 2, 19, 11, 13, 450),
  place('fort', 'Red Fort', [77.240743, 28.655724], 7, 712, 984, 23, 1240),
  place('humayun', 'Humayun’s Tomb', [77.250645, 28.593286], 0, 100, 100, 47, 890),
  place('lotus', 'Lotus Temple', [77.258617, 28.553362], 0, 70, 70, 35, 1100),
  place('akshardham', 'Akshardham', [77.277359, 28.612515], 0, 76, 64, 43, 1140),
  place('taj', 'Taj Mahal', [78.04209, 27.175009], 3, 99, 99, 73, 1940),
  place('agra', 'Agra Fort', [78.021046, 27.17982], -8, 632, 714, 21, 1000),
  place('itimad', 'Tomb of Itimad-ud-Daulah', [78.030994, 27.192868], -5, 32, 32, 22, 642),
  place('howrah-bridge', 'Howrah Bridge', [88.3468, 22.585091], -14.3, 666, 32, 91, 1340),
  place('eden', 'Eden Gardens', [88.343336, 22.564559], -8, 244, 266, 38, 920),
  place('minar', 'Shaheed Minar', [88.349238, 22.562872], 0, 10, 10, 48, 1110),
  place('wankhede', 'Wankhede Stadium', [72.825731, 18.938547], -6, 180, 214, 35, 615),
  place('sanchi', 'Great Stupa at Sanchi', [77.739603, 23.479357], 0, 40, 40, 19, 1160),
  place('patna', 'Buddha Smriti Park', [85.135991, 25.606678], -8, 48, 48, 49, 640),
  place('palace', 'Bangalore Palace', [77.591988, 12.998607], 14, 80, 70, 24, 665),
  place('gumbaz', 'Gol Gumbaz', [75.736122, 16.829553], 3, 62, 62, 51, 960),
  place('meenakshi', 'Meenakshi Temple', [78.119342, 9.919509], -4, 226, 234, 52, 1140),
  place('alleppey', 'Alappuzha Lighthouse', [76.320954, 9.4939], 0, 8, 8, 28, 510),
  place('nagapattinam', 'Nagapattinam Lighthouse', [79.850126, 10.765944], 0, 7, 7, 32, 550),
  place('madras-light', 'Chennai Lighthouse', [80.279458, 13.039747], 0, 10, 10, 46, 850),
  place('kochi', 'Ambedkar Stadium', [76.28816, 9.978993], -9, 112, 174, 13, 420),
]
export const sites = [...halls, ...landmarks]

// Examples in the photo archive. Resolve the actual position and side from
// each train's current geometry when the link opens.
export const exampleTrains: Record<string, string> = {
  'ghanta-ghar': '22440',
  gurdwara: '22440',
  gate: '22440',
  fort: '12003',
  humayun: '12002',
  lotus: '12002',
  akshardham: '12056',
  taj: '12179',
  agra: '12179',
  itimad: '64167',
  'howrah-bridge': '12842',
  eden: '30111',
  minar: '30111',
  wankhede: '90002',
  sanchi: '12002',
  patna: '94803',
  palace: '20607',
  gumbaz: '11139',
  meenakshi: '11021',
  alleppey: '12075',
  nagapattinam: '11017',
  'madras-light': '41001',
  kochi: '10215',
}

// A window alongside a fortress sees a wall. Give the whole monument
// context first. The window remains available on the indicated side.
export function firstView(id: string) {
  return ['fort', 'agra', 'taj', 'lotus', 'minar', 'sanchi', 'meenakshi', 'akshardham'].includes(id)
    ? 'aerial'
    : 'window'
}
export function viewingLead(id: string) {
  // Enter before the train reaches the very narrow north parapet.
  return id === 'fort' ? 0.173 : 0.054
}
