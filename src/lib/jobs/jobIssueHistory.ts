import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

export const issueKinds = {
  note: 'Note',
  decision: 'Decision',
  follow_up: 'Next step',
  resolved: 'Resolved',
  reopened: 'Reopened',
} as const
export type IssueKind = keyof typeof issueKinds
export type IssueJob = { id: string; label: string }
export type IssueDraft = {
  id: string
  job_id: string
  kind: IssueKind
  body: string
}
export type IssueEntry = IssueDraft & {
  entry_no: number
  created_at: string
  author: { name: string | null } | null
}
export interface IssueHistoryIo {
  list(jobId: string, before?: number): Promise<IssueEntry[]>
  append(draft: IssueDraft): Promise<IssueEntry>
}
export const issuePageSize = 40

export function issueJobs(jobs: readonly IssueJob[]): IssueJob[] {
  return Array.from(
    new Map(jobs.filter((j) => j.id).map((j) => [j.id, j])).values(),
  )
}

// The generated schema follows the migration after deployment.
const db = supabase as unknown as SupabaseClient
const fields =
  'id,entry_no,job_id,kind,body,created_at,author:users!author_id(name)'
export const issueHistoryIo: IssueHistoryIo = {
  async list(jobId, before) {
    return withSupabaseRetry(() => {
      let query = db
        .from('job_issue_entries')
        .select(fields)
        .eq('job_id', jobId)
      if (before != null) query = query.lt('entry_no', before)
      return query
        .order('entry_no', { ascending: false })
        .limit(issuePageSize + 1)
        .returns<IssueEntry[]>()
    }, 'load issue history')
  },
  async append(draft) {
    // One request UUID survives a lost response. The conflict path cannot change an earlier entry.
    await withSupabaseRetry(
      () =>
        db
          .from('job_issue_entries')
          .upsert(draft, { onConflict: 'id', ignoreDuplicates: true }),
      'save issue entry',
    )
    const entry = await withSupabaseRetry(
      () =>
        db
          .from('job_issue_entries')
          .select(fields)
          .eq('job_id', draft.job_id)
          .eq('id', draft.id)
          .single<IssueEntry>(),
      'confirm saved issue entry',
    )
    if (entry.body !== draft.body || entry.kind !== draft.kind)
      throw new Error(
        'This entry changed. Refresh the history before saving again.',
      )
    return entry
  },
}
