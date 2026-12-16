/**
 * Send to the client (punch list #439): who can be picked, the confirm's words, what is said after, the email's own
 * words and who may send. Every name, company and address here is made up. No email is sent.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SITE_PROOF_SENT_KIND } from './siteProof'
import { SEND_PROOF_WORDS, SEND_TO_CLIENT_LABEL, canSendProof, noAddressWords, nobodyToSendWords, proofContacts, sendProofConfirm, sentProofWords } from './siteProofSend'
import { SITE_PROOF_EMAIL_KIND, buildSiteProofEmail, siteProofAddressOk, siteProofEmailSubject, siteProofFileName, siteProofSendRefusal } from '../../../supabase/functions/_shared/siteProofEmail'
import { EMAIL_CATALOG } from '../emailCatalog'

describe('who sends a site’s proof', () => {
  it('the four roles that send a paper, on the screen and in the function alike', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      expect(canSendProof(role)).toBe(true)
      expect(siteProofSendRefusal({ role })).toBeNull()
    }
    for (const role of ['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers', '', null]) {
      expect(canSendProof(role)).toBe(false)
      expect(siteProofSendRefusal({ role })).toBe('Only the office sends a site’s proof to its client.')
    }
    expect(siteProofSendRefusal(null)).toBe('Only the office sends a site’s proof to its client.')
  })

  it('the function refuses a training account and a digital twin in words', () => {
    expect(siteProofSendRefusal({ role: 'assistant', read_only: true })).toBe('This account is in training mode and cannot send.')
    expect(siteProofSendRefusal({ role: 'assistant', is_digital_twin: true })).toBe('A digital twin does not send a site’s proof.')
  })
})

describe('who can be picked', () => {
  it('the people on file with a name and an address that reads as one, by name, and a count of the rest', () => {
    const out = proofContacts([
      { id: 'cp2', name: ' Wren Castillo ', email: 'wren@sampleowner.example' },
      { id: 'cp1', name: 'Dana Ruiz', email: ' dana@sampleowner.example ' },
      { id: 'cp3', name: 'Avery Tall', email: null },
      { id: 'cp4', name: 'Lee Example', email: 'not an address' },
      { id: 'cp5', name: '  ', email: 'nobody@sampleowner.example' },
    ])
    expect(out.contacts).toEqual([
      { id: 'cp1', name: 'Dana Ruiz', email: 'dana@sampleowner.example' },
      { id: 'cp2', name: 'Wren Castillo', email: 'wren@sampleowner.example' },
    ])
    expect(out.noAddress).toBe(2)
    expect(proofContacts([])).toEqual({ contacts: [], noAddress: 0 })
  })

  it('says how many have no email, and where a person is added when nobody can be written to', () => {
    expect(noAddressWords(0)).toBe('')
    expect(noAddressWords(1)).toBe('1 more has no email on file.')
    expect(noAddressWords(3)).toBe('3 more have no email on file.')
    expect(nobodyToSendWords('Sample Owner LLC', 2)).toBe('Nobody on file at Sample Owner LLC has an email. Add one on the customer’s page, then come back.')
    expect(nobodyToSendWords(' ', 0)).toBe('Nobody is on file at this client yet. Add a person on the customer’s page, then come back.')
  })
})

describe('the confirm', () => {
  const contact = { id: 'cp1', name: 'Dana Ruiz', email: 'dana@sampleowner.example' }

  it('says who gets it and where, what the PDF holds, and that an email cannot be taken back', () => {
    expect(sendProofConfirm({ contact, siteName: 'Old Quarry Ranch', signed: 3 })).toEqual({
      lines: ['Dana Ruiz gets the packet for Old Quarry Ranch at dana@sampleowner.example.', 'It goes as one PDF: the list and 3 signed copies.', 'A copy is kept under Documents, Sent copies. An email that went cannot be taken back.'],
      confirmLabel: 'Send to Dana Ruiz',
    })
    expect(sendProofConfirm({ contact, siteName: '', signed: 1 }).lines.slice(0, 2)).toEqual(['Dana Ruiz gets the packet at dana@sampleowner.example.', 'It goes as one PDF: the list and 1 signed copy.'])
    expect(sendProofConfirm({ contact, siteName: null, signed: 0 }).lines[1]).toBe('It goes as one PDF: the list alone, since no company has signed yet.')
  })

  it('the press names the act and the person, never OK', () => {
    expect(sendProofConfirm({ contact, siteName: 'Old Quarry Ranch', signed: 3 }).confirmLabel).toBe('Send to Dana Ruiz')
    expect(SEND_TO_CLIENT_LABEL).toBe('Send to the client…')
  })
})

describe('what is said after', () => {
  it('who has it, what it carried, and each copy it went without', () => {
    expect(sentProofWords({ toName: 'Dana Ruiz', to: 'dana@sampleowner.example', attached: 3, held: [] })).toBe('Sent to Dana Ruiz, with 3 signed copies. A copy is kept under Documents, Sent copies.')
    expect(sentProofWords({ toName: '', to: 'dana@sampleowner.example', attached: 0, held: [] })).toBe('Sent to dana@sampleowner.example, with the list. A copy is kept under Documents, Sent copies.')
    expect(sentProofWords({ toName: 'Dana Ruiz', to: '', attached: 1, held: [{ company: 'Placeholder Fence Co.', reason: 'This paper is a form.' }] })).toBe(
      'Sent to Dana Ruiz, with 1 of 2 signed copies. A copy is kept under Documents, Sent copies. Not attached: Placeholder Fence Co.: This paper is a form.',
    )
  })

  it('the words pass the plain-words rules', () => {
    const contact = { id: 'cp1', name: 'Dana Ruiz', email: 'dana@sampleowner.example' }
    const words = [
      ...Object.values(SEND_PROOF_WORDS),
      ...sendProofConfirm({ contact, siteName: 'Old Quarry Ranch', signed: 3 }).lines,
      nobodyToSendWords('Sample Owner LLC', 2),
      nobodyToSendWords('Sample Owner LLC', 0),
      noAddressWords(2),
    ]
    for (const w of words) expect(plainWordsFailures(w), w).toEqual([])
  })
})

describe('the email', () => {
  const input = { company: 'Sample Plumbing Co.', contactName: 'Dana Ruiz', siteName: 'Old Quarry Ranch', signedCopies: 3, senderName: 'Pat Tallman', note: '' }

  it('names the site in its subject and says what is attached', () => {
    const mail = buildSiteProofEmail(input)
    expect(mail.subject).toBe('Who signed for Old Quarry Ranch, from Sample Plumbing Co.')
    expect(mail.text.split('\n\n')).toEqual([
      'Hello Dana Ruiz,',
      'Attached is the list of every outside company that has signed our secrecy agreement for Old Quarry Ranch, with who signed and the day.',
      'The PDF is the list, then the 3 signed copies.',
      'A company we have asked and that has not signed yet is listed too.',
      'Reply to this email with any question.',
      'Pat Tallman, Sample Plumbing Co.',
    ])
  })

  it('a site with no name, one copy, none, and a note the office typed', () => {
    expect(siteProofEmailSubject({ company: '', siteName: ' ' })).toBe('Who signed for your site')
    expect(buildSiteProofEmail({ ...input, signedCopies: 1 }).text).toContain('The PDF is the list, then the 1 signed copy.')
    expect(buildSiteProofEmail({ ...input, signedCopies: 0 }).text).toContain('No signed copy is attached yet: the PDF is the list alone.')
    expect(buildSiteProofEmail({ ...input, contactName: '', note: 'As we said on the call.' }).text.split('\n\n').slice(0, 2)).toEqual(['Hello,', 'As we said on the call.'])
  })

  it('words a person typed are escaped in the HTML', () => {
    const mail = buildSiteProofEmail({ ...input, siteName: 'Quarry <b>Ranch</b> & Sons', note: '<script>x</script>' })
    expect(mail.html).toContain('Quarry &lt;b&gt;Ranch&lt;/b&gt; &amp; Sons')
    expect(mail.html).not.toContain('<script>')
  })

  it('an address is checked, and a file name is made safe and always a PDF', () => {
    expect(siteProofAddressOk(' dana@sampleowner.example ')).toBe(true)
    for (const bad of ['', null, 'dana', 'dana@', 'a b@c.d']) expect(siteProofAddressOk(bad)).toBe(false)
    expect(siteProofFileName('The proof - Old Quarry Ranch.pdf')).toBe('The proof - Old Quarry Ranch.pdf')
    expect(siteProofFileName('../../etc/passwd')).toBe('.. .. etc passwd.pdf')
    expect(siteProofFileName(null)).toBe('The proof.pdf')
  })

  it('is kept and logged under the packet’s own kind, which the email catalog lists with its function', () => {
    expect(SITE_PROOF_EMAIL_KIND).toBe(SITE_PROOF_SENT_KIND)
    const row = EMAIL_CATALOG.find((e) => e.id === SITE_PROOF_EMAIL_KIND)
    expect(row).toMatchObject({ sender: 'send-site-proof-email', audience: 'customer', builtWhere: 'server' })
  })
})

describe('send-site-proof-email, the function’s own source', () => {
  const source = readFileSync(join(process.cwd(), 'supabase/functions/send-site-proof-email/index.ts'), 'utf8')

  it('reads who it goes to from the customer’s record under the caller’s own policies, and never from the request', () => {
    expect(source).toContain("userClient.from('customer_contact_persons').select('id, name, email, customer_id, customers(name)').eq('id', contactId)")
    expect(source).not.toMatch(/body\.(to|email|recipient|address)\b/)
    // The address handed to the mail service is the one read from the record.
    expect(source).toContain("const to = typeof contact.email === 'string' ? contact.email.trim() : ''")
    expect(source).toContain('await sendEmailViaResend(to, mail.subject')
  })

  it('refuses an archived account and anyone but the office before it reads the request', () => {
    const archived = source.indexOf('refuseArchivedCaller(admin, user.id, corsHeaders)')
    const gate = source.indexOf('siteProofSendRefusal(me as SiteProofCaller | null)')
    const body = source.indexOf('await req.json()')
    const send = source.indexOf('await sendEmailViaResend(')
    expect(archived).toBeGreaterThan(0)
    expect(gate).toBeGreaterThan(archived)
    expect(body).toBeGreaterThan(gate)
    expect(send).toBeGreaterThan(body)
  })

  it('keeps the email as a sent copy under the packet’s kind, and writes no row of any paper', () => {
    expect(source).toContain(`file: { kind: '${SITE_PROOF_EMAIL_KIND}',`)
    expect(source).toContain('emailType: SITE_PROOF_EMAIL_KIND')
    expect(source).not.toContain('person_contract_documents')
    expect(source).not.toMatch(/\.(insert|update|delete|upsert)\(/)
  })

  it('is listed in config.toml with its own gate', () => {
    const config = readFileSync(join(process.cwd(), 'supabase/config.toml'), 'utf8')
    expect(config).toContain('[functions.send-site-proof-email]\nverify_jwt = false')
  })
})
