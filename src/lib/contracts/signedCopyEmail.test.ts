/**
 * **Email the signed copy…** (punch list #458, call 15): the rules the press and `person-paper-pdf` share, the words
 * each line reads, and the function held to those rules by its source. Every name and address is made up.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COPY_RESEND_REFUSALS, copyResendAddress, copyResendCallerRefusal, copyResendMissWords, copyResendPaperRefusal } from '../../../supabase/functions/_shared/signedCopyResend'
import { SIGNED_COPY_EMAIL_WORDS, copyEmailStart, copyEmailedWords, copyLastSentWords, copyMobileWords, paperTakesCopyEmail, seesSignedCopyEmail } from './signedCopyEmail'

const source = (file: string): string => readFileSync(resolve(__dirname, '../../../supabase/functions', file), 'utf8')

describe('who may email a signed copy', () => {
  it.each(['dev', 'master_technician', 'assistant', 'controller'])('%s may', (role) => {
    expect(copyResendCallerRefusal({ role })).toBeNull()
    expect(seesSignedCopyEmail(role, false)).toBe(true)
  })

  it.each(['estimator', 'subcontractor', 'primary', '', null])('%s is refused as not the office', (role) => {
    expect(copyResendCallerRefusal({ role })).toBe(COPY_RESEND_REFUSALS.role)
    expect(seesSignedCopyEmail(role, false)).toBe(false)
  })

  it('refuses a training account and a digital twin, and nobody at all', () => {
    expect(copyResendCallerRefusal({ role: 'assistant', read_only: true })).toBe(COPY_RESEND_REFUSALS.training)
    expect(copyResendCallerRefusal({ role: 'assistant', is_digital_twin: true })).toBe(COPY_RESEND_REFUSALS.training)
    expect(copyResendCallerRefusal(null)).toBe(COPY_RESEND_REFUSALS.role)
    expect(seesSignedCopyEmail('assistant', true)).toBe(false)
  })
})

describe('which paper', () => {
  it('takes a signed agreement, and a row with no kind is an agreement', () => {
    expect(copyResendPaperRefusal({ status: 'signed', doc_type: 'agreement' })).toBeNull()
    expect(copyResendPaperRefusal({ status: 'signed', doc_type: null })).toBeNull()
    expect(paperTakesCopyEmail({ status: 'signed', docType: null })).toBe(true)
  })

  it('refuses a paper that is not signed', () => {
    for (const status of ['sent', 'unsent', null]) expect(copyResendPaperRefusal({ status })).toBe(COPY_RESEND_REFUSALS.notSigned)
    expect(copyResendPaperRefusal(null)).toBe(COPY_RESEND_REFUSALS.notSigned)
    expect(paperTakesCopyEmail({ status: 'sent', docType: 'agreement' })).toBe(false)
    expect(paperTakesCopyEmail(null)).toBe(false)
  })

  it('refuses a paper that holds a tax number or is HR’s own', () => {
    for (const doc_type of ['w9', 'hours_statement', 'certificate', 'license']) expect(copyResendPaperRefusal({ status: 'signed', doc_type })).toBe(COPY_RESEND_REFUSALS.kind)
    expect(paperTakesCopyEmail({ status: 'signed', docType: 'w9' })).toBe(false)
  })
})

describe('the address', () => {
  it('takes an address and trims it', () => {
    expect(copyResendAddress('  zz.walker@example.com ')).toBe('zz.walker@example.com')
  })

  it.each(['', '   ', 'zz.walker', 'zz.walker@', '@example.com', 'zz walker@example.com', 'zz.walker@example', null, 42, `${'a'.repeat(250)}@example.com`])('refuses %s', (typed) => {
    expect(copyResendAddress(typed)).toBeNull()
  })

  it('opens on the address the paper kept, and on nothing when it kept none', () => {
    expect(copyEmailStart({ email: 'zz.walker@example.com' })).toBe('zz.walker@example.com')
    expect(copyEmailStart({ email: null })).toBe('')
    expect(copyEmailStart({ email: 'not an address' })).toBe('')
    expect(copyEmailStart(null)).toBe('')
  })
})

describe('the lines', () => {
  it('prints ten digits as a number a person reads, and anything else as kept', () => {
    expect(copyMobileWords('5125550142')).toBe('(512) 555-0142')
    expect(copyMobileWords('+1 512 555 0142')).toBe('(512) 555-0142')
    expect(copyMobileWords('555-0142')).toBe('555-0142')
    expect(copyMobileWords('  ')).toBeNull()
    expect(copyMobileWords(null)).toBeNull()
  })

  it('says when a copy last went, and Not yet when none did', () => {
    expect(copyLastSentWords(null)).toBe(SIGNED_COPY_EMAIL_WORDS.never)
    expect(copyLastSentWords('not a time')).toBe(SIGNED_COPY_EMAIL_WORDS.never)
    expect(copyLastSentWords('2026-12-01T05:25:00Z', 'UTC')).toBe('Tue, Dec 1, 5:25 AM')
  })

  it('says where the copy went', () => {
    expect(copyEmailedWords('zz.walker@example.com')).toBe('The signed copy was emailed to zz.walker@example.com.')
  })

  it('gives each miss its words', () => {
    expect(copyResendMissWords('no_pdf')).toBe(COPY_RESEND_REFUSALS.noPdf)
    expect(copyResendMissWords('office_step')).toBe(COPY_RESEND_REFUSALS.officeStep)
    expect(copyResendMissWords('failed')).toBe(COPY_RESEND_REFUSALS.failed)
    expect(copyResendMissWords('no_mail_key')).toBe(COPY_RESEND_REFUSALS.failed)
  })

  it('says the mail service’s own reason for a mail it refused, in one line and not too long', () => {
    expect(copyResendMissWords('failed', 'Invalid `to` field.\n  The example.com domain is not allowed. ')).toBe('The copy was not emailed. The mail service said: Invalid `to` field. The example.com domain is not allowed.')
    expect(copyResendMissWords('failed', 'x'.repeat(500))).toHaveLength('The copy was not emailed. The mail service said: '.length + 200)
    expect(copyResendMissWords('failed', '   ')).toBe(COPY_RESEND_REFUSALS.failed)
    // A missing key is ours to mend: its detail is never shown.
    expect(copyResendMissWords('no_mail_key', 'anything')).toBe(COPY_RESEND_REFUSALS.failed)
    expect(copyResendMissWords('no_pdf', 'anything')).toBe(COPY_RESEND_REFUSALS.noPdf)
  })
})

describe('person-paper-pdf holds the email to those rules', () => {
  const fn = source('person-paper-pdf/index.ts')
  const ask = fn.slice(fn.indexOf('if (emailAsk) {\n      const paperRefusal'), fn.indexOf("if (row.form_template_id) return json({ error: 'This paper is a form."))

  it('asks who the caller is before it reads the paper', () => {
    const gate = fn.indexOf('copyResendCallerRefusal(caller)')
    expect(gate).toBeGreaterThan(-1)
    expect(gate).toBeLessThan(fn.indexOf(".from('person_contract_documents').select('id')"))
  })

  it('still asks the caller’s own client whether they can read the row', () => {
    expect(fn.indexOf("userClient.from('person_contract_documents').select('id')")).toBeLessThan(fn.indexOf('copyResendPaperRefusal(row)'))
  })

  it('rules on the paper, then the address, then sends as whoever pressed', () => {
    expect(ask.indexOf('copyResendPaperRefusal(row)')).toBeGreaterThan(-1)
    expect(ask.indexOf('copyResendPaperRefusal(row)')).toBeLessThan(ask.indexOf('copyResendAddress(body.email_to)'))
    expect(ask.indexOf('copyResendAddress(body.email_to)')).toBeLessThan(ask.indexOf('sendSignedCopyTo('))
    expect(ask).toContain('user.id)')
  })

  it('answers an email ask with no link and no file', () => {
    expect(ask).toContain('emailed: true')
    expect(ask).not.toContain('pdf_base64')
    expect(ask).not.toContain('createSignedUrl')
    // Every road out of the ask is a return: an email ask never falls through to the PDF's own answers.
    expect(ask.trimEnd().endsWith('}')).toBe(true)
    expect(ask).toContain('return json({ ok: true, emailed: true, to: sent.to, sent_at: sent.at })\n    }')
  })
})

describe('the send', () => {
  const send = source('_shared/signedCopyResendSend.ts')

  it('files the copy with whoever pressed and stamps only a signed row', () => {
    expect(send).toContain('sentBy }')
    expect(send).toContain("emailType: 'contract_signed_copy'")
    expect(send).toContain(".update({ signed_copy_sent_at: at }).eq('id', row.id).eq('status', 'signed')")
  })

  it('writes nothing else on the paper: the signer’s own address stays as given', () => {
    expect(send.match(/\.update\(/g)).toHaveLength(1)
    expect(send).not.toContain('signer_email:')
  })

  it('leaves the signing road’s own send alone', () => {
    const kept = source('_shared/personPaperSignedCopy.ts')
    expect(kept).not.toContain('signedCopyResend')
    expect(source('accept-contract/index.ts')).not.toContain('signedCopyResend')
  })
})
