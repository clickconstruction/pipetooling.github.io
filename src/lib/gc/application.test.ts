/**
 * Whole, then seen (punch list #499, PR 3, picks 499-R and 499-S): a company that applied from the site is the office's
 * to see once its license, its insurance certificate and its two references are all in. One the office added shows as
 * it always did. The rule (`applicationParts`, `waitsOnApplication`), the read that leaves a company out
 * (`officeCompanies`) and the office's words, on the clinic's rows.
 */
import { describe, expect, it } from 'vitest'
import { APPLIED_FROM_SITE, applicationsWaitingWords, appliedFromSiteLine, appliedFromSiteTitle, certificateLine, notVettedLine } from './applicationWords'
import { boardStateFromRows, officeCompanies, type BoardRows, type VettingFormRow } from './boardRows'
import { clinicBoardRows } from './boardTestRows'
import type { CompanyPaperRow } from './companyPapers'
import { portalApplication } from './portal'
import { applicationParts, canAward, formStanding, partnersToVet, vettingWords, waitsOnApplication } from './vetting'

const form = (over: Partial<VettingFormRow> = {}): VettingFormRow => ({
  company_id: 'hillside',
  license: 'TX 4471',
  insurance: '',
  years_in_business: null,
  reference_list: 'Ana Ruiz, 210-555-0188\nBo Tran, 210-555-0199',
  past_jobs: '',
  sent_on: '2026-10-06',
  ...over,
})

const certificate = (over: Partial<CompanyPaperRow> = {}): CompanyPaperRow => ({
  id: 'coi1',
  company_id: 'hillside',
  doc_type: 'coi',
  status: 'received',
  sent_at: '2026-10-06T15:00:00Z',
  signed_at: null,
  expires_at: '2027-06-30',
  created_at: '2026-10-06T15:00:00Z',
  ...over,
})

/** The clinic's rows with Hillside as a company that applied from the site on October 5. */
const applied = (over: Partial<BoardRows> = {}, site = true): BoardRows => {
  const rows = clinicBoardRows(over)
  return { ...rows, companies: rows.companies.map((c) => (c.id === 'hillside' && site ? { ...c, applied_from_site_at: '2026-10-05T16:00:00Z' } : c)) }
}

/** Hillside as the screens read it, from rows the office's read has not cut. */
const hillside = (rows: BoardRows) => boardStateFromRows(rows).partners.find((p) => p.id === 'hillside')!

describe('the three parts of an application', () => {
  it('counts the license, the certificate and the references, and is whole at three', () => {
    expect(applicationParts(hillside(applied()))).toEqual({ license: false, certificate: false, references: false, count: 0, whole: false })
    expect(applicationParts(hillside(applied({ vettingForms: [form({ reference_list: '' })] })))).toEqual({ license: true, certificate: false, references: false, count: 1, whole: false })
    expect(applicationParts(hillside(applied({ vettingForms: [form()] }))).count).toBe(2)
    expect(applicationParts(hillside(applied({ vettingForms: [form()], papers: [certificate()] })))).toEqual({ license: true, certificate: true, references: true, count: 3, whole: true })
  })

  it('a certificate counts once it is sent, and one on file counts too', () => {
    expect(applicationParts(hillside(applied({ papers: [certificate()] }))).certificate).toBe(true)
    expect(applicationParts(hillside(applied({ papers: [certificate({ status: 'signed', signed_at: '2026-10-07' })] }))).certificate).toBe(true)
    // An agreement out to sign is no certificate, and another company's certificate is not theirs.
    expect(applicationParts(hillside(applied({ papers: [certificate({ doc_type: 'agreement', status: 'sent' })] }))).certificate).toBe(false)
    expect(applicationParts(hillside(applied({ papers: [certificate({ company_id: 'lonestar' })] }))).certificate).toBe(false)
  })

  it('the portal reads the same three, so the page and the office never disagree on whole', () => {
    for (const rows of [applied(), applied({ vettingForms: [form()] }), applied({ vettingForms: [form()], papers: [certificate()] })]) {
      const p = hillside(rows)
      const office = applicationParts(p)
      const page = portalApplication(p)
      expect([page.license.in, page.certificate.in, page.references.in, page.count, page.whole]).toEqual([office.license, office.certificate, office.references, office.count, office.whole])
    }
  })
})

