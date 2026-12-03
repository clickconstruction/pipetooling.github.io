/**
 * The invite window's kernel (v2.9262): what **Invite as user** will do for one person on the roster, in what
 * order, what its button says, and the email as they will get it. No I/O: `inviteWindowIo.ts` reads the saved
 * template and makes the writes, and `InviteAsUserModal.tsx` draws it.
 *
 * The order is fixed. An archived roster row is restored first, because `invite-user` links a new login only to
 * a row that is not archived and would make the person a second row. A changed address is saved on the roster
 * row next, so the login and the row agree. The invite goes last.
 *
 * The invite is for a roster row with no `users` row behind it and for no one else (finding 871, v2.9293). A row
 * linked to one (`people.account_user_id`) is already a person here, whose login is made on that same row by
 * Attach a login. An invite would give them a second `users` row and a second roster row. The archive this
 * window restores is the roster row's own (`people.archived_at`), never the account's (`users.archived_at`).
 */
import { EMAIL_FROM_FALLBACK } from '../../../supabase/functions/_shared/emailFromAddress'
import { checkSignInEmail, normalizeSignInEmail } from '../../../supabase/functions/_shared/signInEmailChange'
import { renderEmailWording } from '../emailWording'
import { humanRoleLabel } from '../roleLabels'
import { TEAM_TEMPLATE_DEFAULTS } from '../teamTemplateDefaults'
import { KIND_TO_USER_ROLE, type PersonKind } from './personKinds'

/** The person on the roster the window is for: a `people` row with no login behind it. */
export type InvitePerson = {
  personId: string
  name: string
  /** The address on the roster row, or none yet. */
  email: string | null
  /** `people.kind`. */
  kind: string
  /** The roster row's own archive (`people.archived_at`). The account's archive is another column and is not this. */
  archived: boolean
  /** The `users` row their roster row is linked to (`people.account_user_id`), when there is one. */
  accountUserId: string | null
  /** The current stint's end date (`people.end_date`), when their employment ended. */
  endDate: string | null
}

export type InviteStep = 'restore' | 'save_address' | 'send'

/** Why the window sends nothing as it stands. `ended` is the one a different window answers. */
export type InviteHold = { kind: 'ended' | 'has_account' | 'no_kind' | 'no_address' | 'bad_address'; words: string }

export type InvitePlan = {
  /** What a press on the button does, in order. Empty while held. */
  steps: InviteStep[]
  hold: InviteHold | null
  /** The address the invite goes to, trimmed and lower-cased as `invite-user` sends it. '' when none. */
  email: string
  /** The role the login gets (`users.role`), from the roster kind. Null for a kind with no login role. */
  role: string | null
  buttonLabel: string
}

/** The login role a roster kind gets: the same map the Users row and the Hire form send. */
export function inviteRoleForKind(kind: string): string | null {
  return (KIND_TO_USER_ROLE as Record<string, string>)[kind as PersonKind] ?? null
}

/**
 * Whether Invite as user is this person's door to a login: only a roster row with no `users` row behind it. A
 * person with one gets their login on it (Attach a login), whether or not that account is archived.
 */
export function inviteIsTheirDoor(person: { accountUserId: string | null | undefined }): boolean {
  return !person.accountUserId
}

/** What the window says to a person who already has a `users` row: where their login is made instead. */
export const INVITE_HAS_ACCOUNT_WORDS =
  'They are already a person here, with their hours and pay. An invite would make them a second person. Open their desk, press Restore if they are archived, then Attach a login.'

/** A plain day for the window's words: "Mar 4, 2026". */
function longDay(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd)
  if (!m) return ymd
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** The button's words for a run of steps: it names every act the press makes. */
export function inviteButtonLabel(steps: readonly InviteStep[]): string {
  const restore = steps.includes('restore')
  const save = steps.includes('save_address')
  if (restore && save) return 'Restore, save the address and send the invite'
  if (restore) return 'Restore and send the invite'
  if (save) return 'Save the address and send the invite'
  return 'Send the invite'
}

/** What the button reads while one step runs. */
export function inviteStepWorkingLabel(step: InviteStep): string {
  if (step === 'restore') return 'Restoring…'
  if (step === 'save_address') return 'Saving the address…'
  return 'Sending the invite…'
}

