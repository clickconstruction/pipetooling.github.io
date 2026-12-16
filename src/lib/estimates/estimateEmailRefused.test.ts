/**
 * The words of an estimate's first send that the mail service refused (finding 1078). The kernel is the edge
 * function's own file, so the function and the page say the same thing.
 */
import { describe, expect, it } from 'vitest'
import { ESTIMATE_EMAIL_REFUSED_CODE, estimateEmailRefusedWords, mailRefusalReason } from '../../../supabase/functions/_shared/estimateEmailRefused'

const RAW = 'Invalid `to` field. Please use our testing email address instead of domains like `example.com`. See our documentation for more information.'

describe('mailRefusalReason', () => {
  it('keeps the reason and drops the code marks and the pointer to the manual', () => {
    expect(mailRefusalReason(RAW)).toBe('Invalid to field. Please use our testing email address instead of domains like example.com.')
  })

  it('closes a reason that has no full stop, and is empty for none', () => {
    expect(mailRefusalReason('Resend 500')).toBe('Resend 500.')
    expect(mailRefusalReason('  ')).toBe('')
    expect(mailRefusalReason(null)).toBe('')
    expect(mailRefusalReason(undefined)).toBe('')
  })

  it('cuts a long reason at a sentence, and a single long sentence at its length', () => {
    const long = `${'The first sentence is a reason. '.repeat(3)}${'x'.repeat(200)}.`
    expect(mailRefusalReason(long)).toBe('The first sentence is a reason. The first sentence is a reason. The first sentence is a reason.')
    const one = mailRefusalReason('y'.repeat(400))
    expect(one.length).toBe(200)
    expect(one.endsWith('…')).toBe(true)
  })
})

describe('estimateEmailRefusedWords', () => {
  it('says what did not go, to whom, that the estimate is a draft, the reason and the move', () => {
    expect(estimateEmailRefusedWords('pat@example.com', RAW)).toBe(
      'The email to pat@example.com did not go, so the estimate is still a draft. The mail service said: Invalid to field. Please use our testing email address instead of domains like example.com. Check the address and send again.',
    )
  })

  it('says so when the mail service gave no reason', () => {
    expect(estimateEmailRefusedWords('pat@example.com', '')).toBe('The email to pat@example.com did not go, so the estimate is still a draft. The mail service gave no reason. Check the address and send again.')
  })

  it('never says sent, and carries a code of its own', () => {
    expect(estimateEmailRefusedWords('pat@example.com', RAW)).not.toMatch(/\bsent\b|Link ready/i)
    expect(ESTIMATE_EMAIL_REFUSED_CODE).toBe('email_refused')
  })
})
