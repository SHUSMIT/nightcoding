import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { encodeShape, decodeShape } from '../src/core/outline.ts'
import { deepStrictEqual } from 'node:assert'
const root = process.argv[2] || 'public/data'
const outlines = {}
for (const name of ['india', 'borders', 'states', 'land']) {
  const file = JSON.parse(readFileSync(root + '/' + name + '.geojson', 'utf8'))
  const encoded = encodeShape(file)
  deepStrictEqual(
    decodeShape(encoded),
    JSON.parse(
      JSON.stringify(file, (_, v) => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : v)),
    ),
  )
  outlines[name === 'borders' ? 'world' : name] = encoded
}
const save = (k, data) => {
  const content = gzipSync(JSON.stringify(data), { level: 9 })
  writeFileSync(root + '/' + k + '.bin', content)
  console.log(k, content.length)
}
save('boundaries', outlines)
save('neighbours', JSON.parse(readFileSync(root + '/neighbours.json', 'utf8')))
