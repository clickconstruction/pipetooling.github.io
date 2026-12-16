import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { effectiveJobLedgerNumber } from '../../lib/ledgerDisplayPrefixes'
import { isZzTestJob } from '../../lib/jobs/zzTestJobSweep'
import { lienFindMatch } from '../../lib/jobs/lienDeskFind'
import { sentCopyDoor, sentCopyFrameHtml } from '../../lib/sent/sentCopies'
import { openSentCopy, SENT_COPIES_BUCKET } from '../../lib/sent/sentCopiesIo'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { LienDeskData } from '../../lib/jobs/lienDeskData'
import { LienFindMarked } from './LienDeskFindBox'

type Job = { id: string; hcp_number: string; click_number: string | null; job_name: string | null; customer_name: string | null; job_address: string | null }
type Copy = { id: string; kind: string; title: string; job_ids: string[] | null; copy_path: string | null; copy_type: string; sent_at: string; how: string }
type Paper = { kind: 'Notice' | 'Affidavit' | 'Retainage'; status: string }
type Hit = { id: string; title: string; copies: Copy[]; papers: Paper[] }

function currentPapers(data: LienDeskData | null) {
  const index = new Map<string, Paper[]>()
  const add = (id: string, kind: Paper['kind'], status: string | undefined) => {
    if (!status || status === 'sent' || status === 'missed') return
    const label = status === 'approved' ? 'Approved version · check before use' :
      status === 'held' ? 'On hold' : status === 'awaiting_approval' ? 'Awaiting approval' : 'Review draft'
    index.set(id, [...(index.get(id) ?? []), { kind, status: label }])
  }
  for (const e of data?.queue.entries ?? []) add(e.jobId, 'Notice', e.item?.status)
  for (const e of data?.affidavits.entries ?? []) add(e.jobId, 'Affidavit', e.item?.status)
  for (const e of data?.retainage.entries ?? []) add(e.jobId, 'Retainage', e.item?.status)
  return index
}

async function pages<T>(read: (from: number, to: number) => Promise<T[] | null>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const part = await read(rows.length, rows.length + 499)
    if (!part) throw new Error('Missing search results.')
    rows.push(...part)
    if (part.length < 500) return rows
  }
}

// Only fetch the index while searching. The page's job window fetches the current draft on demand.
async function readIndex(hideTest: boolean) {
  const jobs = await pages<Job>((from, to) => withSupabaseRetry(() => supabase.from('jobs_ledger')
    .select('id,hcp_number,click_number,job_name,customer_name,job_address').order('id').range(from, to), 'Find lien jobs'))
  const visible = jobs.filter((j) => !hideTest || !isZzTestJob(j))
  const ids = new Set(visible.map((j) => j.id))
  const copies = new Map<string, Copy[]>()
  let failure = ''
  try {
    const saved = await pages<Copy>((from, to) => withSupabaseRetry(() => supabase.from('sent_documents')
      .select('id,kind,title,job_ids,copy_path,copy_type,sent_at,how').or('kind.like.lien_*,kind.eq.demand_letter').order('sent_at', { ascending: false }).order('id').range(from, to), 'Find saved lien copies'))
    for (const c of saved) {
      if (!c.job_ids?.every((id) => ids.has(id))) continue
      for (const id of c.job_ids) {
        if (!copies.has(id)) copies.set(id, [])
        copies.get(id)!.push(c)
      }
    }
  } catch (e) { failure = formatErrorMessage(e, 'Saved copies could not be read.') }
  return { visible, copies, failure }
}

function findLienDocuments(index: Awaited<ReturnType<typeof readIndex>>, current: Map<string, Paper[]>, words: readonly string[]): Hit[] {
  return index.visible.flatMap((j) => {
    const papers = current.get(j.id) ?? []
    const copies = index.copies.get(j.id) ?? []
    const title = [effectiveJobLedgerNumber(j.hcp_number, j.click_number), j.job_name, j.customer_name, j.job_address].filter(Boolean).join(' · ')
    const shown = [title, j.hcp_number, j.click_number ?? '', 'Demand letter', ...papers.map((p) => p.kind + ' ' + p.status), ...copies.map((c) => c.title + ' ' + c.kind.replace(/_/g, ' '))]
    return lienFindMatch({ shown, hidden: [] }, words).ok ? [{ id: j.id, title, copies, papers }] : []
  })
}

