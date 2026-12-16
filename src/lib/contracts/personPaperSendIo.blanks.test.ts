import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
const reads: Array<{ table: string; filters: Row }> = []
const writes: string[] = []
/** What each table answers a read with. A write on any table throws, so a held send is seen to write nothing. */
let tables: Record<string, (filters: Row) => Row | null> = {}
/** What a table answers a read of several rows with. */
let lists: Record<string, Row[]> = {}

vi.mock('../supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'made-up-token' } } }) },
    from: (table: string) => {
      const filters: Row = {}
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
        in: (col: string, value: unknown) => {
          filters[`${col}:in`] = value
          return q
        },
        // A read of several rows is awaited as it stands: the company's two values.
        then: (done: (v: { data: Row[]; error: null }) => unknown) => {
          reads.push({ table, filters })
          return done({ data: lists[table] ?? [], error: null })
        },
        maybeSingle: async () => {
          reads.push({ table, filters })
          return { data: tables[table]?.(filters) ?? null, error: null }
        },
        insert: () => {
          writes.push(table)
          throw new Error('the row was written')
        },
        update: () => {
          writes.push(table)
          throw new Error('the row was written')
        },
      }
      return q
    },
  },
}))

import { materializeQuickSendRow, readLinkBlankHold, readSendBlankGround, sendPersonPaperForSignature } from './personPaperSendIo'
import { PLAIN_BLANKS_ARE_FILLED } from './plainBlanksLive'

// Placeholder words, made-up names and a 555-01xx number. No agreement wording is in a test.
const SITE = { code_name: 'Sample Site A', contact_name: 'Jo Ferris', contact_phone: '512-555-0142' }
const AT_ADDRESS = { site_development_id: null, site_address_key: 'zz test site key', site_address: '118 Old Quarry Trl, Sampleton, TX', site_prints_address: false }
const plan = (body: string, kind: 'insert' | 'fill' = 'insert') => ({ kind, docId: 'pcd-1', source: { kind: 'book', signingBodyHtml: body, signingBodyFormat: 'html', canonicalDocumentUrl: null, appliedTemplateDocumentId: 'doc-1' } }) as never
const copy = (over: Row = {}): Row => ({ signing_body_html: '<p>Placeholder words about {code_name}. Signed by {signer_name}, {signer_title}.</p>', signing_body_format: 'html', person_name: 'party:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11', party_name: 'ZZ Test Supply Co.', signer_name: null, signer_title: null, job_required_paper_id: null, ...AT_ADDRESS, ...over })

beforeEach(() => {
  reads.length = 0
  writes.length = 0
  tables = {}
  lists = {}
  vi.unstubAllGlobals()
})

