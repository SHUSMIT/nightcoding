type Viewer = typeof import('./render/viewer')
let current: Promise<Viewer> | undefined

function within<T>(job: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(Error('Viewer download stalled')), ms)
    job.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

// The browser may remember a failed import for the rest of this tab.
// Retry just the viewer under a fresh URL, keeping the user's train and
// time intact. Use only the hashed, same-site entry from this exact build.
async function openViewer() {
  try {
    return await within(import('./render/viewer'), 11000)
  } catch (error) {
    const path = document.querySelector<HTMLMetaElement>('meta[name="ride-module"]')?.content
    if (!navigator.onLine || !path || !/^\/assets\/viewer-[\w-]{8}\.js$/.test(path)) throw error
    const url = new URL(path, location.origin)
    url.searchParams.set('retry', String(Date.now()))
    return (await within(import(/* @vite-ignore */ url.href), 16000)) as Viewer
  }
}

export function loadViewer() {
  if (!current)
    current = openViewer().catch((error) => {
      current = undefined
      throw error
    })
  return current
}