function isPage(c: Copy) {
  return sentCopyDoor({ copyType: c.copy_type, copyPath: c.copy_path }) === 'page'
}

const link = { minHeight: 44, background: 'transparent', border: 0, padding: '0 8px', color: 'var(--text-link)', cursor: 'pointer', fontWeight: 600 }

export default function LienTodoSearch({ words, hideTest, demand, job, data, paper }: {
  data: LienDeskData | null; paper: (id: string, kind: Paper['kind']) => void
  words: readonly string[]; hideTest: boolean; demand: (id: string) => void; job: (id: string) => void
}) {
  const [index, setIndex] = useState<Awaited<ReturnType<typeof readIndex>> | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [limit, setLimit] = useState(12)
  useEffect(() => {
    let active = true
    setIndex(null)
    setError('')
    const timer = setTimeout(() => {
      void readIndex(hideTest).then((r) => { if (active) setIndex(r) }, (e) => {
        if (active) setError(formatErrorMessage(e, 'Job search failed.'))
      })
    }, 200)
    return () => { active = false; clearTimeout(timer) }
  }, [hideTest, attempt])
  const results = index ? findLienDocuments(index, currentPapers(data), words) : []
  const view = async (c: Copy, download: boolean) => {
    if (!c.copy_path) return
    try {
      if (!download) {
        if (!await openSentCopy({ copyPath: c.copy_path, copyType: c.copy_type }, c.title)) throw new Error('Could not open the copy. Check popup settings.')
        return
      }
      const path = c.copy_path
      const blob = await withSupabaseRetry(() => supabase.storage.from(SENT_COPIES_BUCKET).download(path), 'Download saved copy')
      if (!blob) throw new Error('The saved copy is missing.')
      const a = document.createElement('a')
      const html = isPage(c)
      const file = html ? new Blob([sentCopyFrameHtml(await blob.text(), c.title)], { type: 'text/html;charset=utf-8' }) : blob
      a.href = URL.createObjectURL(file)
      a.download = 'lien-copy-' + calendarYmdInAppTzFromIso(c.sent_at) + (html ? '.html' : '.pdf')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch (e) { setError(formatErrorMessage(e, 'Cannot open this copy.')) }
  }
  return <section aria-label="All jobs and documents" style={{ padding: '8px 14px', overflowWrap: 'anywhere', background: 'var(--surface)' }}>
    <strong>All jobs and documents · any date</strong>
    <div role="status">{index ? results.length ? results.length + (results.length === 1 ? ' matching job' : ' matching jobs') : index.failure ? 'No job name matched. Document search is incomplete.' : 'Nothing matched in the job index. Try a shorter name or job number.' : !error ? 'Searching jobs and saved copies…' : ''}</div>
    {error || index?.failure ? <div role="alert">Search incomplete. {error || index?.failure} <button type="button" style={link} onClick={() => setAttempt(attempt + 1)}>Retry</button></div> : null}
    {results.slice(0, limit).map((r) => <div key={r.id} style={{ paddingBlock: 8, borderTop: '1px solid var(--border)' }}>
      <strong><LienFindMarked text={r.title} words={words} /></strong>
      <div><button type="button" style={link} onClick={() => demand(r.id)}>Demand letter · Preview / Download PDF</button> Review draft
        <button type="button" style={link} onClick={() => job(r.id)}>Open job</button></div>
      {r.papers.map((p) => <div key={p.kind}><button type="button" style={link} onClick={() => paper(r.id, p.kind)}>Review {p.kind}</button>{p.status}</div>)}
      {r.copies.map((c) => <div key={c.id}>{c.title} · {c.how === 'print' ? 'Printed copy' : 'Recorded copy'} · {calendarYmdInAppTzFromIso(c.sent_at)}
        {c.copy_path ? <><button type="button" style={link} onClick={() => void view(c, false)}>Preview copy</button>
          {isPage(c) || c.copy_type === 'application/pdf' || /\.pdf$/i.test(c.copy_path) ? <button type="button" style={link} onClick={() => void view(c, true)}>{isPage(c) ? 'Download copy' : 'Download PDF'}</button> : null}</> : ' · File unavailable'}
      </div>)}
    </div>)}
    {results.length > limit ? <button type="button" style={link} onClick={() => setLimit(limit + 12)}>Show more jobs</button> : null}
  </section>
}
