import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { fetchAllRows } from '../../lib/supabasePaging'
import { denverCalendarDayKey } from '../../utils/dateUtils'
import CustomerSummaryModal from './CustomerSummaryModal'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { useNewCustomerModal } from '../../contexts/NewCustomerModalContext'
import {
  customerLastInteractionLabel,
  sortDispatchModeCustomers,
  type DispatchModeCustomerListRow,
  type DispatchModeCustomerSort,
} from '../../lib/dispatchModeCustomers'

type CustomerRow = {
  id: string
  name: string
  address: string | null
}

const sortChipBtn = (active: boolean): CSSProperties => ({
  padding: '0.25rem 0.7rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: active ? '1px solid #2563eb' : '1px solid var(--border-strong)',
  borderRadius: 999,
  background: active ? 'var(--bg-blue-tint)' : 'var(--surface)',
  color: active ? 'var(--text-blue-700)' : 'var(--text-700)',
  cursor: 'pointer',
})

/**
 * Dispatch Mode → Customers tab (and Job Mode's Customers tab, and the phone dock's
 * Customers slot): searchable customer list with each customer's assigned-job count
 * (jobs_ledger.customer_id). Tapping a customer opens the Customer summary sheet
 * (`CustomerSummaryModal`, v2.898) over the list — its properties with their notes, the
 * cross-job feed, and since v2.5831 the Edit customer and Open record doors.
 */
