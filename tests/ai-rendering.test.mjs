import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('AI Markdown renders safe tables, lists, quotes, and links', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  try {
    const { MarkdownAnswer } = await server.ssrLoadModule('/src/ui/AskAI.tsx')
    const html = renderToStaticMarkup(
      createElement(MarkdownAnswer, {
        text: [
          '## Direct services',
          '',
          '| Train | Departure |',
          '|---|---|',
          '| **12130** | `21:43 IST` |',
          '',
          '1. Direct service',
          '',
          '> **Note:** Schedule data only.',
          '',
          '[Official source](https://example.com) and [unsafe](javascript:alert(1))',
          '',
          '<script>alert(1)</script>',
        ].join('\n'),
      }),
    )

    assert.match(html, /<h3>Direct services<\/h3>/)
    assert.match(html, /<table>/)
    assert.match(html, /<th scope="col">Train<\/th>/)
    assert.match(html, /<strong>12130<\/strong>/)
    assert.match(html, /<code>21:43 IST<\/code>/)
    assert.match(html, /<ol>/)
    assert.match(html, /<blockquote>/)
    assert.match(html, /href="https:\/\/example\.com"/)
    assert.doesNotMatch(html, /href="javascript:/)
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  } finally {
    await server.close()
  }
})
