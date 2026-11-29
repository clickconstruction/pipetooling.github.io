// @vitest-environment jsdom
/**
 * Render smoke for Prospects → State roll → a person's sheet → What a search found (punch list #454): the finds drawn
 * grey until checked, the two presses and Undo, do not contact, and what Add to Screen carries. The reads and the
 * writes are stubbed; the kernel has its own tests. Every person, number, company and link here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { EveryoneRow } from '../../lib/licenseRoll/everyone'
import type { FindRow, NoContactRow } from '../../lib/licenseRoll/finds'
import type { PersonFinds } from '../../lib/licenseRoll/findsIo'

const io = vi.hoisted(() => ({
  readPersonSheet: vi.fn(),
  readNotesFor: vi.fn(),
  addRollNote: vi.fn(),
  deleteRollNote: vi.fn(),
  leaveOffRoll: vi.fn(),
}))
const findsIo = vi.hoisted(() => ({
  readPersonFinds: vi.fn(),
  setFindVerdict: vi.fn(),
  markNoContact: vi.fn(),
  liftNoContact: vi.fn(),
}))
const screenIo = vi.hoisted(() => ({ added: [] as Array<{ license: string; findLines: readonly string[] }> }))
vi.mock('../../lib/licenseRoll/everyoneIo', () => io)
vi.mock('../../lib/licenseRoll/findsIo', () => findsIo)
vi.mock('../../lib/licenseRoll/rollToScreenIo', () => ({
  readRollCard: async () => null,
  addRollToScreen: async (row: { license_number: string }, _userId: string, findLines: readonly string[]) => {
    screenIo.added.push({ license: row.license_number, findLines })
    return { id: 'tp-new', status: 'active' }
  },
}))
vi.mock('../../utils/dateUtils', async (original) => ({ ...(await original<typeof import('../../utils/dateUtils')>()), todayYmdInAppTz: () => '2026-11-29' }))

import { StateRollSheet } from './StateRollSheet'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const ROW: EveryoneRow = {
  id: 'r1',
  source: 'tsbpe',
  license_class: 'journeyman',
  license_number: 'J-90001',
  status: 'current',
  licensed_on: '2014-04-09',
  expires_on: '2027-03-31',
  last_name: 'SAMPLE',
  first_name: 'PAT',
  middle_name: '',
  suffix: '',
  name_key: 'sample|pat||78000',
  zip: '78000',
  county: 'BEXAR',
  endorsements: [],
  company: '',
  insurance_ends_on: null,
  business_address: '',
  business_city: '',
  business_state: '',
  business_phone: '',
  ours: false,
  first_seen_on: '2026-11-21',
  gone_on: null,
}

function find(over: Partial<FindRow> = {}): FindRow {
  return {
    id: 'f1',
    roll_id: 'r1',
    kind: 'phone',
    value: '2105550142',
    value_key: '2105550142',
    owner_kind: 'employer',
    source_url: 'https://permits.example/p/1',
    source_kind: 'permit',
    match_basis: 'city_employer',
    found_on: '2026-11-28',
    found_by: 'Bed search',
    verdict: null,
    checked_by: null,
    checked_by_name: '',
    checked_at: null,
    ...over,
  }
}
const EMPLOYER = find({ id: 'f2', kind: 'employer', value: 'Cedar Fork Plumbing', value_key: 'cedar fork plumbing', owner_kind: null, source_url: 'https://cedarfork.example/team', source_kind: 'company_site', verdict: 'right', checked_by: 'u2', checked_by_name: 'Marcy', checked_at: '2026-11-28T18:00:00Z' })
const WRONG = find({ id: 'f3', value: '8305550177', value_key: '8305550177', verdict: 'wrong', checked_by: 'u2', checked_by_name: 'Marcy', checked_at: '2026-11-28T18:00:00Z' })
const MARK: NoContactRow = { id: 'n1', source: 'tsbpe', license_class: 'journeyman', license_number: 'J-90001', name_key: 'sample|pat||78000', shown_as: 'Pat Sample, journeyman J-90001', note: 'Asked us by phone.', noted_by: 'u2', noted_by_name: 'Marcy', noted_at: '2026-11-12T18:00:00Z' }

function found(over: Partial<Extract<PersonFinds, { kind: 'read' }>> = {}): PersonFinds {
  return { kind: 'read', finds: [find(), EMPLOYER, WRONG], otherRows: [], mark: null, mayLift: false, ...over }
}

function open() {
  renderWithProviders(<StateRollSheet rollId="r1" authUserId="me" onClose={() => {}} onLeftOff={() => {}} onNotesChanged={() => {}} />)
  return waitFor(() => {
    const el = document.querySelector('[data-roll-finds]') as HTMLElement | null
    expect(el).toBeTruthy()
    return el!
  })
}

describe('StateRollSheet: what a search found', () => {
  beforeEach(() => {
    for (const fn of [...Object.values(io), ...Object.values(findsIo)]) fn.mockReset()
    screenIo.added.length = 0
    localStorage.clear()
    io.readPersonSheet.mockResolvedValue({ row: ROW, changes: [], notes: [], firstPullDay: '2026-11-21', permits: { kind: 'none' } })
    io.readNotesFor.mockResolvedValue([])
    findsIo.readPersonFinds.mockResolvedValue(found())
    findsIo.setFindVerdict.mockResolvedValue(undefined)
    findsIo.markNoContact.mockResolvedValue(undefined)
    findsIo.liftNoContact.mockResolvedValue(undefined)
  })
  afterEach(cleanup)

  it('draws a find grey until checked, with whose line it is, its source and who it reaches', async () => {
    const block = await open()
    expect(findsIo.readPersonFinds).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', name_key: 'sample|pat||78000' }))
    expect(block.textContent).toContain('2 finds, 1 checked.')
    const phone = block.querySelector('[data-roll-find="f1"]') as HTMLElement
    expect(phone.getAttribute('data-find-state')).toBe('grey')
    expect(phone.textContent).toContain('(210) 555-0142')
    expect(phone.textContent).toContain('Company line')
    expect(phone.textContent).toContain('Not checked')
    expect(phone.textContent).toContain('Matched by city and employer, found ')
    expect(phone.textContent).toContain('This number reaches the company first, not Pat.')
    const link = within(phone).getByRole('link', { name: /A city permit/ })
    expect(link.getAttribute('href')).toBe('https://permits.example/p/1')
    expect(link.getAttribute('rel')).toContain('noopener')
    const employer = block.querySelector('[data-roll-find="f2"]') as HTMLElement
    expect(employer.getAttribute('data-find-state')).toBe('right')
    expect(employer.textContent).toContain('Checked by Marcy on ')
    expect(within(employer).queryByRole('button', { name: /Mark checked/ })).toBeNull()
  })

  it('marks a find checked on the press, and reads the finds again', async () => {
    const block = await open()
    fireEvent.click(within(block).getByRole('button', { name: 'Mark checked, (210) 555-0142' }))
    await waitFor(() => expect(findsIo.setFindVerdict).toHaveBeenCalledWith('f1', 'right'))
    await waitFor(() => expect(findsIo.readPersonFinds).toHaveBeenCalledTimes(2))
    await screen.findByText('The find is marked checked.')
  })

  it('sets a find aside on Not right, and takes a check back on Undo', async () => {
    const block = await open()
    fireEvent.click(within(block).getByRole('button', { name: 'Not right, (210) 555-0142' }))
    await waitFor(() => expect(findsIo.setFindVerdict).toHaveBeenCalledWith('f1', 'wrong'))
    await waitFor(() => expect(findsIo.readPersonFinds).toHaveBeenCalledTimes(2))
    fireEvent.click(within(block).getByRole('button', { name: 'Undo, Cedar Fork Plumbing is not checked' }))
    await waitFor(() => expect(findsIo.setFindVerdict).toHaveBeenCalledWith('f2', null))
  })

  it('folds the ones set aside under their own line, each with Undo', async () => {
    const block = await open()
    const aside = block.querySelector('[data-roll-finds-aside]') as HTMLElement
    expect(aside.textContent).toContain('Set aside as not right: 1')
    expect(aside.textContent).toContain('(830) 555-0177')
    fireEvent.click(within(aside).getByRole('button', { name: 'Undo, (830) 555-0177 is not set aside' }))
    await waitFor(() => expect(findsIo.setFindVerdict).toHaveBeenCalledWith('f3', null))
  })

  it('says a save’s reason when the check is refused', async () => {
    findsIo.setFindVerdict.mockRejectedValue(new Error('Could not save the check: the find was not changed.'))
    const block = await open()
    fireEvent.click(within(block).getByRole('button', { name: 'Mark checked, (210) 555-0142' }))
    await screen.findByText('Could not save the check: the find was not changed.')
  })

  it('carries only the checked find to Screen, with its source, and never a phone', async () => {
    await open()
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Screen' }))
    await waitFor(() => expect(screenIo.added).toHaveLength(1))
    const lines = screenIo.added[0]?.findLines ?? []
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('employer Cedar Fork Plumbing')
    expect(lines[0]).toContain('Source: https://cedarfork.example/team')
    expect(lines.join(' ')).not.toContain('555-0142')
  })

  it('says nothing was found, with no press, on a person with no finds', async () => {
    findsIo.readPersonFinds.mockResolvedValue(found({ finds: [] }))
    const block = await open()
    expect(block.textContent).toContain('Nothing found by a search yet.')
    expect(within(block).queryByRole('button')).toBeNull()
  })

  it('asks why before marking do not contact, with a press that names the act', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Do not contact…' }))
    await screen.findByText('Mark Pat Sample do not contact?')
    expect(findsIo.markNoContact).not.toHaveBeenCalled()
    fireEvent.change(screen.getByPlaceholderText('How they asked, or who said so'), { target: { value: '  Asked us by phone.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mark do not contact' }))
    await waitFor(() => expect(findsIo.markNoContact).toHaveBeenCalledWith(expect.objectContaining({ license_number: 'J-90001' }), 'Pat Sample, journeyman J-90001', 'Asked us by phone.'))
    await screen.findByText('Pat Sample is marked do not contact.')
  })

  it('on a marked person, opens with the red line, hides the finds and offers no Add to Screen', async () => {
    findsIo.readPersonFinds.mockResolvedValue(found({ mark: MARK }))
    const block = await open()
    expect(block.getAttribute('data-roll-finds')).toBe('held')
    expect(block.textContent).toContain('2 finds are kept and not shown, because this person is marked do not contact.')
    expect(block.textContent).not.toContain('555-0142')
    expect(block.textContent).not.toContain('Cedar Fork')
    const line = document.querySelector('[data-roll-no-contact="line"]') as HTMLElement
    expect(line.textContent).toContain('Do not contact.')
    expect(line.textContent).toContain('Marked by Marcy on ')
    expect(line.textContent).toContain('Asked us by phone.')
    expect(line.textContent).toContain('Only a master or a dev lifts the mark.')
    expect(screen.queryByRole('button', { name: 'Add to Screen' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Do not contact…' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lift the mark' })).toBeNull()
  })

  it('lets a master or a dev lift the mark, after an ask', async () => {
    findsIo.readPersonFinds.mockResolvedValue(found({ mark: MARK, mayLift: true }))
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Lift the mark' }))
    await screen.findByText('Lift the mark on Pat Sample?')
    expect(findsIo.liftNoContact).not.toHaveBeenCalled()
    const asks = screen.getAllByRole('button', { name: 'Lift the mark' })
    fireEvent.click(asks[asks.length - 1]!)
    await waitFor(() => expect(findsIo.liftNoContact).toHaveBeenCalledWith('n1'))
  })

  it('says the reason when the finds could not be read, and still draws the person', async () => {
    findsIo.readPersonFinds.mockResolvedValueOnce({ kind: 'failed', why: 'permission denied for table license_roll_finds' })
    const block = await open()
    expect(block.textContent).toContain('The finds could not be read.')
    expect(block.textContent).toContain('permission denied for table license_roll_finds')
    expect(document.querySelector('[data-roll-sheet="r1"]')?.textContent).toContain('J-90001')
    fireEvent.click(within(block).getByRole('button', { name: 'Read them again' }))
    await waitFor(() => expect(findsIo.readPersonFinds).toHaveBeenCalledTimes(2))
  })
})
