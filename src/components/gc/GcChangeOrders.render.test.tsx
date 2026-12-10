// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { GcChangeOrdersWindow } from './GcChangeOrders'
import { changeOrderPrice } from '../../lib/gc/ownerBilling'
import { initialGcState } from '../../lib/gc/schedule/testState'
import type { CompanyChangeReceipt } from '../../lib/gc/changesToTell'
import type { ChangeOrder } from '../../lib/gc/types'
import { installDomShims } from '../../test/renderSmokeMocks'

installDomShims()

const base: Omit<ChangeOrder, 'id' | 'number' | 'status' | 'sentOn' | 'answeredOn'> = {
  description: 'Add a coffee bar cabinet, per the customer',
  reason: 'owner',
  schedule: '+3 days',
  packageId: null,
  cost: 1000,
  price: 1100,
  pctDone: 0,
  days: 3,
}

function setup(emailed: Record<string, { to: string; on: string }[]> = {}, changeReceipts: CompanyChangeReceipt[] = []) {
  const state = initialGcState()
  const fairOaks = state.projects.find((p) => p.id === 'fairoaksd')!
  const project = {
    ...fairOaks,
    changeOrders: [
      { ...base, id: 'co-1', number: 1, status: 'draft' as const, sentOn: null, answeredOn: null },
      { ...base, id: 'co-2', number: 2, status: 'sent' as const, sentOn: '2026-10-01', answeredOn: null },
      { ...base, id: 'co-3', number: 3, status: 'signed' as const, sentOn: '2026-09-25', answeredOn: '2026-09-28' },
    ],
  }
  const writes = { onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn() }
  render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={writes} emailed={emailed} changeReceipts={changeReceipts} onClose={() => undefined} />)
  return { project, writes }
}

