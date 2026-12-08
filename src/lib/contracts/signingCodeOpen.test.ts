/**
 * A signing code's two functions, run over a made-up database (punch list #458, step 4): the public open, and the
 * make, the end and the witness of whoever shows it. Every name, company, address and number here is made up.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SIGNING_CODE_WORDS, signingCodeToken } from '../../../supabase/functions/_shared/signingCode'
import { companyContact, findCompanyOnFile, linkOrigin, openSigningCode, readSigningCodeFacts, type SigningCodeDeps } from '../../../supabase/functions/_shared/signingCodeOpen'
import { TELL_NOT_A_PICK, TELL_NOT_YOURS, WITNESS_MOST_PAPERS, WITNESS_NOT_A_LIST, WITNESS_NOT_YOURS, witnessPapers, endSigningCode, makeSigningCode, tellSigningCode, witnessSigningCode } from '../../../supabase/functions/_shared/signingCodeDesk'
import { randomCodeToken, randomUrlToken, sha256Hex } from '../../../supabase/functions/_shared/signingCodeToken'
import { codeMissingBlanks, codePaperAsksTitle } from '../../../supabase/functions/_shared/signingCodeBlanks'

const source = (file: string): string => readFileSync(resolve(__dirname, '../../../supabase', file), 'utf8')

const NOW = Date.parse('2026-11-30T20:14:00.000Z')
const TOKEN = 'a'.repeat(64)
const LEADER = '11111111-2222-4333-8444-555555555555'
const CODE_ID = '99999999-2222-4333-8444-555555555555'
const BOOK_ID = '77777777-2222-4333-8444-555555555555'

type Query = { table: string; op: 'select' | 'insert' | 'update'; columns?: string; payload?: Record<string, unknown>; filters: Record<string, unknown>; ilike?: Record<string, string> }
type Reply = { data?: unknown; error?: unknown }
type Handler = (q: Query) => Reply | undefined

/** A made-up admin client: it records every query and call, and answers what the test's handler says. */
function fakeAdmin(handler: Handler, rpcs: Record<string, (args: Record<string, unknown>) => Reply> = {}) {
  const queries: Query[] = []
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = []
  const builder = (q: Query) => {
    const done = async () => {
      const reply = handler(q) ?? {}
      return { data: reply.data ?? null, error: reply.error ?? null }
    }
    const chain: Record<string, unknown> = {
      select(columns: string) {
        q.columns = columns
        return chain
      },
      eq(column: string, value: unknown) {
        q.filters[column] = value
        return chain
      },
      is(column: string, value: unknown) {
        q.filters[column] = value
        return chain
      },
      ilike(column: string, value: string) {
        q.ilike = { ...(q.ilike ?? {}), [column]: value }
        return chain
      },
      limit() {
        return chain
      },
      order() {
        return chain
      },
      in(column: string, values: unknown) {
        q.filters[column] = values
        return chain
      },
      maybeSingle: done,
      single: done,
      then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => done().then(ok, bad),
    }
    return chain
  }
  return {
    queries,
    calls,
    from(table: string) {
      return {
        select(columns: string) {
          const q: Query = { table, op: 'select', columns, filters: {} }
          queries.push(q)
          return builder(q)
        },
        insert(payload: Record<string, unknown>) {
          const q: Query = { table, op: 'insert', payload, filters: {} }
          queries.push(q)
          return builder(q)
        },
        update(payload: Record<string, unknown>) {
          const q: Query = { table, op: 'update', payload, filters: {} }
          queries.push(q)
          return builder(q)
        },
      }
    },
    rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args })
      const reply = rpcs[fn]?.(args) ?? {}
      return Promise.resolve({ data: reply.data ?? null, error: reply.error ?? null })
    },
  }
}

const deps = (over: Partial<SigningCodeDeps> = {}): SigningCodeDeps => ({ nowMs: () => NOW, randomToken: () => 'b'.repeat(64), codeToken: () => '0123456789abcde', sha256Hex: async (v) => `hash-of-${v.slice(0, 4)}`, uuid: () => 'lineage-1', company: 'Sample Plumbing', ...over })

const code = (over: Record<string, unknown> = {}) => ({
  id: CODE_ID,
  shown_by: LEADER,
  book_document_id: BOOK_ID,
  ends_at: '2026-11-30T21:00:00.000Z',
  ended_at: null,
  paper_cap: 25,
  papers_made: 2,
  site_development_id: null,
  site_address_key: '118 old quarry trl sampleton tx',
  site_address: '118 Old Quarry Trl, Sampleton, TX',
  ...over,
})
const leader = (over: Record<string, unknown> = {}) => ({ name: 'Morgan Hale', role: 'master_technician', read_only: false, is_digital_twin: false, archived_at: null, ...over })
const paper = (over: Record<string, unknown> = {}) => ({ id: BOOK_ID, document_name: 'Site secrecy agreement', book_body_html: '<p>The words.</p>', book_body_format: 'html', form_template_id: null, name_es: null, ...over })

/** A database with one live code, its maker and its paper. `over` answers first, for the query a test changes. */
const world =
  (over: Handler = () => undefined): Handler =>
  (q) => {
    const first = over(q)
    if (first) return first
    if (q.op === 'select' && q.table === 'signing_codes') return { data: code() }
    if (q.op === 'select' && q.table === 'users') return { data: leader() }
    if (q.op === 'select' && q.table === 'contract_template_documents') return { data: paper() }
    if (q.op === 'select' && q.table === 'person_contract_documents') return { data: null }
    if (q.op === 'insert' && q.table === 'person_contract_documents') return { data: { id: 'doc-new' } }
    if (q.op === 'select' && ['supply_houses', 'gc_companies', 'customers'].includes(q.table)) return { data: [] }
    return {}
  }
const seatAndPlace = { signing_code_take_seat: () => ({ data: 3 }), email_place_address: () => ({ data: [{ placed_contact: 'contact-walk-up', made: true }] }), quo_place_number: () => ({ data: { placed_contact: 'contact-by-phone' } }) }
const WALK_UP = { name: 'Lena Park', company: 'Parkside Welding', email: 'lena@example.com' }
const open = (admin: ReturnType<typeof fakeAdmin>, body: Record<string, unknown> = WALK_UP, d = deps()) => openSigningCode(admin, d, { token: TOKEN, body, origin: 'https://app.example.com' })

