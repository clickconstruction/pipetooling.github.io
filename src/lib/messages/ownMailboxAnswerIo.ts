/**
 * The thread's *Answered from my own mailbox* strip's three calls (punch list #207, v2.6745): the person's Sent through
 * My email's own door (`gmail-mine`'s list, as the signed-in person, refused in its own words when their switch is off),
 * a tag through the same door, and the hand record through `answered_from_own_mailbox`. One interface, so the render
 * test hands it a fake.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MyMailJobRef, MyMailListOk, MyMailRefusal, MyMailTagOk } from '../myMail/contract'
import { isMyMailRefusal, supabaseMyMailIo, type MyMailIo } from '../myMail/myMailIo'
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import { jobKey, type JobRef } from './jobKeys'

export interface OwnMailboxAnswerIo {
  /** The person's own Sent, newest first, over Gmail's search `q`. A refusal comes back as the function words it. */
  listSent(q: string): Promise<MyMailListOk | MyMailRefusal>
  /** One conversation of theirs tagged onto a job, as the My email tab tags it. */
  tag(threadId: string, job: MyMailJobRef): Promise<MyMailTagOk | MyMailRefusal>
  /** The answer written down as our line; resolves to the line's id. */
  record(contactId: string, words: string | null, job: JobRef | null): Promise<string>
}

export const SENT_SAVE_UNCONFIRMED = 'Could not confirm the save. Check the job before trying Save it again.'

const validCount = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

/** A repeat save can legitimately report zero new lines, ties and files. */
function confirmsSentSave(answer: unknown, job: MyMailJobRef): boolean {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return false
  const a = answer as Partial<MyMailTagOk> & { plan?: unknown; error?: unknown }
  // A completed tag omits plan. Only an explicit false also rules out a preview.
  if ('plan' in a && a.plan !== false) return false
  if (a.ok !== true || a.error != null || a.jobKey !== jobKey(job)) return false
  if (!validCount(a.lines) || !validCount(a.tied) || !validCount(a.files)) return false
  if (a.filed !== undefined && !validCount(a.filed)) return false
  if (a.state !== undefined && a.state !== 'waiting' && a.state !== 'snoozed' && a.state !== 'done') return false
  if (a.contactId !== null && typeof a.contactId !== 'string') return false
  const sender = a.unknownSender
  return sender === null || (typeof sender === 'object' && typeof sender.contactId === 'string'
    && typeof sender.address === 'string' && typeof sender.name === 'string')
}

export function supabaseOwnMailboxAnswerIo(client: unknown = supabase, mail: MyMailIo = supabaseMyMailIo(client, { tagConflictMessage: SENT_SAVE_UNCONFIRMED })): OwnMailboxAnswerIo {
  const db = client as SupabaseClient
  return {
    listSent: (q) => mail.list({ view: 'toTag', labels: ['SENT'], q }),
    async tag(threadId, job) {
      const answer = await mail.tag({ threadId, job })
      if (!isMyMailRefusal(answer) && !confirmsSentSave(answer, job)) throw new Error(SENT_SAVE_UNCONFIRMED)
      return answer
    },
    async record(contactId, words, job) {
      const result = await db.rpc('answered_from_own_mailbox', { p_contact_id: contactId, p_words: words, p_job_kind: job?.kind ?? null, p_job_id: job?.id ?? null })
      checkSupabaseError(result, 'write down an answer')
      return result.data as string
    },
  }
}
