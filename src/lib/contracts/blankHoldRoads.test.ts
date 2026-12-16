/**
 * The hold on a paper whose blank has no value, on the three roads that call the send function themselves (finding
 * 707): a trade company's paper from People, a trade partner's paper from GC mode, and a job's paper given to a
 * person as a link. Each reads the copy it just made and stops before anything is emailed, linked or put on record,
 * with words that name the blank and a door that road really has. A paper with no blank goes as it always did.
 * Placeholder words and made-up names only. No agreement wording is in a test.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
/** The copy the road made, as its row reads. */
let copy: Row | null = null
let site: Row | null = null
const rpcs: string[] = []
const invoked: Row[] = []
const fetched: string[] = []

vi.mock('../supabase', () => {
  const from = (table: string) => {
    const q: Record<string, unknown> = {}
    const chain = () => q
    Object.assign(q, {
      select: chain,
      eq: chain,
      is: chain,
      in: chain,
      order: chain,
      update: chain,
      insert: async () => ({ data: null, error: null }),
      maybeSingle: async () => ({ data: table === 'person_contract_documents' ? copy : table === 'site_secrecy' ? site : table === 'job_required_papers' ? { site_secrecy_id: 'site-1' } : null, error: null }),
      // A chain awaited as it stands: the people at a company, or the rows an update named.
      then: (done: (v: { data: Row[]; error: null }) => unknown) => done({ data: table === 'person_contract_documents' ? [{ id: 'pcd-1' }] : [], error: null }),
    })
    return q
  }
  return {
    supabase: {
      auth: { getSession: async () => ({ data: { session: { access_token: 'made-up-token' } } }) },
      from,
      rpc: async (name: string) => {
        rpcs.push(name)
        return { data: name === 'gc_send_paper' ? 'send-1' : 'pcd-1', error: null }
      },
      functions: {
        invoke: async (_name: string, opts: { body: Row }) => {
          invoked.push(opts.body)
          return { data: { messageId: 'msg-1', companyId: '3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11', to: ['Lena Park'] }, error: null }
        },
      },
    },
  }
})
vi.mock('../gc/paperEmail', () => ({
  paperEmail: () => ({ how: 'sign', subject: 'Placeholder subject', lines: ['Placeholder line.'], actionLabel: 'Read and sign' }),
  paperSendKey: () => 'made-up-key',
}))

import { sendCompanyPaperFromPeople } from '../people/subCompanyPapersIo'
import { sendCompanyPaper } from '../gc/papersIo'
import { supabaseJobPapersIo as jobPapersIo } from '../jobs/jobPapersIo'
import { BLANK_HOLD_WORDS, COMPANY_PAPER_WINDOW_ROAD, GC_PAPER_ROAD, JOB_PAPER_LINK_ROAD } from './blankSendHold'

const row = (body: string, over: Row = {}): Row => ({
  signing_body_html: body,
  signing_body_format: 'html',
  person_name: 'gc-company:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11',
  party_name: null,
  signer_name: null,
  signer_title: null,
  job_required_paper_id: null,
  site_address_key: null,
  site_development_id: null,
  site_address: null,
  site_prints_address: false,
  ...over,
})
const COMPANY = { id: '3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11', name: 'ZZ Test Drain Co.' }
const SIGNER = { name: 'Lena Park', title: '', email: 'lena@example.com' }

beforeEach(() => {
  copy = null
  site = null
  rpcs.length = 0
  invoked.length = 0
  fetched.length = 0
  vi.stubGlobal('window', { location: { origin: 'https://example.com' } })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      fetched.push(String(url))
      return new Response(JSON.stringify({ ok: true, accept_url: 'https://example.com/contract/accept?t=made-up' }), { status: 200 })
    }),
  )
})

