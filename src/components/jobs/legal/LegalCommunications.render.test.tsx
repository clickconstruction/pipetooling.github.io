// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
import { PrivateArchiveSetup } from './PrivateArchiveSetup'
import LegalCommunications from './LegalCommunications'

const { rpc, auth } = vi.hoisted(() => ({ rpc: vi.fn(), auth: { role: 'dev', user: { id: 'owner' } } }))
vi.mock('../../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../../test/renderSmokeMocks')
  return { ...useAuthModuleMock(), useAuth: () => auth }
})
vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: { ...makeSupabaseStub(), rpc } }
})
const props = { matterId: 'm', entries: [], jobs: [], canWrite: true }
const scope = { matter_id: 'm', job_ids: ['j'], sources: ['local'] }
const item = {
  id: 'i',
  job_id: 'j',
  source: 'local',
  source_id: 's',
  thread_id: 't',
  subject: 'Account copy',
  sent_at: '2026-10-04T13:00:00Z',
  channel: 'email',
  sender: 'One',
  recipients: ['Two'],
  direction: 'inbound',
  fidelity: 'reconstructed',
  digest: 'digest',
  page_hits: [{ part_id: 'b', page: 1 }],
}
const plan = {
  ...scope,
  plan_hash: 'synthetic-plan-token',
  applied: false,
  job_visible: false,
  notifications: false,
  source_writes: false,
  released_to_firm: false,
  audience: 'matter_owner_only',
  new: 1,
  requested: 1,
  item_ids: ['i'],
  evidence_ids: ['exhibit'],
  promoted: 1,
}
const ok = (data: unknown) => ({ data, error: null })
const actions = () => rpc.mock.calls.map(([, args]) => args.p_action)
beforeEach(() => {
  auth.role = 'dev'
  rpc.mockReset().mockImplementation(async (name, { p_action, p_input }) => {
    if (name === 'legal_desk_operations') {
      if (p_action === 'get_matter_monitor')
        return ok({ ...scope, jobs: ['j'], sources: ['gmail:owner@example.invalid'], available: [], watches: [], matches: [], total: 0 })
      return ok({ ...plan, billing_changed: false, applied: p_action.startsWith('apply_') })
    }
    if (name !== 'matter_archive') throw new Error('Unexpected call')
    if (p_action === 'archive_sources') return ok(scope)
    if (p_action === 'get_matter_communications')
      return ok({
        ...scope,
        items: [p_input.id ? { ...item, body: 'Hello\n> Earlier', files: [{ part_id: 'b', name: 'test.pdf', pages: ['Proof'] }] } : item],
        total: 1,
        coverage: { raw: 1201, grouped: 601 },
      })
    if (p_action === 'read_evidence_page') return ok({ id: 'i', digest: 'digest', part_id: 'b', page: 1, text: 'Proof' })
    return ok({ ...plan, applied: p_action.startsWith('apply_') })
  })
})
afterEach(cleanup)
describe('Legal Desk archive', () => {
  it('watches only the reviewed job and mailbox, after a separate confirmation', async () => {
    renderWithProviders(<LegalCommunications {...props} />)
    const summary = (await screen.findByText(/Mail preservation & related cases/)).closest('details')!
    summary.open = true
    fireEvent(summary, new Event('toggle'))
    fireEvent.click(await screen.findByText('Start watch'))
    await screen.findByText(/Confirm start watch/)
    expect(actions()).not.toContain('apply_matter_watch')
    fireEvent.click(screen.getByText('Cancel'))
    expect(actions()).not.toContain('apply_matter_watch')
    fireEvent.click(await screen.findByText('Start watch'))
    fireEvent.click(await screen.findByText('Confirm start watch'))
    await screen.findByText('Saved privately.')
    expect(rpc).toHaveBeenCalledWith('legal_desk_operations', {
      p_action: 'apply_matter_watch',
      p_input: expect.objectContaining({ matter_id: 'm', job_id: 'j', source: 'gmail:owner@example.invalid',
        operation: 'start', since: expect.any(String), plan_hash: plan.plan_hash }),
    })
  })
  it.each(['master_technician', 'assistant', 'controller', 'subcontractor', 'helpers', 'primary', 'superintendent', 'estimator'])(
    'does not issue reads for %s',
    (role) => {
      auth.role = role
      renderWithProviders(<LegalCommunications {...props} />)
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(rpc).not.toHaveBeenCalled()
    },
  )
  it('does not substitute a sibling job or surface denied data', async () => {
    renderWithProviders(<LegalCommunications {...props} jobId="other" />)
    await screen.findByRole('alert')
    expect(actions()).toEqual(['archive_sources'])
  })
  it('clears previously shown history and counts when access is revoked', async () => {
    renderWithProviders(<LegalCommunications {...props} />)
    await screen.findByText('Account copy')
    rpc.mockResolvedValue(ok({ error: 'internal denial', ...scope, items: [item] }))
    fireEvent(window, new Event('focus'))
    await screen.findByRole('alert')
    expect(screen.queryByText('Account copy')).toBeNull()
    expect(document.body.textContent).not.toContain('1201')
    expect(document.body.textContent).not.toContain('internal denial')
  })
  it('searches private Evidence and files only a reviewed page-bearing part after confirmation', async () => {
    renderWithProviders(<LegalCommunications {...props} initialView="evidence" jobId="j" />)
    await screen.findByText('Account copy')
    expect(rpc).toHaveBeenCalledWith('matter_archive', {
      p_action: 'get_matter_communications',
      p_input: { matter_id: 'm', job_id: 'j', view: 'evidence', limit: 25, offset: 0, working: true },
    })
    fireEvent.change(screen.getByLabelText('Words, files or OCR'), { target: { value: 'Proof' } })
    fireEvent.click(screen.getByText('Search archive'))
    fireEvent.click(await screen.findByText('Account copy'))
    fireEvent.click(await screen.findByText('Page 1 · match'))
    await screen.findByText(/"Proof"/)
    expect(screen.getByText(/Earlier/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('What to file'), { target: { value: 'b' } })
    fireEvent.change(screen.getByLabelText('Why it matters'), { target: { value: 'Shows cost' } })
    fireEvent.click(screen.getByText('Preview promotion'))
    const apply = await screen.findByText('File private exhibits (1)')
    expect(actions()).not.toContain('apply_evidence_import')
    expect(document.body.textContent).not.toContain('synthetic-plan-token')
    fireEvent.click(apply)
    await screen.findByText('Last filing result')
    expect(rpc).toHaveBeenCalledWith('matter_archive', {
      p_action: 'apply_evidence_import',
      p_input: {
        matter_id: 'm',
        plan_hash: 'synthetic-plan-token',
        selections: [{ id: 'i', part_id: 'b', title: 'Account copy', explanation: 'Shows cost', dated_on: '2026-10-04' }],
      },
    })
  })
  it('sets up the first source with a bound plan and rechecks access', async () => {
    rpc.mockResolvedValueOnce(ok({ ...scope, sources: [] }))
    renderWithProviders(<LegalCommunications {...props} />)
    fireEvent.change(await screen.findByLabelText(/Source keys/), { target: { value: 'local' } })
    fireEvent.click(screen.getByText('Preview source access'))
    fireEvent.click(await screen.findByText('Apply source access'))
    await screen.findByText('Account copy')
    expect(actions()).toEqual(['archive_sources', 'plan_matter_sources', 'apply_matter_sources', 'archive_sources', 'get_matter_communications'])
    expect(rpc.mock.calls[2]?.[1].p_input).toEqual({ matter_id: 'm', sources: ['local'], plan_hash: 'synthetic-plan-token' })
  })
  it('restores the entire job thread from Evidence without automatically filing the reply', async () => {
    renderWithProviders(<LegalCommunications {...props} initialView="evidence" />)
    await screen.findByText('Account copy')
    rpc.mockResolvedValueOnce(
      ok({
        ...scope,
        items: [
          item,
          { ...item, id: 'reply', subject: 'Later reply' },
          { ...item, id: 'different', thread_id: 'other', subject: 'Another thread' },
        ],
        total: 3,
      }),
    )
    fireEvent.click(screen.getByText('Open thread'))
    await screen.findByText('Later reply')
    expect(screen.queryByText('Another thread')).toBeNull()
    fireEvent.click(screen.getByText('Select thread (2)'))
    expect(screen.getByText('Review selection (2)')).toBeTruthy()
    expect(actions()).toEqual(['archive_sources', 'get_matter_communications', 'get_matter_communications'])
  })
  it('refuses a broader audience even if a hash was returned', async () => {
    renderWithProviders(<LegalCommunications {...props} />)
    await screen.findByText('Account copy')
    rpc.mockResolvedValueOnce(ok({ ...plan, job_visible: true }))
    fireEvent.click(screen.getByText('Preview source access'))
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(actions()).not.toContain('apply_matter_sources')
  })
})

describe('private preservation setup', () => {
  const account = { id: 'm', stage: 'referred', payer_key: 'c:p', closed_at: null }
  const setup = { payer: 'c:p', jobs: [{ id: 'j', job_name: 'Example park' }], reload: vi.fn(async () => {}) }
  const request = {
    action: 'matter_intake', owner_grant: true, owner_id: 'owner', job_id: 'j', job_ids: ['j'], sources_added: [],
    matter_id: 'm', stage: 'referred', result_stage: 'referred', matter_effect: 'reuse_unchanged',
    payer_key: 'c:p', payer_name: 'Example payer', private_archive_only: true, notifications: false, job_visible: false,
    released_to_firm: false, applied: false, plan_hash: 'a'.repeat(64),
  }
  it('selects one job and previews a new Under review account before any writes', async () => {
    const fresh = { ...request, matter_id: null, stage: null, result_stage: 'review', matter_effect: 'create_review' }
    rpc.mockResolvedValueOnce(ok(fresh)).mockResolvedValueOnce(ok({ ...fresh, applied: true, ok: true, matter_id: 'new', stage: 'review' }))
    renderWithProviders(<PrivateArchiveSetup {...setup} jobs={[...setup.jobs, { id: 'sibling' }]} />)
    expect(rpc).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'j' } })
    fireEvent.click(screen.getByText('Preview private setup'))
    await screen.findByText(/Create an Under review account/)
    expect(actions()).toEqual(['plan_matter_intake'])
    fireEvent.click(screen.getByText('Create private archive'))
    await screen.findByText(/Private archive created/)
    expect(rpc.mock.calls[1]).toEqual(['matter_scope', { p_action: 'apply_matter_intake', p_input: { job_id: 'j', plan_hash: request.plan_hash } }])
    expect(setup.reload).toHaveBeenCalled()
  })
  it('explicitly names an existing firm account, allows cancel, then rechecks access after setup', async () => {
    rpc.mockResolvedValueOnce(ok({ error: 'Unavailable' })).mockResolvedValueOnce(ok(request))
      .mockResolvedValueOnce(ok(request)).mockResolvedValueOnce(ok({ ...request, applied: true, ok: true }))
    renderWithProviders(<LegalCommunications {...props} setup={{ ...setup, matter: account }} />)
    fireEvent.click(await screen.findByText('Preview private setup'))
    await screen.findByText(/Firm access stays unchanged/)
    fireEvent.click(screen.getByText('Cancel'))
    expect(actions()).toEqual(['archive_sources', 'plan_matter_intake'])
    fireEvent.click(screen.getByText('Preview private setup'))
    fireEvent.click(await screen.findByText('Create private archive'))
    await screen.findByText('Account copy')
    expect(rpc.mock.calls[3]).toEqual(['matter_scope', { p_action: 'apply_matter_intake', p_input: { job_id: 'j', matter_id: 'm', plan_hash: request.plan_hash } }])
    expect(actions().slice(-2)).toEqual(['archive_sources', 'get_matter_communications'])
  })
  it.each([{ matter_effect: 'move_review_to_in_house' }, { job_ids: ['j','sibling'] }, { released_to_firm: true },
    { owner_id: 'other' }, { sources_added: ['local'] }, { notifications: true }, { stage: 'review' }, { owner_grant: false }])(
    'rejects mismatched, unsafe or legacy setup %j', async change => {
      rpc.mockResolvedValueOnce(ok({ ...request, ...change }))
      renderWithProviders(<PrivateArchiveSetup {...setup} matter={account} />)
      fireEvent.click(screen.getByText('Preview private setup'))
      await screen.findByText(/Setup unavailable/)
      expect(screen.queryByText('Create private archive')).toBeNull()
      expect(actions()).toEqual(['plan_matter_intake'])
    })
  it('keeps setup away from non-developers', () => {
    auth.role = 'controller'
    renderWithProviders(<PrivateArchiveSetup {...setup} />)
    expect(screen.queryByText('Preview private setup')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })
})