describe('the first page', () => {
  it('reads our company, who shows the code and the paper, and writes nothing', async () => {
    const admin = fakeAdmin(world())
    expect(await readSigningCodeFacts(admin, deps(), TOKEN)).toEqual({ status: 200, body: { company: 'Sample Plumbing', shown_by: 'Morgan Hale', document_name: 'Site secrecy agreement', document_name_es: null, asks_title: false } })
    expect(admin.queries.every((q) => q.op === 'select')).toBe(true)
    expect(admin.calls).toEqual([])
    expect(admin.queries[0]).toMatchObject({ table: 'signing_codes', filters: { token_hash: 'hash-of-aaaa' } })
  })

  it('says ended, and nothing else, for every code that does not work', async () => {
    const ended = { status: 410, body: { code: 'ended', error: SIGNING_CODE_WORDS.ended, hint: SIGNING_CODE_WORDS.endedHint } }
    const cases: Array<[string, Handler]> = [
      ['a token nobody made', (q) => (q.table === 'signing_codes' ? { data: null } : undefined)],
      ['a code ended by hand', (q) => (q.table === 'signing_codes' ? { data: code({ ended_at: '2026-11-30T20:00:00.000Z' }) } : undefined)],
      ['a code whose hour is up', (q) => (q.table === 'signing_codes' ? { data: code({ ends_at: '2026-11-30T20:14:00.000Z' }) } : undefined)],
      ['a maker who is archived', (q) => (q.table === 'users' ? { data: leader({ archived_at: '2026-11-30T20:00:00.000Z' }) } : undefined)],
      ['a maker moved to a role that sends no paper', (q) => (q.table === 'users' ? { data: leader({ role: 'estimator' }) } : undefined)],
      ['a maker put in training mode', (q) => (q.table === 'users' ? { data: leader({ read_only: true }) } : undefined)],
      ['a maker who is gone', (q) => (q.table === 'users' ? { data: null } : undefined)],
      ['a paper that is gone', (q) => (q.table === 'contract_template_documents' ? { data: null } : undefined)],
    ]
    for (const [name, over] of cases) {
      expect(await readSigningCodeFacts(fakeAdmin(world(over)), deps(), TOKEN), name).toEqual(ended)
      const admin = fakeAdmin(world(over), seatAndPlace)
      expect(await open(admin), name).toEqual(ended)
      expect(admin.queries.some((q) => q.op !== 'select'), name).toBe(false)
      expect(admin.calls, name).toEqual([])
    }
  })

  it('reads a code by today’s short token, in capitals as the code carries it or lower-cased as prts.co forwards it', async () => {
    for (const token of ['0123456789abcde', '0123456789ABCDE', ' 0123456789AbCdE ']) {
      const admin = fakeAdmin(world())
      expect((await readSigningCodeFacts(admin, deps(), token)).status, token).toBe(200)
      expect(admin.queries[0]).toMatchObject({ table: 'signing_codes', filters: { token_hash: 'hash-of-0123' } })
    }
  })

  it('reads no code for a token of the wrong shape', async () => {
    for (const token of [null, '', 'abc', 'g'.repeat(64), 'a'.repeat(63), '0123456789abcd', '0123456789abcdef', '0123456789abcdi', '0123456789abcd-']) {
      const admin = fakeAdmin(world())
      expect((await readSigningCodeFacts(admin, deps(), token)).status).toBe(410)
      expect(admin.queries).toEqual([])
    }
  })

  it('says the paper cannot be signed now when a blank the site fills has no value, and never why', async () => {
    const held = deps({ missingBlanks: async () => ['code_name'] })
    const facts = await readSigningCodeFacts(fakeAdmin(world()), held, TOKEN)
    expect(facts.status).toBe(409)
    expect(facts.body.code).toBe('paper_not_ready')
    expect(JSON.stringify(facts.body)).not.toMatch(/blank|code_name/)
    const admin = fakeAdmin(world(), seatAndPlace)
    expect((await open(admin, WALK_UP, held)).body.code).toBe('paper_not_ready')
    expect(admin.calls).toEqual([])
    expect(admin.queries.some((q) => q.op !== 'select')).toBe(false)
    const bare = await readSigningCodeFacts(fakeAdmin(world((q) => (q.table === 'contract_template_documents' ? { data: paper({ book_body_html: null, settings_def: { topics: [] } }) } : undefined))), deps(), TOKEN)
    expect(bare.body.code).toBe('paper_not_ready')
  })

  it('asks the blanks about the paper, the code’s site and nobody yet, and says when the page should ask a title', async () => {
    const asked: unknown[] = []
    const d = deps({ missingBlanks: async (_a, row) => (asked.push(row), ['signer_name', 'signer_title']), asksTitle: (body) => (body ?? '').includes('words') })
    const facts = await readSigningCodeFacts(fakeAdmin(world()), d, TOKEN)
    // The signer's own blanks are asked on the page, so they hold nothing here.
    expect(facts).toMatchObject({ status: 200, body: { asks_title: true } })
    expect(asked).toEqual([{ body: '<p>The words.</p>', format: 'html', site_development_id: null, site_address_key: '118 old quarry trl sampleton tx', site_address: '118 Old Quarry Trl, Sampleton, TX', signerName: null, signerTitle: null }])
  })

  it('answers one plain line when the blanks cannot be read', async () => {
    const d = deps({ missingBlanks: async () => Promise.reject(new Error('down')) })
    expect((await readSigningCodeFacts(fakeAdmin(world()), d, TOKEN)).status).toBe(500)
  })

  it('reads a form and a paper that is a link as it reads a paper of words', async () => {
    for (const over of [{ form_template_id: 'f1', book_body_html: null }, { book_body_html: null, canonical_document_url: 'https://example.com/paper.pdf' }]) {
      const facts = await readSigningCodeFacts(fakeAdmin(world((q) => (q.table === 'contract_template_documents' ? { data: paper(over) } : undefined))), deps(), TOKEN)
      expect(facts.status).toBe(200)
    }
  })

  it('answers a failure it cannot name with one plain line', async () => {
    const answer = await readSigningCodeFacts(fakeAdmin(world((q) => (q.table === 'signing_codes' ? { error: { message: 'boom' } } : undefined))), deps(), TOKEN)
    expect(answer).toEqual({ status: 500, body: { code: 'failed', error: 'That did not go through. Press it again.' } })
  })
})

