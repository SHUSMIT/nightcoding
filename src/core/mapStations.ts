import { name } from './catalog.ts'

// Keep familiar landmarks in the national view, without preferring a
// particular delay rating or highlighting today's answer to the puzzle.
export const overviewStations = [
  'NDLS',
  'CSMT',
  'HWH',
  'MAS',
  'SBC',
  'SC',
  'GHY',
  'JP',
  'BBS',
  'JAT',
  'LKO',
  'PNBE',
  'ADI',
  'NGP',
  'TVC',
  'BPL',
  'MAO',
  'VSKP',
  'BSB',
  'AGTL',
  'DBRG',
  'GKP',
  'JU',
  'BZA',
]
export const stationOrder = new Map(overviewStations.map((code, i) => [code, i]))
const short: Record<string, string> = {
  SBC: 'Bengaluru',
  CSMT: 'Mumbai CSMT',
  SC: 'Secunderabad',
  VGLJ: 'Jhansi',
  MAS: 'Chennai',
  RKMP: 'Rani Kamlapati',
  GHY: 'Guwahati',
  NZM: 'Nizamuddin',
  UBL: 'Hubballi',
  LKO: 'Lucknow',
  SVDK: 'Katra',
  TVC: 'Thiruvananthapuram',
}
export function pinName(code: string, limit = 14) {
  const label = short[code] || name(code).replace(/ Junction$| Terminus$| Central$/i, '')
  return label.length > limit ? code : label
}
