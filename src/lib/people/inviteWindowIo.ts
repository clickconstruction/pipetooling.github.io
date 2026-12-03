/**
 * The invite window's reads and writes (v2.9262). The kernel is `inviteWindow.ts`.
 *
 * Every write here is one the app already made from somewhere else: the Users tab's Restore, the roster row's
 * Edit, and `invite-user` as the Users row sends it. The window puts them in one order behind one press.
 */
import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { exactIlikePattern } from '../../../supabase/functions/_shared/signInEmailChange'
import { formatErrorMessage } from '../../utils/errorHandling'
import { NOT_APPLIED } from './accountWrites'
import { inviteTemplateFrom, type InvitePerson, type InvitePlan, type InviteStep, type InviteTemplate } from './inviteWindow'

type Client = SupabaseClient<Database>

/**
 * The invitation's saved words (Settings → Templates), read fresh each time the window opens. `unread` is true
 * when the row could not be read, and the built-in words stand in: the window says so.
 */
export async function loadInviteTemplate(client: Client): Promise<{ template: InviteTemplate; unread: boolean }> {
  const { data, error } = await client.from('email_templates').select('subject, body').eq('template_type', 'invitation').maybeSingle()
  if (error) return { template: inviteTemplateFrom(null), unread: true }
  return { template: inviteTemplateFrom(data), unread: false }
}

/** The reason an edge function gave, read from its answer's body. */
async function functionReason(e: unknown, fallback: string): Promise<string> {
  if (e instanceof FunctionsHttpError && e.context) {
    try {
      const body = (await e.context.json()) as { error?: string } | null
      if (body?.error) return body.error
    } catch {
      /* the body was not JSON: the error's own words stand */
    }
  }
  return formatErrorMessage(e, fallback)
}

export type InviteRunResult =
  | { ok: true; done: InviteStep[]; email: string; userId: string | null }
  | { ok: false; done: InviteStep[]; failed: InviteStep; reason: string }

/**
 * Run the plan's steps in order and stop at the first that fails. Steps already done stay done: the answer names
 * them, and the window's next press plans again from where the person now stands. `onStep` is told as each starts.
 *
 * Before the first write it checks that no account signs in with the address, so a refused invite leaves the
 * person as they were.
 */
export async function runInvitePlan(
  client: Client,
  args: { person: InvitePerson; plan: InvitePlan; redirectTo: string; onStep?: (step: InviteStep) => void },
): Promise<InviteRunResult> {
  const { person, plan } = args
  const done: InviteStep[] = []
  const first = plan.steps[0]
  if (plan.hold || !plan.role || !first) return { ok: false, done, failed: 'send', reason: plan.hold?.words ?? 'Nothing to send' }

  try {
    const { data: taken, error } = await client.from('users').select('id, name').ilike('email', exactIlikePattern(plan.email)).limit(1)
    if (error) throw error
    const holder = (taken ?? [])[0] as { name: string | null } | undefined
    if (holder) return { ok: false, done, failed: first, reason: `${holder.name?.trim() || 'Another account'} already signs in with ${plan.email}` }
  } catch (e) {
    return { ok: false, done, failed: first, reason: formatErrorMessage(e, 'Could not check the address') }
  }

  for (const step of plan.steps) {
    args.onStep?.(step)
    try {
      if (step === 'restore') {
        const { data, error } = await client.from('people').update({ archived_at: null }).eq('id', person.personId).select('id')
        if (error) throw error
        if (!data?.length) throw new Error(NOT_APPLIED)
      } else if (step === 'save_address') {
        const { data, error } = await client.from('people').update({ email: plan.email }).eq('id', person.personId).select('id')
        if (error) throw error
        if (!data?.length) throw new Error(NOT_APPLIED)
      } else {
        const { data, error } = await client.functions.invoke('invite-user', {
          body: { email: plan.email, role: plan.role, name: person.name.trim() || undefined, redirectTo: args.redirectTo },
        })
        if (error) throw error
        const body = data as { error?: string; user_id?: string } | null
        if (body?.error) throw new Error(body.error)
        done.push(step)
        return { ok: true, done, email: plan.email, userId: body?.user_id ?? null }
      }
      done.push(step)
    } catch (e) {
      const reason = step === 'send' ? await functionReason(e, 'The invite did not go') : formatErrorMessage(e, 'That did not save')
      return { ok: false, done, failed: step, reason }
    }
  }
  return { ok: false, done, failed: 'send', reason: 'Nothing was sent' }
}
