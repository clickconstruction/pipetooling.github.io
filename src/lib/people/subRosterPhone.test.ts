/** The words of a sub's card and sheet on a phone (punch list #521). */
import { describe, expect, it } from 'vitest'
import { subLoginLineWords, subRosterMoreWords, subTrackRecordWords } from './subRosterPhone'

describe('subRosterMoreWords', () => {
  it('opens on the act the sheet offers, then the portal and the two counts', () => {
    expect(subRosterMoreWords({ benched: false, portal: true, documents: 2, workOrders: 1 })).toBe('Bench · Portal · 2 documents · 1 work order')
    expect(subRosterMoreWords({ benched: true, portal: true, documents: 1, workOrders: 0 })).toBe('Reactivate · Portal · 1 document · 0 work orders')
  })

  it('names no portal for a viewer whose sheet draws none', () => {
    expect(subRosterMoreWords({ benched: false, portal: false, documents: 0, workOrders: 3 })).toBe('Bench · 0 documents · 3 work orders')
  })
})

describe('subTrackRecordWords', () => {
  it('reads as the desk cell does: sheets, settled, and back-charges only when there are some', () => {
    expect(subTrackRecordWords({ sheetCount: 1, settledCount: 0, backchargeTotal: 0, figuresKnown: true })).toBe('1 sheet · 0 settled')
    expect(subTrackRecordWords({ sheetCount: 4, settledCount: 3, backchargeTotal: 150, figuresKnown: true })).toBe('4 sheets · 3 settled · $150.00 backcharged')
  })

  it('withholds what comes from payments while the payment read is out', () => {
    expect(subTrackRecordWords({ sheetCount: 4, settledCount: 3, backchargeTotal: 150, figuresKnown: false })).toBe('4 sheets')
  })
})

describe('subLoginLineWords', () => {
  it('says who a teammate signs in as, a sub’s email, or that there is no login', () => {
    expect(subLoginLineWords({ teammateRole: 'superintendent', hasAccount: true, email: 'dana@example.com' })).toBe('signs in as superintendent')
    expect(subLoginLineWords({ teammateRole: '', hasAccount: true, email: null })).toBe('signs in as a teammate')
    expect(subLoginLineWords({ teammateRole: null, hasAccount: true, email: 'crew@example.com' })).toBe('crew@example.com')
    expect(subLoginLineWords({ teammateRole: null, hasAccount: true, email: null })).toBe('account linked')
    expect(subLoginLineWords({ teammateRole: null, hasAccount: false, email: null })).toBe('roster only — no login')
  })
})