/** Punch list #457, step 2e: a paper is held only for a blank that has no value, named with its door. */
describe('writing the row of a paper that holds a blank', () => {
  it('is on: the signer’s page fills blanks, so a blank alone holds nothing', () => {
    expect(PLAIN_BLANKS_ARE_FILLED).toBe(true)
  })

  it('is refused before anything is written when the site has no value for a blank, with the door', async () => {
    tables = { site_secrecy: () => ({ ...SITE, code_name: null }) }
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>Placeholder words about {code_name}.</p>'), site: AT_ADDRESS })).rejects.toThrow(
      'This paper is not sent yet. The code name has no value. Set Code name under Secrecy on this site.',
    )
    expect(writes).toEqual([])
  })

  it('asks for the site first when the new row names none', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>Placeholder words about {code_name}.</p>') })).rejects.toThrow('This paper names no site. Name its site first.')
    expect(writes).toEqual([])
    expect(reads).toEqual([])
  })

  it('is refused for a blank nothing fills yet', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>{base_signed_on}</p>') })).rejects.toThrow('The day the base was signed has no value. Nothing fills this blank yet.')
    expect(writes).toEqual([])
  })

  it('is refused before anything is written when the company’s name is not set, with where it is set', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>By {company_name}.</p>') })).rejects.toThrow(
      'This paper is not sent yet. Our company’s name has no value. The owner or a dev sets it on Settings, Company, under The company on our secrecy papers.',
    )
    expect(writes).toEqual([])
    expect(reads.map((r) => r.table)).toEqual(['app_settings'])
  })

  it('is not held for the company’s blanks once Settings, Company holds both values', async () => {
    lists = { app_settings: [{ key: 'secrecy_company_legal_name_v1', value_text: 'ZZ Test Plumbing, LLC' }, { key: 'secrecy_outside_paper_goes_to_v1', value_text: 'The office manager' }] }
    // The hold is passed, so the write is reached: this stand-in throws on any write.
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>By {company_name}. Take it to {outside_paper_goes_to}.</p>') })).rejects.toThrow('the row was written')
  })

  it('goes on to its write when the site fills every blank, and leaves the signer’s to the send', async () => {
    tables = { site_secrecy: (f) => (f.address_key === 'zz test site key' && f['turned_off_at:is'] === null ? SITE : null) }
    await expect(materializeQuickSendRow({ personName: 'party:3f0e7a52-1c7e-4a57-9a55-2f6b8f1d0c11', documentName: 'ZZ Test vendor paper', plan: plan('<p>{code_name} {signer_title}</p>'), site: AT_ADDRESS })).rejects.toThrow('the row was written')
    expect(writes).toEqual(['person_contract_documents'])
  })

  it('leaves the site’s blanks to the send when the row is there already: it keeps the site it has', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>{code_name}</p>', 'fill') })).rejects.toThrow('the row was written')
    expect(writes).toEqual(['person_contract_documents'])
  })

  it('goes on to its write, with no read, when the paper holds no blank', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>Placeholder words with {party} and [brackets].</p>') })).rejects.toThrow('the row was written')
    expect(reads).toEqual([])
  })
})

