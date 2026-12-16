/**
 * A load came short, and the office is told (punch list #502, the owner's call 502-P4 of 2026-12-10). The person on
 * site pressed **Some is missing**. The press is kept by the database (`delivery_arrive`). This is the push after it:
 * only the office, only for a short load, and nobody on a plain arrival.
 *
 * It rides `notify-job-change` as the kind `delivery_short`, in a file of its own: the door (`jobChangeDoor.ts`)
 * tells a job's crew and keeps a receipt each must press, and this tells the office and keeps none. The office reads
 * the load on Materials, Deliveries and on its Needs you card either way; the push is the nudge.
 *
 * Told once: the function claims `delivery_arrivals.office_told_at` before it pushes, so a press sent twice, or two
 * calls at once, push once. The caller hands in the arrival's id and never the words: the row is read here with the
 * service role. Only the person who pressed may ask.
 *
 * The push goes through each person's Push me hours (`pushHoursSend.ts`), and a person who set none reads as 6 AM
 * to 8 PM, as a change on a job does. Answers counts, never a name. The pure half is dependency-free, so
 * `src/lib/materials/deliveryShortTell.test.ts` runs it and the tell over canned tables.
 */
// deno-lint-ignore-file no-explicit-any
import { withQuietHours } from './gcKernels/lib/jobChanges/quietHours.ts'
import { loadPushHours, sendPushHonouringHours, type HoursPush, type PushToPerson } from './pushHoursSend.ts'

export const DELIVERY_SHORT_KIND = 'delivery_short'

/** `notification_history.template_type` on its rows, and the key of its words in *While you were off*. */
export const DELIVERY_SHORT_TEMPLATE = 'delivery_short'

/** The office, as the database names it (`is_office_staff`). */
export const DELIVERY_SHORT_OFFICE_ROLES: readonly string[] = ['dev', 'master_technician', 'assistant', 'controller']

/** Where the push opens: the office's list, where the load reads under Needs a call. */
export const DELIVERY_SHORT_URL = '/materials?tab=deliveries'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The id a `delivery_short` ask names, or null for a body that names none. */
export function deliveryShortIdOf(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const id = (body as Record<string, unknown>).id
  return typeof id === 'string' && UUID.test(id.trim()) ? id.trim() : null
}

const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cut = (words: string, max: number): string => (words.length > max ? `${words.slice(0, max - 1).trimEnd()}…` : words)

export interface DeliveryShortFacts {
  arrivalId: string
  /** The job's name. Empty when it has none. */
  job: string
  /** What the load is, as the list would say it. Empty when nothing names it. */
  load: string
  /** What is missing, in the person's words. Empty when they said nothing. */
  missing: string
  /** Who took it in, as the arrival kept the name. */
  by: string
}

/**
 * A load's name from its lines on the order log: the first line with words of its own, else the first tag, with the
 * typed order number when every line that carries one carries the same. Lines come in the log's own order.
 */
export function orderLoadName(lines: ReadonlyArray<{ label?: unknown; tag?: unknown; po_ref?: unknown }>): string {
  const first = lines.map((l) => text(l.label)).find(Boolean) ?? lines.map((l) => text(l.tag)).find(Boolean) ?? ''
  const numbers = [...new Set(lines.map((l) => text(l.po_ref).toLowerCase()).filter(Boolean))]
  const number = numbers.length === 1 ? text(lines.find((l) => text(l.po_ref))?.po_ref) : ''
  const more = lines.length > 1 && first ? ` and ${lines.length - 1} more` : ''
  if (first && number) return `${first}${more}, order ${number}`
  if (first) return `${first}${more}`
  return number ? `Order ${number}` : ''
}

/** The push's words. Short sentences, one fact each, and never more than the lock screen shows. */
export function deliveryShortPush(facts: DeliveryShortFacts): Pick<HoursPush, 'title' | 'body' | 'url' | 'tag' | 'templateType'> {
  const where = [cut(facts.job, 60), cut(facts.load, 80)].filter(Boolean).join(': ')
  const missing = facts.missing ? `Missing: ${cut(facts.missing, 120)}.` : 'What is missing was not said.'
  const by = facts.by ? `${cut(facts.by, 40)} took it in.` : ''
  return {
    title: 'A load came short',
    body: [where ? `${where}.` : '', missing, by].filter(Boolean).join(' '),
    url: DELIVERY_SHORT_URL,
    tag: `delivery-short-${facts.arrivalId}`,
    templateType: DELIVERY_SHORT_TEMPLATE,
  }
}

/** Who of these people is the office to tell: an office role, still with us, a person, and not the one who pressed. */
export function officeToTell(users: ReadonlyArray<{ id?: unknown; role?: unknown; archived_at?: unknown; is_digital_twin?: unknown }>, pressedBy: string | null): string[] {
  const out: string[] = []
  for (const u of users) {
    if (typeof u.id !== 'string' || u.id === '' || u.id === pressedBy) continue
    if (typeof u.role !== 'string' || !DELIVERY_SHORT_OFFICE_ROLES.includes(u.role)) continue
    if (u.archived_at || u.is_digital_twin === true) continue
    if (!out.includes(u.id)) out.push(u.id)
  }
  return out
}