describe('GcChangeOrdersWindow', () => {
  // Messages cut 4b: the office drafts one from a customer's message at 0, and the money team prices it here.
  const fromMessageProject = () => {
    const state = initialGcState()
    const fairOaks = state.projects.find((p) => p.id === 'fairoaksd')!
    const project = {
      ...fairOaks,
      changeOrders: [
        { ...base, id: 'co-1', number: 1, status: 'draft' as const, sentOn: null, answeredOn: null },
        {
          ...base,
          id: 'co-7',
          number: 7,
          description: 'Add a sink in exam 3',
          status: 'draft' as const,
          sentOn: null,
          answeredOn: null,
          cost: 0,
          price: 0,
          days: 0,
          schedule: 'none',
          sourceMessageId: 'm-priya-sink',
          signerContactId: 'c-priya',
        },
      ],
    }
    return { state, project }
  }
  const LINE = 'From Dr. Raman’s text on Thu Oct 1.'

  it('reads a change order from a customer’s message back to it, and prices a draft that came in at 0 (Messages cut 4b)', () => {
    const { state, project } = fromMessageProject()
    const writes = { onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn(), onPrice: vi.fn() }
    const onOpenMessage = vi.fn()
    render(
      <GcChangeOrdersWindow
        state={state}
        project={project}
        today="2026-10-02"
        writes={writes}
        fromMessages={{ 'co-7': { line: LINE, contactId: 'c-priya', messageId: 'm-priya-sink' } }}
        onOpenMessage={onOpenMessage}
        onClose={() => undefined}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: LINE }))
    expect(onOpenMessage).toHaveBeenCalledWith('c-priya', 'm-priya-sink')
    // The one at 0 reads Price it; one drafted here with its price reads Change the price.
    expect(screen.getByRole('button', { name: 'Change the price' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Price it' }))
    const save = screen.getByRole('button', { name: 'Save the price' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('What it costs us'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('What it adds to their price'), { target: { value: '1500' } })
    // A cost of nothing is not a price: the database refuses it, so the press waits.
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('What it costs us'), { target: { value: '1200.4' } })
    fireEvent.change(screen.getByLabelText('What it adds to their price'), { target: { value: '1500.6' } })
    fireEvent.click(save)
    expect(writes.onPrice).toHaveBeenCalledWith('co-7', 1200, 1501)
    expect(screen.queryByRole('button', { name: 'Save the price' })).toBeNull()
    cleanup()
  })

  it('draws the line back as words when nothing opens it, and no price press without the write', () => {
    const { state, project } = fromMessageProject()
    const writes = { onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn() }
    render(
      <GcChangeOrdersWindow
        state={state}
        project={project}
        today="2026-10-02"
        writes={writes}
        fromMessages={{ 'co-7': { line: LINE, contactId: 'c-priya', messageId: 'm-priya-sink' } }}
        onClose={() => undefined}
      />,
    )
    expect(screen.getByText(LINE)).toBeTruthy()
    expect(screen.queryByRole('button', { name: LINE })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Price it' })).toBeNull()
    cleanup()
  })

  it('says an answer came from their portal, and a decline’s reason (O7c)', () => {
    const state = initialGcState()
    const fairOaks = state.projects.find((p) => p.id === 'fairoaksd')!
    const project = {
      ...fairOaks,
      changeOrders: [
        { ...base, id: 'co-4', number: 4, status: 'declined' as const, sentOn: '2026-10-01', answeredOn: '2026-10-02', answeredInPortal: true, declinedNote: 'Over our budget this year' },
        { ...base, id: 'co-5', number: 5, status: 'signed' as const, sentOn: '2026-10-01', answeredOn: '2026-10-02', answeredInPortal: true },
        { ...base, id: 'co-6', number: 6, status: 'declined' as const, sentOn: '2026-10-01', answeredOn: '2026-10-02' },
      ],
    }
    const writes = { onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn() }
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={writes} emailed={{}} onClose={() => undefined} />)
    expect(screen.getAllByText('declined Oct 2 in their portal')).toHaveLength(1)
    expect(screen.getByText('Their reason: Over our budget this year')).toBeTruthy()
    expect(screen.getByText('signed Oct 2 in their portal')).toBeTruthy()
    expect(screen.getByText('declined Oct 2')).toBeTruthy()
    cleanup()
  })

  it('sends or deletes a draft, records the answer to a sent one, and marks how much of a signed one is done', () => {
    const { writes } = setup()
    expect(screen.getByText('+$1,100 signed')).toBeTruthy()
    expect(screen.getByText('1 waiting on Cibolo Creek Partners')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send for signature' }))
    // The email starts off: an untouched Send emails no one.
    expect(writes.onSend).toHaveBeenCalledWith('co-1', false)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email it to the customer now' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send for signature' }))
    expect(writes.onSend).toHaveBeenLastCalledWith('co-1', true)
    fireEvent.click(screen.getByRole('button', { name: 'Delete the draft' }))
    expect(writes.onDelete).toHaveBeenCalledWith('co-1')
    expect(document.body.textContent).toContain('It went without an email. Send these words from your own email.')
    expect(document.body.textContent).toContain('Change order 2 for Fair Oaks Shops, Building D: Add a coffee bar cabinet, per the customer. It adds $1,100 to the price. It adds 3 days to the job.')
    fireEvent.click(screen.getByRole('button', { name: 'They signed' }))
    expect(writes.onAnswer).toHaveBeenCalledWith('co-2', true, '2026-10-02')
    fireEvent.change(screen.getByLabelText('How much of change order 3 is done'), { target: { value: '40' } })
    expect(writes.onSetPct).toHaveBeenCalledWith('co-3', 40)
  })

  it('says who an emailed one went to, in place of the words to send yourself', () => {
    setup({ 'co-2': [{ to: 'Cibolo Creek Partners', on: '2026-10-01' }] })
    expect(document.body.textContent).toContain('Emailed to Cibolo Creek Partners on Oct 1.')
    expect(document.body.textContent).not.toContain('Send these words from your own email.')
  })

  it('says which trade companies were told of a signed one and which have not seen it, and nothing before a tell (punch list #494, PR 5c)', () => {
    const partners = initialGcState().partners
    const receipt = (id: string, companyId: string, seenAt: string | null): CompanyChangeReceipt => ({ id, projectId: 'fairoaksd', companyId, kind: 'change_order_signed', changeId: 'co-3', toldOn: '2026-12-08', seenAt })
    setup({}, [receipt('r1', partners[0]!.id, '2026-12-09T15:00:00Z'), receipt('r2', partners[1]!.id, null)])
    expect(document.querySelector('[data-companies-told="co-3"]')?.textContent).toBe(`Told 2 companies on Dec 8. 1 has seen it. Not yet: ${partners[1]!.company}.`)
    expect(document.querySelector('[data-companies-told="co-2"]')).toBeNull()
  })

  it('drafts a new one at the cost plus the job’s fee unless the office types a price', () => {
    const { project, writes } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'New change order' }))
    fireEvent.change(screen.getByLabelText('Description of change'), { target: { value: 'Move the panel to the north wall' } })
    fireEvent.change(screen.getByLabelText('What it costs us'), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the draft' }))
    expect(writes.onDraft).toHaveBeenCalledWith({
      description: 'Move the panel to the north wall',
      reason: 'owner',
      schedule: '',
      packageId: project.packages[0]!.id,
      cost: 2000,
      price: changeOrderPrice(project, 2000),
      days: 0,
      holds: [],
    })
  })

  // Punch list #507, PR 1b: a change order ticks the scope lines it holds until the customer signs.
  const WRITES = () => ({ onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn(), onSetHolds: vi.fn() })
  /** Fair Oaks D with a draft, a sent and a signed change order, each holding the lines given. */
  const heldProject = (holds: { draft?: string[]; sent?: string[]; signed?: string[] } = {}) => {
    const state = initialGcState()
    const fairOaks = state.projects.find((p) => p.id === 'fairoaksd')!
    const project = {
      ...fairOaks,
      changeOrders: [
        { ...base, id: 'co-1', number: 1, status: 'draft' as const, sentOn: null, answeredOn: null, ...(holds.draft ? { holds: holds.draft } : {}) },
        { ...base, id: 'co-2', number: 2, status: 'sent' as const, sentOn: '2026-10-01', answeredOn: null, ...(holds.sent ? { holds: holds.sent } : {}) },
        { ...base, id: 'co-3', number: 3, status: 'signed' as const, sentOn: '2026-09-25', answeredOn: '2026-09-28', ...(holds.signed ? { holds: holds.signed } : {}) },
      ],
    }
    return { state, project }
  }
  const lineOf = (id: string) => document.querySelector(`[data-change-order-holds-line="${id}"]`)

  it('ticks the work a new one holds, from the job’s scope lines soonest first, and sends the ticks with the draft (punch list #507)', () => {
    const { project, writes } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'New change order' }))
    const ticks = screen.getByRole('group', { name: 'Work it holds' })
    const labels = [...ticks.querySelectorAll('label')].map((l) => l.textContent ?? '')
    // Work done is left out, each line says when it starts, and the soonest comes first.
    expect(labels.some((l) => l.startsWith('Plumbing · Underground'))).toBe(false)
    expect(labels.find((l) => l.startsWith('Plumbing · Top out'))).toBe('Plumbing · Top outstarts Mon Sep 28')
    expect(labels.findIndex((l) => l.startsWith('Plumbing · Top out'))).toBeLessThan(labels.findIndex((l) => l.startsWith('HVAC · Test and balance')))
    expect(document.body.textContent).toContain('The schedule holds each line you tick until the customer signs. Tick none for a credit or a change on paper.')
    fireEvent.change(screen.getByLabelText('Description of change'), { target: { value: 'Two added hose bibs' } })
    fireEvent.change(screen.getByLabelText('What it costs us'), { target: { value: '900' } })
    fireEvent.click(within(ticks).getByRole('checkbox', { name: /^Plumbing · Trim/ }))
    fireEvent.click(within(ticks).getByRole('checkbox', { name: /^Plumbing · Top out/ }))
    fireEvent.click(within(ticks).getByRole('checkbox', { name: /^HVAC · Test and balance/ }))
    fireEvent.click(within(ticks).getByRole('checkbox', { name: /^HVAC · Test and balance/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save the draft' }))
    expect(writes.onDraft).toHaveBeenCalledWith(expect.objectContaining({ description: 'Two added hose bibs', cost: 900, price: changeOrderPrice(project, 900), holds: ['fplumb-4', 'fplumb-3'] }))
  })

  it('says what a draft and a sent one hold, and the money team changes the ticks where the value sits (punch list #507)', () => {
    const { state, project } = heldProject({ draft: ['fplumb-4'], sent: ['fhvac-4', 'fplumb-3'] })
    const writes = WRITES()
    const onClose = vi.fn()
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={writes} onClose={onClose} />)
    expect(lineOf('co-1')?.textContent).toMatch(/^Holds Plumbing · Trim, starts \w{3} \w{3} \d+\.$/)
    expect(lineOf('co-2')?.textContent).toBe('Holds Plumbing · Top out, HVAC · Test and balance, starts Mon Sep 28.')
    // The held lines are the value: a press, never a Change link.
    const press = screen.getByRole('button', { name: 'Plumbing · Trim, the work change order 1 holds, press to change' })
    expect(press.getAttribute('data-value')).toBe('changeable')
    fireEvent.click(press)
    const field = document.querySelector('[data-change-order-holds-field="co-1"]') as HTMLElement
    const ticks = within(field).getByRole('group', { name: 'The work change order 1 holds until the customer signs' })
    expect((within(ticks).getByRole('checkbox', { name: /^Plumbing · Trim/ }) as HTMLInputElement).checked).toBe(true)
    // The press names what it will hold, with its count.
    expect(within(field).getByRole('button', { name: 'Hold 1 line' })).toBeTruthy()
    fireEvent.click(within(ticks).getByRole('checkbox', { name: /^HVAC · Test and balance/ }))
    fireEvent.click(within(field).getByRole('button', { name: 'Hold 2 lines' }))
    expect(writes.onSetHolds).toHaveBeenCalledWith('co-1', ['fplumb-4', 'fhvac-4'])
    expect(document.querySelector('[data-change-order-holds-field]')).toBeNull()
    // Every tick off holds no work, and the press says so.
    fireEvent.click(screen.getByRole('button', { name: 'Plumbing · Top out, HVAC · Test and balance, the work change order 2 holds, press to change' }))
    const second = document.querySelector('[data-change-order-holds-field="co-2"]') as HTMLElement
    fireEvent.click(within(second).getByRole('checkbox', { name: /^Plumbing · Top out/ }))
    fireEvent.click(within(second).getByRole('checkbox', { name: /^HVAC · Test and balance/ }))
    fireEvent.click(within(second).getByRole('button', { name: 'Hold no work' }))
    expect(writes.onSetHolds).toHaveBeenLastCalledWith('co-2', [])
    cleanup()
  })

  it('keeps nothing when the ticks did not change or Cancel is pressed, and Escape closes the ticks, not the window (punch list #507)', () => {
    const { state, project } = heldProject({ draft: ['fplumb-4'] })
    const writes = WRITES()
    const onClose = vi.fn()
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={writes} onClose={onClose} />)
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Plumbing · Trim, the work change order 1 holds, press to change' }))
    const field = () => document.querySelector('[data-change-order-holds-field="co-1"]') as HTMLElement | null
    open()
    fireEvent.click(within(field()!).getByRole('button', { name: 'Hold 1 line' }))
    expect(field()).toBeNull()
    open()
    fireEvent.click(within(field()!).getByRole('checkbox', { name: /^HVAC · Test and balance/ }))
    fireEvent.click(within(field()!).getByRole('button', { name: 'Cancel' }))
    expect(field()).toBeNull()
    open()
    fireEvent.keyDown(within(field()!).getByRole('checkbox', { name: /^Plumbing · Trim/ }), { key: 'Escape' })
    expect(field()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(writes.onSetHolds).not.toHaveBeenCalled()
    // Finding 1090: the ticks take the focus as they open, so Escape pressed right after the press that opened them is
    // heard inside the field. It closes the ticks and leaves the window.
    open()
    const focused = document.activeElement as HTMLElement
    expect(field()!.contains(focused)).toBe(true)
    expect(focused).toBe(within(field()!).getAllByRole('checkbox')[0])
    fireEvent.keyDown(focused, { key: 'Escape' })
    expect(field()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(writes.onSetHolds).not.toHaveBeenCalled()
    // And the focus goes back onto the underlined line when the ticks close, by Escape or by Cancel, not to the page.
    const underlined = () => screen.getByRole('button', { name: 'Plumbing · Trim, the work change order 1 holds, press to change' })
    expect(document.activeElement).toBe(underlined())
    open()
    fireEvent.click(within(field()!).getByRole('button', { name: 'Cancel' }))
    expect(field()).toBeNull()
    expect(document.activeElement).toBe(underlined())
    // A draft that holds nothing says so, and the same press ticks its first line.
    expect(lineOf('co-2')?.textContent).toBe('Holds no work.')
    expect(screen.getByRole('button', { name: 'no work, the work change order 2 holds, press to change' })).toBeTruthy()
    cleanup()
  })

  it('reads what a signed one held with no press, and gives nobody a press without the money team’s write (punch list #507)', () => {
    const { state, project } = heldProject({ draft: ['fplumb-4'], signed: ['fplumb-3'] })
    const { onSetHolds: _onSetHolds, ...reader } = WRITES()
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={reader} onClose={() => undefined} />)
    expect(lineOf('co-3')?.textContent).toBe('Held Plumbing · Top out until it was signed.')
    expect(lineOf('co-1')?.textContent).toMatch(/^Holds Plumbing · Trim, starts /)
    expect(document.querySelector('[data-change-order-holds-line] button')).toBeNull()
    cleanup()
    // With the write, the signed one still has no press: its hold lifted when the customer signed.
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={WRITES()} onClose={() => undefined} />)
    expect(lineOf('co-3')?.querySelector('button')).toBeNull()
    expect(lineOf('co-1')?.querySelector('button')).not.toBeNull()
    cleanup()
  })

  it('counts the days until a hold stops the crew, and offers Remind the customer and Let it start (punch list #507, PR 2)', () => {
    // The draft holds Trim, which starts Mon Nov 30. The sent one holds Top out, under way since Mon Sep 28.
    const { state, project } = heldProject({ draft: ['fplumb-4'], sent: ['fhvac-4', 'fplumb-3'] })
    const writes = { ...WRITES(), onLetStart: vi.fn(), onRemind: vi.fn() }
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={writes} emailed={{ 'co-2': [{ to: 'Cibolo Creek Partners', on: '2026-09-28' }, { to: 'Cibolo Creek Partners', on: '2026-10-01' }] }} onClose={vi.fn()} />)
    const count = (id: string) => document.querySelector<HTMLElement>(`[data-change-order-hold-count="${id}"]`)
    expect(count('co-1')?.textContent).toBe('59 days until it stops the crew.')
    expect(count('co-1')?.getAttribute('data-late')).toBe('false')
    expect(count('co-2')?.textContent).toBe('It has stopped the crew for 4 days.')
    expect(count('co-2')?.getAttribute('data-late')).toBe('true')
    // A sent one alone can be reminded: a draft is our move.
    const remind = screen.getAllByRole('button', { name: 'Remind the customer' })
    expect(remind).toHaveLength(1)
    fireEvent.click(remind[0]!)
    expect(writes.onRemind).toHaveBeenCalledWith('co-2')
    // The second email about it was a reminder, and the row says its day.
    expect(document.querySelector('[data-change-order-reminded="co-2"]')?.textContent).toBe('Reminded on Oct 1.')
    // Both hold work, so both can be let start. The page asks why.
    const start = screen.getAllByRole('button', { name: 'Let it start' })
    expect(start).toHaveLength(2)
    fireEvent.click(start[0]!)
    expect(writes.onLetStart).toHaveBeenCalledWith('co-1')
    cleanup()
  })

  it('offers neither press without the page’s writes, and no count for one that holds no work (punch list #507, PR 2)', () => {
    const { state, project } = heldProject({ draft: [], sent: ['fplumb-4'] })
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={WRITES()} onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Remind the customer' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Let it start' })).toBeNull()
    expect(document.querySelector('[data-change-order-hold-count="co-1"]')).toBeNull()
    expect(document.querySelector('[data-change-order-hold-count="co-2"]')?.textContent).toBe('59 days until it stops the crew.')
    expect(document.querySelector('[data-change-order-reminded]')).toBeNull()
    cleanup()
  })

  it('names the lines by the scope alone until the page hands it the job’s schedule (punch list #507)', () => {
    const { state, project } = heldProject({ sent: ['fhvac-4', 'fplumb-3'] })
    const { schedule, ...bare } = project
    render(<GcChangeOrdersWindow state={state} project={bare} today="2026-10-02" writes={WRITES()} onClose={() => undefined} />)
    expect(lineOf('co-2')?.textContent).toBe('Holds HVAC · Test and balance, Plumbing · Top out.')
    cleanup()
    render(<GcChangeOrdersWindow state={state} project={bare} schedule={schedule} today="2026-10-02" writes={WRITES()} onClose={() => undefined} />)
    expect(lineOf('co-2')?.textContent).toBe('Holds Plumbing · Top out, HVAC · Test and balance, starts Mon Sep 28.')
    cleanup()
  })

  it('says the held work did not load, and then shows no held line and no press (punch list #507)', () => {
    const { state, project } = heldProject({ draft: ['fplumb-4'] })
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={WRITES()} holdsProblem="The work the change orders hold did not load." onClose={() => undefined} />)
    expect(document.querySelector('[data-change-order-holds-problem]')?.textContent).toBe(
      'The work the change orders hold did not load. The change orders below are whole. None shows the work it holds until this reads again.',
    )
    expect(document.querySelector('[data-change-order-holds-line]')).toBeNull()
    // The rows are whole: a draft still sends.
    expect(screen.getByRole('button', { name: 'Send for signature' })).toBeTruthy()
    cleanup()
  })

  it('a job with no change orders says so and offers New change order, which opens the form (punch list #184)', () => {
    const state = initialGcState()
    const project = { ...state.projects.find((p) => p.id === 'fairoaksd')!, changeOrders: [] }
    const writes = { onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn() }
    render(<GcChangeOrdersWindow state={state} project={project} today="2026-10-02" writes={writes} emailed={{}} onClose={() => undefined} />)
    const empty = document.querySelector('[data-empty-state]') as HTMLElement
    expect(empty.textContent).toBe('No change orders yet. New change order adds the first.')
    fireEvent.click(within(empty).getByRole('button', { name: 'New change order' }))
    expect(screen.getByLabelText('Description of change')).toBeTruthy()
    expect(document.querySelector('[data-empty-state]')).toBeNull()
  })

  it('makes a trade’s ask a change order at the price it shows, or turns it down with why (O3b)', () => {
    const { project, writes } = setup()
    // Tri-County's ask on Fair Oaks D, open: its own row above the change orders, counted in the header.
    expect(screen.getByText('1 asked by the trades')).toBeTruthy()
    expect(screen.getByText('asked by the trade')).toBeTruthy()
    expect(document.body.textContent).toContain('Rock at the north footings, about 390 cubic yards to break out and haul off')
    expect(document.body.textContent).toContain('Field condition · adds 2 days to the job')
    fireEvent.click(screen.getByRole('button', { name: 'Make a change order' }))
    expect((screen.getByLabelText('What it costs us') as HTMLInputElement).value).toBe('14820')
    expect((screen.getByLabelText('Days it adds to the job') as HTMLInputElement).value).toBe('2')
    expect((screen.getByLabelText('What it adds to their price') as HTMLInputElement).placeholder).toBe(String(changeOrderPrice(project, 14820)))
    expect(document.body.textContent).toContain('Their ask is our cost. The price starts at the cost plus our 10% fee. Tri-County Site only ever sees the cost.')
    fireEvent.click(screen.getByRole('button', { name: 'Save the draft' }))
    expect(writes.onDraftFromRequest).toHaveBeenCalledWith('fairoaksd-cr-1', {
      description: 'Rock at the north footings, about 390 cubic yards to break out and haul off',
      cost: 14820,
      price: changeOrderPrice(project, 14820),
      days: 2,
    })
    // A typed price stands over the cost plus our fee.
    fireEvent.click(screen.getByRole('button', { name: 'Make a change order' }))
    fireEvent.change(screen.getByLabelText('What it adds to their price'), { target: { value: '17500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the draft' }))
    expect(writes.onDraftFromRequest).toHaveBeenLastCalledWith('fairoaksd-cr-1', expect.objectContaining({ price: 17500 }))
    // Turning it down needs why, in words the company reads.
    fireEvent.click(screen.getByRole('button', { name: 'Turn down' }))
    expect(document.body.textContent).toContain('Tri-County Site gets an email with why.')
    const turnDown = screen.getByRole('button', { name: 'Turn it down' }) as HTMLButtonElement
    expect(turnDown.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Why, for Tri-County Site'), { target: { value: '  The rock was in the geotech report.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Turn it down' }))
    expect(writes.onTurnDown).toHaveBeenCalledWith('fairoaksd-cr-1', 'The rock was in the geotech report.')
  })

  it('names who asked for a change order made of an ask, and offers Tell only while that email has not gone (O3b)', () => {
    const state = initialGcState()
    const fairOaks = state.projects.find((p) => p.id === 'fairoaksd')!
    const ask = fairOaks.changeRequests![0]!
    const project = {
      ...fairOaks,
      changeOrders: [
        { ...base, id: 'co-7', number: 7, status: 'draft' as const, sentOn: null, answeredOn: null },
        { ...base, id: 'co-8', number: 8, status: 'sent' as const, sentOn: '2026-10-01', answeredOn: null },
        { ...base, id: 'co-9', number: 9, status: 'declined' as const, sentOn: '2026-10-01', answeredOn: '2026-10-02' },
      ],
      changeRequests: [
        { ...ask, id: 'r-7', changeOrderId: 'co-7' },
        { ...ask, id: 'r-8', changeOrderId: 'co-8' },
        { ...ask, id: 'r-9', changeOrderId: 'co-9' },
      ],
    }
    const writes = { onDraft: vi.fn(), onSend: vi.fn(), onAnswer: vi.fn(), onSetPct: vi.fn(), onDelete: vi.fn(), onDraftFromRequest: vi.fn(), onTurnDown: vi.fn(), onTell: vi.fn() }
    render(
      <GcChangeOrdersWindow state={state} project={project} today="2026-10-05" writes={writes} askEmailed={{ 'r-8:sent': '2026-10-01' }} onClose={() => undefined} />,
    )
    // Every ask has its change order, so none waits on us.
    expect(screen.queryByText('asked by the trade')).toBeNull()
    expect(screen.getAllByText('Asked for by Tri-County Site on Sep 30: $14,820.')).toHaveLength(3)
    expect(document.body.textContent).toContain('Deleting it puts Tri-County Site’s ask back on the list.')
    expect(document.body.textContent).toContain('Told Tri-County Site Oct 1.')
    // The customer said no and the company has not heard it: one Tell, for that one.
    expect(document.body.textContent).toContain('Tri-County Site has not heard the customer said no.')
    expect(screen.getAllByRole('button', { name: 'Tell Tri-County Site' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Tell Tri-County Site' }))
    expect(writes.onTell).toHaveBeenCalledWith('r-9', 'no')
    cleanup()
  })
})
