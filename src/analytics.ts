// Optional preview analytics. A fresh checkout does not load the beacon.
export function visitMetrics() {
  const host = import.meta.env.VITE_ANALYTICS_HOST
  const token = import.meta.env.VITE_ANALYTICS_SITE_ID
  if (!host || host !== location.hostname || !token || !/^[a-f0-9]{32}$/i.test(token)) return
  if (document.querySelector('script[data-cf-beacon]')) return
  const tag = document.createElement('script')
  tag.type = 'module'
  tag.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  tag.setAttribute('data-cf-beacon', JSON.stringify({ token }))
  document.body.append(tag)
}
