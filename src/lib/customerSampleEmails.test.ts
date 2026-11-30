import { describe, expect, it } from 'vitest'
import { CUSTOMER_SAMPLE_SETTING_KEYS, buildSampleBidRoomEmail, buildSampleContractEmail, buildSampleEmail, buildSampleEstimateEmail, type SampleEmailContext } from './customerSampleEmails'
import { SAMPLE_GC, SAMPLE_HOMEOWNER } from './customerSample'

const ctx: SampleEmailContext = {
  rows: [
    { key: 'estimate_email_body_template', value_text: 'Hello from Settings.\n\n{{accept_url}}\n\nBye from Settings.' },
    { key: 'estimate_accept_page_footer', value_text: 'Click Plumbing and Electrical\nRMP M-00000' },
    { key: 'bid_cover_letter_terms_default_v1', value_text: 'Good for forty-five (45) days.' },
  ],
  origin: 'https://clicktooling.com',
  todayYmd: '2026-09-04',
  dateLabel: 'Sep 4, 2026',
  sender: { name: 'Wendi Douglas', email: 'perla@clickplumbing.example', phone: '(512) 555-0142' },
}

describe('sample emails (What customers see)', () => {
  it('the estimate email is the real builder over the live Settings rows', () => {
    const m = buildSampleEstimateEmail(ctx)
    expect(m.subject).toBe('Estimate #0 — Water heater replacement — $4,380 · Click Plumbing')
    expect(m.html).toContain('Hello from Settings.')
    expect(m.html).toContain('Bye from Settings.')
    expect(m.html).toContain('RMP M-00000')
    expect(m.html).toContain('href="https://clicktooling.com/estimate/accept?t=sample"')
    expect(m.html).toContain('Pricing is good through Sep 18, 2026.')
    expect(m.html).toContain(SAMPLE_HOMEOWNER.address)
    expect(m.replyTo).toBe('perla@clickplumbing.example')
  })
  it('the bid room email reads the cover-letter terms default for its validity line', () => {
    const m = buildSampleBidRoomEmail(ctx, false)
    expect(m.subject).toBe('Plumbing proposal — Cedar Bend Apartments — $56,343 · Click Plumbing')
    expect(m.html).toContain('Pricing is good for 45 days.')
    expect(m.html).toContain('bid-room?t=sample')
    expect(m.text).toContain('To Plans (our recommendation)')
    const r = buildSampleBidRoomEmail(ctx, true)
    expect(r.subject).toContain('Revised')
    expect(r.html).toContain('What changed in revision 2:')
  })
  it('the contract email is the send function\'s builder over the sample agreement, sub and viewer', () => {
    const m = buildSampleContractEmail(ctx)
    expect(m.subject).toBe('Please sign: Subcontractor agreement (sample) · Click Plumbing and Electrical')
    expect(m.html).toContain('For Sam Plumber')
    expect(m.html).toContain('Sent to you by Wendi Douglas')
    expect(m.html).toContain('href="https://clicktooling.com/contract/accept?t=sample"')
    expect(m.html).toContain('works until Sep 18, 2026')
    expect(m.html).toContain('my.clickplumbing.com/sams-plumbing keeps your jobs')
    expect(m.replyTo).toBe('perla@clickplumbing.example')
    expect(buildSampleEmail('contract', { ...ctx, sender: null }).html).toContain('Sent to you by Click Plumbing and Electrical')
  })
  it('the bill email is the send function\'s builder, with its own QR code inlined', () => {
    const m = buildSampleEmail('bill-email', ctx)
    expect(m.subject).toBe('Invoice #1042-2609040930 from Click Plumbing and Electrical')
    expect(m.html).toContain('Hello Sam Sample,')
    expect(m.html).toContain('$1,850.00')
    expect(m.html).toContain('Due Sep 18, 2026')
    expect(m.html).toContain('href="https://clicktooling.com/pay/sample"')
    expect(m.html).toContain('>my.clickplumbing.com/sam-sample</a>')
    expect(m.html).toContain('<img src="data:image/png;base64,iVBORw0KGgo')
    expect(m.html).toContain('reply to this email')
    expect(buildSampleEmail('bill-email', { ...ctx, sender: null }).html).not.toContain('reply to this email')
  })
  it('falls back to the fixture text when a setting is blank', () => {
    const m = buildSampleBidRoomEmail({ ...ctx, rows: [] }, false)
    expect(m.html).toContain('Pricing is good for 30 days.')
    expect(buildSampleEmail('estimate', { ...ctx, rows: [] }).html).toContain('Please review and accept your estimate.')
  })
  it('one settings fetch covers every surface', () => {
    expect(CUSTOMER_SAMPLE_SETTING_KEYS).toContain('estimate_email_body_template')
    expect(CUSTOMER_SAMPLE_SETTING_KEYS).toContain('estimate_public_terms_body')
    expect(CUSTOMER_SAMPLE_SETTING_KEYS).toContain('bid_cover_letter_exclusions_default_v1')
    expect(SAMPLE_GC.company).toBe('Sample Contracting')
  })
  it('the job-contract emails (v2.3510) come from the senders\' builder over the sample job, with the signing link', () => {
    const ctx = { rows: [], origin: 'https://x.test', todayYmd: '2026-09-16', dateLabel: 'Sep 16, 2026', sender: { name: 'Taunya', email: 't@x.test', phone: '' } }
    const send = buildSampleEmail('job-contract', ctx)
    expect(send.subject).toBe('Please sign: Service agreement for 100 Sample St, Kyle, TX 78640 — Job #1042')
    expect(send.html).toContain('https://x.test/contract/sign?t=sample')
    expect(send.text).toContain('Contract amount: $1,850.00')
    expect(send.text).toContain('— Taunya')
    const paper = buildSampleEmail('job-contract-paper', ctx)
    expect(paper.subject).toBe('Please sign: Service agreement for 100 Sample St, Kyle, TX 78640 — Job #1042 (PDF attached)')
    expect(paper.text).toContain('sign and date the last page')
    expect(paper.html).toContain('https://x.test/contract/sign?t=sample')
    const rem = buildSampleEmail('job-contract-reminder', ctx)
    expect(rem.subject).toContain('Reminder: please sign')
    expect(rem.html).toContain('https://x.test/contract/sign?t=sample')
  })
  it('the signed copy (v2.3617) is sign-job-contract\'s builder over the sample job, PDF attached, link kept', () => {
    const ctx = { rows: [], origin: 'https://x.test', todayYmd: '2026-09-16', dateLabel: 'Sep 16, 2026', sender: null }
    const e = buildSampleEmail('job-contract-signed-copy', ctx)
    expect(e.subject).toBe('Signed: Service agreement for 100 Sample St, Kyle, TX 78640 — Job #1042')
    expect(e.text).toContain(`Thank you, ${SAMPLE_HOMEOWNER.name}. Your agreement is signed.`)
    expect(e.text).toContain('Job #1042 · $1,850.00')
    expect(e.text).toContain('Your signed copy is attached as a PDF, and it stays at this link any time:\nhttps://x.test/contract/sign?t=sample')
    expect(e.html).toContain('<a href="https://x.test/contract/sign?t=sample">')
  })
  it('the GC emails (v2.3511): the pricing package and the statement build from their real builders; the test report waits for Settings', () => {
    const ctx = { rows: [], origin: 'https://x.test', todayYmd: '2026-09-16', dateLabel: 'Sep 16, 2026', sender: { name: 'Taunya', email: 't@x.test', phone: '' } }
    const pkg = buildSampleEmail('pricing-package', ctx)
    expect(pkg.subject).toBe('Pricing — BP482 Cedar Bend Apartments')
    expect(pkg.html).toContain('Water closet, wall-hung')
    expect(pkg.html).toContain('Sent by Taunya')
    expect(pkg.text).toContain('Bid: BP482 Cedar Bend Apartments')
    const st = buildSampleEmail('gc-statement', ctx)
    expect(st.subject).toContain('open balances: Sep 16, 2026')
    expect(st.html).toContain('Statement for Sample Contracting')
    expect(st.html).toContain('my.clickplumbing.com/sample-contracting')
    expect(st.text).toContain('4400 Sample Pkwy')
    const waiting = buildSampleEmail('test-report', ctx)
    expect(waiting.html).toContain('Loading the test-report settings')
    const withSettings = buildSampleEmail('test-report', { ...ctx, testReportSettings: { companyName: 'Click Plumbing', officePhone: '(512) 555-0100', emailBodyTemplate: 'Attached is the {report} for {address}. {payLink}', certifierName: '', certifierLicense: '', autoSendPass: false } as never })
    expect(withSettings.subject.startsWith('[Sample] ')).toBe(true)
    expect(withSettings.html).toContain('invoice.stripe.com/i/sample/test-report')
  })
  it('the supply house and the law firm (v2.3512): five emails from their real builders over the sample', () => {
    const ctx = { rows: [], origin: 'https://x.test', todayYmd: '2026-09-16', dateLabel: 'Sep 16, 2026', sender: { name: 'Taunya', email: 't@x.test', phone: '' } }
    const rfq = buildSampleEmail('rfq-request', ctx)
    expect(rfq.subject).toBe('Price request · BP482 · Cedar Bend Apartments · 5 items · needed by Mon, 9/21')
    expect(rfq.html).toContain('https://x.test/q/sample')
    expect(rfq.text).toContain('Sample Supply Co.')
    const acct = buildSampleEmail('job-account', ctx)
    expect(acct.subject.length).toBeGreaterThan(5)
    expect(acct.html).toContain('Sample Owner LLC')
    expect(acct.html).toContain(SAMPLE_GC.company)
    const confirm = buildSampleEmail('legal-confirm', ctx)
    expect(confirm.subject).toBe("Confirm your email for Click Plumbing and Electrical's legal portal")
    expect(confirm.html).toContain('https://x.test/legal/confirm?t=sample')
    const now = buildSampleEmail('legal-now', ctx)
    expect(now.subject).toBe(`New account referred: ${SAMPLE_HOMEOWNER.name}`)
    expect(now.html).toContain('handling: Ann Sample')
    expect(now.html).toContain('https://x.test/legal?t=sample')
    expect(now.html).toContain('https://x.test/legal/confirm?t=sample&stop=1')
    const digest = buildSampleEmail('legal-digest', ctx)
    expect(digest.subject).toBe('Weekly digest — 1 open matter at Click Plumbing and Electrical')
    expect(digest.html).toContain('Your weekly digest, Bo Sample.')
    expect(digest.html).toContain('New account referred')
    // Released three days ago and referred yesterday, on the company's calendar.
    expect(digest.html).toContain(' · since 2026-09-13')
    expect(digest.html).toContain('<li>Sep 15 · New account referred</li>')
  })
})

