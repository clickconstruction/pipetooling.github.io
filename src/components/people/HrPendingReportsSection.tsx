import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { useAuth } from '../../hooks/useAuth'
import { recordNavClick } from '../../lib/navClickTelemetry'
import {
  AGING_ITEM_OPENED_CONTROL,
  ageChipStyle,
  agingItemOpenedTarget,
  describeAge,
  HR_PENDING_REPORT_AGE,
  shouldRecordAgingOpen,
} from '../../lib/ageState'
import {
  formatHrReportWhen,
  isFieldWriteUp,
  pendingReportFactLines,
  reportCountsLine,
  sortPendingReportsOldestFirst,
  summarizePendingReportAging,
  type PendingReportSeen,
} from '../../lib/people/hrPendingReports'
import { filedWords, filePersonReport, PENDING_REPORT_COLUMNS } from '../../lib/people/hrPendingReportsIo'
import { loadReportPhotos, type ReportPhoto } from '../../lib/people/writeUpPhotosIo'
import { photoCountWords } from '../../lib/people/writeUpPhotos'
import { formatDenverTimeOnly } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { writeUpKindLabel } from '../../lib/people/writeUp'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'

/**
 * People → HR → "Pending reports" (v2.2235): the queue of field reports
 * masters/devs wrote from their Dashboard, waiting to be folded into a
 * person's HR file.
 *
 * Filing calls file_person_report, which appends an ordinary (append-only)
 * person_file_entries row dated when the thing HAPPENED and labeled with the
 * reporter — then marks the report filed. Dismissing keeps the text and a
 * required reason; nothing is deleted. The whole section hides when the queue
 * is empty, so the tab doesn't carry a permanent empty box.
 *
 * Oldest first with an age chip (journey-map #40): the report that has waited
 * eleven days leads the list and reads red, not gray under this morning's.
 *
 * A write-up sent from the Dashboard's Write someone up sheet (punch list #410) carries its facts: the kind as a chip,
 * then the time, the job, who wrote it and how soon, whether they were on the clock there, who saw it and whether the
 * person was told, one fact a line. Filing writes those facts into the entry ahead of the writer's own words.
 */

export type PendingReport = {
  id: string
  subject_person_id: string
  author_name: string
  occurred_date: string
  content: string
  created_at: string
  author_user_id?: string | null
  kind?: string | null
  job_label?: string | null
  occurred_time?: string | null
  author_role?: string | null
  author_saw_it?: boolean | null
  author_on_job?: boolean | null
  seen_by?: PendingReportSeen[] | null
  talked_to_person?: boolean | null
  adds_to?: string | null
  pressed_at?: string | null
  press_id?: string | null
}

type YearRow = { id: string; author_user_id: string | null; subject_person_id: string; status: string }

