/**
 * The builders a GC's own page shows (punch list #404, step 9): each published builder that was sent to the customer
 * and is still on their page, with the job it sits under. Read as the service role by `customer-portal`, for the
 * customer its link names and no other. A builder shows as published, never as a draft, and a send taken off the page
 * shows nothing. Since step 10 each also says whether the GC may send their picks from it, and the day they last did.
 */
import { officeYmd } from './bidFollowupReminder.ts'
import type { CustomerPageBuilder } from './documentBuilderSend.ts'

// deno-lint-ignore no-explicit-any
type Admin = any

/**
 * A builder on their page, with what step 10 adds: whether they may send their picks from it, and the day they last
 * did. Both read apart from the builder itself, so a database that has neither yet still shows the builder, to look at.
 */
export type CustomerPageBuilderWithPicks = CustomerPageBuilder & { canSendPicks: boolean; picksSentOn: string | null }

/** The builders that let a GC send picks. None when the read fails: look only is the safe answer. */
async function buildersThatTakePicks(admin: Admin, keys: ReadonlyArray<string>): Promise<Set<string>> {
  const { data, error } = await admin.from('document_builders').select('key, gc_picks').in('key', keys)
  if (error) {
    console.error('document builder picks switch', error.message)
    return new Set()
  }
  return new Set(((data ?? []) as Array<{ key: string; gc_picks: boolean | null }>).filter((b) => b.gc_picks === true).map((b) => b.key))
}

/** The day of the newest picks from each send. Empty when the read fails: the page then says nothing of an earlier send. */
async function lastPicksBySend(admin: Admin, sendIds: ReadonlyArray<string>): Promise<Map<string, string>> {
  const { data, error } = await admin.from('document_builder_picks').select('send_id, sent_at').in('send_id', sendIds).order('sent_at', { ascending: false }).limit(200)
  if (error) {
    console.error('document builder picks sent', error.message)
    return new Map()
  }
  const out = new Map<string, string>()
  for (const row of (data ?? []) as Array<{ send_id: string; sent_at: string | null }>) {
    const prior = out.get(row.send_id)
    if (row.sent_at && (!prior || row.sent_at > prior)) out.set(row.send_id, row.sent_at)
  }
  return out
}

/** `gcJobs` are the jobs on this page that the customer is the GC on, with the label the page gives each. */
export async function customerPageBuilders(admin: Admin, customerId: string, gcJobs: ReadonlyArray<{ id: string; label: string }>): Promise<CustomerPageBuilderWithPicks[]> {
  const { data: sendRows, error } = await admin.from('document_builder_sends').select('id, builder_key, about_job_id, opened_at, opened_revision').eq('customer_id', customerId).is('sheet_id', null).is('taken_off_at', null)
  if (error) throw new Error(`the builders sent: ${error.message}`)
  const sends = (sendRows ?? []) as Array<{ id: string; builder_key: string; about_job_id: string | null; opened_at: string | null; opened_revision: number | null }>
  if (sends.length === 0) return []
  const { data: builderRows, error: builderError } = await admin.from('document_builders').select('key, revision, published').in('key', sends.map((s) => s.builder_key))
  if (builderError) throw new Error(`the builders: ${builderError.message}`)
  const builders = ((builderRows ?? []) as Array<{ key: string; revision: number; published: unknown }>).filter((b) => b.revision >= 1 && b.published)
  const shown = sends.filter((s) => builders.some((b) => b.key === s.builder_key))
  if (shown.length === 0) return []
  const takesPicks = await buildersThatTakePicks(admin, builders.map((b) => b.key))
  const lastPicks = takesPicks.size > 0 ? await lastPicksBySend(admin, shown.filter((s) => takesPicks.has(s.builder_key)).map((s) => s.id)) : new Map<string, string>()
  const out: CustomerPageBuilderWithPicks[] = []
  for (const send of shown) {
    const builder = builders.find((b) => b.key === send.builder_key)
    if (!builder) continue
    // A job that is no longer theirs, or is not on this page, places the builder with all their jobs.
    const job = send.about_job_id ? gcJobs.find((j) => j.id === send.about_job_id) : undefined
    out.push({
      sendId: send.id,
      builderKey: builder.key,
      aboutJobId: job?.id ?? null,
      aboutJob: job?.label ?? null,
      revision: builder.revision,
      contents: builder.published,
      openedOn: send.opened_at ? officeYmd(send.opened_at) : null,
      opened: send.opened_revision === builder.revision,
      changed: send.opened_revision != null && send.opened_revision < builder.revision,
      canSendPicks: takesPicks.has(builder.key),
      picksSentOn: takesPicks.has(builder.key) && lastPicks.has(send.id) ? officeYmd(lastPicks.get(send.id)) || null : null,
    })
  }
  return out
}

/** The same, and an empty list when the read fails: a page that cannot read its builders still draws everything else. */
export async function customerPageBuildersOrNone(admin: Admin, customerId: string, gcJobs: ReadonlyArray<{ id: string; label: string }>): Promise<CustomerPageBuilderWithPicks[]> {
  try {
    return await customerPageBuilders(admin, customerId, gcJobs)
  } catch (e) {
    console.error('document builder builders', e)
    return []
  }
}
