import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { shortDate } from '../../lib/gc/words'
import { arrivalHour } from '../../lib/materials/deliveriesByDay'
import type { DeliveryArrivalIo, PendingInventory } from '../../lib/materials/deliveryArrivalIo'
import { inventoryChanged, postInventory, refresh, type Result } from '../../lib/materials/deliveryInventoryUpdate'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

const retry: CSSProperties = { minHeight: PHONE_PRESS_MIN_HEIGHT, fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 700, border: '1px solid var(--border-strong)', color: 'var(--text-strong)', background: 'var(--surface)', borderRadius: 9, padding: '0 0.9rem', cursor: 'pointer' }
const note: CSSProperties = { display: 'grid', gap: 6, justifyItems: 'start', fontSize: '0.875rem', color: 'var(--text-700)' }
const alert: CSSProperties = { color: 'var(--text-red-700)', margin: 0 }

type InventoryProps = {
  io: DeliveryArrivalIo
  arrivalId: string
  jobId: string
  onLanded?: (jobId: string) => void
  first?: Promise<Result>
  onSettled?: () => void
}

/** Reopened rows never start a write by themselves. Only the button calls the inventory RPC, never the arrival RPC. */
export function DeliveryInventory({ io, arrivalId, jobId, first, onLanded, onSettled }: InventoryProps) {
  const [result, setResult] = useState<(Result & { busy?: boolean }) | null>(first ? null : { message: 'Arrival saved. Inventory update pending.', retry: true })
  const running = useRef<AbortController | null>(null)
  // A retry belongs to this mounted receipt. The initial arrival runs independently.
  useLayoutEffect(() => () => running.current?.abort(), [])
  const focusResult = useRef(false)
  const outcome = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (result?.busy) return
    running.current = null
    // Follow a removed retry only if the person was still on it when the answer arrived.
    if (focusResult.current && document.activeElement === document.body) outcome.current?.focus()
    focusResult.current = false
  }, [result])
  useEffect(() => {
    if (first) void first.then(setResult)
  }, [first])

  async function retryInventory(button: HTMLButtonElement) {
    if (running.current) return
    const attempt = new AbortController()
    running.current = attempt
    setResult({ message: 'Checking the saved delivery…', retry: true, busy: true })
    const next = await postInventory(io, arrivalId, jobId, onLanded, true, attempt.signal)
    if (attempt.signal.aborted) return
    if (first) refresh()
    onSettled?.()
    focusResult.current = !next.retry && document.activeElement === button
    setResult(next.message ? next : { message: 'No parts added. The office can check the bill.', retry: false })
  }

  if (!result) return <div role="status" style={note}>Updating inventory…</div>
  if (result.blocked) return <div ref={outcome} tabIndex={-1} role="alert" style={alert} data-testid="arrival-land-error">{result.message}</div>
  if (!result.retry) return result.message ? <div ref={outcome} tabIndex={-1} style={note} role="status" data-testid="arrival-landed">{result.message}</div> : null
  return (
    <div style={note}>
      {result.busy ? <p role="status" style={{ margin: 0 }}>{result.message}</p> : <p role="alert" style={alert} data-testid="arrival-land-error">{result.message}</p>}
      <span>Check with the office first if these parts may already be on the job from a bill.</span>
      <button type="button" style={retry} aria-disabled={result.busy} onClick={e => void retryInventory(e.currentTarget)}>
        {result.busy ? 'Updating inventory…' : 'Retry inventory'}
      </button>
    </div>
  )
}

export function DeliveryRecovery({ userId, jobId, io, onSettled }: { onSettled?: () => void; userId: string; jobId?: string; io?: DeliveryArrivalIo }) {
  const [rows, setRows] = useState<PendingInventory[]>([])
  const [failed, setFailed] = useState(false)
  const [version, bump] = useState(0)
  const reread = () => bump((n) => n + 1)
  // Clear the old retry controls before paint while a different list loads.
  // A refresh of the same list keeps the focused button mounted.
  useLayoutEffect(() => {
    setRows(previous => previous.length ? [] : previous)
    setFailed(false)
  }, [userId, jobId, io])
  useEffect(() => {
    if (!io?.pending) return
    let current = true
    inventoryChanged.addEventListener('refresh', reread)
    void io.pending(userId, jobId)
      .then((items) => {
        if (current) { setRows(items); setFailed(false) }
      })
      .catch(() => { if (current) setFailed(true) })
    return () => {
      current = false
      inventoryChanged.removeEventListener('refresh', reread)
    }
  }, [userId, jobId, io, version])
  if (!io || (!rows.length && !failed)) return null
  return (
    <section aria-label="Delivery inventory" style={{ ...note, marginBlock: '0.5rem', padding: '0.7rem', border: '1px solid var(--border-amber)', borderRadius: 10, background: 'var(--bg-amber-tint)' }}>
      {failed ? <div style={note}>Could not check for unfinished deliveries.<button type="button" style={retry} onClick={reread}>Check again</button></div> : null}
      {rows.map((row) => (
        <div key={row.id} style={note}>
          <strong>{[row.jobName, row.order, shortDate(row.on), arrivalHour({ on: row.on, at: row.at, answer: 'all', missing: null })].filter(Boolean).join(' · ')}</strong>
          <DeliveryInventory onSettled={onSettled} io={io} arrivalId={row.id} jobId={row.jobId} />
        </div>
      ))}
    </section>
  )
}
