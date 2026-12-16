import type { LegalPlanDraft } from './legalTimeline'

export const ACTION_KINDS = {
  statutory: 'Statutory deadline',
  contractual: 'Contractual deadline',
  internal: 'Internal strategy',
} as const
export type ActionKind = keyof typeof ACTION_KINDS
export const LEAD_DAYS = [1, 3, 7, 14, 30]
export type ActionSetup = { ownerId: string; dateKind: ActionKind | ''; days: number }
export type ActionOwner = { id: string; name: string | null; role?: string | null }
export type LegalAction = {
  id: string; matter_id: string; payer_key: string; payer_name: string; personal: boolean
  body: string; notes: string | null; deadline_key: string | null; due: string
  owner_id: string | null; owner_name: string | null; action_kind: ActionKind | null
  days: number; remaining: number
}
export type ActionSummary = { today: string; count: number; overdue: number; todayCount: number; unassigned: number }
export type ActionFeed = ActionSummary & { items: LegalAction[] | null; matters?: { id: string; name: string; personal: boolean }[] }

export function actionSetupProblem(setup: ActionSetup | undefined, owners?: readonly ActionOwner[]) {
  if (!owners) return null
  if (!owners.some(o => o.id === setup?.ownerId)) return 'Choose an active office owner.'
  if (!setup?.dateKind || !Object.keys(ACTION_KINDS).includes(setup.dateKind)) return 'Choose the date type.'
  return LEAD_DAYS.includes(setup.days) ? null : 'Choose a reminder.'
}

export function actionArgs(matterId: string, entryId: string | null, draft: LegalPlanDraft) {
  return {
    p_matter_id: matterId, p_entry_id: entryId, p_on: draft.on, p_body: draft.body.trim(), p_notes: draft.notes.trim(),
    p_deadline_key: draft.deadlineKey ?? '', p_kind: draft.setup?.dateKind, p_owner_id: draft.setup?.ownerId, p_days: draft.setup?.days,
  }
}

export function dueWords(n: number) {
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} overdue`
  return `In ${n} days`
}

export function filterActions(items: LegalAction[], userId: string, scope: string, kind: string, query: string) {
  const words = query.toLowerCase().trim().split(/\s+/)
  return items.filter(a => {
    if (scope === 'mine' && a.owner_id !== userId) return false
    if (scope === 'reminders' && ((a.owner_id && a.owner_id !== userId) || a.remaining > a.days)) return false
    if (scope === 'triage' && a.owner_id && a.action_kind) return false
    if (scope === 'overdue' && a.remaining >= 0) return false
    if (kind && a.action_kind !== kind) return false
    const text = [a.payer_name, a.body, a.owner_name, a.due].join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  })
}
