import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { COMPANY_BLANK_SETTINGS, blankSeal, blankValuesNow, blanksShownAtSigning, keptBlankValues, paperBlanksFor, paperBlanksFrom } from '../../../supabase/functions/_shared/paperBlankValues'
import { COMPANY_PAPER_BLANK_KEYS, COMPANY_PAPER_SETTING_KEYS, companyBlankValues, companyPaperValuesFromRows } from './companyPaperValues'
import { blanksIn, plainBlank } from './plainPaperBlanks'

const here = dirname(fileURLToPath(import.meta.url))

// Placeholder words, made-up names and a 555-01xx number. No agreement wording is in a test.
const BODY = '<p>Placeholder words about {code_name}. Call {site_contact_name} at {site_contact_phone}.</p><p>Signed by {signer_name}.</p>'
const SITE = { code_name: 'Sample Site A', contact_name: 'Jo Ferris', contact_phone: '512-555-0142' }

type Row = Record<string, unknown>
/** A stand-in for the service-role client: each table answers one row, or its rows to a read of several, and every read is counted. */
function fakeAdmin(tables: Record<string, (filters: Record<string, unknown>) => Row | Row[] | null>) {
  const reads: Array<{ table: string; filters: Record<string, unknown> }> = []
  const from = (table: string) => {
    const filters: Record<string, unknown> = {}
    const q = {
      select: () => q,
      eq: (col: string, value: unknown) => {
        filters[col] = value
        return q
      },
      is: (col: string, value: unknown) => {
        filters[`${col}:is`] = value
        return q
      },
      in: (col: string, values: unknown) => {
        filters[`${col}:in`] = values
        return q
      },
      maybeSingle: async () => {
        reads.push({ table, filters })
        return { data: tables[table]?.(filters) ?? null, error: null }
      },
      // A read of several rows is awaited as it stands.
      then: (done: (v: { data: Row[]; error: null }) => unknown) => {
        reads.push({ table, filters })
        const got = tables[table]?.(filters) ?? []
        return done({ data: Array.isArray(got) ? got : [got], error: null })
      },
    }
    return q
  }
  return { admin: { from }, reads }
}

const copy = (over: Row = {}): Row => ({ id: 'pcd-1', status: 'sent', signing_body_html: BODY, signing_body_format: 'html', person_name: 'ZZ Test Supply', party_name: 'ZZ Test Supply Co.', signer_name: 'Lena Park', signer_title: 'Branch manager', job_required_paper_id: null, site_address_key: 'zz test site key', site_development_id: null, site_address: '118 Old Quarry Trl, Sampleton, TX', site_prints_address: false, blank_values: null, ...over })

describe('the kernel the functions carry', () => {
  it('is the app’s own, byte for byte', () => {
    const app = readFileSync(resolve(here, 'plainPaperBlanks.ts'), 'utf8')
    const edge = readFileSync(resolve(here, '../../../supabase/functions/_shared/plainPaperBlanks.ts'), 'utf8')
    expect(edge).toBe(app)
  })
})

