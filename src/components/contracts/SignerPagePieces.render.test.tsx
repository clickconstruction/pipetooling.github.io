// @vitest-environment jsdom
/**
 * The row of three steps on the two pages of one signing (card #471). Each step's word is one line beside its
 * number. On a row too narrow for the three words, all three draw the number over the word, so the three read alike.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { SignerSteps } from './SignerPagePieces'
import { CODE_PAGE_WORDS } from '../../lib/contracts/signingCodePage'

/** Stands in for the browser's measure of the row: jsdom lays nothing out. */
function rowIs(width: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0, toJSON: () => ({}) })
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('SignerSteps', () => {
  for (const lang of ['en', 'es'] as const) {
    it(`draws the three steps side by side on a phone 390 wide, each word on one line (${lang})`, () => {
      rowIs(300)
      render(<SignerSteps steps={CODE_PAGE_WORDS[lang].steps} current={0} label={CODE_PAGE_WORDS[lang].stepsLabel} />)
      const row = screen.getByTestId('signer-steps')
      expect(row.getAttribute('data-stacked')).toBe('false')
      // No column is narrower than its own word, so a long word takes room from its neighbours and never breaks.
      expect(row.style.gridTemplateColumns).toBe('repeat(3, minmax(max-content, 1fr))')
      const steps = within(row).getAllByRole('listitem')
      expect(steps).toHaveLength(3)
      for (const li of steps) {
        expect(li.style.flexDirection).toBe('')
        expect((li.lastElementChild as HTMLElement).style.whiteSpace).toBe('nowrap')
      }
      expect(steps[0]?.getAttribute('aria-current')).toBe('step')
    })

    it(`draws each number over its word on a phone 320 wide, all three alike (${lang})`, () => {
      rowIs(230)
      render(<SignerSteps steps={CODE_PAGE_WORDS[lang].steps} current={2} label={CODE_PAGE_WORDS[lang].stepsLabel} />)
      const row = screen.getByTestId('signer-steps')
      expect(row.getAttribute('data-stacked')).toBe('true')
      expect(row.style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
      const steps = within(row).getAllByRole('listitem')
      for (const li of steps) {
        expect(li.style.flexDirection).toBe('column')
        expect((li.lastElementChild as HTMLElement).style.whiteSpace).toBe('nowrap')
      }
      expect(steps.map((li) => li.textContent)).toEqual(CODE_PAGE_WORDS[lang].steps.map((words, at) => `${at + 1}${words}`))
      expect(steps[2]?.getAttribute('aria-current')).toBe('step')
    })
  }

  it('draws side by side before the row is measured', () => {
    render(<SignerSteps steps={CODE_PAGE_WORDS.en.steps} current={0} label={CODE_PAGE_WORDS.en.stepsLabel} />)
    expect(screen.getByTestId('signer-steps').getAttribute('data-stacked')).toBe('false')
  })
})