describe('a walk-up types who they are', () => {
  it('gets a paper of their own on a link of their own', async () => {
    const admin = fakeAdmin(world(), seatAndPlace)
    expect(await open(admin)).toEqual({ status: 200, body: { ok: true, accept_url: `https://app.example.com/contract/accept?t=${'b'.repeat(64)}` } })
    expect(admin.calls).toEqual([
      { fn: 'signing_code_take_seat', args: { p_code_id: CODE_ID } },
      { fn: 'email_place_address', args: { p_value: 'lena@example.com', p_name: 'Lena Park' } },
    ])
    const insert = admin.queries.find((q) => q.op === 'insert')!
    expect(insert.table).toBe('person_contract_documents')
    expect(insert.payload).toMatchObject({
      person_name: 'party:contact-walk-up',
      party_contact_id: 'contact-walk-up',
      party_name: 'Parkside Welding',
      signer_name: 'Lena Park',
      signing_for: 'Parkside Welding',
      signer_email: 'lena@example.com',
      status: 'sent',
      document_name: 'Site secrecy agreement',
      signing_body_html: '<p>The words.</p>',
      applied_contract_template_document_id: BOOK_ID,
      site_address_key: '118 old quarry trl sampleton tx',
      site_prints_address: false,
      public_token_hash: 'hash-of-bbbb',
      public_token_expires_at: '2026-12-14T20:14:00.000Z',
      link_made_by: LEADER,
      signing_code_id: CODE_ID,
      signing_code_person_key: 'email:lena@example.com|name:lena park',
      contract_lineage_id: 'lineage-1',
    })
  })

  it('is placed by their mobile when they gave no email', async () => {
    const admin = fakeAdmin(world(), seatAndPlace)
    expect((await open(admin, { name: 'Dana Ruiz', mobile: '(512) 555-0142' })).status).toBe(200)
    expect(admin.calls[1]).toEqual({ fn: 'quo_place_number', args: { p_value: '5125550142', p_name: 'Dana Ruiz' } })
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ party_contact_id: 'contact-by-phone', party_name: 'Dana Ruiz', signing_for: null, signer_email: null, signer_phone: '5125550142', signing_code_person_key: 'phone:5125550142|name:dana ruiz' })
  })

  it('with a name and their device alone, is filed under a contact started by that name, with no email and no mobile (punch list #471, step 3)', async () => {
    const admin = fakeAdmin(
      world((q) => (q.op === 'insert' && q.table === 'contacts' ? { data: { id: 'contact-by-name' } } : undefined)),
      seatAndPlace,
    )
    expect((await open(admin, { name: 'Dana Ruiz', device: 'D'.repeat(32) })).status).toBe(200)
    // A seat, and no address or number to place: the contact is started by name, someone on no list.
    expect(admin.calls).toEqual([{ fn: 'signing_code_take_seat', args: { p_code_id: CODE_ID } }])
    expect(admin.queries.find((q) => q.op === 'insert' && q.table === 'contacts')!.payload).toEqual({ kind: 'unknown', name: 'Dana Ruiz' })
    expect(admin.queries.find((q) => q.op === 'insert' && q.table === 'person_contract_documents')!.payload).toMatchObject({
      person_name: 'party:contact-by-name',
      party_contact_id: 'contact-by-name',
      party_name: 'Dana Ruiz',
      signer_name: 'Dana Ruiz',
      signer_email: null,
      signer_phone: null,
      signing_code_person_key: `device:${'d'.repeat(32)}|name:dana ruiz`,
    })
  })

  it('with a name and their device, is handed the paper that phone and name started', async () => {
    const admin = fakeAdmin(
      world((q) => (q.op === 'select' && q.table === 'person_contract_documents' ? { data: { id: 'doc-started', status: 'sent' } } : q.op === 'update' ? { data: [{ id: 'doc-started' }] } : undefined)),
      seatAndPlace,
    )
    expect((await open(admin, { name: 'dana  ruiz', device: 'd'.repeat(32) })).status).toBe(200)
    expect(admin.queries.find((q) => q.op === 'select' && q.table === 'person_contract_documents')!.filters).toMatchObject({ signing_code_id: CODE_ID, signing_code_person_key: `device:${'d'.repeat(32)}|name:dana ruiz` })
    expect(admin.calls).toEqual([])
    expect(admin.queries.some((q) => q.op === 'insert')).toBe(false)
  })

  it('is still keyed by the email when a page kept from before sends one with the device', async () => {
    const admin = fakeAdmin(world(), seatAndPlace)
    expect((await open(admin, { ...WALK_UP, device: 'd'.repeat(32) })).status).toBe(200)
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ signer_email: 'lena@example.com', signing_code_person_key: 'email:lena@example.com|name:lena park' })
  })

  it('is told which box to fix before anything is read of the paper or written', async () => {
    const admin = fakeAdmin(world(), seatAndPlace)
    expect(await open(admin, { name: 'Lena Park' })).toEqual({ status: 400, body: { code: 'bad_entry', box: 'reach', error: SIGNING_CODE_WORDS.reach } })
    expect(admin.calls).toEqual([])
    expect(admin.queries.some((q) => q.op !== 'select')).toBe(false)
  })

  it('is filed under a company on file when the cleaned names are equal, and the page is not told', async () => {
    const admin = fakeAdmin(
      world((q) => {
        if (q.op === 'select' && q.table === 'supply_houses') return { data: [{ id: 'house-1', name: 'Parkside Welding Co.' }, { id: 'house-2', name: 'Parkside Welding Supply' }] }
        if (q.op === 'select' && q.table === 'contacts') return { data: { id: 'contact-house' } }
        return undefined
      }),
      seatAndPlace,
    )
    const answer = await open(admin)
    expect(Object.keys(answer.body).sort()).toEqual(['accept_url', 'ok'])
    expect(admin.calls.map((c) => c.fn)).toEqual(['signing_code_take_seat'])
    expect(admin.queries.find((q) => q.table === 'supply_houses')!.ilike).toEqual({ name: '%parkside%' })
    expect(admin.queries.find((q) => q.table === 'customers')!.filters).toEqual({ archived_at: null })
    expect(admin.queries.find((q) => q.table === 'contacts')!.filters).toEqual({ supply_house_id: 'house-1', name: null })
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ party_contact_id: 'contact-house', party_name: 'Parkside Welding Co.', signing_for: 'Parkside Welding Co.', signer_name: 'Lena Park' })
  })

  it('is handed the paper they started, on a fresh link, and takes no second seat', async () => {
    const admin = fakeAdmin(
      world((q) => {
        if (q.table === 'person_contract_documents' && q.op === 'select') return { data: { id: 'doc-1', status: 'sent' } }
        if (q.table === 'person_contract_documents' && q.op === 'update') return { data: [{ id: 'doc-1' }] }
        return undefined
      }),
      seatAndPlace,
    )
    expect((await open(admin)).body).toEqual({ ok: true, accept_url: `https://app.example.com/contract/accept?t=${'b'.repeat(64)}` })
    expect(admin.calls).toEqual([])
    expect(admin.queries.find((q) => q.op === 'select' && q.table === 'person_contract_documents')!.filters).toEqual({ signing_code_id: CODE_ID, signing_code_person_key: 'email:lena@example.com|name:lena park' })
    const update = admin.queries.find((q) => q.op === 'update')!
    expect(update.payload).toEqual({ public_token_hash: 'hash-of-bbbb', public_token_expires_at: '2026-12-14T20:14:00.000Z' })
    expect(update.filters).toEqual({ id: 'doc-1', status: 'sent' })
    expect(admin.queries.some((q) => q.op === 'insert')).toBe(false)
  })

  it('gets a form’s paper with no words of its own, and a title when one is typed', async () => {
    const admin = fakeAdmin(world((q) => (q.table === 'contract_template_documents' ? { data: paper({ form_template_id: 'f1', book_body_html: null }) } : undefined)), seatAndPlace)
    expect((await open(admin, { ...WALK_UP, title: 'Owner' })).status).toBe(200)
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ signing_body_html: null, canonical_document_url: null, applied_contract_template_document_id: BOOK_ID, signer_title: 'Owner' })
  })

  it('gives two people who share one phone and one address a paper each, one after the other', async () => {
    // The first person's paper is there and signed. The second types another name beside the same address.
    const admin = fakeAdmin(
      world((q) => {
        if (q.table === 'person_contract_documents' && q.op === 'select') return { data: q.filters.signing_code_person_key === 'email:crew@example.com|name:lena park' ? { id: 'doc-1', status: 'signed' } : null }
        return undefined
      }),
      seatAndPlace,
    )
    expect((await open(admin, { name: 'Lena Park', email: 'crew@example.com' })).body.code).toBe('already_signed')
    const second = await open(admin, { name: 'Omar Reyes', email: 'crew@example.com' })
    expect(second.status).toBe(200)
    expect(admin.queries.filter((q) => q.op === 'insert').map((q) => q.payload?.signer_name)).toEqual(['Omar Reyes'])
    expect(admin.queries.some((q) => q.op === 'update')).toBe(false)
  })

  it('is asked for a title when the paper prints one, before a seat is taken, and gets the paper once it is typed', async () => {
    const asked: Array<{ signerName: unknown; signerTitle: unknown }> = []
    const d = deps({ missingBlanks: async (_a, row) => (asked.push({ signerName: row.signerName, signerTitle: row.signerTitle }), row.signerTitle ? [] : ['signer_title']) })
    const admin = fakeAdmin(world(), seatAndPlace)
    expect(await open(admin, WALK_UP, d)).toEqual({ status: 400, body: { code: 'bad_entry', box: 'title', error: SIGNING_CODE_WORDS.title } })
    expect(admin.calls).toEqual([])
    expect((await open(admin, { ...WALK_UP, title: 'Owner' }, d)).status).toBe(200)
    expect(asked).toEqual([{ signerName: 'Lena Park', signerTitle: null }, { signerName: 'Lena Park', signerTitle: 'Owner' }])
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ signer_title: 'Owner' })
  })

  it('is told when they already signed', async () => {
    const admin = fakeAdmin(world((q) => (q.table === 'person_contract_documents' && q.op === 'select' ? { data: { id: 'doc-1', status: 'signed' } } : undefined)), seatAndPlace)
    expect(await open(admin)).toEqual({ status: 409, body: { code: 'already_signed', error: SIGNING_CODE_WORDS.alreadySigned } })
    expect(admin.queries.some((q) => q.op !== 'select')).toBe(false)
  })

  it('gets no paper off a code that has made every one it may', async () => {
    // The first page says full as it opens (punch list #458), and names nothing more than a live code's page does.
    expect((await readSigningCodeFacts(fakeAdmin(world((q) => (q.table === 'signing_codes' ? { data: code({ papers_made: 25 }) } : undefined))), deps(), TOKEN)).body).toMatchObject({ document_name: 'Site secrecy agreement', full: true })
    const admin = fakeAdmin(world((q) => (q.table === 'signing_codes' ? { data: code({ papers_made: 25 }) } : undefined)), seatAndPlace)
    expect(await open(admin)).toEqual({ status: 409, body: { code: 'full', error: SIGNING_CODE_WORDS.full } })
    expect(admin.calls).toEqual([])
  })

  it('gets no paper when the last seat went between the read and the press', async () => {
    let reads = 0
    const admin = fakeAdmin(
      world((q) => (q.table === 'signing_codes' ? { data: code({ papers_made: reads++ === 0 ? 24 : 25 }) } : undefined)),
      { ...seatAndPlace, signing_code_take_seat: () => ({ data: null }) },
    )
    expect((await open(admin)).body.code).toBe('full')
    expect(admin.queries.some((q) => q.op === 'insert')).toBe(false)
  })

  it('gets ended when the code ended between the read and the press', async () => {
    let reads = 0
    const admin = fakeAdmin(
      world((q) => (q.table === 'signing_codes' ? { data: code(reads++ === 0 ? {} : { ended_at: '2026-11-30T20:14:01.000Z' }) } : undefined)),
      { ...seatAndPlace, signing_code_take_seat: () => ({ data: null }) },
    )
    expect((await open(admin)).status).toBe(410)
  })

  it('is handed the first paper when two presses race, since the table keeps one', async () => {
    let looked = 0
    const admin = fakeAdmin(
      world((q) => {
        if (q.table === 'person_contract_documents' && q.op === 'select') return { data: looked++ === 0 ? null : { id: 'doc-first', status: 'sent' } }
        if (q.table === 'person_contract_documents' && q.op === 'insert') return { error: { code: '23505', message: 'duplicate key' } }
        if (q.table === 'person_contract_documents' && q.op === 'update') return { data: [{ id: 'doc-first' }] }
        return undefined
      }),
      seatAndPlace,
    )
    expect((await open(admin)).status).toBe(200)
    expect(admin.queries.find((q) => q.op === 'update')!.filters).toEqual({ id: 'doc-first', status: 'sent' })
  })

  it('answers one plain line when the paper cannot be written', async () => {
    const admin = fakeAdmin(world((q) => (q.table === 'person_contract_documents' && q.op === 'insert' ? { error: { code: '23514', message: 'check' } } : undefined)), seatAndPlace)
    expect(await open(admin)).toEqual({ status: 500, body: { code: 'failed', error: 'That did not go through. Press it again.' } })
  })
})

