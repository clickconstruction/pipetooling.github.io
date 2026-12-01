/**
 * Sending a person's paper to sign: who the email goes to by default, who it is from, what an address must look like,
 * and what the app says once the send comes back. Every name and address here is made up.
 */
import { describe, expect, it } from 'vitest'
import { EMAIL_DID_NOT_GO_PRESSES, SHOW_CODE_WORDS, emailDidNotGo, emailDidNotGoWords, initialSignerName, onePersonIdForName, rosterEmailForName, sendAgainNoteWords, sendAgainPressLabel, sendWindowSender, sentToastWords, showCodeRefusal, signerEmailRefusal, signerNameRefusal } from './personPaperSend'
import { plainWordsFailures } from '../plainWords'

const people = [
  { id: 'p1', name: 'Priya Nair', email: ' priya@example.com ' },
  { id: 'p2', name: 'Bryce Tolland', email: null },
  { id: 'p3', name: 'Dana Ortiz', email: 'dana@example.com' },
  { id: 'p4', name: 'Dana Ortiz', email: 'other@example.com' },
]
const users = [
  { id: 'u1', name: 'Bryce Tolland', email: 'bryce@example.com' },
  { id: 'u2', name: 'Grace Hale', email: 'grace@example.com' },
  { id: 'u3', name: 'No Address', email: null },
]

describe('rosterEmailForName', () => {
  it('takes the roster’s address for the name, trimmed', () => {
    expect(rosterEmailForName(' Priya Nair ', people, users)).toBe('priya@example.com')
  })
  it('falls back to a login of that name when the roster has no address', () => {
    expect(rosterEmailForName('Bryce Tolland', people, users)).toBe('bryce@example.com')
  })
  it('answers nothing for a name nobody has, and for no name', () => {
    expect(rosterEmailForName('Nobody Here', people, users)).toBe('')
    expect(rosterEmailForName('  ', people, users)).toBe('')
  })
})

describe('onePersonIdForName', () => {
  it('answers the person only when the name finds exactly one', () => {
    expect(onePersonIdForName('Priya Nair', people)).toBe('p1')
    expect(onePersonIdForName('Dana Ortiz', people)).toBeNull()
    expect(onePersonIdForName('Nobody Here', people)).toBeNull()
    expect(onePersonIdForName('', people)).toBeNull()
  })
})

describe('sendWindowSender', () => {
  it('is the signed-in staff member with their address, or nobody', () => {
    expect(sendWindowSender('u2', users)).toEqual({ name: 'Grace Hale', email: 'grace@example.com' })
    expect(sendWindowSender('u3', users)).toBeNull()
    expect(sendWindowSender('gone', users)).toBeNull()
    expect(sendWindowSender(null, users)).toBeNull()
  })
})

describe('signerEmailRefusal', () => {
  it('refuses no address and one that does not look like an address, in the window’s words', () => {
    expect(signerEmailRefusal('   ')).toBe('Enter a valid signer email.')
    expect(signerEmailRefusal('not-an-email')).toBe('Enter a valid email address.')
    expect(signerEmailRefusal('a b@c.d')).toBe('Enter a valid email address.')
    expect(signerEmailRefusal(' priya@example.com ')).toBeNull()
  })
})

describe('sentToastWords', () => {
  it('says the email went', () => {
    expect(sentToastWords({ acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null })).toEqual({ words: 'Signing link emailed.', tone: 'success' })
  })
  it('says the mail did not go, in red, and carries no link in a toast that is gone in seconds', () => {
    const toast = sentToastWords({ acceptUrl: 'https://x/contract/accept?t=1', emailed: false, emailNote: 'Resend 500' })
    expect(toast).toEqual({ words: 'The email did not go. The paper is made and its link works.', tone: 'error' })
    expect(toast.words).not.toContain('https://')
  })
  it('says a link was made when nothing else is known', () => {
    expect(sentToastWords({ acceptUrl: null, emailed: false, emailNote: null })).toEqual({ words: 'Signing link created.', tone: 'info' })
  })
})

