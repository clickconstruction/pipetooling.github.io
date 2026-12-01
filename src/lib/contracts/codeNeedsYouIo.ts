/**
 * The read behind the Needs you line for a signing code that ended (punch list #458, step 7b): the codes the person
 * signed in showed in the last few days, and the papers off them. Read under each table's own row security, which
 * the four roles that show a code already pass. Browser io, not pure. The rules are `codeNeedsYou.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { CODE_NEEDS_YOU_DAYS, type NeedsYouCode, type NeedsYouCodePaper } from './codeNeedsYou'

/**
 * A code is ended by hand before its own time, so every code that ended in the last three days has its own time after
 * this moment. A printed code made long ago is read by the same rule, and the kernel drops one ended too long ago.
 */
const sinceIso = (nowMs: number): string => new Date(nowMs - CODE_NEEDS_YOU_DAYS * 86_400_000).toISOString()

/**
 * The codes this person showed that ended, by hand or by their own time, in the last three days, with their papers.
 * A code that still works is read too and left to the kernel, which gives it no line.
 */
export async function readCodeNeedsYou(userId: string, nowMs: number = Date.now()): Promise<{ codes: NeedsYouCode[]; papers: NeedsYouCodePaper[] }> {
  const since = sinceIso(nowMs)
  // The tables are younger than the generated types here, so they are read untyped and the rows are named.
  const codes =
    (await withSupabaseRetry<NeedsYouCode[]>(
      async () =>
        supabase
          .from('signing_codes' as never)
          .select('id, ends_at, ended_at, site_address')
          .eq('shown_by', userId)
          .gte('ends_at', since)
          .order('created_at', { ascending: false })
          .limit(20),
      'read the signing codes you showed',
    )) ?? []
  const ids = codes.map((c) => c.id).filter((id) => typeof id === 'string')
  if (ids.length === 0) return { codes: [], papers: [] }
  const papers =
    (await withSupabaseRetry<NeedsYouCodePaper[]>(
      async () =>
        supabase
          .from('person_contract_documents' as never)
          .select('signing_code_id, status, signer_consented_at')
          .in('signing_code_id', ids)
          .limit(500),
      'read the papers off your signing codes',
    )) ?? []
  return { codes, papers }
}
