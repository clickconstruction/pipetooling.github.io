// @vitest-environment jsdom
/**
 * The Document builder's send list (punch list #404, step 5): a row a party with where the send stands, the box that
 * sends to one and names the contact whole on its press, a page that is off kept off, an unread revision held until the box
 * is ticked, and the one press that sends to everyone ready, names who it held and keeps going past one that fails.
 * Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { SendParty, SendRecord } from '../../lib/documentBuilder/send'
import { DEAD_PRESS_FILL } from '../../lib/deadPress'
import { BuilderSendList } from './BuilderSendList'

afterEach(cleanup)

const sent = (over: Partial<SendRecord> = {}): SendRecord => ({ id: 's1', contactName: 'Ana Pruitt', contactEmail: 'ana@cedarfork.test', about: null, sentOn: '2026-11-12', sentRevision: 1, timesSent: 1, openedOn: '2026-11-14', openedRevision: 1, ...over })
const party = (id: string, name: string, over: Partial<SendParty> = {}): SendParty => ({ id, name, page: { state: 'on' }, contacts: [{ name: `${name} Owner`, email: `owner@${id}.test`, role: 'owner' }], send: null, ...over })

const PARTIES: SendParty[] = [
  party('cedarfork', 'Cedar Fork Drain', { contacts: [{ name: 'Ana Pruitt', email: 'ana@cedarfork.test', role: 'owner' }], send: sent() }),
  party('lonemesa', 'Lone Mesa Excavation', { contacts: [{ name: 'Ben Winters', email: 'ben@lonemesa.test' }, { name: 'Cy Doyle', email: 'cy@lonemesa.test', role: 'office' }] }),
  party('pecos', 'Pecos Insulation', { contacts: [{ name: 'Gil Marsh', email: 'gil@pecos.test' }] }),
  party('hilltop', 'Hilltop Electric', { page: { state: 'none' }, contacts: [{ name: 'Noor Abbasi', email: 'noor@hilltop.test' }] }),
  party('tollgate', 'Tollgate Mechanical', { page: { state: 'off', offOn: '2026-10-03' }, contacts: [{ name: 'Pat Lindqvist', email: 'pat@tollgate.test' }] }),
]

const ok = async () => ({ ok: true as const, value: true })

function draw(over: Partial<Parameters<typeof BuilderSendList>[0]> = {}) {
  const props = {
    title: "Send the sheet to this job's trades",
    lead: 'A trade you send it to gets an email.',
    parties: PARTIES,
    revision: 1,
    published: true,
    unpublishedWords: "Publish this job's sheet first.",
    unread: '',
    noun: 'trade' as const,
    defaultNote: 'Here is what your certificate must show on this job.',
    emptyWords: 'No trade is on this job yet.',
    onSend: vi.fn(ok),
    onTakeOff: vi.fn(ok),
    onTurnPageOn: vi.fn(ok),
    ...over,
  }
  render(<BuilderSendList {...props} />)
  return props
}

const row = (id: string) => document.querySelector(`[data-send-party="${id}"]`) as HTMLElement

describe('BuilderSendList', () => {
  it('says where each send stands, and what stands in the way of the rest', () => {
    draw()
    expect(within(row('cedarfork')).getByText('Sent Nov 12 to Ana Pruitt')).toBeTruthy()
    expect(within(row('cedarfork')).getByText('Opened Nov 14')).toBeTruthy()
    expect(within(row('hilltop')).getByText('No page yet')).toBeTruthy()
    expect(within(row('tollgate')).getByText('Their page is off')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send to 2 trades who are ready' })).toBeTruthy()
    expect(screen.getByText('Held: Hilltop Electric has no page yet. Send to them alone to make one.')).toBeTruthy()
    expect(screen.getByText('Held: Tollgate Mechanical. Their page is off.')).toBeTruthy()
    expect(screen.getByText('Each send is kept under Sent copies on Documents.')).toBeTruthy()
  })

  it('names a contact that is no person by its whole name, never by its first word', () => {
    // A GC's first contact is the customer's own record, named for the company. The second is a made-up test row.
    const gc = party('zzgc', 'ZZ TEST GC On Notice', { contacts: [{ name: 'ZZ TEST GC On Notice', email: 'office@zzgc.test' }, { name: 'ZZ Test Sink', email: 'sink@zzgc.test' }] })
    draw({ parties: [gc], noun: ['GC', 'GCs'], showAbout: true })
    fireEvent.click(screen.getByRole('button', { name: 'Send it to ZZ TEST GC On Notice' }))
    expect(screen.getByRole('button', { name: 'Send to ZZ TEST GC On Notice' })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'To' }), { target: { value: 'sink@zzgc.test' } })
    expect(screen.getByRole('button', { name: 'Send to ZZ Test Sink' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Send to ZZ' })).toBeNull()
  })

  it('opens a box that names the person on its press, and sends the note to who was picked', async () => {
    const props = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Lone Mesa Excavation' }))
    expect(screen.getByRole('button', { name: 'Send to Ben Winters' })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'To' }), { target: { value: 'cy@lonemesa.test' } })
    expect(screen.getByRole('option', { name: 'Cy Doyle, office' })).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'A note to them' }), { target: { value: 'A made-up note.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send to Cy Doyle' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(1))
    expect(props.onSend).toHaveBeenCalledWith(PARTIES[1], { name: 'Cy Doyle', email: 'cy@lonemesa.test', role: 'office' }, 'A made-up note.', 'first', false, null)
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'A note to them' })).toBeNull())
  })

  it('says a send to someone with no page makes one', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Hilltop Electric' }))
    expect(screen.getByText('Hilltop Electric has no page yet. Sending makes one.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Send to Noor Abbasi' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('never turns a page back on: the send is dead, and turning the page on is its own press', async () => {
    const props = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Tollgate Mechanical' }))
    expect(screen.getByText(/Their page was turned off on Oct 3\. A send never turns a page back on\./)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Send to Pat Lindqvist' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Turn their page on' }))
    await waitFor(() => expect(props.onTurnPageOn).toHaveBeenCalledWith(PARTIES[4]))
    expect(props.onSend).not.toHaveBeenCalled()
  })

  it('holds an unread revision until Send it anyway is ticked', async () => {
    const props = draw({ unread: 'Your insurance agent has not checked your usual sheet.' })
    const all = screen.getByRole('button', { name: 'Send to 2 trades who are ready' }) as HTMLButtonElement
    expect(all.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Your insurance agent has not checked your usual sheet. Send it anyway.' }))
    expect(all.disabled).toBe(false)
    fireEvent.click(all)
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(2))
    expect(vi.mocked(props.onSend).mock.calls.map((c) => [c[0].id, c[1].email, c[3], c[4]])).toEqual([
      ['lonemesa', 'ben@lonemesa.test', 'first', true],
      ['pecos', 'gil@pecos.test', 'first', true],
    ])
    expect(await screen.findByText('Sent to 2 trades. Held 2.')).toBeTruthy()
  })

  it('says why a second press cannot go right under it, and names that line for a reader of the screen (punch list #416)', () => {
    const offParty = party('tollgate', 'Tollgate Mechanical', { page: { state: 'off', offOn: '2026-10-03' }, contacts: [{ name: 'Pat Lindqvist', email: 'pat@tollgate.test' }], send: sent({ contactName: 'Pat Lindqvist', contactEmail: 'pat@tollgate.test' }) })
    draw({ parties: [PARTIES[0]!, offParty], unread: 'Your insurance agent has not checked your usual sheet.' })
    const why = (id: string) => row(id).querySelector('[data-resend-hold]') as HTMLElement | null
    const again = (name: string) => screen.getByRole('button', { name: `Send it again, ${name}` }) as HTMLButtonElement
    // A page that is off: the reason sits in the row, not only on its chip.
    expect(why('tollgate')?.getAttribute('data-resend-hold')).toBe('page-off')
    // The words, then the press that turns the page on.
    expect(why('tollgate')?.textContent).toBe('Their page was turned off on Oct 3. A send never turns a page back on. Turn their page on')
    expect(again('Tollgate Mechanical').getAttribute('aria-describedby')?.split(' ')).toContain(why('tollgate')?.id)
    // An unread revision: the row names the tick that sits at the foot of the card.
    expect(why('cedarfork')?.textContent).toBe('Your insurance agent has not checked your usual sheet. Tick Send it anyway first.')
    expect(again('Cedar Fork Drain').getAttribute('aria-describedby')?.split(' ')).toContain(why('cedarfork')?.id)
    // Ticked: the reason goes with the hold, and the page that is off still says its own.
    fireEvent.click(screen.getByRole('checkbox'))
    expect(why('cedarfork')).toBeNull()
    expect(again('Cedar Fork Drain').disabled).toBe(false)
    expect(why('tollgate')?.getAttribute('data-resend-hold')).toBe('page-off')
  })

  it('turns a sent trade\'s page back on from its own row (punch list #416, walk 1d)', async () => {
    const offParty = party('tollgate', 'Tollgate Mechanical', { page: { state: 'off', offOn: '2026-10-03' }, contacts: [{ name: 'Pat Lindqvist', email: 'pat@tollgate.test' }], send: sent({ contactName: 'Pat Lindqvist', contactEmail: 'pat@tollgate.test' }) })
    const props = draw({ parties: [PARTIES[0]!, offParty] })
    // The press sits in the line that says why the send is dead, on the row whose page is off and on no other.
    const turnOn = within(row('tollgate').querySelector('[data-resend-hold="page-off"]') as HTMLElement).getByRole('button', { name: 'Turn on the page of Tollgate Mechanical' })
    expect(turnOn.textContent).toBe('Turn their page on')
    expect(within(row('cedarfork')).queryByRole('button', { name: /^Turn on the page/ })).toBeNull()
    fireEvent.click(turnOn)
    await waitFor(() => expect(props.onTurnPageOn).toHaveBeenCalledWith(offParty))
    // It sends nothing by itself.
    expect(props.onSend).not.toHaveBeenCalled()
  })

  it('says why on the row when the page could not be turned on', async () => {
    const offParty = party('tollgate', 'Tollgate Mechanical', { page: { state: 'off', offOn: '2026-10-03' }, send: sent({ contactName: 'Tollgate Mechanical Owner', contactEmail: 'owner@tollgate.test' }) })
    draw({ parties: [offParty], onTurnPageOn: vi.fn(async () => ({ ok: false as const, error: 'Only a dev can turn a page on.' })) })
    fireEvent.click(screen.getByRole('button', { name: 'Turn on the page of Tollgate Mechanical' }))
    expect((await within(row('tollgate')).findByRole('alert')).textContent).toBe('Only a dev can turn a page on.')
  })

  it('says to publish first beside a second press while nothing is published, and nothing beside a press that can go', () => {
    draw({ published: false })
    expect((row('cedarfork').querySelector('[data-resend-hold]') as HTMLElement).textContent).toBe("Publish this job's sheet first.")
    cleanup()
    draw()
    expect(row('cedarfork').querySelector('[data-resend-hold]')).toBeNull()
  })

  it('draws a second press that cannot go as dead, and as live once it can', () => {
    draw({ unread: 'Your insurance agent has not checked your usual sheet.' })
    const again = () => within(row('cedarfork')).getByRole('button', { name: /^(Send it again|Tell them it changed), Cedar Fork/ }) as HTMLButtonElement
    // An unread revision not waved through: the press is dead, and looks it.
    expect(again().disabled).toBe(true)
    expect(again().style.background).toBe(DEAD_PRESS_FILL)
    expect(again().style.cursor).toBe('not-allowed')
    fireEvent.click(screen.getByRole('checkbox'))
    expect(again().disabled).toBe(false)
    expect(again().style.background).toBe('var(--surface)')
    expect(again().style.cursor).toBe('pointer')
  })
  it('keeps going past a send that fails, and names it with its reason', async () => {
    const onSend = vi.fn(async (p: SendParty) => (p.id === 'lonemesa' ? { ok: false as const, error: 'The email did not go. Nothing was recorded. Try again.' } : { ok: true as const, value: true }))
    draw({ onSend })
    fireEvent.click(screen.getByRole('button', { name: 'Send to 2 trades who are ready' }))
    expect(await screen.findByText('Sent to 1 trade. Held 2. 1 did not send.')).toBeTruthy()
    expect(onSend).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Lone Mesa Excavation: The email did not go. Nothing was recorded. Try again.')).toBeTruthy()
  })

  it('sends again, tells them it changed, and takes a send off their page', async () => {
    const props = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send it again, Cedar Fork Drain' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(1))
    expect(vi.mocked(props.onSend).mock.calls[0]?.slice(1, 4)).toEqual([{ name: 'Ana Pruitt', email: 'ana@cedarfork.test', role: 'owner' }, '', 'again'])
    fireEvent.click(screen.getByRole('button', { name: 'Take it off the page of Cedar Fork Drain' }))
    await waitFor(() => expect(props.onTakeOff).toHaveBeenCalledWith(PARTIES[0]))
    cleanup()
    const next = draw({ revision: 2 })
    expect(within(row('cedarfork')).getByText('Changed since they opened it')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tell them it changed, Cedar Fork Drain' }))
    await waitFor(() => expect(next.onSend).toHaveBeenCalledTimes(1))
    expect(vi.mocked(next.onSend).mock.calls[0]?.[3]).toBe('changed')
  })

  it('sends again to the person the send went to, not a namesake, and says who', async () => {
    const owner = { name: 'Ana Pruitt', email: 'ana@cedarfork.test', role: 'owner' }
    const office = { name: 'Ana Pruitt', email: 'office@cedarfork.test', role: 'office' }
    const twoAnas = party('cedarfork', 'Cedar Fork Drain', { contacts: [owner, office], send: sent({ contactEmail: 'office@cedarfork.test' }) })
    const props = draw({ parties: [twoAnas] })
    const line = row('cedarfork').querySelector('[data-goes-to]') as HTMLElement
    expect(line.textContent).toBe('It goes to Ana Pruitt at office@cedarfork.test.')
    const again = screen.getByRole('button', { name: 'Send it again, Cedar Fork Drain' })
    expect(again.getAttribute('aria-describedby')).toBe(line.id)
    fireEvent.click(again)
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(1))
    expect(vi.mocked(props.onSend).mock.calls[0]?.[1]).toEqual(office)
  })

  it('does not send again to someone else once the person it went to is off the record', () => {
    const gone = party('cedarfork', 'Cedar Fork Drain', { contacts: [{ name: 'Ana Pruitt', email: 'ana@cedarfork.test', role: 'owner' }], send: sent({ contactEmail: 'office@cedarfork.test' }) })
    const props = draw({ parties: [gone] })
    const again = screen.getByRole('button', { name: 'Send it again, Cedar Fork Drain' }) as HTMLButtonElement
    expect(again.disabled).toBe(true)
    expect(again.style.background).toBe(DEAD_PRESS_FILL)
    expect((row('cedarfork').querySelector('[data-goes-to="nobody"]') as HTMLElement).textContent).toBe('Ana Pruitt at office@cedarfork.test is no longer on the record of Cedar Fork Drain. Take it off their page, then send it to someone who is.')
    fireEvent.click(again)
    expect(props.onSend).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Take it off the page of Cedar Fork Drain' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('asks a GC\u2019s send what it is about, and sends the job that was picked', async () => {
    const gc = party('northgate', 'Northgate Builders', { contacts: [{ name: 'Dana Whitlock', email: 'dana@northgate.test' }], jobs: [{ id: 'j1', label: 'Pike Street clinic · Job 1180' }] })
    const props = draw({ parties: [gc], showAbout: true, noun: ['GC', 'GCs'] })
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Northgate Builders' }))
    const about = screen.getByRole('combobox', { name: 'What it is about' }) as HTMLSelectElement
    expect([...about.options].map((o) => o.textContent)).toEqual(['All their jobs with you', 'Pike Street clinic · Job 1180'])
    fireEvent.change(about, { target: { value: 'j1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Whitlock' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(1))
    expect(vi.mocked(props.onSend).mock.calls[0]?.[5]).toBe('j1')
  })

  it('sends about all their jobs when nobody picks, and never asks a trade', async () => {
    const gc = party('northgate', 'Northgate Builders', { contacts: [{ name: 'Dana Whitlock', email: 'dana@northgate.test' }], jobs: [{ id: 'j1', label: 'Pike Street clinic · Job 1180' }] })
    const props = draw({ parties: [gc], showAbout: true })
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Northgate Builders' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Whitlock' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(1))
    expect(vi.mocked(props.onSend).mock.calls[0]?.[5]).toBeNull()
    cleanup()
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Lone Mesa Excavation' }))
    expect(screen.queryByRole('combobox', { name: 'What it is about' })).toBeNull()
  })

  it('finds a party by name in a long list, and says how many more there are', () => {
    const many = Array.from({ length: 15 }, (_, i) => party(`gc${i}`, `Made-up Builders ${i}`))
    draw({ parties: [...many, party('northgate', 'Northgate Builders')], findWords: 'Find a GC' })
    expect(document.querySelectorAll('[data-send-party]')).toHaveLength(12)
    expect(screen.getByText('4 more. Find a GC to see the rest.')).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a GC' }), { target: { value: 'north' } })
    expect([...document.querySelectorAll('[data-send-party]')].map((r) => r.getAttribute('data-send-party'))).toEqual(['northgate'])
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a GC' }), { target: { value: 'nobody at all' } })
    expect(screen.getByText('Nobody matches \u2018nobody at all\u2019.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(document.querySelectorAll('[data-send-party]')).toHaveLength(12)
    // The one press still counts everyone who is ready, found or not.
    expect(screen.getByRole('button', { name: 'Send to 16 trades who are ready' })).toBeTruthy()
  })

  it('counts a reason that holds many on one line, and opens their names on a press', () => {
    // Most GCs have no page yet: fifteen made-up ones, one whose page is off, and one who is ready.
    const noPage = Array.from({ length: 15 }, (_, i) => party(`gc${i}`, `Made-up Builders ${i + 1}`, { page: { state: 'none' } }))
    draw({ parties: [party('northgate', 'Northgate Builders'), party('alder', 'Alder Homes', { page: { state: 'off', offOn: '2026-10-03' } }), ...noPage], noun: ['GC', 'GCs'], findWords: 'Find a GC' })
    expect(screen.getByRole('button', { name: 'Send to 1 GC who is ready' })).toBeTruthy()
    // One line for the fifteen, where there were fifteen lines. The one whose page is off keeps its own line.
    expect(screen.getByText('Held: Alder Homes. Their page is off.')).toBeTruthy()
    const fold = document.querySelector('[data-held="no-page"]') as HTMLDetailsElement
    expect(fold.querySelector('summary')?.textContent).toBe('Held: 15 GCs have no page yet. Send to one alone to make its page.')
    expect(screen.queryByText(/^Held: Made-up Builders/)).toBeNull()
    expect(fold.open).toBe(false)
    expect([...fold.querySelectorAll('li')].map((li) => li.textContent)).toHaveLength(15)
    expect(within(fold).getByText('Made-up Builders 15')).toBeTruthy()
  })

  it('says who each email of the one press goes to, before it is pressed', () => {
    draw()
    const goes = document.querySelector('[data-batch-goes-to]') as HTMLElement
    // The first person on each ready trade. The second person at Lone Mesa is reached from its own row.
    expect([...goes.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Lone Mesa Excavation: it goes to Ben Winters at ben@lonemesa.test.', 'Pecos Insulation: it goes to Gil Marsh at gil@pecos.test.'])
    expect(goes.textContent).not.toContain('Cy Doyle')
    expect(goes.textContent).not.toContain('Hilltop Electric')
    cleanup()
    // Nothing published: nothing would go, so nobody is named.
    draw({ published: false })
    expect(document.querySelector('[data-batch-goes-to]')).toBeNull()
  })

  it('folds who the emails go to once many are ready', () => {
    const ready = Array.from({ length: 5 }, (_, i) => party(`gc${i}`, `Made-up Builders ${i + 1}`))
    draw({ parties: ready, noun: ['GC', 'GCs'] })
    const fold = document.querySelector('details[data-batch-goes-to]') as HTMLDetailsElement
    expect(fold.querySelector('summary')?.textContent).toBe('See who the 5 emails go to')
    expect(fold.open).toBe(false)
    expect(within(fold).getByText('owner@gc4.test')).toBeTruthy()
  })

  it('asks before the one press when its caller wants that, and sends nothing on a no', async () => {
    const beforeBatch = vi.fn(async (_ready: SendParty[]) => false)
    const props = draw({ beforeBatch })
    fireEvent.click(screen.getByRole('button', { name: 'Send to 2 trades who are ready' }))
    await waitFor(() => expect(beforeBatch).toHaveBeenCalledTimes(1))
    expect(beforeBatch.mock.calls[0]?.[0]?.map((p) => p.id)).toEqual(['lonemesa', 'pecos'])
    expect(props.onSend).not.toHaveBeenCalled()
    beforeBatch.mockResolvedValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Send to 2 trades who are ready' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(2))
  })

  it('names the reason when one send is refused', async () => {
    draw({ onSend: vi.fn(async () => ({ ok: false as const, error: 'That company is not on this job.' })) })
    fireEvent.click(screen.getByRole('button', { name: 'Send it to Pecos Insulation' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send to Gil Marsh' }))
    expect((await screen.findByRole('alert')).textContent).toBe('That company is not on this job.')
    expect(screen.getByRole('button', { name: 'Send to Gil Marsh' })).toBeTruthy()
  })

  it('is dead until the sheet is published, and says what to do first', () => {
    draw({ published: false })
    expect((screen.getByRole('button', { name: 'Send to 2 trades who are ready' }) as HTMLButtonElement).disabled).toBe(true)
    // Under the one press, and under the sent row's own dead press (punch list #416).
    expect(screen.getAllByText("Publish this job's sheet first.").map((el) => el.hasAttribute('data-resend-hold'))).toEqual([true, false])
  })

  it('says so with nobody on the job', () => {
    draw({ parties: [] })
    expect(screen.getByText('No trade is on this job yet.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Send to/ })).toBeNull()
  })
})
