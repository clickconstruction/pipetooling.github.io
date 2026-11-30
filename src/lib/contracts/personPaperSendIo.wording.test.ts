/**
 * A paper's own **Send again** on Documents → Agreements, which words go (the contract editor's change 3): the read
 * of one saved paper's send facts, run against a client that only records. It pins that the copy's own words are read
 * with it, that the library is asked for the papers of that copy's name alone, and that the facts carry the ask when
 * the words differ. A real database is not asked.
 *
 * Every name here is made up, and the words are placeholders.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Step = { method: string; args: unknown[] }
const db = vi.hoisted(() => ({
  queries: [] as Array<{ table: string; steps: Array<{ method: string; args: unknown[] }> }>,
  /** The saved copy as its row answers. */
  copy: {} as Record<string, unknown>,
  /** The library's papers of the copy's name. */
  book: [] as unknown[],
  bookError: null as { message: string } | null,
}))

vi.mock('../supabase', () => {
  const answer = (table: string): { data: unknown; error: { message: string } | null } => {
    if (table === 'person_contract_documents') return { data: db.copy, error: null }
    if (table === 'contract_template_documents') return db.bookError ? { data: null, error: db.bookError } : { data: db.book, error: null }
    if (table === 'people' || table === 'users') return { data: [], error: null }
    return { data: null, error: null }
  }
  return {
    supabase: {
      from: (table: string) => {
        const steps: Step[] = []
        db.queries.push({ table, steps })
        const p: unknown = new Proxy(
          {},
          {
            get(_t, prop) {
              if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(answer(table))
              return (...a: unknown[]) => {
                steps.push({ method: String(prop), args: a })
                return p
              }
            },
          },
        )
        return p
      },
    },
  }
})

import { partyPaperName } from './paperParty'
import { readKeptSigner, readPersonPaperSendFacts } from './personPaperSendIo'

const COPY = { person_name: 'Lee Tran', document_name: 'Vendor NDA', signer_name: 'Lee Tran', signer_title: null, signer_email: 'lee@example.com', party_name: null, status: 'sent', signing_body_html: '<p>Older placeholder words.</p>', signing_body_format: 'html' }
const BOOK = { id: 'book-1', document_name: 'Vendor NDA', book_body_html: '<p>Today’s placeholder words.</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: null, book_version_date: null, updated_at: '2026-11-29T20:00:00Z' }

const stepsOf = (table: string) => db.queries.filter((q) => q.table === table).map((q) => q.steps)
const arg = (steps: Step[], method: string) => steps.find((s) => s.method === method)?.args

beforeEach(() => {
  db.queries = []
  db.copy = { ...COPY }
  db.book = [{ ...BOOK }]
  db.bookError = null
})

describe('a saved paper’s send facts · which words go', () => {
  it('reads the copy’s own words with it, asks the library for that paper’s name alone, and carries the ask', async () => {
    const facts = await readPersonPaperSendFacts('copy-1', null)
    expect(facts.wordingAsk).toEqual({ docId: 'copy-1', source: { kind: 'book', appliedTemplateDocumentId: 'book-1', signingBodyHtml: '<p>Today’s placeholder words.</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } })
    expect(facts.target).toEqual({ personName: 'Lee Tran', documentName: 'Vendor NDA' })
    const [copyRead] = stepsOf('person_contract_documents')
    expect(String(arg(copyRead!, 'select')![0])).toContain('status, signing_body_html, signing_body_format')
    expect(arg(copyRead!, 'eq')).toEqual(['id', 'copy-1'])
    const [bookRead] = stepsOf('contract_template_documents')
    expect(arg(bookRead!, 'eq')).toEqual(['document_name', 'Vendor NDA'])
    // A read and nothing else: the words are written by the window's own press.
    expect(db.queries.flatMap((q) => q.steps.map((s) => s.method)).filter((m) => m === 'update' || m === 'insert' || m === 'delete')).toEqual([])
  })

  it('carries no ask when the copy holds the library’s words of today', async () => {
    db.copy = { ...COPY, signing_body_html: '<p>Today’s   placeholder words.</p>\n' }
    expect((await readPersonPaperSendFacts('copy-1', null)).wordingAsk).toBeNull()
  })

  it('a copy with no words of its own, or a signed one, asks nothing and the library is not read', async () => {
    db.copy = { ...COPY, signing_body_html: null }
    expect((await readPersonPaperSendFacts('copy-1', null)).wordingAsk).toBeNull()
    db.copy = { ...COPY, status: 'signed' }
    expect((await readPersonPaperSendFacts('copy-1', null)).wordingAsk).toBeNull()
    expect(stepsOf('contract_template_documents')).toEqual([])
  })

  it('a company’s paper carries the ask too, under the signer it kept', async () => {
    db.copy = { ...COPY, person_name: partyPaperName('11111111-1111-4111-8111-111111111111'), party_name: 'Tallgrass Supply Co.', signer_name: 'Lena Park', signer_email: 'lena@example.com' }
    const facts = await readPersonPaperSendFacts('copy-1', null)
    expect(facts.party?.name).toBe('Tallgrass Supply Co.')
    expect(facts.wordingAsk?.docId).toBe('copy-1')
  })

  it('a library read that fails stops the window from opening, with the reason', async () => {
    db.bookError = { message: 'permission denied for table contract_template_documents' }
    await expect(readPersonPaperSendFacts('copy-1', null)).rejects.toMatchObject({ message: expect.stringContaining('permission denied') })
  })

  it('the kept signer’s read leaves the copy’s words where they are', async () => {
    await readKeptSigner('copy-1')
    const [copyRead] = stepsOf('person_contract_documents')
    expect(String(arg(copyRead!, 'select')![0])).not.toContain('signing_body_html')
  })
})
