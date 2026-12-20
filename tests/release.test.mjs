import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkPublic, fileIssues, missingLinks } from '../scripts/check-public.mjs'
import { setup, previewShape, verifyPack } from '../scripts/setup-map.mjs'
const file = (name) => readFileSync(new URL('../public/data/' + name, import.meta.url))

test('private working files and embedded local details stay out of the public tree', () => {
  const content = Buffer.from('ordinary project text')
  for (const path of [
    '.env.production.local',
    'art/sample.blend',
    'wrangler.jsonc',
    'docs/launch/draft.md',
    'public/data/boundaries.bin',
    'nested/.npmrc',
    'backup.tar.gz',
    'release/notes.md',
  ]) {
    assert.equal(fileIssues(path, content).length, 1, path)
  }
  assert.deepEqual(fileIssues('.env.example', Buffer.from('VITE_EXAMPLE=\n')), [])
  assert.equal(fileIssues('.env.example', Buffer.from('VITE_EXAMPLE=enabled')).length, 1)
  const privatePath = ['', 'Users', 'example', 'project'].join('/')
  const binary = Buffer.concat([Buffer.from([0]), Buffer.from(privatePath)])
  assert.deepEqual(fileIssues('render.png', binary), ['absolute user path'])
  assert.deepEqual(fileIssues('note.md', Buffer.from('file://' + privatePath)), [
    'absolute user path',
  ])
  assert.deepEqual(fileIssues('wrangler.example.jsonc', content), [])
})

test('the sharing check catches a sensitive staged copy without printing its value', () => {
  const root = mkdtempSync(join(tmpdir(), 'findtrainrealtime-git-test-'))
  try {
    const git = (...args) => execFileSync('git', args, { cwd: root })
    git('init', '-q')
    writeFileSync(join(root, '.gitignore'), '.env*\n')
    writeFileSync(join(root, '.env.local'), 'PRIVATE=example\n')
    const fake = 'x'.repeat(32)
    writeFileSync(join(root, 'example.txt'), 'VITE_ANALYTICS_SITE_ID=' + fake)
    git('add', '.gitignore', 'example.txt')
    writeFileSync(join(root, 'example.txt'), 'No settings\n')
    const result = checkPublic(root)
    assert.equal(result.count, 2)
    assert.deepEqual(result.issues, ['example.txt — staged embedded Cloudflare setting'])
    assert(!JSON.stringify(result).includes(fake))
    git('add', 'example.txt')
    assert.deepEqual(checkPublic(root).issues, [])
    git('add', '--force', '.env.local')
    assert.deepEqual(checkPublic(root).issues, [
      '.env.local — private or separately installed file',
    ])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('documentation links must match the case and paths that Git publishes', () => {
  const paths = new Set(['README.md', 'docs/guide.md', 'src/ui/About.tsx', 'assets/card.png'])
  const md = [
    '[Home](../README.md#run-locally)',
    '[Source](../src/ui/)',
    '![Card](../assets/card.png)',
    '<img src="../assets/vanished.png">',
    '[Wrong case](../src/ui/about.tsx)',
    '[Remote](https://example.org)',
  ].join('\n')
  assert.deepEqual(missingLinks('docs/guide.md', md, paths), [
    '../assets/vanished.png',
    '../src/ui/about.tsx',
  ])
})

test('map setup rejects corrupted bytes before writing any layers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'findtrainrealtime-map-test-'))
  try {
    mkdirSync(join(dir, 'public/data'), { recursive: true })
    mkdirSync(join(dir, 'src'))
    assert.throws(() => verifyPack('boundaries.bin', Buffer.from('bad')), /checksum/)
    await assert.rejects(setup(dir, ['--check']), /setup:map/)
    writeFileSync(join(dir, 'boundaries.bin'), file('boundaries.bin'))
    writeFileSync(join(dir, 'neighbours.bin'), Buffer.from('corrupted'))
    await assert.rejects(setup(dir, ['--from', dir]), /checksum/)
    assert.equal(existsSync(join(dir, 'public/data/boundaries.bin')), false)
    writeFileSync(join(dir, 'neighbours.bin'), file('neighbours.bin'))
    await setup(dir, ['--from', dir])
    await setup(dir, ['--check'])
    const read = (path) => JSON.parse(readFileSync(join(dir, path), 'utf8'))
    const india = read('public/data/india.geojson')
    assert.equal(india.type, 'MultiPolygon')
    assert.deepEqual(
      india.coordinates.flat(2).map(([x, y]) => [x, y]),
      JSON.parse(file('india.geojson'))
        .coordinates.flat(2)
        .map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]),
    )
    for (const paths of Object.values(read('src/overview.json'))) {
      assert(
        paths.length > 0 && paths.every((line) => line.length >= 4 && line.every(Number.isFinite)),
      )
    }
    const preview = join(dir, 'src/overview.json')
    writeFileSync(preview, 'local edits')
    await setup(dir, [])
    assert.equal(readFileSync(preview, 'utf8'), 'local edits')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the overview joins short adjoining lines and preserves junctions', () => {
  const first = [80, 0],
    branch = [80.2, 0]
  const geometry = (coordinates) => ({ type: 'MultiLineString', coordinates })
  const joined = previewShape(
    geometry([
      [first, branch],
      [[80.4, 0], branch],
    ]),
    1,
  )
  assert.equal(joined.length, 1)
  assert.deepEqual(
    joined[0].filter((_, i) => i % 2 === 0).sort((a, b) => a - b),
    [0, 40],
  )
  const junction = previewShape(
    geometry([
      [branch, [81, 0]],
      [branch, [80.2, 1]],
      [branch, [79, 0]],
    ]),
    1,
  )
  assert.equal(junction.length, 3)
})

test('the preview and flat map use the same Mercator origin', () => {
  const shape = {
    type: 'MultiLineString',
    coordinates: [
      [
        [80, 0],
        [81, 0],
      ],
    ],
  }
  assert.deepEqual(previewShape(shape, 1), [[0, -2400, 100, -2400]])
})
