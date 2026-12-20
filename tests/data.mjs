import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { installNetwork } from '../src/core/catalog.ts'
import { installRails } from '../src/core/geometry.ts'

export const dir = process.env.FINDTRAINREALTIME_DATA
  ? pathToFileURL(resolve(process.env.FINDTRAINREALTIME_DATA) + '/')
  : new URL('../public/data/', import.meta.url)
export const file = (name) => readFileSync(new URL(name, dir))
export const read = (name) => JSON.parse(gunzipSync(file(name + '.bin')))
export function load() {
  installNetwork(read('services'))
  installRails(read('alignments'))
}