export default function DispatchModeCustomers({
  scheduleUserId,
}: {
  /** When set, only customers whose jobs have appeared on this user's schedule (any date). */
  scheduleUserId?: string
} = {}) {
  const [summaryCustomerId, setSummaryCustomerId] = useState<string | null>(null)
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [jobCounts, setJobCounts] = useState<Map<string, number>>(new Map())
  const [lastWorkByCustomer, setLastWorkByCustomer] = useState<Map<string, string>>(new Map())
  const [nextScheduledByCustomer, setNextScheduledByCustomer] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(true)
  /** The last load's failure with its class: a lost signal offers Retry and reloads when it comes back (v2.5962). */
  const [error, setError] = useState<OfflineRecoveryLastError | null>(null)
  /** Bumped by Retry: the load below runs again. */
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<DispatchModeCustomerSort>('name')
  const newCustomerModal = useNewCustomerModal()

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setError(null)
      try {
        const todayKey = denverCalendarDayKey(Date.now())
        // Job Mode scope: customers whose jobs have ever been on my schedule.
        let scopedCustomerIds: Set<string> | null = null
        if (scheduleUserId) {
          const myBlocks = await withSupabaseRetry(
            async () =>
              supabase
                .from('job_schedule_blocks')
                .select('jobs_ledger(customer_id)')
                .eq('assignee_user_id', scheduleUserId),
            'load customer list',
          )
          scopedCustomerIds = new Set(
            ((myBlocks ?? []) as Array<{ jobs_ledger: { customer_id: string | null } | null }>)
              .map((r) => r?.jobs_ledger?.customer_id)
              .filter((v): v is string => Boolean(v)),
          )
        }
        const [customersRaw, jobsRaw, upcomingRaw] = await Promise.all([
          withSupabaseRetry(
            async () =>
              supabase
                .from('customers')
                .select('id, name, address')
                .is('archived_at', null)
                .order('name', { ascending: true }),
            'load customer list',
          ),
          // Paged: a whole-table read that PostgREST silently caps at 1,000 rows (J34-N1;
          // `jobs_ledger` is within sight of the cap) — every customer's job count would drift.
          fetchAllRows(
            async (from, to) => ({
              data: (await withSupabaseRetry(
                async () => supabase.from('jobs_ledger').select('customer_id, last_work_date').order('id').range(from, to),
                'load customer list',
              )) as Array<{ customer_id: string | null; last_work_date: string | null }> | null,
              error: null,
            }),
            'load customer list',
          ),
          withSupabaseRetry(
            async () =>
              supabase
                .from('job_schedule_blocks')
                .select('work_date, jobs_ledger(customer_id)')
                .gte('work_date', todayKey),
            'load customer list',
          ),
        ])
        if (cancelled) return
        setCustomers(
          ((customersRaw ?? []) as CustomerRow[]).filter(
            (c) => c?.id && (scopedCustomerIds == null || scopedCustomerIds.has(c.id)),
          ),
        )
        const counts = new Map<string, number>()
        const lastWork = new Map<string, string>()
        for (const r of (jobsRaw ?? []) as Array<{ customer_id: string | null; last_work_date: string | null }>) {
          if (!r?.customer_id) continue
          counts.set(r.customer_id, (counts.get(r.customer_id) ?? 0) + 1)
          if (r.last_work_date) {
            const prev = lastWork.get(r.customer_id)
            if (!prev || r.last_work_date > prev) lastWork.set(r.customer_id, r.last_work_date)
          }
        }
        setJobCounts(counts)
        setLastWorkByCustomer(lastWork)
        const nextSched = new Map<string, string>()
        for (const r of (upcomingRaw ?? []) as Array<{
          work_date: string
          jobs_ledger: { customer_id: string | null } | null
        }>) {
          const cid = r?.jobs_ledger?.customer_id
          if (!cid || !r.work_date) continue
          const prev = nextSched.get(cid)
          if (!prev || r.work_date < prev) nextSched.set(cid, r.work_date)
        }
        setNextScheduledByCustomer(nextSched)
      } catch (e) {
        if (!cancelled) setError(recoveryFailureFromError(e, "Couldn't load customers"))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [scheduleUserId, reloadKey])

  const todayYmd = denverCalendarDayKey(Date.now())

  const filtered = useMemo((): DispatchModeCustomerListRow[] => {
    const q = search.trim().toLowerCase()
    const rows: DispatchModeCustomerListRow[] = customers
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.address ?? '').toLowerCase().includes(q))
      .map((c) => ({
        id: c.id,
        name: c.name,
        address: c.address,
        jobCount: jobCounts.get(c.id) ?? 0,
        lastWorkYmd: lastWorkByCustomer.get(c.id) ?? null,
        nextScheduledYmd: nextScheduledByCustomer.get(c.id) ?? null,
      }))
    return sortDispatchModeCustomers(rows, sort)
  }, [customers, search, sort, jobCounts, lastWorkByCustomer, nextScheduledByCustomer])

  // Empty words (punch list #184, sweep C): a search with no match offers Clear the search. With no search, Job Mode's
  // list fills from the tech's schedule, and Dispatch Mode's offers the app's own Add customer window.
  const emptyList: EmptyStateWords = search.trim()
    ? emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'customers', query: search }), { onPress: () => setSearch('') })
    : scheduleUserId
      ? { main: 'No customers yet. A customer lands here once their job is on your schedule.' }
      : newCustomerModal
        ? emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'customers', control: 'Add customer' }), {
            onPress: () => newCustomerModal.openNewCustomerModal({ onCreated: (c) => setCustomers((prev) => [...prev, { id: c.id, name: c.name, address: c.address }]) }),
          })
        : { main: emptyWords({ kind: 'make', noun: 'customers', control: 'Add customer' }).main }

  return (
    <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      {/* Title rides the sort row's dead space (v2.2277) instead of its own centered row. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }} role="group" aria-label="Sort customers">
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Sort By:</span>
          <button type="button" aria-pressed={sort === 'name'} style={sortChipBtn(sort === 'name')} onClick={() => setSort('name')}>
            Name
          </button>
          <button
            type="button"
            aria-pressed={sort === 'interacted'}
            style={sortChipBtn(sort === 'interacted')}
            onClick={() => setSort('interacted')}
          >
            Interacted
          </button>
        </div>
        <h1 style={{ margin: '0 0 0 auto', fontSize: '1.1rem', color: 'var(--text-strong)', whiteSpace: 'nowrap' }}>
          Customers
        </h1>
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name or address"
        aria-label="Search customers by name or address"
        style={{
          padding: '0.5rem 0.65rem',
          fontSize: '0.9375rem',
          border: '1px solid var(--border-strong)',
          borderRadius: 8,
        }}
      />
      {loading ? (
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>Loading customers…</p>
      ) : error ? (
        // A read is safe to repeat: when the signal returns the list reloads by itself.
        <OfflineRetryPanel failure={error} onRetry={() => setReloadKey((n) => n + 1)} surface="dispatch-customers" idempotent busy={loading} />
      ) : filtered.length === 0 ? (
        <EmptyState compact {...emptyList} />
      ) : (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            border: '1px solid var(--border)',
            borderRadius: 10,
            overflow: 'hidden',
          }}
        >
          {filtered.map((c, idx) => {
            const count = c.jobCount
            const interacted = customerLastInteractionLabel(c.lastWorkYmd, todayYmd, c.nextScheduledYmd)
            return (
              <li key={c.id} style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setSummaryCustomerId(c.id)}
                  aria-label={`Open customer ${c.name}, ${count} ${count === 1 ? 'job' : 'jobs'}${interacted ? `, last worked ${interacted}` : ''}`}
                  style={{
                    display: 'flex',
                    width: '100%',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.65rem 0.75rem',
                    border: 'none',
                    background: 'var(--surface)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: 0,
                  }}
                >
                  <span style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span
                      style={{
                        fontSize: '0.9375rem',
                        fontWeight: 600,
                        color: 'var(--text-strong)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {c.name}
                    </span>
                    {c.address ? (
                      <span
                        style={{
                          fontSize: '0.8125rem',
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {c.address}
                      </span>
                    ) : null}
                  </span>
                  {interacted ? (
                    <span
                      title={c.nextScheduledYmd ? `Scheduled ${c.nextScheduledYmd}` : `Last worked ${c.lastWorkYmd}`}
                      style={{
                        flexShrink: 0,
                        fontSize: '0.8125rem',
                        fontWeight: c.nextScheduledYmd ? 600 : 400,
                        color: c.nextScheduledYmd ? 'var(--text-blue-700)' : 'var(--text-muted)',
                      }}
                    >
                      {interacted}
                    </span>
                  ) : null}
                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: count > 0 ? 'var(--text-blue-700)' : 'var(--text-faint)',
                      background: count > 0 ? 'var(--bg-blue-tint)' : 'var(--bg-subtle)',
                      borderRadius: 999,
                      padding: '0.15rem 0.55rem',
                    }}
                  >
                    {count} {count === 1 ? 'job' : 'jobs'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {summaryCustomerId ? (
        <CustomerSummaryModal customerId={summaryCustomerId} onClose={() => setSummaryCustomerId(null)} />
      ) : null}
    </div>
  )
}
