import { LEGAL_PORTAL_STAGES } from '../../../supabase/functions/_shared/legalStages'
import { calendarYmdInAppTzFromIso, endOfYmdInAppTzMs, startOfYmdInAppTzMs } from '../../utils/dateUtils'

export type ArchiveView = 'all' | 'communications' | 'evidence'
export type ArchiveScope = { job_ids: string[]; sources: string[] }
export type ArchiveFile = {
  part_id: string
  name: string
  mime_type: string
  content_base64?: string
  sha256?: string
  text?: string
  pages?: string[]
  available?: boolean
  page_count?: number
}
export type ArchiveItem = {
  id: string
  job_id: string
  source: string
  source_id: string
  thread_id?: string
  channel: string
  direction: string
  sent_at: string
  sender: string
  recipients: string[]
  subject: string
  page_hits?: { part_id: string; page: number }[]
  body?: string
  files?: ArchiveFile[]
  rfc_message_id?: string
  in_reply_to?: string
  original_base64?: string
  fidelity: string
  digest?: string
  evidence?: { id: string; title: string; explanation: string; part_id?: string; event_id?: string; dated_on?: string }[]
}
export type ArchivePage = ArchiveScope & { items: ArchiveItem[]; total: number; coverage?: unknown }
export type ArchiveFilters = {
  view: ArchiveView
  q: string
  job_id: string
  sender: string
  from: string
  to: string
  channel: string
  direction: string
  has_attachment: string
  in_evidence: string
}
export const initialFilters = (view: ArchiveView, job_id = ''): ArchiveFilters => ({
  view,
  job_id,
  q: '',
  sender: '',
  from: '',
  to: '',
  channel: '',
  direction: '',
  has_attachment: '',
  in_evidence: '',
})
export const pageSize = 25

export function archiveQuery(filters: ArchiveFilters, offset: number) {
  const query: Record<string, string | boolean | number> = { limit: pageSize, offset }
  for (const [key, raw] of Object.entries(filters)) {
    const value = raw.trim()
    if (!value) continue
    if (key === 'from' || key === 'to')
      query[key] = new Date(key === 'from' ? startOfYmdInAppTzMs(value) : endOfYmdInAppTzMs(value)).toISOString()
    else if (key === 'has_attachment' || key === 'in_evidence') query[key] = value === 'yes'
    else query[key] = value
  }
  return query
}

// A provider thread id is local to its source. Never expand a selection to another job.
export function threadKey(item: ArchiveItem) {
  return JSON.stringify([item.job_id, item.source, item.thread_id || null, item.thread_id ? null : item.id])
}

export function archiveGroups(items: ArchiveItem[], threads: boolean) {
  const groups = new Map<string, ArchiveItem[]>()
  for (const item of [...items].sort((a, b) => Date.parse(a.sent_at) - Date.parse(b.sent_at))) {
    const key = threads ? threadKey(item) : calendarYmdInAppTzFromIso(item.sent_at)
    const group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }
  return Array.from(groups.values())
}

// This is a reading aid only. The complete, unmodified message stays visible before filing.
export function messageParts(body = '') {
  const at = body.search(/^(?:>+|On .+ wrote:|\s*-{2,}\s*(?:Forwarded message|Original Message)|Begin forwarded message:)/im)
  return at < 0 ? ([body, ''] as const) : ([body.slice(0, at), body.slice(at)] as const)
}

export type ExhibitDraft = { title: string; explanation: string; dated_on: string; event_id: string; part_id: string }
export function archiveSelections(items: ArchiveItem[], draft: ExhibitDraft) {
  if (!items.length || !draft.title.trim() || !draft.explanation.trim() || !draft.dated_on) throw new Error('Incomplete selection')
  if (draft.part_id && (items.length !== 1 || !items[0]?.files?.some((file) => file.part_id === draft.part_id))) throw new Error('Unknown part')
  return items.map((item, i) => ({
    id: item.id,
    ...(draft.part_id ? { part_id: draft.part_id } : {}),
    title: draft.title.trim() + (items.length > 1 ? ' · ' + (i + 1) : ''),
    explanation: draft.explanation.trim(),
    dated_on: draft.dated_on,
    ...(draft.event_id ? { event_id: draft.event_id } : {}),
  }))
}

export function sourceKeys(input: string) {
  return [
    ...new Set(
      input
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (/^gmail:/i.test(s) ? s.toLowerCase() : s)),
    ),
  ]
}

// Navigation only. The database separately enforces archive membership,
// permission for every selected job, and each source's live grants.
export type PreservationAccount = { id: string; stage: string; closed_at: string | null; kind?: string; payer_key: string }
export function preservationStage(stage: string) {
  return stage === 'review' || stage === 'in_house' || stage === 'pulled' || LEGAL_PORTAL_STAGES.includes(stage)
}

export function canOfferPreservation(m: PreservationAccount) {
  return (!m.kind || m.kind === 'account') && /^(c|n):./.test(m.payer_key) && !m.closed_at && preservationStage(m.stage)
}