describe('a company on file', () => {
  it('is none for an empty box, and reads no table for it', async () => {
    const admin = fakeAdmin(world())
    expect(await findCompanyOnFile(admin, null)).toBeNull()
    expect(admin.queries).toEqual([])
  })

  it('is none when a list cannot be read: the paper is still made', async () => {
    const admin = fakeAdmin(world((q) => (q.table === 'gc_companies' ? { error: { message: 'down' } } : q.table === 'supply_houses' ? { data: [{ id: 'h', name: 'Parkside Welding' }] } : undefined)))
    expect(await findCompanyOnFile(admin, 'Parkside Welding')).toBeNull()
  })

  it('has its own contact made when it has none, as a party’s is made, with its number', async () => {
    let finds = 0
    const admin = fakeAdmin((q) => {
      if (q.table === 'contacts' && q.op === 'select') return { data: finds++ === 0 ? null : { id: 'never' } }
      if (q.table === 'contacts' && q.op === 'insert') return { data: { id: 'contact-made' } }
      if (q.table === 'gc_companies') return { data: { phone: '(512) 555-0100', email: 'office@example.com' } }
      return {}
    })
    expect(await companyContact(admin, { table: 'gc_companies', id: 'gc-1', name: 'Ridgeline Mechanical' })).toBe('contact-made')
    expect(admin.queries.find((q) => q.table === 'contacts' && q.op === 'insert')!.payload).toEqual({ kind: 'trade', gc_company_id: 'gc-1' })
    expect(admin.queries.filter((q) => q.table === 'contact_channels').map((q) => q.payload)).toEqual([
      { contact_id: 'contact-made', kind: 'phone', value: '(512) 555-0100' },
      { contact_id: 'contact-made', kind: 'email', value: 'office@example.com' },
    ])
  })

  it('reads the other press’s contact when two make one at once', async () => {
    let finds = 0
    const admin = fakeAdmin((q) => {
      if (q.table === 'contacts' && q.op === 'select') return { data: finds++ === 0 ? null : { id: 'contact-first' } }
      if (q.table === 'contacts' && q.op === 'insert') return { error: { code: '23505' } }
      return {}
    })
    expect(await companyContact(admin, { table: 'customers', id: 'cust-1', name: 'Harbor Builders' })).toBe('contact-first')
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toEqual({ kind: 'customer', customer_id: 'cust-1' })
  })
})

