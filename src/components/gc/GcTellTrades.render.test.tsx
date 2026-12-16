// @vitest-environment jsdom
/**
 * GC mode, the real build, the schedule's PR 13b: the Tell the trades window on main's test state. Fair Oaks D's TPO
 * membrane moved 30 days, so Summit Roofing and Cool Breeze Mechanical are to tell. One chip per company with its lines,
 * the picked company's email as it will go, one press for every company, and then who was told and who was not, with
 * why. Every sentence a first-timer reads passes plain words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { CHANGE_SENT_BEFORE, GcTellTrades } from './GcTellTrades'
import { addDays } from '../../lib/gc/building'
import { moveRecord, planMove } from '../../lib/gc/schedule/moves'
import { initialGcState } from '../../lib/gc/schedule/testState'
import { GC_TRADE_EMAIL_REFUSALS } from '../../lib/gc/tradeEmail'
import type { TellTheTrades } from '../../lib/gc/tellTradesIo'
import type { TradeTell } from '../../lib/gc/tellChanges'
import type { ChangeOrder, GcProject, Rfi } from '../../lib/gc/types'
import { plainWordsFailures } from '../../lib/plainWords'

afterEach(cleanup)

const s = initialGcState()
function moved(): GcProject {
  const p = s.projects.find((x) => x.id === 'fairoaksd')!
  const a = p.schedule!.activities.find((x) => x.lineId === 'froof-1')!
  const plan = planMove(p, 'froof-1', addDays(a.start, 30), addDays(a.finish, 30))!
  const move = moveRecord(p.schedule!, 'froof-1', plan, { reason: 'weather', note: 'Rain stopped the roof for a week.', by: 'Robert' }, s.today)
  return { ...p, schedule: { ...p.schedule!, activities: plan.activities, moves: [move] } }
}

describe('GcTellTrades: the window the trades are told from', () => {
  it('shows each company with its lines, the picked one’s email, and tells them all on one press', async () => {
    const answer: TellTheTrades = {
      told: [{ companyId: 'summit', company: 'Summit Roofing' }],
      refused: [{ companyId: 'coolbreeze', company: 'Cool Breeze Mechanical', words: GC_TRADE_EMAIL_REFUSALS.noEmail }],
    }
    const onTell = vi.fn((_companies: TradeTell[]) => Promise.resolve(answer))
    const onClose = vi.fn()
    render(<GcTellTrades state={s} project={moved()} onTell={onTell} onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Tell the trades' })
    expect(dialog.textContent).toContain('1 move not told yet. Each company gets one email, in its language, with its old and new days and why. It answers from its portal.')
    const chips = within(within(dialog).getByRole('group', { name: 'Companies to tell' })).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual(['Summit Roofing · 2 lines', 'Cool Breeze Mechanical · 3 lines'])
    const email = () => dialog.querySelector('[data-tell-email]')!.textContent!
    expect(email()).toContain('Your dates moved on')
    expect(email()).toContain('TPO membrane')
    fireEvent.click(chips[1]!)
    expect(email()).toContain('Rooftop units')
    expect(dialog.textContent).toContain("2 emails go out, each with the company's portal link.")
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tell 2 companies' }))
    await waitFor(() => expect(dialog.querySelector('[data-tell-result]')).toBeTruthy())
    expect(onTell.mock.calls[0]![0].map((c) => c.partner.company)).toEqual(['Summit Roofing', 'Cool Breeze Mechanical'])
    expect(dialog.querySelector('[data-tell-result]')!.textContent).toBe(`Told Summit Roofing.Cool Breeze Mechanical was not told. ${GC_TRADE_EMAIL_REFUSALS.noEmail}`)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('names the one company on its press when there is one', () => {
    const p = moved()
    const one = { ...p, schedule: { ...p.schedule!, moves: p.schedule!.moves!.map((m) => ({ ...m, toldOn: s.today, toldTo: ['summit'] })) } }
    render(<GcTellTrades state={s} project={one} onTell={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Tell Cool Breeze Mechanical' })).toBeTruthy()
    expect(screen.getByText(/^1 email goes out/)).toBeTruthy()
  })

  it('says each thing a first-timer reads in plain words', () => {
    const said = [
      'Tell the trades their dates moved',
      '1 move not told yet.',
      'Each company gets one email, in its language, with its old and new days and why.',
      'It answers from its portal.',
      '2 emails go out, each with the company\'s portal link.',
      'The schedule reads again with who was told.',
      'Told Summit Roofing and Cool Breeze Mechanical.',
      'Cool Breeze Mechanical was not told.',
    ]
    for (const words of said) expect(plainWordsFailures(words), words).toEqual([])
  })
})

/** A change order the owner signed and sent to the roof's company, and an RFI that company asked, answered. */
const roof = s.projects.find((x) => x.id === 'fairoaksd')!.packages.find((k) => k.invites.some((i) => i.id === k.awardedInviteId && i.partnerId === 'summit'))!
const co: ChangeOrder = { id: 'co-1', number: 1, description: 'Add two roof drains.', reason: 'owner', schedule: 'none', packageId: roof.id, cost: 1800, price: 1980, status: 'signed', sentOn: '2026-12-01', answeredOn: '2026-12-03', pctDone: 0, tradeChange: { status: 'sent', sentOn: '2026-12-04', signedOn: null, sovLineId: 'line-co' } }
const answered: Rfi = { id: 'rfi-1', number: 1, question: 'Which curb at the rooftop units?', sheets: [], packageId: null, partnerId: 'summit', askedOn: '2026-12-01', holds: [], neededDays: 3, sentToArchitectOn: null, answer: { on: '2026-12-05', text: 'The 14 inch curb on M-201.', by: 'us', impact: 'none', cost: 0, days: 0 }, changeOrderId: null }