describe('sending a saved copy that holds a blank', () => {
  const sent = () => {
    const fetched = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, accept_url: 'https://example.com/sign', emailed: true }) }))
    vi.stubGlobal('fetch', fetched)
    return fetched
  }

  it('is held, and nothing is sent, when the window names no title for a paper that prints one', async () => {
    const fetched = sent()
    tables = { person_contract_documents: () => copy(), site_secrecy: () => SITE }
    await expect(sendPersonPaperForSignature({ documentId: 'pcd-1', mode: 'email', signerEmail: 'lena@example.com', signerName: 'Lena Park', signerTitle: '' })).rejects.toThrow(
      'This paper is not sent yet. The signer’s title has no value. Type Title in this window.',
    )
    expect(fetched).not.toHaveBeenCalled()
  })

  it('goes when the window’s boxes and the site fill every blank', async () => {
    const fetched = sent()
    tables = { person_contract_documents: () => copy(), site_secrecy: () => SITE }
    await expect(sendPersonPaperForSignature({ documentId: 'pcd-1', mode: 'email', signerEmail: 'lena@example.com', signerName: 'Lena Park', signerTitle: 'Branch manager' })).resolves.toMatchObject({ emailed: true })
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  it('reads a link’s signer from the row alone, since a link carries no boxes', async () => {
    const fetched = sent()
    tables = { person_contract_documents: () => copy({ signer_name: 'Lena Park', signer_title: 'Branch manager' }), site_secrecy: () => ({ ...SITE, contact_name: null }) }
    await expect(sendPersonPaperForSignature({ documentId: 'pcd-1', mode: 'link' })).resolves.toMatchObject({ acceptUrl: 'https://example.com/sign' })
    tables = { person_contract_documents: () => copy({ signer_name: 'Lena Park' }), site_secrecy: () => SITE }
    await expect(sendPersonPaperForSignature({ documentId: 'pcd-1', mode: 'link' })).rejects.toThrow('The signer’s title has no value.')
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  it('is held for the site’s own blank, by the site the copy names', async () => {
    const fetched = sent()
    tables = { person_contract_documents: () => copy({ signer_name: 'Lena Park', signer_title: 'Branch manager' }), site_secrecy: () => ({ ...SITE, code_name: null }) }
    await expect(sendPersonPaperForSignature({ documentId: 'pcd-1', mode: 'link' })).rejects.toThrow('The code name has no value. Set Code name under Secrecy on this site.')
    expect(fetched).not.toHaveBeenCalled()
  })

  it('sends a paper with no blank after one read of its row, and one it cannot read with no hold', async () => {
    const fetched = sent()
    tables = { person_contract_documents: () => copy({ signing_body_html: '<p>Placeholder words with [brackets].</p>' }) }
    await sendPersonPaperForSignature({ documentId: 'pcd-1', mode: 'link' })
    expect(reads.map((r) => r.table)).toEqual(['person_contract_documents'])
    tables = {}
    await sendPersonPaperForSignature({ documentId: 'gone', mode: 'link' })
    expect(fetched).toHaveBeenCalledTimes(2)
  })
})

/** Finding 707: the signing link's window reads why a paper that is out cannot be signed, as the send's hold reads it. */
describe('what the signing link’s window reads of a paper’s blanks', () => {
  it('names the empty blank and where it is set, with no lead of a send', async () => {
    tables = { person_contract_documents: () => copy({ signer_name: 'Lena Park', signer_title: 'Branch manager' }), site_secrecy: () => ({ ...SITE, code_name: null }) }
    expect(await readLinkBlankHold('pcd-1')).toBe('The code name has no value. Set Code name under Secrecy on this site.')
  })

  it('sends a signer’s blank back to the send window, since this window sends nothing', async () => {
    tables = { person_contract_documents: () => copy({ signer_name: 'Lena Park' }), site_secrecy: () => SITE }
    expect(await readLinkBlankHold('pcd-1')).toBe('The signer’s title has no value. Send the paper again and type it in the send window.')
  })

  it('answers nothing for a paper whose blanks all have a value, one with no blank, and one it cannot read', async () => {
    tables = { person_contract_documents: () => copy({ signer_name: 'Lena Park', signer_title: 'Branch manager' }), site_secrecy: () => SITE }
    expect(await readLinkBlankHold('pcd-1')).toBeNull()
    tables = { person_contract_documents: () => copy({ signing_body_html: '<p>Placeholder words.</p>' }) }
    reads.length = 0
    expect(await readLinkBlankHold('pcd-1')).toBeNull()
    expect(reads.map((r) => r.table)).toEqual(['person_contract_documents'])
    tables = {}
    expect(await readLinkBlankHold('pcd-1')).toBeNull()
  })
})

describe('readSendBlankGround, what the send window’s strip of blanks stands on', () => {
  beforeEach(() => {
    reads.length = 0
    writes.length = 0
    tables = {}
    lists = {}
  })

  it.runIf(PLAIN_BLANKS_ARE_FILLED)('reads a saved copy’s words, its values and whether it names a site, and writes nothing', async () => {
    tables = { person_contract_documents: () => copy({ ...AT_ADDRESS, signer_name: 'Sam Marlow' }), site_secrecy: () => SITE }
    const got = await readSendBlankGround({ kind: 'copy', docId: 'pcd-1' })
    expect(got.words.format).toBe('html')
    expect(got.words.body).toContain('{code_name}')
    expect(got.ground.hasRow).toBe(true)
    expect(got.ground.values).toEqual({ code_name: 'Sample Site A', signer_name: 'Sam Marlow' })
    expect(got.ground.facts).toEqual({ siteNamed: true, addressCanPrint: true })
    expect(writes).toEqual([])
  })

  it('throws for a copy that cannot be read, so the strip draws nothing', async () => {
    await expect(readSendBlankGround({ kind: 'copy', docId: 'gone' })).rejects.toThrow('This paper could not be read.')
  })

  it.runIf(PLAIN_BLANKS_ARE_FILLED)('reads only the company’s values for a send with no row yet, and no copy or site', async () => {
    lists = { app_settings: [{ key: 'secrecy_company_legal_name_v1', value_text: 'Sample Plumbing LLC' }] }
    const got = await readSendBlankGround({ kind: 'held', words: { body: 'By {company_name} and {signer_name} at {code_name}.', format: 'plain' } })
    expect(got.ground.hasRow).toBe(false)
    expect(got.ground.values).toEqual({ company_name: 'Sample Plumbing LLC' })
    expect(reads.map((r) => r.table)).toEqual(['app_settings'])
  })

  it('reads nothing at all for words that hold no blank', async () => {
    const got = await readSendBlankGround({ kind: 'held', words: { body: 'Placeholder words.', format: 'plain' } })
    expect(got.ground.values).toEqual({})
    expect(reads).toEqual([])
  })
})
