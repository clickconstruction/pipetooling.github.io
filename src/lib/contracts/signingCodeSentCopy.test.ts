/**
 * The sent copy of a paper started off a signing code (call S7-1, the owner's answer of 2026-12-02: *File a sent
 * copy*): what is kept, and the filing run over a made-up database beside the open itself. Every name, company and
 * address here is made up.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error — the drift check's kernel, plain JS with no types
import { walkBundle } from '../../../scripts/lib/edgeBundle.mjs'
import { paperSignedTeller } from '../../../supabase/functions/_shared/paperLinkMaker'
import { acceptUrl, openSigningCode, type SigningCodeDeps } from '../../../supabase/functions/_shared/signingCodeOpen'
import {
  CODE_COPY_WORDS,
  SIGNING_CODE_COPY_HOW,
  SIGNING_CODE_COPY_KIND,
  acceptUrlToken,
  codeCopyRecipient,
  codeCopyStartedWords,
  signingCodeCopyHtml,
  signingCodeCopyIdFrom,
  signingCodeCopyRow,
  signingCodeCopySeed,
  type CodePaperForCopy,
} from '../../../supabase/functions/_shared/signingCodeSentCopy'
import { fileSigningCodeCopy, fileSigningCodeCopyBestEffort } from '../../../supabase/functions/_shared/signingCodeSentCopyFile'
import { randomUrlToken, sha256Hex } from '../../../supabase/functions/_shared/signingCodeToken'
import { parseSentCopy, sentCopyDoor, sentCopyLines, sentCopyWords, sentKindGroup, sentKindWords, sentOffSigningCode } from '../sent/sentCopies'

const ROOT = resolve(__dirname, '../../..')
const NOW = Date.parse('2026-12-02T20:14:00.000Z')
const TOKEN = 'a'.repeat(64)
const LEADER = '11111111-2222-4333-8444-555555555555'
const CODE_ID = '99999999-2222-4333-8444-555555555555'
const BOOK_ID = '77777777-2222-4333-8444-555555555555'
const PAPER_ID = '33333333-2222-4333-8444-555555555555'
const COPY_ID = '44444444-2222-8333-8444-555555555555'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const paper = (over: Partial<CodePaperForCopy> = {}): CodePaperForCopy => ({
  id: PAPER_ID,
  document_name: 'Site secrecy agreement',
  signing_body_html: '<p>The words.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  form_template_id: null,
  signer_name: 'Dana Ruiz',
  signer_title: null,
  signing_for: null,
  party_name: 'Dana Ruiz',
  sent_at: '2026-12-02T20:14:00.000Z',
  signing_code_id: CODE_ID,
  ...over,
})

describe('what is kept', () => {
  it('reads the token off a signing link as the open writes it, and nothing off anything else', () => {
    expect(acceptUrlToken(acceptUrl('https://app.example', TOKEN))).toBe(TOKEN)
    expect(acceptUrlToken(`https://app.example/contract/accept?x=1&t=${TOKEN.toUpperCase()}#top`)).toBe(TOKEN)
    for (const not of [null, 7, '', 'https://app.example/contract/accept', 'https://app.example/contract/accept?t=short', `https://app.example/contract/accept?t=${TOKEN}0`]) expect(acceptUrlToken(not)).toBeNull()
  })

  it('makes one id a paper: the same paper asks for the same row, and another paper for another', async () => {
    const id = signingCodeCopyIdFrom(await sha256Hex(signingCodeCopySeed(PAPER_ID)))
    expect(id).toMatch(UUID)
    expect(signingCodeCopyIdFrom(await sha256Hex(signingCodeCopySeed(PAPER_ID.toUpperCase())))).toBe(id)
    expect(signingCodeCopyIdFrom(await sha256Hex(signingCodeCopySeed(BOOK_ID)))).not.toBe(id)
    expect(signingCodeCopyIdFrom('not a hash')).toBeNull()
  })

  it('names who it went to: the name they typed, and the company they sign for when it is another name', () => {
    expect(codeCopyRecipient(paper())).toBe('Dana Ruiz')
    expect(codeCopyRecipient(paper({ signing_for: 'Fernhill Supply' }))).toBe('Dana Ruiz, Fernhill Supply')
    expect(codeCopyRecipient(paper({ signing_for: 'dana ruiz' }))).toBe('Dana Ruiz')
    expect(codeCopyRecipient(paper({ signer_name: null, party_name: 'Fernhill Supply' }))).toBe('Fernhill Supply')
  })

  it('says when in the company’s own time', () => {
    expect(codeCopyStartedWords('2026-12-02T20:14:00.000Z')).toBe('Dec 2, 2026, 2:14 PM')
    expect(codeCopyStartedWords('2026-07-04T03:05:00.000Z')).toBe('Jul 3, 2026, 10:05 PM')
    expect(codeCopyStartedWords('never')).toBe('')
    expect(codeCopyStartedWords(null)).toBe('')
  })

  it('keeps the paper as the person was shown it, under a head that says what it is', () => {
    const page = signingCodeCopyHtml(paper({ signer_title: 'Site lead', signing_for: 'Fernhill Supply' }))
    for (const words of ['<b>Paper</b> Site secrecy agreement', '<b>Started by</b> Dana Ruiz, Site lead', '<b>Signing for</b> Fernhill Supply', '<b>Started</b> Dec 2, 2026, 2:14 PM', `<b>How</b> ${CODE_COPY_WORDS.how}`, '<p>The words.</p>']) expect(page, words).toContain(words)
    expect(page.startsWith('<!doctype html>')).toBe(true)
    expect(page).not.toContain('From')
    // The words handed in, the row's with their blanks filled, are the ones kept.
    expect(signingCodeCopyHtml(paper({ signing_body_html: '<p>{signer_name} agrees.</p>' }), '<p>Dana Ruiz agrees.</p>')).toContain('<p>Dana Ruiz agrees.</p>')
    // A whole document stays one document: the head goes inside its own body.
    const whole = signingCodeCopyHtml(paper({ signing_body_html: '<html><body class="x"><p>Whole.</p></body></html>' }))
    expect(whole).toMatch(/^<html><body class="x"><div style="[^"]+"><div><b>Paper<\/b>/)
    expect(whole.match(/<body/g)).toHaveLength(1)
  })

  it('keeps words that are not a page as written, and says what a paper with no words is', () => {
    const plain = signingCodeCopyHtml(paper({ signing_body_format: 'markdown', signing_body_html: '# Terms\n<script>x()</script> & more' }))
    expect(plain).toContain('white-space:pre-wrap')
    expect(plain).toContain('# Terms\n&lt;script&gt;x()&lt;/script&gt; &amp; more')
    expect(plain).not.toContain('<script>')
    const link = signingCodeCopyHtml(paper({ signing_body_html: null, canonical_document_url: 'https://papers.example/terms?a=1&b=2' }))
    expect(link).toContain(CODE_COPY_WORDS.link)
    expect(link).toContain('https://papers.example/terms?a=1&amp;b=2')
    expect(signingCodeCopyHtml(paper({ signing_body_html: ' ', form_template_id: BOOK_ID }))).toContain(CODE_COPY_WORDS.form)
    expect(signingCodeCopyHtml(paper({ signing_body_html: null }))).toContain(CODE_COPY_WORDS.none)
  })

  it('writes the row an email’s copy writes, as a link, in the name of whoever showed the code', () => {
    expect(signingCodeCopyRow(COPY_ID, paper({ signing_for: 'Fernhill Supply' }), LEADER, { path: `${COPY_ID}/copy.html`, hash: 'abc', bytes: 120 })).toEqual({
      id: COPY_ID,
      kind: 'person_contract',
      title: 'Site secrecy agreement',
      how: 'link',
      recipient_name: 'Dana Ruiz, Fernhill Supply',
      recipient_emails: [],
      subject: '',
      job_ids: [],
      customer_id: null,
      bid_id: null,
      person_id: null,
      source_table: 'person_contract_documents',
      source_id: PAPER_ID,
      copy_path: `${COPY_ID}/copy.html`,
      copy_type: 'text/html',
      copy_hash: 'abc',
      copy_bytes: 120,
      attachments: [],
      resend_email_id: null,
      sent_by: LEADER,
      source_snapshot: { signing_code_id: CODE_ID },
      sent_at: '2026-12-02T20:14:00.000Z',
    })
  })

  it('still says the paper was started when its page could not be kept, and writes nothing for a paper off no code', () => {
    const bare = signingCodeCopyRow(COPY_ID, paper({ sent_at: null }), 'not-an-id', null)
    expect(bare).toMatchObject({ copy_path: null, copy_type: '', copy_hash: '', copy_bytes: null, sent_by: null })
    expect(bare).not.toHaveProperty('sent_at')
    expect(signingCodeCopyRow(COPY_ID, paper({ signing_code_id: null }), LEADER, null)).toBeNull()
    expect(signingCodeCopyRow('nope', paper(), LEADER, null)).toBeNull()
    expect(signingCodeCopyRow(COPY_ID, paper({ id: 'nope' }), LEADER, null)).toBeNull()
  })

  it('is a row the table takes as it stands: no migration', () => {
    const table = readFileSync(join(ROOT, 'supabase/migrations/20261005173119_sent_documents.sql'), 'utf8')
    const ways = readFileSync(join(ROOT, 'supabase/migrations/20261114060000_bill_hand_ways.sql'), 'utf8')
    const kindShape = /sent_documents_kind_shape CHECK \(kind ~ '([^']+)'\)/.exec(table)?.[1]
    expect(kindShape).toBeTruthy()
    expect(new RegExp(kindShape!).test(SIGNING_CODE_COPY_KIND)).toBe(true)
    const hows = /sent_documents_how_known CHECK \(how IN \(([^)]+)\)\)/.exec(ways)?.[1] ?? ''
    expect(hows.split(',').map((w) => w.trim().replace(/'/g, ''))).toContain(SIGNING_CODE_COPY_HOW)
    // Every column the row names is one the table has: the first migration's, and the snapshot's.
    const row = signingCodeCopyRow(COPY_ID, paper(), LEADER, null)!
    const missing = Object.keys(row).filter((col) => col !== 'source_snapshot' && !new RegExp(`^\\s+${col} `, 'm').test(table))
    expect(missing).toEqual([])
    expect(readFileSync(join(ROOT, 'supabase/migrations/20261006236000_sent_documents_source_snapshot.sql'), 'utf8')).toContain('ADD COLUMN IF NOT EXISTS source_snapshot jsonb')
    // An edge function names the sender itself: the stamp trigger keeps its `sent_by` and `sent_at`, and writes the name.
    expect(table).toContain("ELSIF NEW.sent_by IS NOT NULL AND NEW.sent_by_name = '' THEN")
  })
})

describe('how Sent copies reads it', () => {
  const stored = { ...signingCodeCopyRow(COPY_ID, paper({ signing_for: 'Fernhill Supply' }), LEADER, { path: `${COPY_ID}/copy.html`, hash: 'abc', bytes: 120 })!, sent_by_name: 'Morgan Hale' }
  const when = (iso: string) => `at ${iso.slice(0, 10)}`

  it('says who started it and who showed the code, under the tag every person’s paper wears', () => {
    const row = parseSentCopy(stored)!
    expect(sentOffSigningCode(row)).toBe(true)
    expect(row.title).toBe('Site secrecy agreement')
    expect(sentCopyWords({ row, times: [row.sentAt] }, when)).toBe('Started off a signing code at 2026-12-02 · by Dana Ruiz, Fernhill Supply · code shown by Morgan Hale')
    expect(sentKindGroup(row.kind)).toBe('contracts')
    expect(sentKindWords(row.kind)).toBe('Person contract')
    expect(sentCopyDoor(row)).toBe('page')
  })

  it('leaves every other link as it read, and never folds two people’s papers into one line', () => {
    const plain = parseSentCopy({ ...stored, source_snapshot: null })!
    expect(sentOffSigningCode(plain)).toBe(false)
    expect(sentCopyWords({ row: plain, times: [plain.sentAt] }, when)).toBe('Link sent at 2026-12-02 · to Dana Ruiz, Fernhill Supply · by Morgan Hale')
    expect(sentOffSigningCode(parseSentCopy({ ...stored, how: 'email' })!)).toBe(false)
    const other = parseSentCopy({ ...stored, id: BOOK_ID, recipient_name: 'Lee Okafor', copy_hash: 'def' })!
    expect(sentCopyLines([parseSentCopy(stored)!, other])).toHaveLength(2)
  })
})

// ── The filing, over a made-up database ───────────────────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>
type Reply = { data: unknown; error: unknown }

/** A made-up database that keeps its rows: enough of the admin client for the open and for the filing. */
function fakeDb(seed: Record<string, Row[]>, fail: { upload?: boolean } = {}) {
  const tables: Record<string, Row[]> = Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, v.map((r) => ({ ...r }))]))
  const uploads: Array<{ bucket: string; path: string; bytes: Uint8Array; options: Row }> = []
  const writes: Array<{ table: string; op: string; payload: Row; options?: Row }> = []
  const reads: Array<{ table: string; filters: Row }> = []
  let made = 0
  const rowsOf = (table: string): Row[] => (tables[table] ??= [])
  const builder = (table: string, op: 'select' | 'insert' | 'update' | 'upsert', payload?: Row, options?: Row) => {
    const filters: Row = {}
    const run = (): { rows: Row[]; error: unknown } => {
      const match = (r: Row) => Object.entries(filters).every(([k, v]) => (r[k] ?? null) === v)
      if (op === 'select') {
        reads.push({ table, filters: { ...filters } })
        return { rows: rowsOf(table).filter(match), error: null }
      }
      writes.push({ table, op, payload: payload!, ...(options ? { options } : {}) })
      if (op === 'update') {
        const hit = rowsOf(table).filter(match)
        for (const r of hit) Object.assign(r, payload)
        return { rows: hit, error: null }
      }
      const id = (payload!.id as string | undefined) ?? `00000000-0000-4000-8000-${String(++made).padStart(12, '0')}`
      const there = rowsOf(table).find((r) => r.id === id)
      if (there) return op === 'upsert' && options?.ignoreDuplicates ? { rows: [], error: null } : { rows: [], error: { code: '23505' } }
      const row = { ...payload!, id }
      rowsOf(table).push(row)
      return { rows: [row], error: null }
    }
    const one = async (): Promise<Reply> => {
      const { rows, error } = run()
      return { data: error ? null : (rows[0] ?? null), error }
    }
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq(column: string, value: unknown) {
        filters[column] = value
        return chain
      },
      is(column: string, value: unknown) {
        filters[column] = value
        return chain
      },
      limit: () => chain,
      order: () => chain,
      maybeSingle: one,
      single: one,
      then(ok: (v: Reply) => unknown, bad: (e: unknown) => unknown) {
        const { rows, error } = run()
        return Promise.resolve({ data: error ? null : rows, error }).then(ok, bad)
      },
    }
    return chain
  }
  return {
    tables,
    uploads,
    writes,
    reads,
    from(table: string) {
      return {
        select: () => builder(table, 'select'),
        insert: (payload: Row) => builder(table, 'insert', payload),
        update: (payload: Row) => builder(table, 'update', payload),
        upsert: (payload: Row, options: Row) => builder(table, 'upsert', payload, options),
      }
    },
    rpc: (_fn: string, _args: Row) => Promise.resolve({ data: 3, error: null }),
    storage: {
      from(bucket: string) {
        return {
          upload(path: string, bytes: Uint8Array, options: Row) {
            uploads.push({ bucket, path, bytes, options })
            return Promise.resolve({ data: fail.upload ? null : { path }, error: fail.upload ? { message: 'bucket refused' } : null })
          },
        }
      },
    },
  }
}

