import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { CONSOLE_CHAIN, CONSOLE_READERS } from './consoleChain'
import { sideKey } from './consoleLoad'
import { BILL_READERS, BILL_STEPS, billSides, gcReviewRead, heldRead } from './consoleBill'
import { READ_FAILED_WORDS } from './onceRead'

const words = (text: string | null | undefined): string => (text == null ? '' : plainSentence(text))

describe('the Bill band’s readers', () => {
  it('answers readers the chain names, each on the people’s side of its own step', () => {
    const steps = CONSOLE_CHAIN.flatMap((band) => band.steps)
    for (const reader of BILL_READERS) {
      expect(CONSOLE_READERS).toContain(reader)
      const step = steps.find((s) => s.key === BILL_STEPS[reader])
      expect(step?.people.kind === 'line' ? step.people.reader : null).toBe(reader)
    }
  })

  it('names GCs on the GC review line, since the count is of GCs (the person’s answer of 2026-12-08)', () => {
    const step = CONSOLE_CHAIN.flatMap((band) => band.steps).find((s) => s.key === BILL_STEPS.gc_reviews_waiting)
    expect(step?.people.kind === 'line' ? step.people.unit : null).toEqual(['GC waiting on this week’s review', 'GCs waiting on this week’s review'])
    expect(step?.people.kind === 'line' ? step.people.door?.to : null).toBe('/jobs?tab=stages&gcReview=1')
  })
})

describe('gcReviewRead', () => {
  it('counts the week’s GCs nobody has certified, and says how many are', () => {
    const read = gcReviewRead({ gcs_outstanding: 7, gcs_certified: 3 })
    expect(read.count).toBe(4)
    expect(words(read.more)).toBe('3 of 7 GCs certified this week.')
  })

  it('says one GC in the singular, and reads a whole week certified as nothing waiting', () => {
    const read = gcReviewRead({ gcs_outstanding: 1, gcs_certified: 1 })
    expect(read.count).toBe(0)
    expect(words(read.more)).toBe('1 of 1 GC certified this week.')
  })

  it('never counts below nothing when more are certified than have bills out', () => {
    expect(gcReviewRead({ gcs_outstanding: 2, gcs_certified: 5 }).count).toBe(0)
  })

  it('reads a week with no GC to review as an empty line', () => {
    expect(gcReviewRead({ gcs_outstanding: 0, gcs_certified: 0 })).toEqual({ count: 0 })
  })
})

describe('heldRead', () => {
  it('counts the bills a person can act on, and says how many bills are on file', () => {
    const read = heldRead({ bills: 1240, needPerson: 12 })
    expect(read.count).toBe(12)
    expect(words(read.more)).toBe('Of 1,240 supply-house bills on file.')
  })

  it('says one bill in the singular', () => {
    expect(words(heldRead({ bills: 1, needPerson: 1 }).more)).toBe('Of 1 supply-house bill on file.')
  })

  it('reads no bill needing a person as an empty line', () => {
    expect(heldRead({ bills: 40, needPerson: 0 })).toEqual({ count: 0 })
  })
})

describe('billSides', () => {
  it('draws nothing for a read still on its way', () => {
    const sides = billSides({ gcReview: { status: 'reading' }, held: { status: 'reading' } })
    expect(sides.reads.size).toBe(0)
    expect(sides.closed.size).toBe(0)
  })

  it('puts the answered read on its own step', () => {
    const sides = billSides({ gcReview: { status: 'ok', value: { gcs_outstanding: 5, gcs_certified: 2 } }, held: { status: 'ok', value: { bills: 9, needPerson: 4 } } })
    expect(sides.reads.get(sideKey('bill.gc_review', 'people'))?.count).toBe(3)
    expect(sides.reads.get(sideKey('bill.supply', 'people'))?.count).toBe(4)
  })

  it('says a failed read could not be read', () => {
    const sides = billSides({ gcReview: { status: 'failed' }, held: { status: 'reading' } })
    expect(sides.closed.get('bill.gc_review')).toBe(READ_FAILED_WORDS)
    expect(sides.reads.size).toBe(0)
  })
})