describe('what a copy’s blanks read', () => {
  it('fills a copy not yet signed from its signer and the site it names by address', async () => {
    const { admin, reads } = fakeAdmin({ person_contract_documents: () => copy(), site_secrecy: (f) => (f.address_key === 'zz test site key' && f['turned_off_at:is'] === null ? SITE : null) })
    const got = await paperBlanksFor(admin, 'pcd-1')
    expect(got.held).toBe(true)
    expect(got.missing).toEqual([])
    expect(got.body).toBe('<p>Placeholder words about Sample Site A. Call Jo Ferris at 512-555-0142.</p><p>Signed by Lena Park.</p>')
    expect(got.values).toEqual({ code_name: 'Sample Site A', site_contact_name: 'Jo Ferris', site_contact_phone: '512-555-0142', signer_name: 'Lena Park' })
    expect(reads.map((r) => r.table)).toEqual(['person_contract_documents', 'site_secrecy'])
  })

  it('reads the site of the paper a site asked for, by the required paper', async () => {
    const { admin } = fakeAdmin({
      person_contract_documents: () => copy({ job_required_paper_id: 'jrp-1', site_address_key: null }),
      job_required_papers: (f) => (f.id === 'jrp-1' ? { site_secrecy_id: 'site-9' } : null),
      site_secrecy: (f) => (f.id === 'site-9' ? SITE : null),
    })
    const got = await paperBlanksFor(admin, 'pcd-1')
    expect(got.missing).toEqual([])
    expect(got.values.code_name).toBe('Sample Site A')
  })

  it('names every blank nothing fills: the paper is then not ready to sign', async () => {
    const { admin } = fakeAdmin({ app_settings: () => [], person_contract_documents: () => copy({ signing_body_html: '{code_name} {company_name} {base_signed_on} {site_address} {signer_name}' }), site_secrecy: () => ({ code_name: 'Sample Site A', contact_name: null, contact_phone: null }) })
    const got = await paperBlanksFor(admin, 'pcd-1')
    // The company's legal name is not set, and the day the base was signed has no source yet. The address prints only when ticked.
    expect(got.missing.map((b) => b.key)).toEqual(['company_name', 'base_signed_on', 'site_address'])
    expect(got.values).toEqual({ code_name: 'Sample Site A', signer_name: 'Lena Park' })
  })

  // Punch list #457, step 2: the company's two values, set on Settings → Company, fill their blanks.
  const COMPANY_ROWS: Row[] = [
    { key: 'secrecy_company_legal_name_v1', value_text: '  ZZ Test Plumbing,  LLC ' },
    { key: 'secrecy_outside_paper_goes_to_v1', value_text: 'The office manager' },
  ]

  it('fills the company’s two blanks from its settings, in one read, tidied', async () => {
    const held = blanksIn('By {company_name}. Take it to {outside_paper_goes_to}.')
    const { admin, reads } = fakeAdmin({ app_settings: () => COMPANY_ROWS })
    expect(await blankValuesNow(admin, copy(), held)).toEqual({ company_name: 'ZZ Test Plumbing, LLC', outside_paper_goes_to: 'The office manager' })
    expect(reads).toEqual([{ table: 'app_settings', filters: { 'key:in': ['secrecy_company_legal_name_v1', 'secrecy_outside_paper_goes_to_v1'] } }])
  })

  it('leaves a value that is not set, or empty, with no value: the paper is then not ready', async () => {
    const body = 'By {company_name}. Take it to {outside_paper_goes_to}.'
    const { admin } = fakeAdmin({ app_settings: () => [{ key: 'secrecy_company_legal_name_v1', value_text: '   ' }], person_contract_documents: () => copy({ signing_body_html: body }) })
    const got = await paperBlanksFor(admin, 'pcd-1')
    expect(got.missing.map((b) => b.key)).toEqual(['company_name', 'outside_paper_goes_to'])
    expect(got.values).toEqual({})
  })

  it('reads the company’s settings only for a paper that holds one of its blanks', async () => {
    const { admin, reads } = fakeAdmin({ app_settings: () => COMPANY_ROWS })
    await blankValuesNow(admin, copy(), blanksIn('Signed by {signer_name}.'))
    expect(reads).toEqual([])
    // One of the two is enough to read, and only the one the paper holds is handed back.
    expect(await blankValuesNow(admin, copy(), blanksIn('By {company_name}.'))).toEqual({ company_name: 'ZZ Test Plumbing, LLC' })
  })

  it('reads the same two rows the app’s own card writes, for the same two blanks', () => {
    // The functions cannot import the app's file, so the keys are written twice and held together here.
    expect(COMPANY_BLANK_SETTINGS).toEqual({ [COMPANY_PAPER_BLANK_KEYS.legalName]: COMPANY_PAPER_SETTING_KEYS.legalName, [COMPANY_PAPER_BLANK_KEYS.outsidePaperGoesTo]: COMPANY_PAPER_SETTING_KEYS.outsidePaperGoesTo })
    for (const key of Object.keys(COMPANY_BLANK_SETTINGS)) expect(plainBlank(key)?.source).toBe('company')
    // And the app's own read of those rows hands back what the functions' read does.
    expect(companyBlankValues(companyPaperValuesFromRows(COMPANY_ROWS))).toEqual({ company_name: 'ZZ Test Plumbing, LLC', outside_paper_goes_to: 'The office manager' })
  })

  it('a signed copy keeps the company’s name it was signed under, whatever the settings say today', async () => {
    const { admin, reads } = fakeAdmin({ app_settings: () => [{ key: 'secrecy_company_legal_name_v1', value_text: 'ZZ Test Plumbing Two, LLC' }], person_contract_documents: () => copy({ status: 'signed', signing_body_html: 'By {company_name}.', blank_values: { company_name: 'ZZ Test Plumbing, LLC' } }) })
    const got = await paperBlanksFor(admin, 'pcd-1')
    expect(got.body).toBe('By ZZ Test Plumbing, LLC.')
    expect(reads.map((r) => r.table)).toEqual(['person_contract_documents'])
  })

  it('prints the site’s address only when the office ticked the box, and falls back to who the paper is for', async () => {
    const held = blanksIn('{site_address} {signer_name} {signer_title}')
    const { admin } = fakeAdmin({})
    expect(await blankValuesNow(admin, copy({ site_prints_address: true }), held)).toEqual({ site_address: '118 Old Quarry Trl, Sampleton, TX', signer_name: 'Lena Park', signer_title: 'Branch manager' })
    expect(await blankValuesNow(admin, copy({ signer_name: null, signer_title: null }), held)).toEqual({ signer_name: 'ZZ Test Supply Co.' })
    expect(await blankValuesNow(admin, copy({ signer_name: null, party_name: null }), held)).toMatchObject({ signer_name: 'ZZ Test Supply' })
  })

  it('never prints the stored name a party’s paper or a trade company’s is filed under', async () => {
    const held = blanksIn('{signer_name}')
    const { admin } = fakeAdmin({})
    const nobody = { signer_name: null, party_name: null }
    expect(await blankValuesNow(admin, copy({ ...nobody, person_name: 'party:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11' }), held)).toEqual({})
    expect(await blankValuesNow(admin, copy({ ...nobody, person_name: 'gc-company:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11' }), held)).toEqual({})
    // The office named the signer, or the party has a name: that is what prints.
    expect(await blankValuesNow(admin, copy({ person_name: 'party:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11' }), held)).toEqual({ signer_name: 'Lena Park' })
    expect(await blankValuesNow(admin, copy({ signer_name: null, person_name: 'party:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11' }), held)).toEqual({ signer_name: 'ZZ Test Supply Co.' })
    // With nobody to name, the blank has no value and the paper is not ready.
    const { admin: a2 } = fakeAdmin({ person_contract_documents: () => copy({ ...nobody, person_name: 'party:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11', signing_body_html: 'Signed by {signer_name}.' }) })
    expect((await paperBlanksFor(a2, 'pcd-1')).missing.map((b) => b.key)).toEqual(['signer_name'])
  })

  it('reads the site a copy names as a development, when its secrecy is on', async () => {
    const { admin, reads } = fakeAdmin({
      person_contract_documents: () => copy({ site_address_key: null, site_address: null, site_development_id: 'dev-4' }),
      site_secrecy: (f) => (f.development_id === 'dev-4' && f['turned_off_at:is'] === null ? SITE : null),
    })
    const got = await paperBlanksFor(admin, 'pcd-1')
    expect(got.missing).toEqual([])
    expect(got.values.code_name).toBe('Sample Site A')
    expect(reads.map((r) => r.table)).toEqual(['person_contract_documents', 'site_secrecy'])
  })

  it('a signed copy reads the values kept with its signature, and nothing of today’s site', async () => {
    const { admin, reads } = fakeAdmin({ person_contract_documents: () => copy({ status: 'signed', blank_values: { code_name: 'Old Name', site_contact_name: 'Jo Ferris', site_contact_phone: '512-555-0142', signer_name: 'Lena Park' } }), site_secrecy: () => ({ ...SITE, code_name: 'New Name' }) })
    const got = await paperBlanksFor(admin, 'pcd-1')
    expect(got.body).toContain('Placeholder words about Old Name.')
    expect(got.missing).toEqual([])
    expect(reads.map((r) => r.table)).toEqual(['person_contract_documents'])
  })

  it('a copy with no blank costs one read and changes nothing', async () => {
    const plain = '<p>Placeholder words with {party} and [brackets].</p>'
    const { admin, reads } = fakeAdmin({ person_contract_documents: () => copy({ signing_body_html: plain }) })
    expect(await paperBlanksFor(admin, 'pcd-1')).toEqual({ held: false, body: plain, values: {}, missing: [] })
    expect(reads).toHaveLength(1)
    expect(await paperBlanksFor(fakeAdmin({}).admin, 'gone')).toEqual({ held: false, body: null, values: {}, missing: [] })
  })

  it('takes a signature only from a page that showed the values the blanks read now', async () => {
    let site = SITE
    const { admin } = fakeAdmin({ person_contract_documents: () => copy(), site_secrecy: () => site })
    const shown = await paperBlanksFor(admin, 'pcd-1')
    const seal = blankSeal(shown.values)
    // The same values, whatever order they were read in.
    expect(seal).toBe(blankSeal({ signer_name: 'Lena Park', site_contact_phone: '512-555-0142', site_contact_name: 'Jo Ferris', code_name: 'Sample Site A' }))
    expect(blanksShownAtSigning(await paperBlanksFor(admin, 'pcd-1'), seal)).toBe(true)
    // The office changes the code name after the page read it: the signing reads the new one and turns the page back.
    site = { ...SITE, code_name: 'Sample Site B' }
    expect(blanksShownAtSigning(await paperBlanksFor(admin, 'pcd-1'), seal)).toBe(false)
    // A page too old to say what it showed is turned back too.
    expect(blanksShownAtSigning(shown, undefined)).toBe(false)
    expect(blanksShownAtSigning(shown, null)).toBe(false)
    // A paper with no blank asks for nothing.
    expect(blanksShownAtSigning({ held: false, body: '<p>Placeholder words.</p>', values: {}, missing: [] }, undefined)).toBe(true)
  })

  it('keeps only the values of blanks the words hold, and reads kept values as words', () => {
    expect(paperBlanksFrom(copy({ signing_body_html: '{code_name}' }), { code_name: 'A', signer_name: 'B' }).values).toEqual({ code_name: 'A' })
    expect(keptBlankValues({ code_name: 'A', n: 3, empty: ' ' })).toEqual({ code_name: 'A' })
    expect(keptBlankValues(null)).toEqual({})
  })
})