describe('People, a trade company’s paper to sign', () => {
  const send = () => sendCompanyPaperFromPeople({ company: COMPANY, bookEntryId: 'book-1', paper: 'ZZ Test vendor paper', signer: SIGNER })

  it('is not emailed when a blank has no value, and the hold names the window’s own box', async () => {
    copy = row('<p>Placeholder words. Signed by {signer_name}, {signer_title}.</p>', { signer_name: 'Lena Park' })
    expect(await send()).toEqual({ ok: false, why: `This paper is not sent yet. The signer’s title has no value. Type ${COMPANY_PAPER_WINDOW_ROAD.signerBoxes.title} in this window.` })
    expect(invoked).toEqual([])
  })

  it('says a company’s paper names no site, and points at no pick this window lacks', async () => {
    copy = row('<p>Placeholder words about {code_name}.</p>', { signer_name: 'Lena Park' })
    const out = await send()
    expect(out).toEqual({ ok: false, why: `This paper is not sent yet. The code name has no value. ${BLANK_HOLD_WORDS.noSiteHere}` })
    expect(invoked).toEqual([])
  })

  it('emails a paper with no blank, and one whose blanks all have a value', async () => {
    copy = row('<p>Placeholder words.</p>')
    expect((await send()).ok).toBe(true)
    copy = row('<p>Placeholder words. Signed by {signer_name}, {signer_title}.</p>', { signer_name: 'Lena Park', signer_title: 'Owner' })
    expect((await send()).ok).toBe(true)
    expect(invoked).toHaveLength(2)
  })
})

describe('GC mode, a trade partner’s master agreement', () => {
  const send = () =>
    sendCompanyPaper({
      state: {} as never,
      partner: { id: COMPANY.id, name: COMPANY.name } as never,
      step: { paper: 'msa', mode: 'first', what: 'Master agreement' } as never,
      by: '2026-12-15',
      note: '',
      lang: 'en',
      entries: { msa: 'book-1', w9: null } as never,
    })

  it('is not sent and goes on no record when a blank has no value: this road names no signer', async () => {
    copy = row('<p>Placeholder words. Signed by {signer_name}.</p>')
    expect(await send()).toEqual({ ok: false, recorded: false, why: `This paper is not sent yet. The signer’s name has no value. ${BLANK_HOLD_WORDS.noBox}` })
    expect(rpcs).toEqual(['gc_company_paper'])
    expect(invoked).toEqual([])
    expect(GC_PAPER_ROAD.signerBoxes).toEqual({ name: null, title: null })
  })

  it('sends a paper with no blank as it always did', async () => {
    copy = row('<p>Placeholder words.</p>')
    expect(await send()).toMatchObject({ ok: true, emailed: true })
    expect(rpcs).toEqual(['gc_company_paper', 'gc_send_paper'])
    expect(invoked).toHaveLength(1)
  })
})

describe('a job’s paper, the link copied for a person who owes it', () => {
  const OWED = { person_name: 'Lena Park', job_required_paper_id: 'jrp-1' }

  it('makes no link when the site has no value for a blank, and the door is the site’s own block', async () => {
    copy = row('<p>Placeholder words about {code_name}. Signed by {signer_name}.</p>', OWED)
    site = { code_name: null, contact_name: null, contact_phone: null }
    await expect(jobPapersIo.signingLink('jrp-1', 'person-1')).rejects.toThrow('This paper is not sent yet. The code name has no value. Set Code name under Secrecy on this site.')
    expect(fetched).toEqual([])
  })

  it('makes no link for a title this road has no box for', async () => {
    copy = row('<p>Placeholder words. {signer_title}</p>', OWED)
    await expect(jobPapersIo.signingLink('jrp-1', 'person-1')).rejects.toThrow(`The signer’s title has no value. ${BLANK_HOLD_WORDS.noBox}`)
    expect(fetched).toEqual([])
    expect(JOB_PAPER_LINK_ROAD.signerBoxes.title).toBeNull()
  })

  it('makes the link when every blank has a value, and for a paper with no blank', async () => {
    copy = row('<p>Placeholder words about {code_name}. Signed by {signer_name}.</p>', OWED)
    site = { code_name: 'Sample Site A', contact_name: null, contact_phone: null }
    expect(await jobPapersIo.signingLink('jrp-1', 'person-1')).toContain('/contract/accept')
    copy = row('<p>Placeholder words.</p>', OWED)
    expect(await jobPapersIo.signingLink('jrp-1', 'person-1')).toContain('/contract/accept')
    expect(fetched).toHaveLength(2)
  })
})
