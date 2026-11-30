/**
 * Documents → Agreements, what a line can do where it sits: which lines carry Send again and Show the signing link,
 * which job papers open the Contract window, and the words around a new link. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { SEND_LABEL, SHOW_SIGNING_LINK_LABEL, agreementCanBeSent, agreementCanBeSentAgain, agreementMayHaveReminders, agreementOpensContractWindow, agreementPressName, linkWindowName, showSigningLinkConfirm } from './agreementsActs'

describe('agreementCanBeSentAgain', () => {
  it('is a staff, sub or partner paper that is out and not signed', () => {
    expect(agreementCanBeSentAgain({ kind: 'person_agreement', state: 'waiting', facts: { status: 'sent' } })).toBe(true)
    expect(agreementCanBeSentAgain({ kind: 'partner_agreement', state: 'waiting', facts: { status: 'sent', signer_last_viewed_at: '2026-11-10T15:00:00Z' } })).toBe(true)
  })
  it('is an outside party’s paper that is out and not signed too', () => {
    for (const kind of ['customer_agreement', 'supply_house_agreement', 'trade_agreement', 'outside_agreement']) {
      expect(agreementCanBeSentAgain({ kind, state: 'waiting', facts: { status: 'sent', party_kind: 'none' } }), kind).toBe(true)
      expect(agreementCanBeSentAgain({ kind, state: 'signed', facts: { status: 'signed' } }), kind).toBe(false)
    }
  })
  it('is never a signed one, a replaced one, or one whose facts did not come', () => {
    expect(agreementCanBeSentAgain({ kind: 'person_agreement', state: 'signed', facts: { status: 'signed' } })).toBe(false)
    expect(agreementCanBeSentAgain({ kind: 'person_agreement', state: 'ended', facts: { status: 'signed', replaced: true } })).toBe(false)
    expect(agreementCanBeSentAgain({ kind: 'person_agreement', state: 'waiting', facts: { status: 'sent', replaced: true } })).toBe(false)
    expect(agreementCanBeSentAgain({ kind: 'person_agreement', state: 'waiting', facts: null })).toBe(false)
  })
  it('leaves every other kind to its own window: a job contract, a work order, a trade company’s paper', () => {
    expect(agreementCanBeSentAgain({ kind: 'job_contract', state: 'waiting', facts: { status: 'sent' } })).toBe(false)
    expect(agreementCanBeSentAgain({ kind: 'work_order', state: 'waiting', facts: { status: 'offered' } })).toBe(false)
    expect(agreementCanBeSentAgain({ kind: 'company_agreement', state: 'waiting', facts: { status: 'sent' } })).toBe(false)
    expect(agreementCanBeSentAgain({ kind: 'sow', state: 'waiting', facts: { status: 'sent' } })).toBe(false)
  })
})

describe('agreementCanBeSent', () => {
  it('is an outside party’s paper that was made and never sent', () => {
    for (const kind of ['customer_agreement', 'supply_house_agreement', 'trade_agreement', 'outside_agreement']) {
      expect(agreementCanBeSent({ kind, state: 'not_sent', job_id: null, facts: { status: 'unsent' } }), kind).toBe(true)
    }
    expect(SEND_LABEL).toBe('Send')
  })
  it('is never a paper that is out or signed: that one is sent again, or is done', () => {
    expect(agreementCanBeSent({ kind: 'supply_house_agreement', state: 'waiting', job_id: null, facts: { status: 'sent' } })).toBe(false)
    expect(agreementCanBeSent({ kind: 'supply_house_agreement', state: 'signed', job_id: null, facts: { status: 'signed' } })).toBe(false)
    expect(agreementCanBeSent({ kind: 'supply_house_agreement', state: 'ended', job_id: null, facts: { status: 'unsent', replaced: true } })).toBe(false)
  })
  it('needs the state and the status to agree, so a row half read sends nothing', () => {
    expect(agreementCanBeSent({ kind: 'supply_house_agreement', state: 'not_sent', job_id: null, facts: { status: 'sent' } })).toBe(false)
    expect(agreementCanBeSent({ kind: 'supply_house_agreement', state: 'waiting', job_id: null, facts: { status: 'unsent' } })).toBe(false)
    expect(agreementCanBeSent({ kind: 'supply_house_agreement', state: 'not_sent', job_id: null, facts: null })).toBe(false)
  })
  it('leaves a paper a job requires to its job, and every other kind to its own page', () => {
    expect(agreementCanBeSent({ kind: 'customer_agreement', state: 'not_sent', job_id: 'j1', facts: { status: 'unsent' } })).toBe(false)
    for (const kind of ['person_agreement', 'partner_agreement', 'company_agreement', 'job_contract', 'work_order', 'sow']) {
      expect(agreementCanBeSent({ kind, state: 'not_sent', job_id: null, facts: { status: 'unsent' } }), kind).toBe(false)
    }
  })
  it('a line carries Send or Send again, never both', () => {
    for (const [state, status] of [['not_sent', 'unsent'], ['waiting', 'sent'], ['signed', 'signed']] as const) {
      const row = { kind: 'outside_agreement', state, job_id: null, facts: { status } }
      expect(agreementCanBeSent(row) && agreementCanBeSentAgain(row)).toBe(false)
    }
  })
})

describe('agreementOpensContractWindow', () => {
  it('opens the window for a signed job paper and for one that waits', () => {
    expect(agreementOpensContractWindow({ kind: 'job_contract', state: 'signed', facts: { status: 'signed', signed_at: '2026-11-14T18:00:00Z' } })).toBe(true)
    expect(agreementOpensContractWindow({ kind: 'job_contract', state: 'waiting', facts: { status: 'sent' } })).toBe(true)
    expect(agreementOpensContractWindow({ kind: 'job_warranty', state: 'waiting', facts: { status: 'sent' } })).toBe(true)
  })
  it('keeps the preview for a voided one, which the window never opens on', () => {
    expect(agreementOpensContractWindow({ kind: 'job_contract', state: 'ended', facts: { status: 'voided', voided_at: '2026-10-15T12:00:00Z' } })).toBe(false)
  })
  it('opens a signed their paper, and keeps the preview for one that is not signed', () => {
    expect(agreementOpensContractWindow({ kind: 'their_paper', state: 'signed', facts: { status: 'signed', signed_at: '2026-11-01T12:00:00Z' } })).toBe(true)
    expect(agreementOpensContractWindow({ kind: 'their_paper', state: 'waiting', facts: { status: 'sent' } })).toBe(false)
  })
  it('is no for a paper that is not a job’s', () => {
    expect(agreementOpensContractWindow({ kind: 'person_agreement', state: 'waiting', facts: { status: 'sent' } })).toBe(false)
  })
})

describe('the words around a new link', () => {
  it('the confirm says the earlier link stops working and that it can be shown as a code, and its button names the act', () => {
    expect(showSigningLinkConfirm({ with_name: 'Priya Nair' })).toEqual({
      title: 'Show the signing link',
      message: 'This makes a new signing link for Priya Nair, to copy or to show as a code. The link made before stops working. Nothing is emailed.',
      confirmLabel: 'Make the link',
    })
    expect(showSigningLinkConfirm({ with_name: '  ' }).message).toBe('This makes a new signing link for this person, to copy or to show as a code. The link made before stops working. Nothing is emailed.')
  })

  it('the confirm names the paper as well as who it is with, so two copies that wait are told apart (finding 678)', () => {
    expect(showSigningLinkConfirm({ with_name: 'Tallgrass Supply Co.', paper_name: 'Vendor NDA' }).message).toBe(
      'This makes a new signing link for Vendor NDA with Tallgrass Supply Co., to copy or to show as a code. The link made before stops working. Nothing is emailed.',
    )
  })

  it('never says the link before was sent: it may have been shown as a code (finding 693)', () => {
    expect(showSigningLinkConfirm({ with_name: 'Priya Nair', paper_name: 'Vendor NDA' }).message).not.toMatch(/sent before/)
  })

  it('the window names the signer the paper keeps, else who the paper is with (finding 694)', () => {
    expect(linkWindowName({ with_name: 'Tallgrass Supply Co.', facts: { signer_name: ' Lena Park ' } })).toBe('Lena Park')
    expect(linkWindowName({ with_name: 'Tallgrass Supply Co.', facts: {} })).toBe('Tallgrass Supply Co.')
    expect(linkWindowName({ with_name: '  ', facts: null })).toBeNull()
  })
})

describe('agreementPressName (finding 529)', () => {
  it('says the paper and who it is with, after the words on the press', () => {
    expect(agreementPressName(SHOW_SIGNING_LINK_LABEL, 'Vendor NDA', 'Tallgrass Supply Co.')).toBe('Show the signing link, Vendor NDA with Tallgrass Supply Co.')
    expect(agreementPressName('Send again', ' Vendor NDA ', ' Priya Nair ')).toBe('Send again, Vendor NDA with Priya Nair')
  })
  it('one paper sent to two people reads two names', () => {
    expect(agreementPressName('Take back', 'Vendor NDA', 'Priya Nair')).not.toBe(agreementPressName('Take back', 'Vendor NDA', 'Bryce Tolland'))
  })
  it('says what it has: a line with no name on file, a paper with no name, and neither', () => {
    expect(agreementPressName('Send', 'Vendor NDA', '')).toBe('Send, Vendor NDA')
    expect(agreementPressName('Send', null, 'Priya Nair')).toBe('Send, with Priya Nair')
    expect(agreementPressName('Send', '  ', undefined)).toBe('Send')
  })
})

describe('agreementMayHaveReminders (punch list #439: a vendor is reminded to sign)', () => {
  const waiting = { state: 'waiting', facts: { status: 'sent' } }

  it('a staff, sub or partner paper that waits, and an outside party’s too', () => {
    for (const kind of ['person_agreement', 'partner_agreement', 'customer_agreement', 'supply_house_agreement', 'trade_agreement', 'outside_agreement']) expect(agreementMayHaveReminders({ kind, ...waiting }), kind).toBe(true)
  })

  it('never a trade company’s own paper, a job’s contract, or a paper that is not out', () => {
    expect(agreementMayHaveReminders({ kind: 'company_agreement', ...waiting })).toBe(false)
    expect(agreementMayHaveReminders({ kind: 'job_contract', ...waiting })).toBe(false)
    expect(agreementMayHaveReminders({ kind: 'supply_house_agreement', state: 'signed', facts: { status: 'signed' } })).toBe(false)
    expect(agreementMayHaveReminders({ kind: 'supply_house_agreement', state: 'not_sent', facts: { status: 'unsent' } })).toBe(false)
  })
})