describe('v2.5026 · the submittal link email (Submittals decision 11)', () => {
  it('is the send function\u2019s builder over the sample room, from the company', () => {
    const m = buildSampleEmail('submittal-room-link', ctx)
    expect(m.subject).toBe('Click Plumbing and Electrical shared Rev 2 of the submittal for BP482 Cedar Bend Apartments')
    expect(m.text.split('\n')[0]).toBe('Hi Alex,')
    expect(m.html).toContain('href="https://clicktooling.com/submittal?t=sample"')
    expect(m.from).toBe('Click Plumbing and Electrical <team@noreply.clicktooling.com>')
  })
})

describe('punch list #416 · the Sub NDA builder sent to a GC', () => {
  it('is document-builder-send\u2019s own words in the trade email\u2019s frame, to the sample GC, with one press to their page', () => {
    const m = buildSampleEmail('gc-secrecy', ctx)
    expect(m.subject).toBe('Secrecy on your jobs with Click Plumbing and Electrical')
    expect(m.html).toContain('Here is how we bind the people we bring onto your jobs. Tell me what you would change.')
    expect(m.html).toContain('It is on your page.')
    expect(m.html).toContain('You can look. Nothing is sent from it.')
    expect(m.html).toContain('href="https://clicktooling.com/portal?t=sample-gc"')
    expect(m.text).toContain(`Hello ${SAMPLE_GC.contact.split(' ')[0]},`)
    expect(m.text).toContain('Wendi Douglas')
    // It goes out under the company's own name, as the function sends it.
    expect(m.from).toContain('Click Plumbing and Electrical')
  })
})