const deps = (): SigningCodeDeps => ({ nowMs: () => NOW, randomToken: randomUrlToken, codeToken: () => '0123456789abcde', sha256Hex, uuid: () => crypto.randomUUID(), company: 'Sample Plumbing' })

/** A database with one live code, whoever showed it and its library paper. */
const world = async (book: Row = {}, fail: Parameters<typeof fakeDb>[1] = {}) =>
  fakeDb(
    {
      signing_codes: [{ id: CODE_ID, token_hash: await sha256Hex(TOKEN), shown_by: LEADER, kind: 'window', book_document_id: BOOK_ID, ends_at: '2026-12-02T21:00:00.000Z', ended_at: null, paper_cap: 25, papers_made: 2, site_development_id: null, site_address_key: null, site_address: null }],
      users: [{ id: LEADER, name: 'Morgan Hale', role: 'master_technician', read_only: false, is_digital_twin: false, archived_at: null }],
      contract_template_documents: [{ id: BOOK_ID, document_name: 'Site secrecy agreement', book_body_html: '<p>The words.</p>', book_body_format: 'html', form_template_id: null, canonical_document_url: null, settings_def: null, name_es: null, ...book }],
    },
    fail,
  )

/**
 * The same database, with its look for a sent copy held until `presses` of them have looked: each sees what was
 * there when it asked, and none writes before the last has asked. That is the order two presses at once take when
 * neither is ahead, held still so a test of it does not turn on which hash comes back first.
 */
