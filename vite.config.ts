import { readFileSync } from 'node:fs'
import { linkPlugin } from './scripts/links.mjs'
import { defineConfig } from 'vite'
export default defineConfig({
  plugins: [
    linkPlugin(),
    {
      name: 'ride-recovery',
      apply: 'build',
      transformIndexHtml(_html, ctx) {
        const viewer = Object.values(ctx.bundle ?? {}).find(
          (chunk) => chunk.type === 'chunk' && chunk.isDynamicEntry && chunk.name === 'viewer',
        )
        if (!viewer || viewer.type !== 'chunk' || !viewer.exports.includes('crossing'))
          throw Error('Missing dynamic 3D viewer')
        return [{ tag: 'meta', attrs: { name: 'ride-module', content: '/' + viewer.fileName } }]
      },
    },
    {
      name: 'map-preview',
      transformIndexHtml() {
        const manifest = JSON.parse(readFileSync('public/data/snapshot.json', 'utf8'))
        return manifest.version
          ? [
              {
                tag: 'link',
                injectTo: 'head-prepend' as const,
                attrs: {
                  rel: 'preload',
                  as: 'fetch',
                  fetchpriority: 'high',
                  crossorigin: 'anonymous',
                  href: '/data/map/start.bin?v=' + manifest.version,
                },
              },
            ]
          : []
      },
    },
  ],
  build: {
    license: { fileName: 'third-party-licences.txt' },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'map', test: /node_modules\/maplibre-gl\// },
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
          ],
        },
      },
    },
  },
})
