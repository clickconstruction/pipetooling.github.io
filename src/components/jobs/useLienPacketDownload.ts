import { useEffect, useRef, useState } from 'react'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { supabase } from '../../lib/supabase'
import type { LienCandidate, LienDailyPlan } from '../../lib/jobs/lienDaily'
import type { LienDeskData } from '../../lib/jobs/lienDeskData'
import { lienRunReadyPacket } from '../../lib/jobs/lienRunPacket'
import { lienRunStackHtml, lienStackDividerWords } from '../../lib/jobs/lienRunStack'
import { lienLeftOutStandings } from '../../lib/jobs/lienLeftOut'
import { readLienLeftOut } from '../../lib/jobs/lienLeftOutIo'
import { demandDate } from '../../lib/jobsDocuments/demandDate'
import type { LienRunPrintHookInput } from './useLienRunPrint'
import { useLienRunEnclosures } from './useLienRunEnclosures'

type Input = Pick<LienRunPrintHookInput, 'issuer' | 'stripeMode' | 'todayYmd' | 'affidavitsRun' | 'onChanged'> & {
  plan: LienDailyPlan | null
  data: LienDeskData | null
  through: string
  pending: boolean
  missing: string[]
  account: string | null
}
type Request = { before: LienDeskData; candidates: LienCandidate[]; through: string; account: string | null }

async function currentItems(candidates: LienCandidate[], through: string) {
  const left = lienLeftOutStandings(await readLienLeftOut(), through)
  const valid = new Set<string>()
  for (let i = 0; i < candidates.length; i += 50) {
    const part = candidates.slice(i, i + 50)
    const items = await withSupabaseRetry(() => supabase.from('job_lien_desk_items')
      .select('id,job_id,kind,updated_at,status,voided_at,printed_at,signed_fields_hash')
      .in('id', part.map((c) => c.item.id)), 'Verify packet versions')
    for (const { key, item } of part) {
      if (!left.has(key) && items?.some((v) => v.id === item.id && v.job_id === item.job_id && v.kind === item.kind &&
        v.status === 'approved' && !v.voided_at && !v.printed_at && v.updated_at === item.updated_at &&
        v.signed_fields_hash === item.signed_fields_hash)) valid.add(key)
    }
  }
  return valid
}

// Rebuild from a fresh desk read, then check the exact approved items again after assembling the documents.
// A download deliberately never enters the printing or sent-copy paths.
export function useLienPacketDownload(input: Input) {
  const [request, setRequest] = useState<Request | null>(null)
  const [report, setReport] = useState<string[]>([])
  const [jobs, setJobs] = useState<{ jobId: string }[]>([])
  const enclosures = useLienRunEnclosures(jobs, input.stripeMode, jobs.length > 0)
  const running = useRef<Request | null>(null)
  const { data, plan, through, pending, missing, account } = input
  useEffect(() => {
    setReport([])
    setRequest(null)
    running.current = null
    return () => { running.current = null }
  }, [through, account])
  const start = () => {
    if (request || !data || !plan?.eligible.length || missing.length || pending) return
    const candidates = plan.eligible
    setReport([])
    setJobs(candidates.filter((c) => c.notice).map((c) => ({ jobId: c.item.job_id })))
    setRequest({ before: data, candidates, through, account })
    input.onChanged()
  }
  useEffect(() => {
    if (!request) return
    const timer = setTimeout(() => {
      running.current = null
      setRequest(null)
      setReport(['Checks timed out. Refresh and try again.'])
    }, 90000)
    return () => clearTimeout(timer)
  }, [request])
  useEffect(() => {
    if (!request || request.through !== through || request.account !== account || !plan || !data || data === request.before || pending || running.current === request || (jobs.length && !enclosures.read)) return
    running.current = request
    const build = async () => {
      if (missing.length) throw new Error('Incomplete checks · ' + missing.join(', '))
      const notes: string[] = []
      const candidates = request.candidates.flatMap((prior) => {
        const next = plan.eligible.find((v) => v.key === prior.key && v.item.id === prior.item.id && v.version === prior.version)
        if (!next || (next.notice && !enclosures.invoiceDocsByJob[next.item.job_id])) {
          const label = request.before.jobsById[prior.item.job_id]?.job_name || prior.notice?.label || prior.key
          notes.push(label + ' · ' + (plan.reasons.get(prior.key) ?? (next ? 'Bill read failed' : 'Version, amount, destination or readiness changed')))
          return []
        }
        return [next]
      })
      const affidavits = candidates.filter((c) => !c.notice)
      const batch = affidavits.length ? await input.affidavitsRun({ jobIds: new Set(affidavits.map((c) => c.item.job_id)), leftOut: [] }) : null
      for (const c of affidavits) if (!batch?.copies.some((copy) => copy.filing.jobIds?.includes(c.item.job_id))) notes.push((data.jobsById[c.item.job_id]?.job_name || c.key) + ' · affidavit review required')
      const notices = candidates.flatMap((c) => c.notice ? [c.notice] : [])
      const packet = notices.length ? lienRunReadyPacket({ notices, issuer: input.issuer, todayYmd: input.todayYmd, enclosures }) : null
      if (notices.some((n) => !packet?.stampIds.includes(n.itemId))) throw new Error('Recipient checks changed. Review the envelopes and try again.')
      const count = notices.length + (batch?.copies.length ?? 0)
      if (!count) return ['Nothing eligible after recheck.', ...notes]
      const html = lienRunStackHtml({ noticesHtml: packet?.html ?? null, affidavitsHtml: batch?.html ?? null,
        divider: lienStackDividerWords({ notices: notices.length, affidavits: batch?.copies.length ?? 0, dayWords: demandDate(input.todayYmd) }), title: 'Lien packets through ' + through })
      if (!html) throw new Error('Could not combine these packets.')
      const valid = await currentItems(candidates, through)
      const moved = candidates.filter((c) => !valid.has(c.key))
      if (moved.length) return ['Download stopped. Refresh to rebuild the stack.', ...moved.map((c) => (data.jobsById[c.item.job_id]?.job_name || c.key) + ' · approval or version changed'), ...notes]
      if (running.current !== request) return []
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      a.download = 'lien-packets-' + through + '.html'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
      return [String(count) + (count === 1 ? ' packet' : ' packets') + ' prepared. Nothing marked printed, mailed or filed.', ...notes]
    }
    void build().catch((e) => [formatErrorMessage(e, 'Download failed.')]).then((messages) => {
      if (running.current === request) { setReport(messages); setRequest(null) }
    })
  }, [request, account, through, data, pending, plan, input, enclosures, jobs.length, missing])
  return { start, busy: Boolean(request), report }
}