function bothLookFirst<T extends { from(table: string): { select(columns?: string): Record<string, unknown> } }>(db: T, presses = 2): T {
  let looked = 0
  let open!: () => void
  const all = new Promise<void>((resolve) => {
    open = resolve
  })
  return {
    ...db,
    from(table: string) {
      const real = db.from(table)
      if (table !== 'sent_documents') return real
      return {
        ...real,
        select(columns?: string) {
          const chain = real.select(columns)
          const look = chain.maybeSingle as () => Promise<Reply>
          chain.maybeSingle = async () => {
            const reply = await look()
            if (++looked >= presses) open()
            await all
            return reply
          }
          return chain
        },
      }
    },
  } as T
}

const DANA = { name: 'Dana Ruiz', device: 'device-0000-0000-0001' }
const open = (db: Awaited<ReturnType<typeof world>>, body: Row = DANA) => openSigningCode(db, deps(), { token: TOKEN, body, origin: 'https://app.example' })

describe('filing it, beside the open', () => {
  it('files one copy when a person starts a paper, in the name of whoever showed the code', async () => {
    const db = await world()
    const answer = await open(db)
    expect(answer.status).toBe(200)
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, answer)).toBe('filed')

    const started = db.tables.person_contract_documents![0]!
    expect(db.tables.sent_documents).toHaveLength(1)
    const copy = db.tables.sent_documents![0]!
    expect(copy).toMatchObject({ kind: 'person_contract', how: 'link', title: 'Site secrecy agreement', recipient_name: 'Dana Ruiz', recipient_emails: [], sent_by: LEADER, source_table: 'person_contract_documents', source_id: started.id, source_snapshot: { signing_code_id: CODE_ID }, sent_at: '2026-12-02T20:14:00.000Z', copy_type: 'text/html' })
    expect(copy.id).toMatch(UUID)

    // The page is kept once, in the sent copies' own bucket, at the row's own path, and the row carries its hash.
    expect(db.uploads).toHaveLength(1)
    const kept = db.uploads[0]!
    expect(kept).toMatchObject({ bucket: 'sent-documents', path: `${copy.id}/copy.html`, options: { contentType: 'text/html', upsert: true } })
    const page = new TextDecoder().decode(kept.bytes)
    expect(page).toContain('<p>The words.</p>')
    expect(page).toContain('<b>Started by</b> Dana Ruiz')
    expect(copy.copy_path).toBe(kept.path)
    expect(copy.copy_hash).toBe(await sha256Hex(page))
    expect(copy.copy_bytes).toBe(kept.bytes.length)
    // The one write is asked for so the table's own key keeps a second out.
    expect(db.writes.filter((w) => w.table === 'sent_documents')).toEqual([{ table: 'sent_documents', op: 'upsert', payload: expect.objectContaining({ id: copy.id }), options: { onConflict: 'id', ignoreDuplicates: true } }])
  })

  it('hands the same person their paper back with no second copy, and gives another person a copy of their own', async () => {
    const db = await world()
    await fileSigningCodeCopyBestEffort(db, { sha256Hex }, await open(db))
    const again = await open(db)
    expect(again.status).toBe(200)
    expect(db.tables.person_contract_documents).toHaveLength(1)
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, again)).toBe('there')
    expect(db.tables.sent_documents).toHaveLength(1)
    expect(db.uploads).toHaveLength(1)
    expect(db.writes.filter((w) => w.table === 'sent_documents')).toHaveLength(1)

    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, await open(db, { name: 'Lee Okafor', device: DANA.device }))).toBe('filed')
    expect(db.tables.person_contract_documents).toHaveLength(2)
    expect(db.tables.sent_documents!.map((r) => r.recipient_name)).toEqual(['Dana Ruiz', 'Lee Okafor'])
    expect(new Set(db.tables.sent_documents!.map((r) => r.id)).size).toBe(2)
  })

  it('keeps one row when two presses file the same paper at once: the table’s own key', async () => {
    const db = await world()
    const answer = await open(db)
    // Both presses look for the copy before either writes it. Left to the clock, a hash that came back late let one
    // press finish first, and the other then found the copy there (finding 881, a merge queue's build).
    const held = bothLookFirst(db)
    const both = await Promise.all([fileSigningCodeCopy(held, { sha256Hex }, answer.body.accept_url), fileSigningCodeCopy(held, { sha256Hex }, answer.body.accept_url)])
    expect(both).toEqual(['filed', 'filed'])
    // Both wrote the same page to the same path and both asked for the same row. The key kept one.
    expect(db.uploads).toHaveLength(2)
    expect(new Set(db.uploads.map((u) => u.path)).size).toBe(1)
    expect(db.writes.filter((w) => w.table === 'sent_documents')).toHaveLength(2)
    expect(db.tables.sent_documents).toHaveLength(1)
  })

  it('keeps one row when one of two presses gets ahead: the other finds the copy there', async () => {
    const db = await world()
    const answer = await open(db)
    // Both start at once. The second press's first hash comes back after the first press is done.
    const first = fileSigningCodeCopy(db, { sha256Hex }, answer.body.accept_url)
    const late = async (value: string) => {
      await first
      return sha256Hex(value)
    }
    const second = fileSigningCodeCopy(db, { sha256Hex: late }, answer.body.accept_url)
    expect(await Promise.all([first, second])).toEqual(['filed', 'there'])
    expect(db.uploads).toHaveLength(1)
    expect(db.writes.filter((w) => w.table === 'sent_documents')).toHaveLength(1)
    expect(db.tables.sent_documents).toHaveLength(1)
  })

  it('gives a paper started before this, or one whose copy was lost, its copy on the next open, dated the day it went out', async () => {
    const db = await world()
    const first = await open(db)
    expect(first.status).toBe(200)
    // Nothing filed the first time. The paper went out a day ago.
    db.tables.person_contract_documents![0]!.sent_at = '2026-12-01T15:00:00.000Z'
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, await open(db))).toBe('filed')
    expect(db.tables.sent_documents).toHaveLength(1)
    expect(db.tables.sent_documents![0]!.sent_at).toBe('2026-12-01T15:00:00.000Z')
  })

  it('keeps the words as the signer’s page shows them: the row’s own, with their blanks filled', async () => {
    const db = await world({ book_body_html: '<p>{signer_name} agrees, as {signer_title}.</p>' })
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, await open(db, { ...DANA, title: 'Site lead' }))).toBe('filed')
    // The paper's row keeps the library's words whole: a blank is filled when the paper is read, never onto the row.
    expect(db.tables.person_contract_documents![0]!.signing_body_html).toBe('<p>{signer_name} agrees, as {signer_title}.</p>')
    const page = new TextDecoder().decode(db.uploads[0]!.bytes)
    expect(page).toContain('<p>Dana Ruiz agrees, as Site lead.</p>')
    expect(page).toContain('<b>Started by</b> Dana Ruiz, Site lead')
  })

  it('still files the row when the page cannot be kept', async () => {
    const db = await world({}, { upload: true })
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, await open(db))).toBe('filed')
    expect(db.tables.sent_documents![0]).toMatchObject({ copy_path: null, copy_hash: '', copy_bytes: null, sent_by: LEADER })
    expect(sentCopyDoor(parseSentCopy(db.tables.sent_documents![0])!)).toBe('none')
  })

  it('never fails the open: a refused read or write is logged, and the link is answered', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      for (const fail of [{ write: 'sent_documents' }, { read: 'sent_documents' }, { read: 'signing_codes' }]) {
        const db = await world()
        const answer = await open(db)
        expect(answer.status).toBe(200)
        // Refused only from here on: the open has already answered its link.
        const broken = { ...db, from: refusing(db, fail) }
        expect(await fileSigningCodeCopyBestEffort(broken, { sha256Hex }, answer), JSON.stringify(fail)).toBe('failed')
        expect(db.tables.sent_documents ?? []).toHaveLength(0)
      }
      expect(logged).toHaveBeenCalledTimes(3)
      expect(logged.mock.calls.every((c) => c[0] === 'signing code sent copy')).toBe(true)
    } finally {
      logged.mockRestore()
    }
  })

  it('never holds the open long: past its wait the link is answered and the lateness is logged', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const db = await world()
      const answer = await open(db)
      const slow = { ...db, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => new Promise(() => undefined) }) }) }) }
      expect(await fileSigningCodeCopyBestEffort(slow, { sha256Hex }, answer, 5)).toBe('waiting')
      expect(logged).toHaveBeenCalledWith('signing code sent copy', 'not filed within the wait')
    } finally {
      logged.mockRestore()
    }
  })

  it('files nothing for an answer that handed out no link, and nothing for a link that opens no paper off a code', async () => {
    const db = await world()
    for (const answer of [
      { status: 410, body: { code: 'ended' } },
      { status: 409, body: { code: 'already_signed' } },
      { status: 400, body: { code: 'bad_entry', box: 'name' } },
      { status: 200, body: { company: 'Sample Plumbing' } },
    ])
      expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, answer)).toBe('none')
    expect(db.reads).toHaveLength(0)
    // A link nobody holds a paper for: the press that lost a race for the paper's link.
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, { status: 200, body: { ok: true, accept_url: acceptUrl('https://app.example', 'c'.repeat(64)) } })).toBe('none')
    // A paper that came by a link of its own is never filed here.
    db.tables.person_contract_documents = [{ id: PAPER_ID, public_token_hash: await sha256Hex('d'.repeat(64)), signing_code_id: null, document_name: 'Other paper' }]
    expect(await fileSigningCodeCopyBestEffort(db, { sha256Hex }, { status: 200, body: { ok: true, accept_url: acceptUrl('https://app.example', 'd'.repeat(64)) } })).toBe('none')
    expect(db.writes.filter((w) => w.table === 'sent_documents')).toHaveLength(0)
    expect(db.uploads).toHaveLength(0)
  })
})

