import { describe, expect, it } from 'vitest'
import { invitePlan, type InvitePerson, type InviteStep } from './inviteWindow'
import { loadInviteTemplate, runInvitePlan } from './inviteWindowIo'
import { TEAM_TEMPLATE_DEFAULTS } from '../teamTemplateDefaults'

type Answer = { data?: unknown; error?: unknown }
type Call = { table?: string; fn?: string; op: string; patch?: unknown; body?: unknown }

/**
 * A client that answers by table and act and writes down every call in order. An answer left out is the good one:
 * no account on the address, one row changed, an invite that went.
 */
function fakeClient(answers: { taken?: Answer; restore?: Answer; address?: Answer; invite?: Answer; template?: Answer } = {}) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const chain: Record<string, unknown> = {}
      let op = 'select'
      let patch: unknown
      const answer = (): Answer => {
        if (table === 'email_templates') return answers.template ?? { data: null }
        if (table === 'users') return answers.taken ?? { data: [] }
        const isRestore = patch != null && Object.prototype.hasOwnProperty.call(patch, 'archived_at')
        return (isRestore ? answers.restore : answers.address) ?? { data: [{ id: 'p-zz' }] }
      }
      const done = () => {
        calls.push({ table, op, patch })
        const a = answer()
        return Promise.resolve({ data: a.data ?? null, error: a.error ?? null })
      }
      chain.select = () => (op === 'update' ? done() : chain)
      chain.update = (p: unknown) => {
        op = 'update'
        patch = p
        return chain
      }
      chain.eq = () => chain
      chain.ilike = () => chain
      chain.limit = () => done()
      chain.maybeSingle = () => done()
      return chain
    },
    functions: {
      invoke(fn: string, opts: { body: unknown }) {
        calls.push({ fn, op: 'invoke', body: opts.body })
        const a = answers.invite ?? { data: { success: true, user_id: 'u-new' } }
        return Promise.resolve({ data: a.data ?? null, error: a.error ?? null })
      },
    },
  }
  return { client: client as never, calls }
}

const person: InvitePerson = { personId: 'p-zz', name: 'ZZ Test Sub', email: 'zz.sub@example.com', kind: 'sub', archived: true, accountUserId: null, endDate: null }
const REDIRECT = 'http://localhost:5173/accept-invite'

describe('runInvitePlan', () => {
  it('checks the address, then restores, saves the address and sends, in that order', async () => {
    const { client, calls } = fakeClient()
    const steps: InviteStep[] = []
    const result = await runInvitePlan(client, { person, plan: invitePlan(person, 'zz.new@example.com'), redirectTo: REDIRECT, onStep: (s) => steps.push(s) })
    expect(result).toEqual({ ok: true, done: ['restore', 'save_address', 'send'], email: 'zz.new@example.com', userId: 'u-new' })
    expect(steps).toEqual(['restore', 'save_address', 'send'])
    expect(calls.map((c) => `${c.table ?? c.fn}:${c.op}`)).toEqual(['users:select', 'people:update', 'people:update', 'invite-user:invoke'])
    expect(calls[1]!.patch).toEqual({ archived_at: null })
    expect(calls[2]!.patch).toEqual({ email: 'zz.new@example.com' })
    expect(calls[3]!.body).toEqual({ email: 'zz.new@example.com', role: 'subcontractor', name: 'ZZ Test Sub', redirectTo: REDIRECT })
  })

  it('writes nothing when an account already signs in with the address', async () => {
    const { client, calls } = fakeClient({ taken: { data: [{ id: 'u-1', name: 'ZZ Test Hand' }] } })
    const result = await runInvitePlan(client, { person, plan: invitePlan(person, 'zz.sub@example.com'), redirectTo: REDIRECT })
    expect(result).toEqual({ ok: false, done: [], failed: 'restore', reason: 'ZZ Test Hand already signs in with zz.sub@example.com' })
    expect(calls).toHaveLength(1)
  })

  it('stops at a restore that changed no row and sends nothing', async () => {
    const { client, calls } = fakeClient({ restore: { data: [] } })
    const result = await runInvitePlan(client, { person, plan: invitePlan(person, 'zz.sub@example.com'), redirectTo: REDIRECT })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.failed).toBe('restore')
      expect(result.done).toEqual([])
      expect(result.reason).toContain('did not apply')
    }
    expect(calls.some((c) => c.op === 'invoke')).toBe(false)
  })

  it('keeps what was done when the send is refused, and gives the refusal’s own words', async () => {
    const { client } = fakeClient({ invite: { data: { error: 'Failed to send invite email — nothing was created, please retry: bounced' } } })
    const result = await runInvitePlan(client, { person, plan: invitePlan(person, 'zz.new@example.com'), redirectTo: REDIRECT })
    expect(result).toEqual({ ok: false, done: ['restore', 'save_address'], failed: 'send', reason: 'Failed to send invite email — nothing was created, please retry: bounced' })
  })

  it('sends alone for a person who is on the roster with the address they have', async () => {
    const live = { ...person, archived: false }
    const { client, calls } = fakeClient()
    const result = await runInvitePlan(client, { person: live, plan: invitePlan(live, 'zz.sub@example.com'), redirectTo: REDIRECT })
    expect(result.ok).toBe(true)
    expect(calls.map((c) => c.op)).toEqual(['select', 'invoke'])
  })

  it('does nothing at all on a held plan', async () => {
    const ended = { ...person, endDate: '2026-03-04' }
    const { client, calls } = fakeClient()
    const result = await runInvitePlan(client, { person: ended, plan: invitePlan(ended, 'zz.sub@example.com'), redirectTo: REDIRECT })
    expect(result.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })
})

describe('loadInviteTemplate', () => {
  it('reads the saved words', async () => {
    const { client } = fakeClient({ template: { data: { subject: 'Welcome', body: 'Hi {{name}}' } } })
    expect(await loadInviteTemplate(client)).toEqual({ template: { subject: 'Welcome', body: 'Hi {{name}}' }, unread: false })
  })
  it('stands the built-in words in when no row is saved, and says so when the read failed', async () => {
    expect(await loadInviteTemplate(fakeClient().client)).toEqual({ template: TEAM_TEMPLATE_DEFAULTS.invitation, unread: false })
    expect(await loadInviteTemplate(fakeClient({ template: { error: { message: 'no' } } }).client)).toEqual({ template: TEAM_TEMPLATE_DEFAULTS.invitation, unread: true })
  })
})
