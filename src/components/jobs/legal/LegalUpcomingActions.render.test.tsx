// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LegalUpcomingActions } from './LegalUpcomingActions'
import LegalTimelinePanel from './LegalTimelinePanel'
import { buildLegalTimeline } from '../../../lib/legal/legalTimeline'
import { legalRpc } from '../../../lib/legal/legalRpc'
import { useLegalActions } from '../../../hooks/useLegalActions'

vi.mock('../../../lib/legal/legalRpc', () => ({ legalRpc: vi.fn().mockResolvedValue(null), legalRpcData: vi.fn().mockResolvedValue({ data: { items: [] } }) }))
vi.mock('../../../hooks/useLegalActions', () => ({ useLegalActions: vi.fn(), notifyLegalActions: vi.fn() }))
afterEach(() => { cleanup(); vi.clearAllMocks() })

const owners = [{ id: 'u', name: 'Office lead', role: 'controller' }]
const props = { viewerId: 'u', owners, open: vi.fn(), onSaved: vi.fn() }
const today = '2026-11-01'
const first = {
  id: 'a', matter_id: 'm', payer_key: 'c:test', payer_name: 'Test account', personal: false,
  body: 'File papers', notes: 'Keep proof', deadline_key: 'deadline:test', due: '2026-10-31',
  owner_id: 'u', owner_name: 'Office lead', action_kind: 'statutory' as const, days: 7, remaining: -1,
}
const feed = { today, matters: [{ id: 'independent', name: 'Standalone matter', personal: false }], count: 1, overdue: 1, unassigned: 0, todayCount: 0, items: [
  first, { ...first, id: 'b', body: 'Review records', owner_id: null, owner_name: null, action_kind: null, due: '2026-12-01', remaining: 30 },
] }
function mount() {
  vi.mocked(useLegalActions).mockReturnValue({ data: feed, error: false, reload: vi.fn() })
  render(<LegalUpcomingActions {...props} />)
}
describe('Legal actions across matters', () => {
  it('keeps older plans visible and filters triage, owner, deadline type and search', () => {
    mount()
    expect(screen.getByText('1 day overdue')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Show actions'), { target: { value: 'triage' } })
    expect(screen.queryByText('File papers')).toBeNull()
    expect(screen.getByText('Review records')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Show actions'), { target: { value: 'mine' } })
    expect(screen.queryByText('Review records')).toBeNull()
    fireEvent.change(screen.getByLabelText('Filter date type'), { target: { value: 'internal' } })
    expect(screen.queryByText('File papers')).toBeNull()
    fireEvent.change(screen.getByLabelText('Filter date type'), { target: { value: 'statutory' } })
    fireEvent.change(screen.getByLabelText('Search actions'), { target: { value: 'OFFICE test' } })
    fireEvent.click(screen.getByText('Open timeline'))
    expect(props.open).toHaveBeenCalledWith('c:test')
  })
  it('saves against the selected matter and keeps its lien link', async () => {
    mount()
    fireEvent.click(screen.getAllByText('Edit step')[0]!)
    fireEvent.change(screen.getByLabelText('Date type'), { target: { value: 'contractual' } })
    fireEvent.change(screen.getByLabelText('Start reminding'), { target: { value: '14' } })
    fireEvent.click(screen.getByText('Save step'))
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledOnce())
    expect(legalRpc).toHaveBeenCalledWith('legal_action_save', expect.objectContaining({
      p_entry_id: 'a', p_matter_id: 'm', p_deadline_key: 'deadline:test', p_days: 14, p_kind: 'contractual', p_owner_id: 'u',
    }))
  })
  it('adds a plan to an active matter outside Collections', async () => {
    mount()
    fireEvent.click(screen.getByText('Plan a step'))
    fireEvent.change(screen.getByLabelText('Matter'), { target: { value: 'independent' } })
    fireEvent.change(screen.getByLabelText('What is planned'), { target: { value: 'Check service' } })
    fireEvent.change(screen.getByLabelText('Responsible person'), { target: { value: 'u' } })
    fireEvent.change(screen.getByLabelText('Date type'), { target: { value: 'internal' } })
    fireEvent.click(screen.getByText('Add to the timeline'))
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledOnce())
    expect(legalRpc).toHaveBeenCalledWith('legal_action_save', expect.objectContaining({
      p_entry_id: null, p_matter_id: 'independent', p_on: today, p_days: 7, p_kind: 'internal', p_owner_id: 'u',
    }))
  })
  it('requires confirmation before completion', async () => {
    mount()
    fireEvent.click(screen.getAllByText('Mark done')[0]!)
    expect(legalRpc).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Confirm done today'))
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledOnce())
    expect(legalRpc).toHaveBeenCalledWith('legal_plan_mark_done', { p_entry_id: 'a', p_done_on: today, p_note: '' })
  })
  it('distinguishes a failed read from a clear calendar', () => {
    vi.mocked(useLegalActions).mockReturnValue({ data: null, error: true, reload: vi.fn() })
    render(<LegalUpcomingActions {...props} />)
    expect(screen.getByRole('alert').textContent).toContain('Could not check')
    expect(screen.queryByText(/0 open steps/)).toBeNull()
  })
  it('requires owner and date type on new office plans and supplies the seven-day default', async () => {
    const add = vi.fn().mockResolvedValue(true)
    render(<LegalTimelinePanel timeline={buildLegalTimeline({ entries: [], reader: 'office', todayYmd: today })} todayYmd={today} reader="office" acts={{ add, busy: false, owners }} />)
    fireEvent.click(document.querySelector('[data-legal-composer-door]')!)
    const save = document.querySelector('[data-legal-composer] button[type="submit"]') as HTMLButtonElement
    fireEvent.change(screen.getByLabelText('What is planned'), { target: { value: 'Review response' } })
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Responsible person'), { target: { value: 'u' } })
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Date type'), { target: { value: 'internal' } })
    fireEvent.click(save)
    await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ setup: { ownerId: 'u', dateKind: 'internal', days: 7 } })))
  })
})
