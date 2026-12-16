// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { LienFlowLien } from '../../lib/jobs/lienInPlace'
import LienLapsedWindow from './LienLapsedWindow'

const { keepLapsedAnswer } = vi.hoisted(() => ({ keepLapsedAnswer: vi.fn() }))
vi.mock('../../lib/jobs/lienLapsedAnswerIo', () => ({ keepLapsedAnswer }))

// Every name, job and day here is made up. Today is 2026-12-02.
const TODAY = '2026-12-02'
const WHO = { id: 'u1', name: 'Alex Rivera' }
const lien = (n: string, over: Partial<LienFlowLien> = {}): LienFlowLien => ({ affidavitId: `a${n}`, jobId: `j${n}`, jobNumber: n, jobName: `ZZ Test ${n}`, bin: 'lapsed', suitYmd: '2026-11-10', daysLeft: -22, tone: 'quiet', note: '', open: 900, ...over })
const press = (key: string) => document.querySelector(`[data-lien-lapsed-press="${key}"]`) as HTMLButtonElement | null
const win = () => screen.queryByTestId('lien-lapsed-window')

function open(liens: LienFlowLien[], over: { who?: typeof WHO | null } = {}) {
  const onClose = vi.fn()
  const onChanged = vi.fn()
  const onOpenLien = vi.fn()
  renderWithProviders(
    <LienLapsedWindow affidavitIds={liens.map((l) => l.affidavitId)} startAffidavitId={liens[0]!.affidavitId} lienFor={(id) => liens.find((l) => l.affidavitId === id) ?? null} todayYmd={TODAY} who={over.who === undefined ? WHO : over.who} onClose={onClose} onChanged={onChanged} onOpenLien={onOpenLien} />,
  )
  return { onClose, onChanged, onOpenLien }
}

beforeEach(() => {
  keepLapsedAnswer.mockReset()
  keepLapsedAnswer.mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('LienLapsedWindow — what happened on a lien past its suit day (v2.9201, punch list #472 step 7)', () => {
  it('says which day passed and offers the three answers, each press naming its act', () => {
    open([lien('1098')])
    expect(win()!.textContent).toContain('The suit day has passed')
    expect(document.querySelector('[data-lien-lapsed-sub]')!.textContent).toBe('1098 · ZZ Test 1098')
    expect(Array.from(document.querySelectorAll('[data-lien-lapsed-what]')).map((p) => p.textContent)[0]).toBe('The last day to file suit on this lien was Nov 10.')
    expect([press('suit_filed')!.textContent, press('released')!.textContent, press('let_lapse')!.textContent]).toEqual(['Record suit filed on 1098', 'Record 1098 released', 'Record 1098 lapsed'])
    expect(press('take_back')).toBeNull()
    expect(document.querySelector('[data-lien-lapsed-kept]')).toBeNull()
  })

  it('an answer is kept on the lien with who pressed, the desk is told, and the window walks to the next lien', async () => {
    const { onClose, onChanged } = open([lien('1098'), lien('1097')])
    expect(document.querySelector('[data-lien-lapsed-walk]')!.textContent).toBe('1 of 2')
    fireEvent.click(press('suit_filed')!)
    await waitFor(() => expect(win()!.getAttribute('data-lien-lapsed-lien')).toBe('a1097'))
    expect(keepLapsedAnswer).toHaveBeenCalledTimes(1)
    const [id, answer] = keepLapsedAnswer.mock.calls[0]!
    expect(id).toBe('a1098')
    expect(answer).toMatchObject({ answer: 'suit_filed', by: 'u1', name: 'Alex Rivera' })
    expect(typeof answer.at).toBe('string')
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    // The last lien answered closes the window, saying something changed.
    fireEvent.click(press('let_lapse')!)
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true))
    expect(keepLapsedAnswer.mock.calls[1]![0]).toBe('a1097')
  })

  it('a write that fails leaves the lien on screen and says why', async () => {
    keepLapsedAnswer.mockRejectedValueOnce(new Error('This lien is no longer on record as filed.'))
    const { onClose, onChanged } = open([lien('1098')])
    fireEvent.click(press('released')!)
    await waitFor(() => expect(screen.getByText(/1098 is as it was: This lien is no longer on record as filed\./)).toBeTruthy())
    expect(onChanged).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(press('released')!.disabled).toBe(false)
  })

  it('an answered lien shows its answer with who and when, and the way back takes it off', async () => {
    const { onClose } = open([lien('1098', { note: 'Suit was filed', answer: { answer: 'suit_filed', by: 'u2', name: 'Sam Lee', at: '2026-11-20T15:00:00.000Z' } })])
    expect(win()!.getAttribute('data-lien-lapsed-answered')).toBe('yes')
    expect(document.querySelector('[data-lien-lapsed-kept]')!.textContent).toBe('Sam Lee answered Suit was filed on Nov 20.')
    // The answer on record cannot be pressed again; the other two change it.
    expect(press('suit_filed')!.disabled).toBe(true)
    expect(press('released')!.disabled).toBe(false)
    fireEvent.click(press('take_back')!)
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true))
    expect(keepLapsedAnswer).toHaveBeenCalledWith('a1098', null)
  })

  it('someone who is not the office reads the answer and has no press', () => {
    open([lien('1098', { answer: { answer: 'released', by: 'u2', name: 'Sam Lee', at: '2026-11-20T15:00:00.000Z' } })], { who: null })
    expect(document.querySelector('[data-lien-lapsed-kept]')!.textContent).toBe('Sam Lee answered Released on Nov 20.')
    expect(document.querySelectorAll('[data-lien-lapsed-press]').length).toBe(0)
    expect(document.querySelector('[data-lien-lapsed-read-only]')!.textContent).toBe('The office answers a lapsed lien.')
  })

  it('the door to the Lien window closes this one first', () => {
    const { onClose, onOpenLien } = open([lien('1098')])
    fireEvent.click(document.querySelector('[data-lien-lapsed-door="lien"]') as HTMLButtonElement)
    expect(onClose).toHaveBeenCalledWith(false)
    expect(onOpenLien).toHaveBeenCalledWith('j1098')
  })
})
