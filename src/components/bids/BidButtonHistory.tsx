import { useEffect, useState } from 'react'
import { BID_CLICK, bidClickPrefix, bidVisits } from '../../lib/bids/bidClicks'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { supabase } from '../../lib/supabase'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'

const date = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, dateStyle: 'medium' })
const time = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, timeStyle: 'medium' })

function words(key: string) {
  const label = key.replace(/-/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

type Choice = { id: string; bid_number: string | null; project_name: string | null; bid_date_sent: string | null }

function Visits({ id }: { id: string }) {
  const [result, setResult] = useState<{ visits: ReturnType<typeof bidVisits>; capped: boolean } | 'error' | null>(null)
  useEffect(() => {
    let stopped = false
    async function read() {
      const data = await withSupabaseRetry(() => supabase.from('ui_nav_clicks')
        .select('user_id,role,target,from_path').eq('control', BID_CLICK)
        .like('from_path', bidClickPrefix(id) + '%')
        .order('occurred_at', { ascending: false }).limit(501), 'read bid button history')
      if (stopped) return
      if (!data) setResult('error')
      else setResult({ visits: bidVisits(data.slice(0, 500), id), capped: data.length > 500 })
    }
    void read().catch(() => { if (!stopped) setResult('error') })
    return () => { stopped = true }
  }, [id])
  if (!result) return <p role="status">Loading button history…</p>
  if (result === 'error') return <p role="alert">Couldn’t load button history. Try Refresh.</p>
  if (!result.visits.length) return <p>Waiting for the first recorded press. Choose another bid or refresh after someone works on this one.</p>
  const people = [...new Set(result.visits.map(v => v.user))]
  return (
    <div style={{ maxHeight: '26rem', overflow: 'auto' }}>
      {result.capped && <p>Showing the latest 500 presses. The earliest visit may be incomplete.</p>}
      {result.visits.map(({ user, role, steps }, i) => (
        <section key={i} style={{ fontSize: '0.875rem' }}>
          <h4 style={{ margin: '0.8rem 0 0' }}>Visit {i + 1} · Person {people.indexOf(user) + 1} ({role}) · {date.format(steps[0]!.at)}</h4>
          <ol style={{ paddingLeft: '2.5rem', marginTop: '0.4rem' }}>
            {steps.map(({ at, step, tab, action, source }) => (
              <li key={step} value={step} style={{ borderTop: '1px solid var(--border)', paddingBlock: '0.45rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
                  <strong>{source === 'Tabs' ? 'Open ' : ''}{words(action)}</strong>
                  <small style={{ fontVariantNumeric: 'tabular-nums' }}>{date.format(at) !== date.format(steps[0]!.at) ? date.format(at) : ''} {time.format(at)} CT</small>
                </div>
                <small style={{ color: 'var(--text-muted)' }}>{words(tab)} · {words(source)}</small>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

/** Only mounted for devs. Raw click reads are separately gated by ui_nav_clicks RLS. */
export function BidButtonHistory({ bids }: { bids: Choice[] }) {
  const [id, setId] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [open, setOpen] = useState(false)
  const bid = id && id !== '-' ? bids.find(b => b.id === id) : undefined
  return (
    <details data-skip-bid-clicks="" onToggle={event => setOpen(event.currentTarget.open)} style={{ marginBlock: '0.75rem', padding: '0.65rem', border: '1px solid var(--border)', borderRadius: 8, fontSize: '0.875rem', background: 'var(--surface)' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Button history</summary>
      {open && <>
        <p>Numbers show the order within a visit. Gaps can mean a different bid or a missed press. Check the bid to confirm a save or send.</p>
        <label>Bid{' '}
          <select style={{ maxWidth: '100%' }} value={bid || id === '-' ? id : ''} onChange={e => setId(e.target.value)}>
            <option value="">Choose a bid</option>
            <option value="-">Page actions without a bid</option>
            {bids.map(b => <option key={b.id} value={b.id}>{b.bid_number} {b.project_name}</option>)}
          </select>
        </label>{' '}
        <button type="button" onClick={() => setRefresh(n => n + 1)}>Refresh</button>
        {bid?.bid_date_sent && <p>Recorded sent date · {bid.bid_date_sent}</p>}
        {(bid || id === '-') && <Visits key={id + '/' + refresh} id={id} />}
      </>}
    </details>
  )
}
