import { createRoot } from 'react-dom/client'
import { Component, type ReactNode } from 'react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import './design.css'
import { boot } from './core/startup'
import type { LoadPhase } from './core/transfer'
import { App } from './App'
import { visitMetrics } from './analytics'

function LoadError() {
  return (
    <main className="boarding splash">
      <picture className="boarding-view">
        <source media="(prefers-color-scheme: dark)" srcSet="/art/india-map-night.jpg" />
        <img src="/art/india-map.jpg" alt="" />
      </picture>
      <h1>
        <picture className="boarding-logo">
          <source media="(prefers-color-scheme: dark)" srcSet="/brand/findtrainrealtime-dark.svg" />
          <img src="/brand/findtrainrealtime-light.svg" alt="FindTrainRealTime" />
        </picture>
      </h1>
      <p role="alert">The map couldn’t finish loading. Check your connection and try again.</p>
      <button className="primary" onClick={() => location.reload()}>
        Try again
      </button>
    </main>
  )
}
class Recovery extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <LoadError /> : this.props.children
  }
}
// Leave the server-rendered loading screen in place until the first
// usable network is available. There is no minimum splash duration.
const container = document.getElementById('root')!
container.dataset.started = ''
const root = createRoot(container)
let phase: LoadPhase | undefined,
  priority: readonly string[] | undefined,
  percent = 0
function showMap() {
  if (phase)
    root.render(
      <Recovery>
        <App phase={phase} priority={priority} percent={percent} />
      </Recovery>,
    )
}
void boot(
  (next, key) => {
    phase = next
    priority = key
    showMap()
  },
  (value) => {
    percent = value
    showMap()
  },
).catch((error) => {
  console.error(error)
  root.render(<LoadError />)
})
visitMetrics()
