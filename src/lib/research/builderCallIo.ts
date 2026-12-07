/**
 * Permits, one call for every job (punch list #465, step 3): the writes behind the call's screen, each
 * through a table the app already writes. The lead is found or made as Pursue finds or makes one
 * (`approachFromPermit`), the call's line is the calling deck's Answered, and an answer on a job is a
 * row of `permit_verdicts` through `recordVerdict`. A call with a job open to us answers the name on
 * Market's call list through `recordCallAnswer`, the row Market's own Pursue press writes. The order and
 * what a failure does are `runCall`.
 */
import { formatErrorMessage } from '../../utils/errorHandling'
import { resolveCompanyOwnerUserId } from '../companyOwner'
import { supabase } from '../supabase'
import { CALL_VERDICT_REASON, callLookAgainOn, callMarketLookAgainOn, type CallWriters } from './builderCall'
import { recordCallAnswer } from './permitMarketIo'
import { recordVerdict } from './permitResearchIo'
import { leadDeck, leadFromPermit, type PermitLeadRole, type ResearchPermitRow } from './permitResearch'

function failed(error: unknown, doing: string): never {
  throw new Error(`Could not ${doing}: ${formatErrorMessage(error)}`)
}

/** The notes of a lead a call made, where a pursue would write the one permit it came from. */
export const CALL_LEAD_NOTE = 'Made from a call about their jobs on the permit ledger.'

export type BuilderCallInput = {
  /** The company's name as its page says it. Every job lands on the lead of this name. */
  name: string
  /** The company's key, the one Market's call list answers by. */
  builderKey: string
  role: PermitLeadRole
  userId: string
  todayYmd: string
  /** The company's permits as the page read them. */
  permits: readonly ResearchPermitRow[]
  /** The call's one line. */
  note: string
}

/** The real writers for one call. */
export function builderCallWriters(input: BuilderCallInput): CallWriters {
  const { name, role, userId, todayYmd, note } = input
  const deck = leadDeck(role)
  const permitOf = (jobId: string): ResearchPermitRow => {
    const row = input.permits.find((p) => p.id === jobId)
    if (!row) throw new Error('This job is no longer on the page. Read the page again.')
    return row
  }

  return {
    async lead() {
      const { data: live, error: liveError } = await supabase
        .from('prospects')
        .select('id')
        .eq('kind', deck)
        .ilike('company_name', name)
        .is('prospect_fit_status', null)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(1)
      if (liveError) failed(liveError, 'look for the company on Prospects')
      const found = live?.[0]?.id ?? null
      if (found) return { prospectId: found, made: false }
      const first = input.permits[0]
      if (!first) throw new Error('This company has no permit on the page to make a lead from.')
      const masterUserId = await resolveCompanyOwnerUserId(supabase, userId)
      const { prospect } = leadFromPermit(first, role, { userId, masterUserId }, { companyName: name })
      const { data: made, error } = await supabase
        .from('prospects')
        .insert({ ...prospect, address: null, notes: CALL_LEAD_NOTE } as never)
        .select('id')
        .single()
      if (error || !made) failed(error, 'make the lead')
      return { prospectId: made.id, made: true }
    },

    async logCall(prospectId) {
      const { error } = await supabase.from('prospect_comments').insert({ prospect_id: prospectId, created_by: userId, comment_text: note, interaction_type: 'answered' } as never)
      if (error) failed(error, 'log the call on the lead')
      // The deck's Answered also stamps the lead and warms it by one. Fail-soft as it is there: the call's line stands.
      const { data: lead } = await supabase.from('prospects').select('warmth_count').eq('id', prospectId).maybeSingle()
      await supabase
        .from('prospects')
        .update({ last_contact: new Date().toISOString(), warmth_count: (lead?.warmth_count ?? 0) + 1 })
        .eq('id', prospectId)
    },

    async pursue(jobId, prospectId) {
      const row = permitOf(jobId)
      const { job, note: permitNote } = leadFromPermit(row, role, { userId, masterUserId: userId }, { companyName: name })
      if (job) {
        const { error } = await supabase.from('prospect_jobs').insert({ prospect_id: prospectId, created_by: userId, ...job } as never)
        if (error) failed(error, 'put the permit on the lead')
      } else {
        const { error } = await supabase.from('prospect_comments').insert({ prospect_id: prospectId, created_by: userId, comment_text: permitNote, interaction_type: 'user_comment' } as never)
        if (error) failed(error, 'put the permit on the lead')
      }
      await recordVerdict({ permitId: row.id, verdict: 'approach', reason: CALL_VERDICT_REASON.pursue, lookAgainOn: null, prospectId, userId, pursueFor: 'this_job', forUserId: row.verdict_for_user ?? userId })
    },

    async close(jobId) {
      const row = permitOf(jobId)
      await recordVerdict({ permitId: row.id, verdict: 'taken', reason: CALL_VERDICT_REASON.close, lookAgainOn: null, prospectId: null, userId })
    },

    async look(jobId) {
      const row = permitOf(jobId)
      await recordVerdict({ permitId: row.id, verdict: 'look', reason: CALL_VERDICT_REASON.look, lookAgainOn: callLookAgainOn(todayYmd), prospectId: null, userId, forUserId: row.verdict_for_user ?? userId })
    },

    async market(jobId, prospectId) {
      const row = permitOf(jobId)
      // The row Market's Pursue press appends: the name is off the list as Pursuing, with the job and the lead it is about.
      await recordCallAnswer({ builderKey: input.builderKey, answer: 'pursue', reason: CALL_VERDICT_REASON.pursue, lookAgainOn: callMarketLookAgainOn(todayYmd), city: row.city, prospectId, permitId: row.id })
    },
  }
}
