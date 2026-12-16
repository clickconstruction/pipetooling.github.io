// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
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
      p_input: { matter_id: 'm', job_id: 'j', view: 'evidence', limit: 25, offset: 0 },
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
