// @vitest-environment jsdom
/**
 * A vendor's half-filled form holds the app's own reload off (finding 557). A tick, a picked day or a choice is not
 * typed words, so the page-wide watch for typed words never saw them, and this form said nothing of holding work.
 * A tab hidden five minutes while a new build waited reloaded, and the answers were gone. Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { emptyFormSchema, type FormValues } from '../../../lib/forms/formSchema'
import { placeKind } from '../../../lib/forms/formKinds'
import { __resetUnsavedWorkForTests, unsavedHoldCount, unsavedHoldLabels } from '../../../lib/unsavedWork'
import { IDLE_HIDDEN_MIN_MS, decideAutoReload } from '../../../lib/autoReload'

vi.mock('../../../hooks/useMatchMedia', () => ({ useMatchMedia: () => true }))
// The page is pdf.js on a canvas, which jsdom cannot draw.
vi.mock('../formStudio/PdfPageCanvas', () => ({ PdfPageCanvas: () => <div data-page /> }))

import { ContractFormFill } from './ContractFormFill'

const schema = placeKind(emptyFormSchema([{ width: 612, height: 792 }]), 'legal_name', 1, 'signer', { x: 60, y: 700 }).schema
const SEEDED: FormValues = { legal_name: 'ZZ Test Supply' }

const draw = (values: FormValues) =>
  render(<ContractFormFill schema={schema} templateUrl="/form.pdf" values={values} onValuesChange={() => {}} lang="en" onLangChange={() => {}} errors={{}} todayLabel="Nov 30, 2026" signature={null} seeded={SEEDED} />)

/** The idle moment as the app meets it: a new build waits, the tab was hidden past five minutes, nothing typed, no box focused. */
const idleReload = () =>
  decideAutoReload({
    moment: 'idle',
    updateWaiting: true,
    framed: false,
    interacted: true,
    msSinceLoad: 600_000,
    typedText: false,
    editableFocused: false,
    dialogOpen: false,
    unsavedHolds: unsavedHoldCount(),
    inFlightWrites: 0,
    msSinceLastAutoReload: null,
    msSinceDismissed: null,
    hiddenForMs: IDLE_HIDDEN_MIN_MS + 1000,
  })

afterEach(() => {
  cleanup()
  __resetUnsavedWorkForTests()
})

describe('ContractFormFill holds a reload off once the signer has answered (finding 557)', () => {
  it('as it opened, with only what was filled in ahead, it holds nothing and the idle reload goes', () => {
    draw({ ...SEEDED })
    expect(unsavedHoldCount()).toBe(0)
    expect(idleReload().reload).toBe(true)
  })

  it('ticks only: the form holds, and the idle reload is refused with that reason', () => {
    draw({ ...SEEDED, agree: true })
    expect(unsavedHoldCount()).toBe(1)
    expect(unsavedHoldLabels()).toEqual(['Form answers'])
    const decision = idleReload()
    expect(decision.reload).toBe(false)
    expect(decision.reason).toContain('hold unsaved work')
  })

  it('a picked day only holds it too, and the hold is let go when the form leaves the page', () => {
    const view = draw({ ...SEEDED, signed_on: '2026-11-29' })
    expect(unsavedHoldCount()).toBe(1)
    view.unmount()
    expect(unsavedHoldCount()).toBe(0)
    expect(idleReload().reload).toBe(true)
  })
})