/** The answer, in the door's own shape, so the press reads it with the reader it has (`jobToldOf`). */
export interface DeliveryShortAnswer {
  success: true
  /** How many of the office the load was for: pushed now, or held for their hours. */
  told: number
  pushed: number
  held: number
  /** True when the office was told of this arrival before, and nobody is told again. */
  already: boolean
}

export interface DeliveryShortRefusal {
  error: string
  status: number
}

const ALREADY: DeliveryShortAnswer = { success: true, told: 0, pushed: 0, held: 0, already: true }

export async function tellOfDeliveryShort(
  admin: any,
  arrivalId: string,
  callerId: string | null,
  sendTo: PushToPerson | null,
  opts: { now?: Date; log?: (message: string) => void } = {},
): Promise<DeliveryShortAnswer | DeliveryShortRefusal> {
  const log = opts.log ?? console.error
  const now = opts.now ?? new Date()
  const read = await admin
    .from('delivery_arrivals')
    .select('id, source, wait_id, line_ids, job_id, answer, missing, by_user, by_name, office_told_at')
    .eq('id', arrivalId)
    .maybeSingle()
  if (read.error) return { error: `Could not read the delivery: ${read.error.message}`, status: 500 }
  const arrival = read.data as Record<string, unknown> | null
  if (!arrival) return { error: 'That delivery is not on file.', status: 404 }
  if (!callerId || arrival.by_user !== callerId) return { error: 'The person who took the delivery in tells the office.', status: 403 }
  if (arrival.answer !== 'short') return { error: 'Only a load that came short is told to the office.', status: 409 }
  if (arrival.office_told_at) return ALREADY

  // The claim. Whoever sets the instant tells the office, and a second call finds it set and tells nobody.
  const claim = await admin.from('delivery_arrivals').update({ office_told_at: now.toISOString() }).eq('id', arrivalId).is('office_told_at', null).select('id')
  if (claim.error) return { error: `Could not keep that the office is told: ${claim.error.message}`, status: 500 }
  if (!Array.isArray(claim.data) || claim.data.length === 0) return ALREADY

  try {
    const lineIds = Array.isArray(arrival.line_ids) ? (arrival.line_ids as unknown[]).filter((id): id is string => typeof id === 'string') : []
    const [jobRead, linesRead, waitRead, usersRead] = await Promise.all([
      admin.from('jobs_ledger').select('id, job_name').eq('id', arrival.job_id).maybeSingle(),
      arrival.source === 'order' && lineIds.length > 0
        ? admin.from('bid_procurement_items').select('id, label, tag, po_ref, sort_order').in('id', lineIds).order('sort_order', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      arrival.source === 'wait' && typeof arrival.wait_id === 'string'
        ? admin.from('gc_schedule_waits').select('id, title').eq('id', arrival.wait_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      admin.from('users').select('id, role, archived_at, is_digital_twin').in('role', [...DELIVERY_SHORT_OFFICE_ROLES]),
    ])
    if (usersRead.error) {
      log(`deliveryShortTell: users read error, nobody told: ${usersRead.error.message}`)
      return { success: true, told: 0, pushed: 0, held: 0, already: false }
    }
    // A name that does not read leaves the push without it. The office still hears that a load came short.
    for (const [name, r] of [['jobs_ledger', jobRead], ['bid_procurement_items', linesRead], ['gc_schedule_waits', waitRead]] as const) {
      if (r.error) log(`deliveryShortTell: ${name} read error, told without it: ${r.error.message}`)
    }
    const userIds = officeToTell(usersRead.data ?? [], callerId)
    if (userIds.length === 0) return { success: true, told: 0, pushed: 0, held: 0, already: false }

    const load = arrival.source === 'wait' ? text((waitRead.data as Record<string, unknown> | null)?.title) : orderLoadName((linesRead.data ?? []) as Record<string, unknown>[])
    const words = deliveryShortPush({
      arrivalId,
      job: text((jobRead.data as Record<string, unknown> | null)?.job_name),
      load,
      missing: text(arrival.missing),
      by: text(arrival.by_name),
    })
    const hours = withQuietHours(await loadPushHours(admin, log), userIds)
    const went = await sendPushHonouringHours(admin, { ...words, userIds }, sendTo, { now: now.toISOString(), hours, log })
    return { success: true, told: went.sent.length + went.held.length, pushed: went.sent.length, held: went.held.length, already: false }
  } catch (e) {
    log(`deliveryShortTell: failed after the claim, nobody told: ${e instanceof Error ? e.message : String(e)}`)
    return { success: true, told: 0, pushed: 0, held: 0, already: false }
  }
}
