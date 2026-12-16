/**
 * The office is told when an outside company signs (punch list #439, gap 10), and the signer's page is told what
 * became of their copy (finding 516): who is told, what the email says, and how the signing function uses both.
 * Every name and address is made up.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAPER_SIGNED_NOTICE_EMAIL_TYPE, PAPER_SIGNED_PUSH_TYPE, buildPaperSignedNotice, buildPaperSignedPush, noticeRecipient, paperSignedNoticeDue, signedCopyAnswer } from '../../../supabase/functions/_shared/paperSignedNotice'
import { heldKind } from '../messages/whatWaited'
import { EMAIL_CATALOG } from '../emailCatalog'
import { plainWordsFailures } from '../plainWords'

const source = (file: string): string => readFileSync(resolve(__dirname, '../../../supabase/functions', file), 'utf8')

const signed = { status: 'signed', doc_type: 'agreement', person_name: 'party:3f0c2a44-1111-4222-8333-444455556666' }

describe('which paper tells the office', () => {
  it('is a signed agreement filed under an outside party', () => {
    expect(paperSignedNoticeDue(signed)).toBe(true)
    expect(paperSignedNoticeDue({ ...signed, doc_type: null })).toBe(true)
  })

  it('is never a paper that waits, a teammate’s or a sub’s own paper, or a kind that is not an agreement', () => {
    expect(paperSignedNoticeDue({ ...signed, status: 'sent' })).toBe(false)
    expect(paperSignedNoticeDue({ ...signed, person_name: 'Lee Tran' })).toBe(false)
    expect(paperSignedNoticeDue({ ...signed, person_name: null })).toBe(false)
    for (const kind of ['hours_statement', 'w9', 'coi', 'license']) expect(paperSignedNoticeDue({ ...signed, doc_type: kind })).toBe(false)
  })

  it('is any signed agreement whose link was made by hand, a teammate’s or a sub’s own too (punch list #458)', () => {
    expect(paperSignedNoticeDue({ ...signed, person_name: 'Lee Tran' }, true)).toBe(true)
    expect(paperSignedNoticeDue(signed, true)).toBe(true)
    // A link made by hand does not make a paper that waits, or a statement of hours, one to tell of.
    expect(paperSignedNoticeDue({ ...signed, person_name: 'Lee Tran', status: 'sent' }, true)).toBe(false)
    expect(paperSignedNoticeDue({ ...signed, doc_type: 'hours_statement' }, true)).toBe(false)
  })
})

describe('who is told', () => {
  it('is the sender, while their account is here and has an address', () => {
    expect(noticeRecipient({ email: ' dana@example.com ', archived_at: null })).toEqual({ to: 'dana@example.com' })
  })

  it('is nobody with no sender on file, a sender who has left, or no address', () => {
    expect(noticeRecipient(null)).toEqual({ reason: 'no_sender' })
    expect(noticeRecipient(undefined)).toEqual({ reason: 'no_sender' })
    expect(noticeRecipient({ email: 'dana@example.com', archived_at: '2026-11-01T00:00:00Z' })).toEqual({ reason: 'sender_gone' })
    expect(noticeRecipient({ email: '  ', archived_at: null })).toEqual({ reason: 'no_address' })
    expect(noticeRecipient({ email: 'not an address', archived_at: null })).toEqual({ reason: 'no_address' })
  })
})

describe('the email', () => {
  const input = {
    company: 'Tallgrass Supply Co.',
    documentName: 'Vendor NDA',
    signerName: 'Lena Park',
    signerTitle: 'Branch manager',
    signedLabel: 'Nov 29, 2026',
    siteAddress: '118 Old Quarry Trl, Sampleton, TX',
    senderName: 'Dana Whitfield',
    agreementsUrl: 'https://app.example.com/documents?tab=agreements',
    ourName: 'Sample Plumbing Co.',
  }

  it('says who signed what, when, for which site, and where the signed copy is', () => {
    const mail = buildPaperSignedNotice(input)
    expect(mail.subject).toBe('Tallgrass Supply Co. signed Vendor NDA')
    expect(mail.text).toBe(
      [
        'Sample Plumbing Co.',
        '',
        'Dana,',
        '',
        'Tallgrass Supply Co. signed Vendor NDA on Nov 29, 2026. Lena Park signed, as Branch manager. The paper is for the site at 118 Old Quarry Trl, Sampleton, TX.',
        '',
        'The signed copy is on the paper’s line under Documents, on the Agreements tab.',
        'https://app.example.com/documents?tab=agreements',
      ].join('\n'),
    )
    for (const words of ['Tallgrass Supply Co.', 'Vendor NDA', 'Lena Park signed, as Branch manager.', '118 Old Quarry Trl, Sampleton, TX', 'Open Agreements', 'You are told because you sent this paper.']) expect(mail.html).toContain(words)
    expect(mail.html).toContain('href="https://app.example.com/documents?tab=agreements"')
  })

  it('leaves out what the paper does not hold: a title, a site, a day, the sender’s name', () => {
    const mail = buildPaperSignedNotice({ ...input, signerTitle: null, siteAddress: null, signedLabel: '', senderName: ' ' })
    expect(mail.text).toContain('Hello,')
    expect(mail.text).toContain('Tallgrass Supply Co. signed Vendor NDA. Lena Park signed.')
    expect(mail.text).not.toContain('The paper is for the site')
    expect(mail.text).not.toContain(' on .')
    const bare = buildPaperSignedNotice({ ...input, company: ' ', documentName: '', signerName: '' })
    expect(bare.subject).toBe('An outside company signed a paper')
    expect(bare.text).not.toContain(' signed, as ')
  })

  it('says why the reader is told: they sent the paper, or they made its signing link (punch list #458)', () => {
    expect(buildPaperSignedNotice(input).html).toContain('You are told because you sent this paper.')
    const byLink = buildPaperSignedNotice({ ...input, byLink: true }).html
    expect(byLink).toContain('You are told because you made this paper’s signing link.')
    expect(byLink).not.toContain('You are told because you sent this paper.')
    expect(plainWordsFailures('You are told because you made this paper’s signing link.')).toEqual([])
  })

  it('a person’s own paper names them once: the signer is said again only with a title', () => {
    const own = buildPaperSignedNotice({ ...input, company: 'Lee Tran', signerName: 'lee tran', signerTitle: null, siteAddress: null })
    expect(own.subject).toBe('Lee Tran signed Vendor NDA')
    expect(own.text).toContain('Lee Tran signed Vendor NDA on Nov 29, 2026.')
    expect(own.text).not.toContain('lee tran signed.')
    expect(buildPaperSignedNotice({ ...input, company: 'Lee Tran', signerName: 'Lee Tran', signerTitle: 'Owner' }).text).toContain('Lee Tran signed, as Owner.')
  })

  it('escapes what a company typed, in the page and nowhere in the plain words', () => {
    const mail = buildPaperSignedNotice({ ...input, company: 'A <b>& Sons', signerName: 'Sam "Sly" Sample' })
    expect(mail.html).toContain('A &lt;b&gt;&amp; Sons')
    expect(mail.html).not.toContain('<b>&')
    expect(mail.html).toContain('Sam &quot;Sly&quot; Sample')
    expect(mail.text).toContain('A <b>& Sons signed Vendor NDA')
  })

  it('reads as plain words, a sentence at a time', () => {
    const mail = buildPaperSignedNotice(input)
    for (const line of ['The signed copy is on the paper’s line under Documents, on the Agreements tab.', 'You are told because you sent this paper.', 'Lena Park signed, as Branch manager.']) {
      expect(mail.html.includes(line) || mail.text.includes(line), line).toBe(true)
      expect(plainWordsFailures(line), line).toEqual([])
    }
  })

  it('is in the email catalog under its own type, as mail to our own team', () => {
    const row = EMAIL_CATALOG.find((e) => e.id === PAPER_SIGNED_NOTICE_EMAIL_TYPE)
    expect(row).toMatchObject({ audience: 'internal', sender: 'accept-contract', group: 'estimates_contracts' })
  })
})

describe('the push beside the email (punch list #458)', () => {
  it('says who signed what and where the signed copy is, and names no site', () => {
    expect(buildPaperSignedPush({ who: ' Tallgrass Supply Co. ', documentName: 'Vendor NDA', paperId: 'd2' })).toEqual({
      title: 'Tallgrass Supply Co. signed',
      body: 'Vendor NDA. The signed copy is on Agreements.',
      url: '/documents?tab=agreements',
      tag: 'paper-signed-d2',
      templateType: 'paper_signed',
    })
    expect(buildPaperSignedPush({ who: '', documentName: ' ', paperId: 'd2' })).toMatchObject({ title: 'Someone signed', body: 'A paper. The signed copy is on Agreements.' })
  })

  it('a push held for someone’s hours reads as a signed paper on the Dashboard', () => {
    expect(heldKind(PAPER_SIGNED_PUSH_TYPE)).toBe('signed paper')
  })

  it('goes through the reader’s own hours, to an account that is here, with or without an address', () => {
    const io = source('_shared/paperSignedNoticeSend.ts')
    expect(io).toContain("sendPushHonouringHours(admin, { userIds: [userId], title: push.title, body: push.body, url: push.url, tag: push.tag, templateType: push.templateType }, webPushSender(admin, 'accept-contract'))")
    expect(io).toContain("const here = user != null && !('reason' in who && who.reason !== 'no_address')")
    // The link's maker is read first, by itself, and wins over the email's sender.
    expect(io.indexOf('readPaperLinkMaker(admin, row.id)')).toBeLessThan(io.indexOf(".from('sent_documents')"))
    expect(io).toContain('paperSignedTeller({ linkMadeBy, sentBy })')
    expect(io).toContain("byLink: teller.by === 'link'")
  })
})

describe('what became of the signer’s copy (finding 516)', () => {
  it('is sent only when the send said so, pending when the wait ran out, and not sent otherwise', () => {
    expect(signedCopyAnswer({ sent: true })).toBe('sent')
    expect(signedCopyAnswer({ sent: false })).toBe('not_sent')
    expect(signedCopyAnswer(null)).toBe('pending')
    expect(signedCopyAnswer('none')).toBe('not_sent')
  })
})

describe('the signing function', () => {
  const fn = source('accept-contract/index.ts')

  it('tells the sender only after the signature has committed, and never for a statement of hours', () => {
    const notice = fn.indexOf('sendPaperSignedNotice(admin, row, resendKey, origin)')
    expect(notice).toBeGreaterThan(-1)
    expect(notice).toBeGreaterThan(fn.indexOf('await recordEsignConsent(admin'))
    expect(notice).toBeGreaterThan(fn.indexOf('if (!statementId) {'))
    // Best effort: its failure is logged and the signature's answer is still ok.
    expect(fn).toContain("console.error('signed notice', doc.id, told.detail)")
  })

  it('waits for the copy and the notice under one eight seconds, and answers what became of the copy', () => {
    expect(fn.match(/setTimeout\(\(\) => resolve\(null\), 8000\)/g)).toHaveLength(1)
    expect(fn).toContain('const outcome = await Promise.race([copy, wait])')
    expect(fn).toContain('const told = await Promise.race([notice, wait])')
    expect(fn).toContain('signedCopy = signedCopyAnswer(outcome)')
    expect(fn).toContain('JSON.stringify({ ok: true, documentId: doc.id, officeSectionPending: officeSectionPending, signedCopy })')
    // A paper that is never emailed answers not sent, never pending.
    expect(fn).toContain("let signedCopy: SignedCopyAnswer = signedCopyAnswer('none')")
  })

  it('reads the sender from the kept copy of the Please sign email, the newest first, and files no copy of its own', () => {
    const io = source('_shared/paperSignedNoticeSend.ts')
    for (const step of [".from('sent_documents')", ".eq('source_table', 'person_contract_documents')", ".eq('source_id', row.id)", ".eq('kind', 'person_contract')", ".not('sent_by', 'is', null)", ".order('sent_at', { ascending: false })"]) expect(io, step).toContain(step)
    expect(io).toContain('emailType: PAPER_SIGNED_NOTICE_EMAIL_TYPE')
    expect(io).not.toContain('file:')
    // The send that keeps that copy still says who pressed it.
    expect(source('send-contract-for-signature/index.ts')).toContain('sentBy: user.id')
    expect(source('_shared/contractSigningSend.ts')).toContain("source: { table: 'person_contract_documents', id: args.doc.id }, sentBy: args.sentBy")
  })
})
