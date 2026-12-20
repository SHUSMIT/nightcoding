import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepare } from '../scripts/keep-assets.mjs'

test('updates preserve lazy assets for existing tabs without recirculating old files', () => {
  const temp = mkdtempSync(join(tmpdir(), 'findtrainrealtime-build-'))
  try {
    const cache = join(temp, 'cache')
    function make(i) {
      const dist = join(temp, 'dist' + i)
      const files = join(dist, 'assets')
      mkdirSync(files, { recursive: true })
      writeFileSync(join(dist, 'index.html'), String(i))
      writeFileSync(join(files, 'viewer-abcdefg' + i + '.js'), 'script' + i)
      writeFileSync(join(files, 'note.txt'), 'ignored')
      prepare(dist, cache)
      const saved = JSON.parse(readFileSync(join(cache, 'current.json'), 'utf8'))
      assert.deepEqual(saved.files, ['viewer-abcdefg' + i + '.js'])
      return { dist, files, saved }
    }
    const initial = make(0)
    prepare(initial.dist, cache, true)
    make(1)
    const build = make(2)
    assert.equal(readFileSync(join(build.files, 'viewer-abcdefg0.js'), 'utf8'), 'script0')
    assert(!existsSync(join(build.files, 'viewer-abcdefg1.js')))
    prepare(build.dist, cache, true)
    assert(!existsSync(join(cache, build.saved.stamp, 'viewer-abcdefg0.js')))
    assert(!existsSync(join(cache, build.saved.stamp, 'note.txt')))
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