describe('whole, then seen', () => {
  it('a site applicant waits until all three are in; one the office added never waits', () => {
    expect(waitsOnApplication(hillside(applied()))).toBe(true)
    expect(waitsOnApplication(hillside(applied({ vettingForms: [form()] })))).toBe(true)
    expect(waitsOnApplication(hillside(applied({ vettingForms: [form()], papers: [certificate()] })))).toBe(false)
    // The office added this one: it shows with nothing in, as it does today (pick 499-R).
    expect(waitsOnApplication(hillside(applied({}, false)))).toBe(false)
    expect(waitsOnApplication(hillside(applied({ vettingForms: [form({ reference_list: '' })] }, false)))).toBe(false)
  })

  it('the office’s read leaves a waiting applicant out and counts it', () => {
    const none = applied()
    expect(officeCompanies(none)).toEqual({ companies: none.companies.filter((c) => c.id !== 'hillside'), waiting: 1 })
    const part = applied({ vettingForms: [form()] })
    expect(officeCompanies(part).companies.map((c) => c.id)).toEqual(['lonestar'])
    const whole = applied({ vettingForms: [form()], papers: [certificate()] })
    expect(officeCompanies(whole)).toEqual({ companies: whole.companies, waiting: 0 })
    // One the office added is kept whatever is in, and so is every company when none applied from the site.
    const office = applied({}, false)
    expect(officeCompanies(office)).toEqual({ companies: office.companies, waiting: 0 })
  })

  it('a site applicant we have decided on always shows', () => {
    for (const status of ['approved', 'declined']) {
      const rows = applied()
      rows.companies = rows.companies.map((c) => (c.id === 'hillside' ? { ...c, vetting_status: status } : c))
      expect(officeCompanies(rows).waiting).toBe(0)
    }
  })

  it('the state carries the day it applied and the count a developer reads', () => {
    const whole = applied({ vettingForms: [form()], papers: [certificate()] })
    expect(hillside(whole).appliedFromSiteOn).toBe('2026-10-05')
    expect(hillside(applied({}, false)).appliedFromSiteOn).toBeUndefined()
    expect(boardStateFromRows({ ...whole, applicationsWaiting: 2 }).applicationsWaiting).toBe(2)
    expect('applicationsWaiting' in boardStateFromRows(whole)).toBe(false)
  })

  it('the queue leaves a waiting applicant out and puts a whole application first', () => {
    const rows = applied({ vettingForms: [form()], papers: [certificate()] })
    rows.companies = [...rows.companies, { ...rows.companies[1]!, id: 'acme', name: 'Acme Dirt', applied_from_site_at: null }, { ...rows.companies[1]!, id: 'zed', name: 'Zed Grading', applied_from_site_at: '2026-10-04T16:00:00Z' }]
    rows.vettingForms = [...(rows.vettingForms ?? []), form({ company_id: 'acme', sent_on: '2026-10-01' })]
    // Acme's form is older but two of three; Hillside is whole, so it leads. Zed applied from the site with nothing in.
    expect(partnersToVet(boardStateFromRows(rows)).map((p) => p.id)).toEqual(['hillside', 'acme'])
  })
})

describe('the office’s words', () => {
  it('says form in only for all three, and counts the parts before that', () => {
    const none = hillside(applied({}, false))
    const part = hillside(applied({ vettingForms: [form()] }, false))
    const whole = hillside(applied({ vettingForms: [form()], papers: [certificate()] }, false))
    expect([none, part, whole].map(vettingWords)).toEqual(['not vetted yet', 'not vetted yet · 2 of 3 in', 'not vetted yet · form in'])
    expect([none, part, whole].map(formStanding)).toEqual([{ state: 'none', count: 0 }, { state: 'part', count: 2 }, { state: 'in', count: 3 }])
    expect([none, part, whole].map((p) => notVettedLine(formStanding(p)))).toEqual([
      'not vetted yet. Their form is not in yet.',
      'not vetted yet. Their form is 2 of 3 in.',
      'not vetted yet. Their form is in.',
    ])
  })

  it('the award gate says which of the three it is, as gc_award does', () => {
    expect(canAward(hillside(applied({}, false)), 1000).why).toBe('Hillside Excavation is not vetted yet. They have not sent their form.')
    expect(canAward(hillside(applied({ papers: [certificate()] }, false)), 1000).why).toBe('Hillside Excavation is not vetted yet. Their form is 1 of 3 in.')
    expect(canAward(hillside(applied({ vettingForms: [form()], papers: [certificate()] }, false)), 1000).why).toBe(
      'Hillside Excavation is not vetted yet. Their form came in. Approve them on Trade partners first.',
    )
  })

  it('names the mark, the day, the certificate and the count', () => {
    expect(APPLIED_FROM_SITE).toBe('applied from the site')
    expect(appliedFromSiteTitle('2026-10-05')).toBe('They applied on our site Oct 5. Nobody on our team added them.')
    expect(appliedFromSiteLine('2026-10-05')).toBe('applied on our site Oct 5')
    expect(certificateLine({ coiExpires: null })).toBe('Not in yet')
    expect(certificateLine({ coiExpires: '2027-06-30' })).toBe('On file, good to Jun 30')
    expect(certificateLine({ coiExpires: null, coiReceived: { id: 'coi1', sentOn: '2026-10-06', expires: '2027-06-30' } })).toBe('Came in Oct 6. Open their window to look at it.')
    expect(applicationsWaitingWords(1)).toMatch(/^For a developer: 1 company applied on the site and is not whole yet\./)
    expect(applicationsWaitingWords(3)).toMatch(/^For a developer: 3 companies applied on the site and are not whole yet\./)
  })
})
