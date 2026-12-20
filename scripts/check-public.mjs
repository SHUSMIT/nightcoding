// Review the files a normal Git add would see, including staged changes.
// Report paths and categories only. Never print a matched value.
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const localFiles = [
  /(^|\/)(?:\.env(?:\..*)?|\.dev\.vars.*|\.npmrc|\.wrangler|\.cache|\.venv|node_modules|dist|\.git|\.idea|\.vscode|\.codex|\.ssh)(?:\/|$)/i,
  /(^|\/)wrangler\.(?:jsonc?|toml)$/i,
  /\.(?:blend\d*|key|pem|p12|pfx|zip|tar(?:\.gz)?|tgz|rar|osm\.pbf|log|tfstate(?:\.backup)?)$/i,
  /^(?:docs\/launch\/|scripts\/launch-|release\/|src\/overview\.json$)/,
  /^public\/data\/(?:(?:india|states|borders)\.geojson|boundaries\.bin|neighbours\.(?:bin|json))$/,
]

const sensitive = [
  [
    'absolute user path',
    /(?:^|[\0\s"'(=]|file:\/\/)(?:\/(?:Users|home)\/[^/\s]+|[A-Z]:[\\/]+Users[\\/]+[^\\/\s]+|\/(?:private\/)?var\/folders\/)/i,
  ],
  ['private key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
  [
    'credential-like value',
    /\b(?:gh[pousr]_[\w]{32,}|github_pat_[\w]{30,}|AKIA[A-Z0-9]{16}|sk-[\w-]{24,})/,
  ],
  [
    'embedded Cloudflare setting',
    /(?:CLOUDFLARE_API_TOKEN|VITE_ANALYTICS_SITE_ID)\s*=\s*['"]?[\w-]{20,}/,
  ],
  ['personal Worker hostname', /[\w-]{1,63}\.[\w-]{1,63}\.workers\.dev\b/i],
  [
    'personal email',
    /[a-z0-9._+-]{1,64}@(?:gmail|yahoo|icloud|protonmail|outlook|hotmail)\.[a-z.]+/i,
  ],
]

export function fileIssues(path, bytes) {
  if (path !== '.env.example' && localFiles.some((rule) => rule.test(path)))
    return ['private or separately installed file']
  const text = bytes.toString('latin1')
  const issues = []
  if (path === '.env.example' && text.split(/\r?\n/).some((line) => /^\s*\w+\s*=\s*\S/.test(line)))
    issues.push('configured example variable')
  for (const [category, pattern] of sensitive) {
    if (pattern.test(text)) issues.push(category)
  }
  return issues
}

// Check against Git's names, even on case-insensitive filesystems and when a
// local-only file would otherwise make a broken link look valid.
export function missingLinks(path, markdown, files) {
  const missing = new Set()
  for (const [, target] of markdown.matchAll(/(?:\]\(|(?:src|srcset|href)=")([^"\s)]+)/g)) {
    if (/^(?:[a-z]+:|#|\/\/)/i.test(target)) continue
    const href = decodeURIComponent(target.split(/[?#]/)[0])
    const name = posix.normalize(posix.join(posix.dirname(path), href)).replace(/\/$/, '')
    if (!files.has(name) && ![...files].some((file) => file.startsWith(name + '/')))
      missing.add(target)
  }
  return [...missing]
}

export function checkPublic(root) {
  const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 })
  const list = (...args) =>
    git(...args)
      .toString()
      .split('\0')
      .filter(Boolean)
  const files = new Set(list('ls-files', '-z', '--cached', '--others', '--exclude-standard'))
  const changed = new Set(list('diff', '--name-only', '-z'))
  const issues = []
  for (const file of files) {
    const path = join(root, file)
    if (!existsSync(path) || !lstatSync(path).isFile()) {
      issues.push(file + ' — missing file or symlink')
      continue
    }
    const bytes = readFileSync(path)
    for (const reason of fileIssues(file, bytes)) issues.push(file + ' — ' + reason)
    if (changed.has(file)) {
      for (const reason of fileIssues(file, git('show', ':' + file)))
        issues.push(file + ' — staged ' + reason)
    }
    if (file.endsWith('.md')) {
      for (const target of missingLinks(file, bytes.toString(), files))
        issues.push(file + ' — missing local link ' + target)
    }
  }
  return { count: files.size, issues }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = dirname(dirname(fileURLToPath(import.meta.url)))
  if (!existsSync(join(root, '.git'))) {
    console.error(
      'Run this check in a Git checkout so ignored and staged files can be distinguished.',
    )
    process.exitCode = 1
  } else {
    const { count, issues } = checkPublic(root)
    if (issues.length) {
      console.error(issues.join('\n'))
      process.exitCode = 1
    }
    console.log('Checked', count, 'Git candidate files.', issues.length, 'items need review.')
  }
}
