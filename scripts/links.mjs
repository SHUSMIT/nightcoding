// The first view of a shared train should only need that service, its
// stations and the rails it uses. Build these from the same source as the
// full map, never by fitting a second set of times or approximate paths.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { linkKey } from '../src/core/link.ts'
import { pair } from '../src/core/geometry.ts'

export function linkIndex(dir = 'public/data') {
  const raw = (key) => JSON.parse(gunzipSync(readFileSync(join(dir, key + '.bin'))))
  const data = raw('services'),
    rails = raw('alignments')
  const { version } = JSON.parse(readFileSync(join(dir, 'snapshot.json')))
  const groups = Object.groupBy(data.trains, (t) => linkKey(t[0]))
  if (groups.undefined) throw Error('Unknown service number format')
  function subset(key) {
    const trains = groups[key]
    if (!trains) return
    const stations = {},
      routes = {},
      lines = [],
      flags = []
    const map = new Map()
    function include(id) {
      const edge = Math.abs(id)
      if (!map.has(edge)) {
        lines.push(rails.lines[edge - 1])
        flags.push(rails.flags[edge - 1])
        map.set(edge, lines.length)
      }
      return Math.sign(id) * map.get(edge)
    }
    for (const train of trains) {
      const stops = train[4]
      for (let i = 0; i < stops.length; i++) {
        const code = stops[i][0]
        stations[code] = data.stations[code]
        if (i === 0) continue
        const id = pair(stops[i - 1][0], code)
        if (rails.routes[id] && !routes[id]) routes[id] = rails.routes[id].map(include)
      }
    }
    return {
      network: { stations, trains, asof: data.asof, since: data.since },
      rails: { routes, flags, lines, boxes: {} },
      version,
    }
  }
  const packed = (key) => {
    const record = subset(key)
    if (record) return gzipSync(JSON.stringify(record), { level: 7, mtime: 0 })
  }
  return { keys: Object.keys(groups), subset, packed }
}

// Local development produces a subset only when requested. Publish the
// static files with the build so visiting a shared link has no server cost.
export function linkPlugin() {
  return {
    name: 'train-links',
    configureServer(server) {
      let cache
      server.watcher.on('change', (path) => {
        if (path.endsWith('/data/snapshot.json')) cache = undefined
      })
      server.middlewares.use((req, res, next) => {
        const key = req.url?.match(/^\/data\/links\/(\d{3,4})\.bin(?:\?.*)?$/)?.[1]
        if (!key) return next()
        const bytes = (cache ??= linkIndex()).packed(key)
        if (!bytes) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(bytes)
      })
    },
    writeBundle(options) {
      const dest = join(options.dir, 'data/links')
      mkdirSync(dest, { recursive: true })
      const index = linkIndex()
      for (const key of index.keys) writeFileSync(join(dest, key + '.bin'), index.packed(key))
    },
  }
}
