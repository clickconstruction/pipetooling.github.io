/// <reference types="vite/client" />
import { useEffect, useState, useMemo } from 'react'
import type { Bid } from './board'
import packed from './.cache/workspace.txt?raw'

// Preserve the page, filters and tab while switching modes. Rebuild its read-only
// fixture only when an invitation changes, never on an Astra timer tick.
let template: Promise<string> | undefined
function unpack() {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))
  return new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).text()
}
export function Human({ bids }: { bids: Bid[] }) {
  const [source, setSource] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    template ??= unpack()
    template.then(setSource).catch(() => setFailed(true))
  }, [])
  const rows = JSON.stringify(
    bids.map(({ id, name, builder, due }) => ({ id, name, builder, due })),
  ).replace(/</g, '\\u003c')
  const document = useMemo(
    () => source.replace('__BID_SAMPLES__', () => rows),
    [source, rows],
  )
  if (failed)
    return (
      <p role="alert">
        Couldn’t open the sample workspace. Reload the preview to retry.
      </p>
    )
  if (!document) return <p role="status">Opening Bids…</p>
  return (
    <iframe
      title="Human Bids workspace"
      srcDoc={document}
      sandbox="allow-same-origin allow-scripts"
    />
  )
}
