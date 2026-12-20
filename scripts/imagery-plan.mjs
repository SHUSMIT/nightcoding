// Build a narrow selection of Sentinel-2 windows around the five crossings,
// the Jammu to Delhi corridor and busy station districts. Other trains can
// stream the free EOxCloudless 2016 WMTS as they move.
import { load } from '../tests/data.mjs'
import { numbered, stations } from '../src/core/catalog.ts'
import { route, positionAt } from '../src/core/geometry.ts'
import { sites } from '../src/core/places.ts'
import { adventures } from '../src/core/rides.ts'
import { writeFileSync } from 'node:fs'
load()
const points = adventures.map(({ point }) => [...point, 4000])
for (const site of sites) points.push([...site.point, Math.max(3950, site.range + 2730)])
for (const code of (
  'SVDK NDLS CSMT MAS SBC KJM CRLM BLRR YPR HWH SDAH DLI NZM ANVT HYB KCG SC JP ADI BPL VGLJ ' +
  'AGC AF GWL BSB PRYJ PNBE LKO GKP PRR VSKP BBS PURI MAO VSG MYS CBE TVC ERS MDU KCVL ' +
  'MMCT DR CCG BANDRA TNA PUNE LTT BVI GHY DBRG NJP DJ ASR UMB JAT JHS'
).split(' ')) {
  if (stations[code]) points.push([...stations[code].slice(0, 2), 2300])
}
for (const num of ['22440', '26401', '66586', '90007']) {
  const trip = route(numbered.get(num))
  for (let i = 0; i <= trip.total; i += 0.36) points.push([...positionAt(trip, i), 1650])
}
writeFileSync(process.argv[2], JSON.stringify(points) + '\n')