describe('whoever shows a code', () => {
  const make = (admin: ReturnType<typeof fakeAdmin>, body: Record<string, unknown>, d = deps()) => makeSigningCode(admin, d, { userId: LEADER, body, fallbackOrigin: 'https://fallback.example.com' })
  const desk =
    (over: Handler = () => undefined): Handler =>
    (q) => {
      const first = over(q)
      if (first) return first
      if (q.table === 'users') return { data: leader() }
      if (q.table === 'contract_template_documents') return { data: paper() }
      if (q.table === 'signing_codes' && q.op === 'insert') return { data: { id: CODE_ID, ends_at: (q.payload?.ends_at as string | undefined) ?? '2026-11-30T21:14:00.000Z', paper_cap: (q.payload?.paper_cap as number | undefined) ?? 25 } }
      return {}
    }

  it('makes one for a paper and a site, and is handed the address to draw once', async () => {
    const admin = fakeAdmin(desk())
    const answer = await make(admin, { book_document_id: BOOK_ID, site_address_key: 'k', site_address: '118 Old Quarry Trl', public_origin: 'https://app.example.com' })
    expect(answer).toEqual({ status: 200, body: { ok: true, code_id: CODE_ID, kind: 'window', url: 'https://app.example.com/g/s/0123456789abcde', ends_at: '2026-11-30T21:14:00.000Z', paper_cap: 25, tell: { push: true, email: false }, document_name: 'Site secrecy agreement' } })
    const insert = admin.queries.find((q) => q.op === 'insert')!
    expect(insert.payload).toEqual({ token_hash: 'hash-of-0123', book_document_id: BOOK_ID, site_development_id: null, site_address_key: 'k', site_address: '118 Old Quarry Trl', shown_by: LEADER })
    expect(JSON.stringify(admin.queries)).not.toContain('0123456789abcde')
  })

  it('on the app’s own host the address is the short one, in capitals (punch list #471, step 2)', async () => {
    const answer = await make(fakeAdmin(desk()), { book_document_id: BOOK_ID, site_address_key: 'k', site_address: '118 Old Quarry Trl', public_origin: 'https://clicktooling.com' })
    expect(answer.body.url).toBe('HTTPS://PRTS.CO/G/S/0123456789ABCDE')
  })

  it('ends the code they showed before, first', async () => {
    const admin = fakeAdmin(desk())
    await make(admin, { book_document_id: BOOK_ID })
    const order = admin.queries.filter((q) => q.table === 'signing_codes' && q.op !== 'select').map((q) => q.op)
    expect(order).toEqual(['update', 'insert'])
    const update = admin.queries.find((q) => q.op === 'update')!
    expect(update.payload).toEqual({ ended_at: '2026-11-30T20:14:00.000Z', ended_by: LEADER })
    expect(update.filters).toEqual({ shown_by: LEADER, kind: 'window', ended_at: null })
  })

  it('makes a code to print with the end and the limit its maker set, and ends no code for it', async () => {
    const admin = fakeAdmin(desk())
    const ends = new Date(NOW + 30 * 86400000).toISOString()
    const answer = await make(admin, { book_document_id: BOOK_ID, kind: 'print', ends_at: ends, paper_cap: 120 })
    expect(answer.body).toMatchObject({ ok: true, kind: 'print', ends_at: ends, paper_cap: 120 })
    expect(admin.queries.filter((q) => q.table === 'signing_codes' && q.op !== 'select').map((q) => q.op)).toEqual(['insert'])
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ kind: 'print', ends_at: ends, paper_cap: 120, shown_by: LEADER })
  })

  it('refuses a code to print with no end or no limit, and writes nothing', async () => {
    const ends = new Date(NOW + 30 * 86400000).toISOString()
    for (const [body, words] of [
      [{ kind: 'print', paper_cap: 25 }, SIGNING_CODE_WORDS.printEnds],
      [{ kind: 'print', ends_at: new Date(NOW + 200 * 86400000).toISOString(), paper_cap: 25 }, SIGNING_CODE_WORDS.printEnds],
      [{ kind: 'print', ends_at: ends }, SIGNING_CODE_WORDS.printPapers],
      [{ kind: 'print', ends_at: ends, paper_cap: 5000 }, SIGNING_CODE_WORDS.printPapers],
    ] as const) {
      const admin = fakeAdmin(desk())
      expect(await make(admin, { book_document_id: BOOK_ID, ...body })).toEqual({ status: 400, body: { code: 'bad_request', error: words } })
      expect(admin.queries.some((q) => q.op !== 'select')).toBe(false)
    }
  })

  it('falls back to the function’s own origin for an address that is no http one', async () => {
    const answer = await make(fakeAdmin(desk()), { book_document_id: BOOK_ID, public_origin: 'javascript:alert(1)' })
    expect(String(answer.body.url).startsWith('https://fallback.example.com/')).toBe(true)
    expect(linkOrigin('http://localhost:5173', 'x')).toBe('http://localhost:5173')
    expect(linkOrigin(undefined, 'https://f.example.com')).toBe('https://f.example.com')
  })

  it('is refused in the send’s own words when they may not send a paper, and nothing is written', async () => {
    for (const who of [leader({ role: 'estimator' }), leader({ read_only: true }), leader({ is_digital_twin: true }), null]) {
      const admin = fakeAdmin(desk((q) => (q.table === 'users' ? { data: who } : undefined)))
      const answer = await make(admin, { book_document_id: BOOK_ID })
      expect(answer.status).toBe(403)
      expect(admin.queries.some((q) => q.op !== 'select')).toBe(false)
    }
  })

  it('is refused a paper that is gone, one built from settings, a held paper and a site that cannot be read', async () => {
    expect((await make(fakeAdmin(desk()), { book_document_id: 'nope' })).status).toBe(400)
    expect(await make(fakeAdmin(desk((q) => (q.table === 'contract_template_documents' ? { data: null } : undefined))), { book_document_id: BOOK_ID })).toEqual({ status: 404, body: { code: 'paper', error: SIGNING_CODE_WORDS.gone } })
    expect((await make(fakeAdmin(desk((q) => (q.table === 'contract_template_documents' ? { data: paper({ book_body_html: null, settings_def: {} }) } : undefined))), { book_document_id: BOOK_ID })).body.error).toBe(SIGNING_CODE_WORDS.settings)
    expect((await make(fakeAdmin(desk((q) => (q.table === 'contract_template_documents' ? { data: paper({ form_template_id: 'f', book_body_html: null }) } : undefined))), { book_document_id: BOOK_ID })).status).toBe(200)
    const blank = fakeAdmin(desk())
    expect(await make(blank, { book_document_id: BOOK_ID, site_address_key: 'k', site_address: '9 Mill Rd' }, deps({ missingBlanks: async () => ['code_name', 'signer_title'] }))).toEqual({ status: 400, body: { code: 'blanks', error: SIGNING_CODE_WORDS.blanks, missing: ['code_name', 'signer_title'] } })
    expect(blank.queries.some((q) => q.op !== 'select')).toBe(false)
    // The signer's own blanks are asked on the code's page: they never stop a code from being made.
    expect((await make(fakeAdmin(desk()), { book_document_id: BOOK_ID }, deps({ missingBlanks: async () => ['signer_title'] }))).status).toBe(200)
    const admin = fakeAdmin(desk())
    expect(await make(admin, { book_document_id: BOOK_ID, site_address_key: 'k' })).toEqual({ status: 400, body: { code: 'bad_request', error: SIGNING_CODE_WORDS.site } })
    expect(admin.queries.some((q) => q.op !== 'select')).toBe(false)
  })

  it('ends a code of their own with one write, and reads nothing else for it', async () => {
    const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' && q.op === 'update' ? { data: [{ id: CODE_ID }] } : undefined)))
    expect(await endSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID })).toEqual({ status: 200, body: { ok: true } })
    expect(admin.queries).toHaveLength(1)
    expect(admin.queries[0]).toMatchObject({ table: 'signing_codes', op: 'update', payload: { ended_at: '2026-11-30T20:14:00.000Z', ended_by: LEADER }, filters: { id: CODE_ID, shown_by: LEADER, ended_at: null } })
    expect((await endSigningCode(fakeAdmin(desk()), deps(), { userId: LEADER, codeId: 'x' })).status).toBe(400)
  })

  it('ends a code to print that someone else made, and never a window’s code that someone else showed (call 28)', async () => {
    // The first write finds no code of their own. The second is held to a code to print, so a window's code is left.
    const admin = fakeAdmin(desk())
    expect(await endSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID })).toEqual({ status: 200, body: { ok: true } })
    const writes = admin.queries.filter((q) => q.op === 'update')
    expect(writes).toHaveLength(2)
    expect(writes[0]!.filters).toEqual({ id: CODE_ID, shown_by: LEADER, ended_at: null })
    expect(writes[1]).toMatchObject({ table: 'signing_codes', payload: { ended_at: '2026-11-30T20:14:00.000Z', ended_by: LEADER }, filters: { id: CODE_ID, kind: 'print', ended_at: null } })
    expect('shown_by' in writes[1]!.filters).toBe(false)
    // The role is read between the two, and after the first.
    expect(admin.queries.map((q) => `${q.op} ${q.table}`)).toEqual(['update signing_codes', 'select users', 'update signing_codes'])
  })

  it('is refused another person’s code when they may not send a paper, and writes nothing more', async () => {
    for (const who of [leader({ role: 'estimator' }), leader({ read_only: true }), leader({ is_digital_twin: true }), null]) {
      const admin = fakeAdmin(desk((q) => (q.table === 'users' ? { data: who } : undefined)))
      const answer = await endSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID })
      expect(answer.status, JSON.stringify(who)).toBe(403)
      expect(admin.queries.filter((q) => q.op === 'update')).toHaveLength(1)
    }
  })

  it('throws when either write fails, so the press says the code was not ended', async () => {
    await expect(endSigningCode(fakeAdmin(desk((q) => (q.op === 'update' ? { error: { message: 'down' } } : undefined))), deps(), { userId: LEADER, codeId: CODE_ID })).rejects.toBeTruthy()
    let n = 0
    const second = fakeAdmin(desk((q) => (q.op === 'update' && ++n === 2 ? { error: { message: 'down' } } : undefined)))
    await expect(endSigningCode(second, deps(), { userId: LEADER, codeId: CODE_ID })).rejects.toBeTruthy()
  })

  it('is kept as the witness of every signed paper off a code they showed', async () => {
    const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' ? { data: { id: CODE_ID, shown_by: LEADER } } : q.table === 'person_contract_documents' ? { data: [{ id: 'd1' }, { id: 'd2' }] } : undefined)))
    expect(await witnessSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID })).toEqual({ status: 200, body: { ok: true, witnessed: 2 } })
    const update = admin.queries.find((q) => q.op === 'update')!
    expect(update.payload).toEqual({ witnessed_by: LEADER, witnessed_at: '2026-11-30T20:14:00.000Z' })
    expect(update.filters).toEqual({ signing_code_id: CODE_ID, status: 'signed', witnessed_by: null })
  })

  it('a code made with no pick, by someone who never picked, keeps none and answers the start: a push, no email', async () => {
    const admin = fakeAdmin(desk())
    const answer = await make(admin, { book_document_id: BOOK_ID })
    expect(answer.body.tell).toEqual({ push: true, email: false })
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).not.toHaveProperty('tell')
  })

  it('a code made with no pick opens on the pick of the code that person showed last', async () => {
    const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' && q.op === 'select' ? { data: [{ tell: { push: false, email: true } }] } : undefined)))
    const answer = await make(admin, { book_document_id: BOOK_ID })
    expect(answer.body.tell).toEqual({ push: false, email: true })
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ tell: { push: false, email: true } })
    expect(admin.queries.find((q) => q.table === 'signing_codes' && q.op === 'select')!.filters).toEqual({ shown_by: LEADER })
  })

  it('a code made with a pick keeps it, and a last pick that cannot be read stops nothing', async () => {
    const admin = fakeAdmin(desk())
    const answer = await make(admin, { book_document_id: BOOK_ID, tell: { push: true, email: true } })
    expect(answer.body.tell).toEqual({ push: true, email: true })
    expect(admin.queries.find((q) => q.op === 'insert')!.payload).toMatchObject({ tell: { push: true, email: true } })
    expect(admin.queries.some((q) => q.table === 'signing_codes' && q.op === 'select')).toBe(false)
    const down = fakeAdmin(desk((q) => (q.table === 'signing_codes' && q.op === 'select' ? { error: { message: 'down' } } : undefined)))
    expect((await make(down, { book_document_id: BOOK_ID })).body).toMatchObject({ ok: true, tell: { push: true, email: false } })
    // Something that is no pick is left out, and the code takes the last one.
    expect((await make(fakeAdmin(desk()), { book_document_id: BOOK_ID, tell: { push: 'yes' } })).body.tell).toEqual({ push: true, email: false })
  })

  it('changes how they are told on a code of their own', async () => {
    const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' && q.op === 'update' ? { data: [{ id: CODE_ID }] } : undefined)))
    expect(await tellSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID, tell: { push: false, email: true } })).toEqual({ status: 200, body: { ok: true, tell: { push: false, email: true } } })
    const update = admin.queries.find((q) => q.op === 'update')!
    expect(update.payload).toEqual({ tell: { push: false, email: true } })
    // A code that has ended takes a pick too: its papers may still be signed.
    expect(update.filters).toEqual({ id: CODE_ID, shown_by: LEADER })
  })

  it('is refused a pick that is none, a code someone else showed, and any pick when they may not send a paper', async () => {
    for (const bad of [null, 'push', { push: true }, { push: 'yes', email: false }, []]) {
      const admin = fakeAdmin(desk())
      expect(await tellSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID, tell: bad })).toEqual({ status: 400, body: { code: 'bad_request', error: TELL_NOT_A_PICK } })
      expect(admin.queries.some((q) => q.op === 'update')).toBe(false)
    }
    expect(await tellSigningCode(fakeAdmin(desk()), deps(), { userId: LEADER, codeId: CODE_ID, tell: { push: true, email: true } })).toEqual({ status: 403, body: { code: 'forbidden', error: TELL_NOT_YOURS } })
    expect((await tellSigningCode(fakeAdmin(desk()), deps(), { userId: LEADER, codeId: 'x', tell: { push: true, email: true } })).status).toBe(400)
    const training = fakeAdmin(desk((q) => (q.table === 'users' ? { data: leader({ read_only: true }) } : undefined)))
    expect((await tellSigningCode(training, deps(), { userId: LEADER, codeId: CODE_ID, tell: { push: true, email: true } })).status).toBe(403)
    expect(training.queries.some((q) => q.op === 'update')).toBe(false)
  })

  it('is kept as the witness of the papers one press names, and of no other (finding 734)', async () => {
    const ONE = 'aaaaaaaa-2222-4333-8444-555555555555'
    const TWO = 'bbbbbbbb-2222-4333-8444-555555555555'
    const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' ? { data: { id: CODE_ID, shown_by: LEADER } } : q.table === 'person_contract_documents' ? { data: [{ id: ONE }] } : undefined)))
    expect(await witnessSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID, documentIds: [ONE, ` ${ONE} `, TWO] })).toEqual({ status: 200, body: { ok: true, witnessed: 1 } })
    // The named papers are still held to this code, signed and unwitnessed.
    expect(admin.queries.find((q) => q.op === 'update')!.filters).toEqual({ signing_code_id: CODE_ID, status: 'signed', witnessed_by: null, id: [ONE, TWO] })
  })

  it('reads no list, null and an empty list as every paper, and refuses anything that is no list of papers', async () => {
    expect(witnessPapers(undefined)).toBe('all')
    expect(witnessPapers(null)).toBe('all')
    expect(witnessPapers([])).toBe('all')
    for (const bad of ['all', { id: 'x' }, ['not-a-uuid'], [CODE_ID, 7], Array.from({ length: WITNESS_MOST_PAPERS + 1 }, () => CODE_ID)]) {
      expect(witnessPapers(bad)).toBeNull()
      const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' ? { data: { id: CODE_ID, shown_by: LEADER } } : undefined)))
      expect(await witnessSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID, documentIds: bad })).toEqual({ status: 400, body: { code: 'bad_request', error: WITNESS_NOT_A_LIST } })
      expect(admin.queries.some((q) => q.op === 'update')).toBe(false)
    }
    // A whole-list press, as before: no papers named, no filter on the paper.
    const all = fakeAdmin(desk((q) => (q.table === 'signing_codes' ? { data: { id: CODE_ID, shown_by: LEADER } } : q.table === 'person_contract_documents' ? { data: [] } : undefined)))
    await witnessSigningCode(all, deps(), { userId: LEADER, codeId: CODE_ID, documentIds: [] })
    expect(all.queries.find((q) => q.op === 'update')!.filters).toEqual({ signing_code_id: CODE_ID, status: 'signed', witnessed_by: null })
  })

  it('is no witness of a code someone else showed', async () => {
    const admin = fakeAdmin(desk((q) => (q.table === 'signing_codes' ? { data: { id: CODE_ID, shown_by: 'someone-else' } } : undefined)))
    expect(await witnessSigningCode(admin, deps(), { userId: LEADER, codeId: CODE_ID })).toEqual({ status: 403, body: { code: 'forbidden', error: WITNESS_NOT_YOURS } })
    expect(admin.queries.some((q) => q.op === 'update')).toBe(false)
  })
})