describe('sample emails carry the From line the inbox shows (v2.4138)', () => {
  it('the estimate is the plumbing brand; every other sample is the company', () => {
    expect(buildSampleEmail('estimate', ctx).from).toBe('Click Plumbing <team@noreply.clicktooling.com>')
    for (const id of ['bill-email', 'gc-statement', 'rfq-request', 'job-account', 'legal-now', 'contract', 'bid-room', 'pricing-package'] as const) {
      expect(buildSampleEmail(id, ctx).from, id).toBe('Click Plumbing and Electrical <team@noreply.clicktooling.com>')
    }
  })
})

describe('v2.5198 · the customer’s schedule on its own (the schedule’s PR 15a)', () => {
  it('is gc-customer-email’s builder over a made-up letter, unframed, from Click Construction', () => {
    const m = buildSampleEmail('gc-schedule', ctx)
    expect(m.subject).toBe('Your schedule on Sample Retail Shell, Sep 4')
    const paragraphs = m.text.split('\n\n')
    expect(paragraphs[0]).toBe('Hello Elena,')
    expect(paragraphs[1]).toBe('Here is where Sample Retail Shell stands as of Fri Sep 4.')
    // The letter signs itself: nothing is framed after it but their portal's line (the schedule's PR 15b), and no dollar is in it.
    expect(paragraphs.slice(-3)).toEqual(['Call me with any question.', 'Wendi Douglas, Click Construction', 'You can see your schedule in your portal: https://my.clickplumbing.com/sample-owner'])
    expect(m.text).not.toContain('Thank you,')
    expect(m.text).not.toContain('$')
    expect(m.from).toBe('Click Construction <team@noreply.clicktooling.com>')
  })
})

describe('v2.6158 · the interest bill as its rows (punch list #217, outside-5)', () => {
  it('the interest bill sample carries its two late bills as a table, the sum under a rule, and the reminder its one row', () => {
    const bill = buildSampleEmail('gc-interest-bill', ctx)
    expect(bill.subject).toBe('Interest on late bills for Sample Retail Shell, $1,254')
    expect(bill.html.match(/<table/g)).toHaveLength(1)
    expect(bill.html).toContain('>Pay application 2</td>')
    expect(bill.html).toContain('>Pay application 3</td>')
    expect(bill.html).toContain('>open</td>')
    expect(bill.html).toContain('Interest to today</td>')
    expect(bill.html).toContain('$675 × 32⁄30.4 = $710')
    expect(bill.text).toContain('Two bills on Sample Retail Shell went past the day the contract made them due.')
    const reminder = buildSampleEmail('gc-reminder', ctx)
    expect(reminder.html.match(/<table/g)).toHaveLength(1)
    expect(reminder.html).toContain('Interest of 1.5% a month runs on it from Aug 31. $86 has built up so far.')
    expect(reminder.html).toContain('>Pay application 3</td>')
    expect(reminder.html).not.toContain('Interest to today')
  })
})
