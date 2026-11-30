/**
 * The reads and the write behind a GC's levels for a job (punch list #456, step 4): the picks that keep a job
 * (`document_builder_picks.about_job_id`), the office's answers (`job_paper_level_answers`) and the one function that
 * answers (`job_paper_levels_decide`), all from `20261130072500_job_paper_level_answers.sql`. One interface, so the
 * review's smoke hands it a fake; one implementation on the app's client. The database decides every rule: who may
 * answer, which picks still wait, and that kept levels are whole against the paper's list. Row security decides who
 * reads, so a caller it turns away reads no picks and no job waits for them.
 *
 * Browser io, not pure. The rows' shape and words are `gcLevels.ts`.
 */
import { supabase } from '../supabase'
import { checkSupabaseError, withSupabaseRetry } from '../../utils/errorHandling'
import type { PaperPicks } from '../contracts/paperSettings'
import { supabaseJobPaperSettingsIo, type BookSettingsPaper } from '../jobs/jobPaperSettingsIo'
import { readPaperDef } from './definition'
import type { PaperDef } from './documentBuilder'
import { readDocumentBuilders } from './documentBuildersIo'
import { gcLevelsAnswerFrom, gcLevelsByJob, gcLevelsPicksFrom, type GcLevelsAnswer, type GcLevelsPicks, type JobGcLevels } from './gcLevels'

export interface GcLevelsIo {
  /** Each job's newest picks from this builder, with the answer that stands. Pass a job to read that job alone. */
  readByJob(builderKey: string, jobId?: string): Promise<Map<string, JobGcLevels>>
  /** The builder as published now, which names the topics and levels a GC saw. Null before its first publish. */
  readBuilder(builderKey: string): Promise<{ def: PaperDef; revision: number } | null>
  /** The Contract library paper the levels go on, with its settings list. Null when it is gone or has no list. */
  readBookPaper(bookDocumentId: string): Promise<BookSettingsPaper | null>
  /** Keep the levels, as the office left them, on a Contract library paper. It requires nothing of anyone. */
  keep(picksId: string, bookDocumentId: string, picks: PaperPicks, basis: string | null): Promise<void>
  /** Decline the levels, with why. */
  decline(picksId: string, why: string | null): Promise<void>
}

type Row = Record<string, unknown>
/** The newest picks read for one builder's list. A builder with more waits on a paging read, which nothing needs yet. */
const PICKS_READ = 1000

async function readPicks(jobId: string | undefined): Promise<Row[]> {
  // The column and the answers' table are newer than the generated types, so both are read loosely and checked by
  // `gcLevelsPicksFrom` and `gcLevelsAnswerFrom`.
  const rows = (await withSupabaseRetry(() => {
    const q = supabase.from('document_builder_picks' as never).select('id, send_id, about_job_id, revision, settings, sent_at' as never)
    const scoped = jobId ? q.eq('about_job_id' as never, jobId as never) : q.not('about_job_id' as never, 'is', null)
    return scoped.order('sent_at' as never, { ascending: false }).limit(PICKS_READ) as never
  }, "read the GCs' levels")) as unknown as Row[] | null
  return rows ?? []
}

export const supabaseGcLevelsIo: GcLevelsIo = {
  async readByJob(builderKey, jobId) {
    const rows = await readPicks(jobId)
    if (rows.length === 0) return new Map()
    const sendIds = [...new Set(rows.map((r) => r.send_id).filter((id): id is string => typeof id === 'string'))]
    const sends = (await withSupabaseRetry<Array<{ id: string; builder_key: string; customer_id: string | null }>>(() => supabase.from('document_builder_sends').select('id, builder_key, customer_id').in('id', sendIds), 'read the sends to GCs')) ?? []
    const customerIds = [...new Set(sends.map((s) => s.customer_id).filter((id): id is string => typeof id === 'string'))]
    const customers = customerIds.length ? ((await withSupabaseRetry<Array<{ id: string; name: string | null }>>(() => supabase.from('customers').select('id, name').in('id', customerIds), 'read the GCs')) ?? []) : []
    const sendOf = new Map(sends.map((s) => [s.id, { builderKey: s.builder_key, customerName: customers.find((c) => c.id === s.customer_id)?.name ?? '' }]))
    const picks: GcLevelsPicks[] = rows.flatMap((r) => {
      const p = gcLevelsPicksFrom(r, typeof r.send_id === 'string' ? (sendOf.get(r.send_id) ?? null) : null)
      return p ? [p] : []
    })
    if (picks.length === 0) return new Map()
    const answerRows = (await withSupabaseRetry(
      () =>
        supabase
          .from('job_paper_level_answers' as never)
          .select('id, picks_id, job_id, answer, book_document_id, settings, basis, decline_why, decided_by_name, decided_at, undone_at' as never)
          .in('picks_id' as never, picks.map((p) => p.id) as never)
          .is('undone_at' as never, null) as never,
      "read the answers to the GCs' levels",
    )) as unknown as Row[] | null
    const answers: GcLevelsAnswer[] = (answerRows ?? []).flatMap((r) => {
      const a = gcLevelsAnswerFrom(r)
      return a ? [a] : []
    })
    return gcLevelsByJob(picks, answers, builderKey)
  },
  async readBuilder(builderKey) {
    const record = (await readDocumentBuilders()).get(builderKey)
    if (!record || record.revision < 1) return null
    const parsed = readPaperDef(record.published)
    return parsed.ok ? { def: parsed.def, revision: record.revision } : null
  },
  readBookPaper(bookDocumentId) {
    return supabaseJobPaperSettingsIo.readBookPaper(bookDocumentId)
  },
  async keep(picksId, bookDocumentId, picks, basis) {
    const res = await supabase.rpc('job_paper_levels_decide' as never, { p_picks_id: picksId, p_keep: true, p_book_document_id: bookDocumentId, p_settings: picks, p_basis: basis } as never)
    checkSupabaseError(res, 'keep the levels')
  },
  async decline(picksId, why) {
    const res = await supabase.rpc('job_paper_levels_decide' as never, { p_picks_id: picksId, p_keep: false, p_why: why } as never)
    checkSupabaseError(res, "decline the GC's levels")
  },
}