describe('the blanks a walk-up’s paper would still show', () => {
  const ask = { body: '<p>For {code_name}. Signed by {signer_name}, {signer_title}.</p>', format: 'html', site_development_id: null, site_address_key: 'k', site_address: '9 Mill Rd', signerName: null as string | null, signerTitle: null as string | null }
  const site = (row: Record<string, unknown> | null) => fakeAdmin((q) => (q.table === 'site_secrecy' ? { data: row } : {}))

  it('are none for a paper with no blank, which reads nothing', async () => {
    const admin = site(null)
    expect(await codeMissingBlanks(admin, { ...ask, body: '<p>The words.</p>' })).toEqual([])
    expect(admin.queries).toEqual([])
  })

  it('are the site’s and the signer’s when nobody has typed in and the site keeps no code name', async () => {
    expect(await codeMissingBlanks(site({ code_name: null, contact_name: null, contact_phone: null }), ask)).toEqual(['code_name', 'signer_name', 'signer_title'])
  })

  it('are none once the site keeps its code name and the walk-up typed a name and a title', async () => {
    const admin = site({ code_name: 'Bluebird', contact_name: null, contact_phone: null })
    expect(await codeMissingBlanks(admin, { ...ask, signerName: 'Lena Park', signerTitle: 'Owner' })).toEqual([])
    expect(admin.queries.find((q) => q.table === 'site_secrecy')!.filters).toMatchObject({ address_key: 'k', turned_off_at: null })
  })

  it('are the title alone when the walk-up typed none', async () => {
    expect(await codeMissingBlanks(site({ code_name: 'Bluebird' }), { ...ask, signerName: 'Lena Park' })).toEqual(['signer_title'])
  })

  it('never fill the site’s address: a signer off a code reads nothing about the site', async () => {
    expect(await codeMissingBlanks(site(null), { ...ask, body: '<p>At {site_address}.</p>', signerName: 'Lena Park' })).toEqual(['site_address'])
  })

  it('say when a paper prints the signer’s title', () => {
    expect(codePaperAsksTitle(ask.body)).toBe(true)
    expect(codePaperAsksTitle('<p>For {code_name}.</p>')).toBe(false)
    expect(codePaperAsksTitle(null)).toBe(false)
  })
})