describe('GcTellTrades with a signed change order and an answered RFI (punch list #494, PR 5b)', () => {
  it('says what changed, shows each change’s email under the dates, and names the part that was not told', async () => {
    const answer: TellTheTrades = {
      told: [{ companyId: 'summit', company: 'Summit Roofing' }],
      refused: [{ companyId: 'summit', company: 'Summit Roofing', words: GC_TRADE_EMAIL_REFUSALS.sendFailed, what: 'of Change order 1' }],
    }
    const onTell = vi.fn((_companies: TradeTell[]) => Promise.resolve(answer))
    render(<GcTellTrades state={s} project={{ ...moved(), rfis: [answered] }} changes={{ receipts: [], orders: [co] }} onTell={onTell} onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Tell the trades' })
    expect(within(dialog).getByRole('heading', { name: 'Tell the trades what changed' })).toBeTruthy()
    expect(dialog.textContent).toContain('1 move and 2 changes not told yet. Each company gets one email for its moved days and one for each change, in its language.')
    const chips = within(within(dialog).getByRole('group', { name: 'Companies to tell' })).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual(['Summit Roofing · 2 lines · 2 changes', 'Cool Breeze Mechanical · 3 lines'])
    const emails = [...dialog.querySelectorAll('[data-tell-email]')].map((e) => e.textContent ?? '')
    expect(emails).toHaveLength(3)
    expect(emails[0]).toContain('Your dates moved on')
    expect(emails[1]).toContain('Change order 1 on')
    expect(emails[1]).toContain(CHANGE_SENT_BEFORE)
    expect(emails[2]).toContain('RFI-001 on')
    expect(emails[2]).toContain('The answer: The 14 inch curb on M-201.')
    expect(emails[2]).not.toContain(CHANGE_SENT_BEFORE)
    expect(dialog.textContent).toContain('Up to 4 emails go out')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tell 2 companies' }))
    await waitFor(() => expect(dialog.querySelector('[data-tell-result]')).toBeTruthy())
    expect(onTell.mock.calls[0]![0].map((c) => [c.partner.company, c.changes.map((x) => x.email.key)])).toEqual([
      ['Summit Roofing', ['co-1:change', 'rfi-1:rfiAnswer']],
      ['Cool Breeze Mechanical', []],
    ])
    expect(dialog.querySelector('[data-tell-result]')!.textContent).toBe(`Told Summit Roofing.Summit Roofing was not told of Change order 1. ${GC_TRADE_EMAIL_REFUSALS.sendFailed}`)
  })

  it('tells a company of a change on a schedule nobody moved', () => {
    const still = { ...s.projects.find((x) => x.id === 'fairoaksd')!, rfis: [answered] }
    render(<GcTellTrades state={s} project={still} changes={{ receipts: [], orders: [] }} onTell={vi.fn()} onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Tell the trades' })
    expect(dialog.textContent).toContain('1 change not told yet.')
    expect(within(dialog).getByRole('button', { name: 'Tell Summit Roofing' })).toBeTruthy()
    expect(dialog.querySelectorAll('[data-tell-email]')).toHaveLength(1)
  })

  it('says why the changes are not in it when their read failed, and still offers the dates', () => {
    render(<GcTellTrades state={s} project={moved()} changes={null} changesProblem="You are offline." onTell={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).toBe('The change orders and RFIs to tell could not be read, so only moved dates are here. You are offline.')
    expect(screen.getByRole('button', { name: 'Tell 2 companies' })).toBeTruthy()
  })

  it('says each new thing a first-timer reads in plain words', () => {
    for (const words of [...CHANGE_SENT_BEFORE.split('. '), 'The change orders and RFIs to tell could not be read, so only moved dates are here.', 'Summit Roofing was not told of Change order 1.']) expect(plainWordsFailures(words), words).toEqual([])
  })
})