describe('an email that did not go (punch list #439)', () => {
  it('is a send that made the link and was told why no mail went', () => {
    expect(emailDidNotGo({ acceptUrl: 'https://x/contract/accept?t=1', emailed: false, emailNote: 'Resend 422' })).toBe(true)
    expect(emailDidNotGo({ acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null })).toBe(false)
    // Copy the signing link asks for no email: a link with no reason is not a mail that failed.
    expect(emailDidNotGo({ acceptUrl: 'https://x/contract/accept?t=1', emailed: false, emailNote: null })).toBe(false)
    expect(emailDidNotGo({ acceptUrl: null, emailed: false, emailNote: '  ' })).toBe(false)
  })

  it('names who was not written to, the mail service’s own reason, and both ways on', () => {
    expect(emailDidNotGoWords(' lena@tallgrass.example ', 'Invalid `to` field')).toEqual({
      head: 'The email to lena@tallgrass.example did not go.',
      reason: 'The mail service answered: Invalid `to` field.',
      next: 'The paper is made and its link works. Fix the address and press Send email again. Or copy the link and send it yourself.',
    })
    expect(emailDidNotGoWords('', null)).toMatchObject({ head: 'The email did not go.', reason: '' })
    expect(emailDidNotGoWords('a@example.com', 'It bounced.').reason).toBe('The mail service answered: It bounced.')
  })

  it('its own words pass the plain-words rules', () => {
    const words = emailDidNotGoWords('lena@tallgrass.example', null)
    for (const line of [words.head, words.next, EMAIL_DID_NOT_GO_PRESSES.copied, EMAIL_DID_NOT_GO_PRESSES.byHand, sentToastWords({ acceptUrl: null, emailed: false, emailNote: 'x' }).words]) expect(plainWordsFailures(line), line).toEqual([])
  })
})

describe('who signs', () => {
  it('a send needs somebody named to sign', () => {
    expect(signerNameRefusal('Priya Nair')).toBeNull()
    expect(signerNameRefusal('   ')).toBe('Enter the name of the person who signs.')
    expect(signerNameRefusal('')).toBe('Enter the name of the person who signs.')
  })

  it('the box opens on the signer the paper kept, else on the person it is filed under', () => {
    expect(initialSignerName(' Luis Ortega ', 'Ortega Mechanical')).toBe('Luis Ortega')
    expect(initialSignerName('', ' Priya Nair ')).toBe('Priya Nair')
    expect(initialSignerName(undefined, 'Priya Nair')).toBe('Priya Nair')
    expect(initialSignerName(null, null)).toBe('')
  })

  it('a stored name is never a signer: the box opens empty', () => {
    expect(initialSignerName('', 'gc-company:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d')).toBe('')
    expect(initialSignerName(undefined, 'party:3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d')).toBe('')
  })
})

describe('Show a code to scan (punch list #458, step 3)', () => {
  it('needs a signer name, as a send does', () => {
    expect(showCodeRefusal({ signerName: '  ', email: 'lena@example.com', unlisted: false })).toBe(signerNameRefusal('  '))
  })

  it('needs no address for someone on file, and checks one that is typed', () => {
    expect(showCodeRefusal({ signerName: 'Priya Nair', email: '', unlisted: false })).toBeNull()
    expect(showCodeRefusal({ signerName: 'Priya Nair', email: 'priya@example.com', unlisted: false })).toBeNull()
    expect(showCodeRefusal({ signerName: 'Priya Nair', email: 'not an address', unlisted: false })).toBe(signerEmailRefusal('not an address'))
  })

  it('needs an address for someone on no list: their record starts from it', () => {
    expect(showCodeRefusal({ signerName: 'Lena Park', email: ' ', unlisted: true })).toBe('Type their email first. Their record starts from the address.')
    expect(showCodeRefusal({ signerName: 'Lena Park', email: 'lena@example.com', unlisted: true })).toBeNull()
  })

  it('its words are plain', () => {
    for (const line of [SHOW_CODE_WORDS.hint, SHOW_CODE_WORDS.needsEmail, SHOW_CODE_WORDS.signerNotKept]) expect(plainWordsFailures(line), line).toEqual([])
  })
})

describe('the Send window on a paper that is already out (finding 695)', () => {
  it('says the paper goes again when an email went before', () => {
    expect(sendAgainNoteWords({ documentName: 'Vendor NDA', withName: 'Lena Park', firstEmail: false })).toBe('Vendor NDA goes to Lena Park again, with a new signing link. The link sent before stops working.')
    expect(sendAgainPressLabel(false)).toBe('Send the email again')
  })

  it('says it is the first email when the paper’s link was only ever made by hand', () => {
    const words = sendAgainNoteWords({ documentName: 'Vendor NDA', withName: 'Lena Park', firstEmail: true })
    expect(words).toBe('Vendor NDA has not been emailed to Lena Park yet. This is the first email. The link made before stops working.')
    expect(words).not.toMatch(/again|sent before/)
    expect(sendAgainPressLabel(true)).toBe('Send email')
  })
})