/**
 * What the window will do for this person with this address in its To line. `draftEmail` is the To line as it
 * stands: the roster's address until someone changes it.
 */
export function invitePlan(person: InvitePerson, draftEmail: string | null | undefined): InvitePlan {
  const role = inviteRoleForKind(person.kind)
  const typed = normalizeSignInEmail(draftEmail)
  const held = (hold: InviteHold): InvitePlan => ({ steps: [], hold, email: typed, role, buttonLabel: 'Send the invite' })

  // Their employment ended: Bring back starts the new stint and restores the row, so nothing is sent from here.
  if (person.archived && person.endDate) {
    return held({ kind: 'ended', words: `Their employment ended on ${longDay(person.endDate)}. Bring back starts the new stint first. Send the invite after that.` })
  }
  // Already a person here: the login belongs on their own row, so nothing is sent and nothing is restored.
  if (!inviteIsTheirDoor(person)) return held({ kind: 'has_account', words: INVITE_HAS_ACCOUNT_WORDS })
  if (!role) return held({ kind: 'no_kind', words: 'Their kind on the roster has no login role. Set the kind on their row first.' })
  if (!typed) return held({ kind: 'no_address', words: 'There is no address yet. Press the To line and type one.' })
  const check = checkSignInEmail(person.email, typed)
  if (!check.ok) return held({ kind: 'bad_address', words: check.error })

  const steps: InviteStep[] = []
  if (person.archived) steps.push('restore')
  if (!check.unchanged) steps.push('save_address')
  steps.push('send')
  return { steps, hold: null, email: check.email, role, buttonLabel: inviteButtonLabel(steps) }
}

/** The To field's own check on a typed address: why it cannot be kept, or null. */
export function inviteAddressProblem(draft: string): string | null {
  const check = checkSignInEmail(null, draft)
  return check.ok ? null : check.error
}

// ---------- The email as they will get it ----------

export type InviteTemplate = { subject: string; body: string }

/**
 * The words `invite-user` sends: the saved row's subject and body, each falling back by itself to the default
 * when it is empty, as the function does.
 */
export function inviteTemplateFrom(row: { subject?: string | null; body?: string | null } | null | undefined): InviteTemplate {
  const fallback = TEAM_TEMPLATE_DEFAULTS.invitation!
  return { subject: row?.subject || fallback.subject, body: row?.body || fallback.body }
}

/** What stands where the link will be: it is made by the send, so no preview can show the real one. */
export const INVITE_LINK_PLACEHOLDER = '[their own link, made when the invite is sent]'

export type InvitePreview = { from: string; to: string; subject: string; body: string }

/**
 * The invite as `invite-user` builds it, with the link shown as a placeholder. `{{name}}` falls back to the
 * address when the roster holds no name, and `{{role}}` is the role's plain label, both as the function fills them.
 */
export function invitePreview(args: { template: InviteTemplate; name: string; email: string; role: string | null }): InvitePreview {
  const email = normalizeSignInEmail(args.email)
  const vars: Record<string, string> = {
    name: args.name.trim() || email,
    email,
    role: args.role ? humanRoleLabel(args.role) : '',
    link: INVITE_LINK_PLACEHOLDER,
  }
  return {
    from: EMAIL_FROM_FALLBACK,
    to: email,
    subject: renderEmailWording(args.template.subject, vars),
    body: renderEmailWording(args.template.body, vars),
  }
}

// ---------- Afterwards ----------

/** The note when the invite went. */
export function inviteSentWords(email: string, done: readonly InviteStep[]): string {
  const lead = done.includes('restore') ? 'Restored. ' : ''
  return `${lead}Invite sent to ${email}. The link lets them set their own password.`
}

/**
 * The line when a step failed: what was done before it, which step failed, and its reason. The steps that were
 * done stay done, and the window's next press picks up from there.
 */
export function inviteFailedWords(done: readonly InviteStep[], failed: InviteStep, reason: string): string {
  const kept: string[] = []
  if (done.includes('restore')) kept.push('They are restored.')
  if (done.includes('save_address')) kept.push('The address is saved.')
  const what = failed === 'restore' ? 'The restore did not save' : failed === 'save_address' ? 'The address did not save' : 'The invite did not go'
  const tail = reason.trim().replace(/[.\s]+$/, '')
  return [...kept, `${what}: ${tail}.`].join(' ')
}