export function HrPendingReportsSection({
  nameForPerson,
  onOpenPerson,
  onFiled,
  reloadKey = 0,
  collapsed = false,
  onExpand,
}: {
  nameForPerson: (personId: string) => string
  onOpenPerson: (personId: string) => void
  onFiled: () => void
  /** Bump to read the queue again — a report filed from a person's own line, say. */
  reloadKey?: number
  /** One line with the counts instead of the cards (a person's file is open below); `onExpand` opens the cards. */
  collapsed?: boolean
  onExpand?: () => void
}) {
  const { showToast } = useToastContext()
  const { user: authUser, role } = useAuth()
  const phone = useNarrowViewport640()
  const [rows, setRows] = useState<PendingReport[] | null>(null)
  const [year, setYear] = useState<YearRow[]>([])
  /** A write-up's photos by its press (PR 5): the dev looks at them here before filing. */
  const [photos, setPhotos] = useState<Map<string, ReportPhoto[]>>(new Map())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dismissId, setDismissId] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('person_reports')
      .select(PENDING_REPORT_COLUMNS)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
    if (error) {
      setRows([])
      return
    }
    const pending = sortPendingReportsOldestFirst((data ?? []) as unknown as PendingReport[])
    setRows(pending)
    // The photos are a help on the card, never a need: a read that fails leaves the cards without them.
    void loadReportPhotos(pending.map((r) => r.press_id ?? ''))
      .then((found) => {
        const byPress = new Map<string, ReportPhoto[]>()
        for (const p of found) byPress.set(p.press_id, [...(byPress.get(p.press_id) ?? []), p])
        setPhotos(byPress)
      })
      .catch(() => setPhotos(new Map()))
    // This year's reports, for the one line that says how many the writer has sent and how many stand about the person.
    // The line is a help, never a need: a read that fails leaves the cards as they are, without it.
    try {
      const { data: yearRows } = await supabase
        .from('person_reports')
        .select('id, author_user_id, subject_person_id, status')
        .gte('created_at', `${new Date().getFullYear()}-01-01T00:00:00Z`)
      setYear((yearRows ?? []) as YearRow[])
    } catch {
      setYear([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, reloadKey])

  if (rows == null || rows.length === 0) return null

  const aging = summarizePendingReportAging(rows, 0)
  // Rows are oldest-first, so the head of the list is the oldest report.
  const oldestAge = describeAge(rows[0]!.created_at, undefined, HR_PENDING_REPORT_AGE)

  if (collapsed) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem', padding: '0.45rem 0.75rem', border: `1px solid ${oldestAge?.state === 'red' ? 'var(--border-red)' : oldestAge?.state === 'amber' ? 'var(--border-amber)' : 'var(--border)'}`, borderRadius: 8, background: 'var(--surface)' }}>
        <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>Pending reports</span>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: 999, background: 'var(--bg-subtle)', color: 'var(--text-amber-700)' }}>{rows.length} waiting</span>
        {aging && aging.oldestAgeDays > 0 ? (
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: ageChipStyle(oldestAge?.state ?? 'fresh').color }}>
            oldest {aging.oldestAgeDays} {aging.oldestAgeDays === 1 ? 'day' : 'days'}
          </span>
        ) : null}
        {/* Finding 539: the press says the queue is folded, and stands a thumb tall on a phone, where it stood 27 px. */}
        <button type="button" aria-expanded={false} onClick={onExpand} style={{ ...(phone ? { minHeight: 44 } : null), marginLeft: 'auto', font: 'inherit', fontSize: '0.76rem', fontWeight: 650, padding: '0.2rem 0.6rem', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-link)', cursor: 'pointer' }}>
          Show the queue
        </button>
      </div>
    )
  }

  function openPerson(r: PendingReport) {
    const age = describeAge(r.created_at, undefined, HR_PENDING_REPORT_AGE)
    if (age && shouldRecordAgingOpen(age.state)) {
      recordNavClick(authUser?.id, role, AGING_ITEM_OPENED_CONTROL, agingItemOpenedTarget('hr-pending-report', age.days, age.state))
    }
    onOpenPerson(r.subject_person_id)
  }

  async function file(r: PendingReport) {
    const id = r.id
    setBusyId(id)
    // A write-up is filed with its facts ahead of the writer's words; an older report takes the function's own preamble.
    const filed = await filePersonReport(id, nameForPerson(r.subject_person_id), r, authUser?.id ?? null)
    if (filed.error) showToast(formatErrorMessage(filed.error, 'The report was not filed.'), 'error')
    else {
      showToast(filedWords(filed, 'Filed as a dated entry on their record.'), filed.photos.kind === 'failed' ? 'error' : 'success')
      onFiled()
    }
    await load()
    setBusyId(null)
  }

  async function dismiss(id: string) {
    if (reason.trim() === '') return
    setBusyId(id)
    const { error } = await supabase.rpc('dismiss_person_report', { p_report_id: id, p_reason: reason.trim() })
    if (error) showToast(`Could not dismiss: ${error.message}`, 'error')
    else showToast('Dismissed — the report and your reason are kept.', 'success')
    setDismissId(null)
    setReason('')
    await load()
    setBusyId(null)
  }

  const btn = (primary: boolean): React.CSSProperties => ({
    font: 'inherit',
    fontSize: '0.8125rem',
    fontWeight: 650,
    minHeight: 44,
    padding: '0 0.8rem',
    borderRadius: 8,
    border: primary ? 'none' : '1px solid var(--border)',
    background: primary ? '#2563eb' : 'transparent',
    color: primary ? '#fff' : 'var(--text-link)',
    cursor: 'pointer',
  })

  return (
    <div style={{ marginBottom: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.4rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Pending reports</h3>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: 999, background: 'var(--bg-subtle)', color: 'var(--text-amber-700)' }}>
          {rows.length} waiting
        </span>
        {aging && aging.oldestAgeDays > 0 ? (
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: ageChipStyle(oldestAge?.state ?? 'fresh').color }}>
            oldest {aging.oldestAgeDays} {aging.oldestAgeDays === 1 ? 'day' : 'days'}
          </span>
        ) : null}
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          written from the field, oldest first — filing appends a dated entry on that person’s record
        </span>
      </div>

      {rows.map((r) => {
        const age = describeAge(r.created_at, undefined, HR_PENDING_REPORT_AGE)
        const subject = nameForPerson(r.subject_person_id)
        const facts = pendingReportFactLines(r, subject)
        return (
        <div key={r.id} data-pending-report={r.id} style={{ border: `1px solid ${age?.state === 'red' ? 'var(--border-red)' : age?.state === 'amber' ? 'var(--border-amber)' : 'var(--border)'}`, borderRadius: 8, padding: '0.65rem 0.75rem', marginBottom: '0.5rem', background: 'var(--surface)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>About {subject}</span>
              {isFieldWriteUp(r) ? (
                <span data-report-kind style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.08rem 0.5rem', borderRadius: 999, background: 'var(--bg-muted)', color: 'var(--text-700)', whiteSpace: 'nowrap' }}>{writeUpKindLabel(r.kind)}</span>
              ) : null}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: '0.4rem', flexWrap: 'wrap' }}>
              {age ? (
                <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.08rem 0.45rem', borderRadius: 7, whiteSpace: 'nowrap', ...ageChipStyle(age.state) }}>
                  {age.label}
                </span>
              ) : null}
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{formatHrReportWhen(r)}</span>
            </span>
          </div>
          {facts.length > 0 ? (
            <div data-report-facts style={{ margin: '0.5rem 0 0' }}>
              <ValueLines>
                {facts.map((f) => (
                  <ValueLine key={f.label} label={f.label}>
                    <WorkedOutValue>{f.value}</WorkedOutValue>
                  </ValueLine>
                ))}
              </ValueLines>
            </div>
          ) : null}
          <p style={{ fontSize: '0.85rem', color: 'var(--text-700)', margin: '0.45rem 0 0', whiteSpace: 'pre-wrap', borderLeft: '3px solid var(--border)', paddingLeft: '0.65rem' }}>
            {r.content}
          </p>
          {(photos.get(r.press_id ?? '') ?? []).length > 0 ? (
            <div data-report-photos style={{ marginTop: '0.5rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>{photoCountWords((photos.get(r.press_id ?? '') ?? []).length)}, taken on the writer’s phone</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {(photos.get(r.press_id ?? '') ?? []).map((p, i) =>
                  p.url ? (
                    <a key={p.id} href={p.url} target="_blank" rel="noreferrer" title={`Taken ${formatDenverTimeOnly(Date.parse(p.taken_at))}`} style={{ display: 'block', lineHeight: 0 }}>
                      <img src={p.url} alt={`Photo ${i + 1} of the write-up`} style={{ width: 112, height: 112, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-strong)' }} />
                    </a>
                  ) : null,
                )}
              </div>
            </div>
          ) : null}
          {facts.length > 0 ? (
            <p data-report-counts style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.45rem 0 0' }}>
              {reportCountsLine({ id: r.id, author_user_id: r.author_user_id ?? null, subject_person_id: r.subject_person_id, author_name: r.author_name }, year, subject)}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.6rem', alignItems: 'center' }}>
            <button type="button" style={btn(true)} disabled={busyId === r.id} onClick={() => void file(r)}>
              {busyId === r.id ? 'Filing…' : `File to ${subject}’s record`}
            </button>
            <button type="button" style={btn(false)} onClick={() => openPerson(r)}>
              Open their file
            </button>
            <button type="button" style={btn(false)} onClick={() => { setDismissId(dismissId === r.id ? null : r.id); setReason('') }}>
              Dismiss…
            </button>
          </div>
          {dismissId === r.id ? (
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why is this not going on the record?"
                style={{ flex: '1 1 220px', font: 'inherit', fontSize: '0.8rem', padding: '0.3rem 0.5rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', color: 'inherit' }}
              />
              <button type="button" style={{ ...btn(false), color: 'var(--text-red-600)' }} disabled={reason.trim() === '' || busyId === r.id} onClick={() => void dismiss(r.id)}>
                Confirm dismiss
              </button>
            </div>
          ) : null}
        </div>
        )
      })}
    </div>
  )
}