describe('the token', () => {
  it('is 64 hex characters, new each time, and only its hash is kept', async () => {
    const a = randomUrlToken()
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(randomUrlToken()).not.toBe(a)
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('a code’s own token is 15 letters a code packs tightly, new each time, kept lower-cased', () => {
    const a = randomCodeToken()
    expect(a).toMatch(/^[0-9a-hjkmnp-tv-z]{15}$/)
    expect(signingCodeToken(a)).toBe(a)
    expect(randomCodeToken()).not.toBe(a)
  })
})

describe('the functions and the migration', () => {
  const desk = source('functions/signing-code/index.ts')
  const pub = source('functions/signing-code-open/index.ts')
  const sql = source('migrations/20261130210442_signing_codes.sql')

  it('the office’s function reads its caller and refuses an archived one before it does anything', () => {
    expect(desk).toContain('.auth.getUser(')
    expect(desk.indexOf('refuseArchivedCaller(admin')).toBeGreaterThan(desk.indexOf('.auth.getUser('))
    expect(desk.indexOf('refuseArchivedCaller(admin')).toBeLessThan(desk.indexOf('makeSigningCode(admin'))
  })

  it('the public function reads no caller and holds one address to a few presses a minute', () => {
    expect(pub).not.toContain('.auth.getUser(')
    expect(pub).toContain('rateLimited(ip')
  })

  it('both are open at the gateway, since each checks its own key', () => {
    const config = source('config.toml')
    expect(config).toMatch(/\[functions\.signing-code\]\nverify_jwt = false/)
    expect(config).toMatch(/\[functions\.signing-code-open\]\nverify_jwt = false/)
  })

  it('the migration waits three seconds for a lock, makes the table once and closes with the four fences', () => {
    expect(sql.startsWith("SET lock_timeout = '3s';")).toBe(true)
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.signing_codes')
    for (const fence of ['apply_read_only_write_blocks', 'apply_read_only_stmt_blocks', 'apply_digital_twin_write_blocks', 'apply_archived_read_blocks']) expect(sql).toContain(`SELECT public.${fence}();`)
  })

  it('no signed-in caller writes a code, and only the service role takes a seat', () => {
    expect(sql).toContain('REVOKE ALL ON TABLE public.signing_codes FROM anon, authenticated;')
    expect(sql).toContain('GRANT SELECT ON TABLE public.signing_codes TO authenticated;')
    expect(sql).not.toMatch(/CREATE POLICY \w+ ON public\.signing_codes FOR (INSERT|UPDATE|DELETE|ALL)/)
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.signing_code_take_seat(uuid) FROM PUBLIC, anon, authenticated;')
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.signing_code_take_seat(uuid) TO service_role;')
  })

  it('the table holds a window’s code to one hour and 25 papers, a printed one to a year and 1000, and the papers to one for each person on a code', () => {
    expect(sql).toContain("kind text NOT NULL DEFAULT 'window' CHECK (kind IN ('window', 'print'))")
    expect(sql).toContain("ends_at <= created_at + CASE WHEN kind = 'window' THEN interval '1 hour' ELSE interval '366 days' END")
    expect(sql).toContain("paper_cap BETWEEN 1 AND CASE WHEN kind = 'window' THEN 25 ELSE 1000 END")
    expect(sql).toContain('papers_made BETWEEN 0 AND paper_cap')
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS person_contract_documents_code_person_once\s+ON public\.person_contract_documents \(signing_code_id, signing_code_person_key\)/)
  })

  it('the paper’s new columns are every one the walk-up’s row writes', () => {
    for (const column of ['signing_code_id', 'signing_code_person_key', 'signer_phone', 'witnessed_by', 'witnessed_at']) expect(sql).toContain(`ADD COLUMN IF NOT EXISTS ${column} `)
  })
})
