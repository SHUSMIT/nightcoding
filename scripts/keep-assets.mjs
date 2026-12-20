import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  statSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

// A visitor can open a first 3D ride, close-up or postcard hours after
// loading the map. Keep the last three published sets of immutable chunks.
// Archive the *clean* build manifest only, so there is no recursive growth.
const isAsset = (name) => /^[\w.-]+-[\w-]{8}\.(?:js|css|woff2)$/.test(name)
export function prepare(dist, cache, published = false) {
  const assets = join(dist, 'assets')
  const stamp = createHash('sha256')
    .update(readFileSync(join(dist, 'index.html')))
    .digest('hex')
    .slice(0, 16)
  const current = join(cache, 'current.json')
  mkdirSync(cache, { recursive: true })
  if (published) {
    const saved = JSON.parse(readFileSync(current, 'utf8'))
    if (saved.stamp !== stamp) throw Error('This build has changed since it was prepared')
    const target = join(cache, stamp)
    mkdirSync(target, { recursive: true })
    for (const name of saved.files) {
      if (!isAsset(name)) throw Error('Unexpected asset name')
      copyFileSync(join(assets, name), join(target, name))
    }
    return
  }
  const files = readdirSync(assets).filter(isAsset)
  writeFileSync(current, JSON.stringify({ stamp, files }))
  const editions = readdirSync(cache)
    .filter((s) => /^[a-f0-9]{8,16}$/.test(s) && s !== stamp)
    .map((s) => join(cache, s))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  let extra = 0
  for (const dir of editions.slice(0, 3)) {
    for (const name of readdirSync(dir)) {
      if (!isAsset(name) || existsSync(join(assets, name))) continue
      copyFileSync(join(dir, name), join(assets, name))
      extra++
    }
  }
  if (extra) console.log('Preserved', extra, 'files for open tabs')
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  prepare('dist', '.cache/previous-assets', process.argv.includes('--published'))