/** `db.from` with one table's reads or writes refused. */
function refusing(db: ReturnType<typeof fakeDb>, fail: { read?: string; write?: string }) {
  const from = db.from.bind(db)
  const refused = (): Record<string, unknown> => {
    const chain: Record<string, unknown> = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: null, error: { message: 'refused' } }), then: (ok: (v: Reply) => unknown) => Promise.resolve({ data: null, error: { message: 'refused' } }).then(ok) }
    return chain
  }
  return (table: string) => {
    const real = from(table)
    return {
      ...real,
      select: () => (fail.read === table ? refused() : real.select()),
      upsert: (payload: Row, options: Row) => (fail.write === table ? refused() : real.upsert(payload, options)),
    }
  }
}

describe('what it leaves alone', () => {
  const source = (file: string): string => readFileSync(join(ROOT, 'supabase/functions', file), 'utf8')

  it('is filed by the open after it has answered, and before the reply', () => {
    const index = source('signing-code-open/index.ts')
    const opened = index.indexOf('const answer = await openSigningCode(')
    const filed = index.indexOf('await fileSigningCodeCopyBestEffort(admin, { sha256Hex }, answer)')
    const replied = index.indexOf('return json(await withOfficePhoneWhenEnded(admin, answer))')
    expect(opened).toBeGreaterThan(0)
    expect(filed).toBeGreaterThan(opened)
    expect(replied).toBeGreaterThan(filed)
    // The first page writes nothing: the GET answers before any of it.
    expect(index.indexOf("if (req.method === 'GET') return json(")).toBeLessThan(opened)
  })

  it('reaches one function’s bundle and no other, so it owes one deploy', () => {
    const disk = { readFile: (p: string) => readFileSync(p, 'utf8'), exists: existsSync }
    const walk = walkBundle as (root: string, entry: string, io: typeof disk) => { files: string[] }
    const slugs = readdirSync(join(ROOT, 'supabase/functions'), { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('_') && existsSync(join(ROOT, 'supabase/functions', e.name, 'index.ts')))
      .map((e) => e.name)
    const reaching = slugs.filter((slug) => walk(ROOT, `supabase/functions/${slug}/index.ts`, disk).files.some((f) => /_shared\/signingCodeSentCopy(File)?\.ts$/.test(f)))
    expect(reaching).toEqual(['signing-code-open'])
  })

  it('sends nothing: no email, no text and no push is in either file', () => {
    for (const file of ['_shared/signingCodeSentCopy.ts', '_shared/signingCodeSentCopyFile.ts']) expect(source(file), file).not.toMatch(/api\.resend\.com|sendEmailViaResend|sendEmail\(|webPush|sendPush|twilio|quo_send|fetch\(/i)
  })

  it('changes nothing of who is told when the paper is signed: the link’s maker on the paper’s own row is read first', () => {
    // A paper off a code keeps whoever showed it as its link's maker, and the notice tells that person by that road,
    // under their code's own pick. The new copy carries the same person, and is read only when the row keeps no maker.
    expect(paperSignedTeller({ linkMadeBy: LEADER, sentBy: LEADER })).toEqual({ userId: LEADER, by: 'link' })
    expect(source('_shared/signingCode.ts')).toContain('link_made_by: code.shown_by,')
    const notice = source('_shared/paperSignedNoticeSend.ts')
    expect(notice).toContain('const teller = paperSignedTeller({ linkMadeBy, sentBy })')
    expect(notice).toContain(".order('sent_at', { ascending: false })")
  })
})
