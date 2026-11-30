/**
 * Who made a paper's signing link by hand, kept on the paper's own row, and who is told when it is signed (punch list
 * #458, step 2). Every id here is made up.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { markPaperLinkMaker, paperLinkMakerPatch, paperSignedTeller, readPaperLinkMaker } from '../../../supabase/functions/_shared/paperLinkMaker'

const source = (file: string): string => readFileSync(resolve(__dirname, '../../../supabase', file), 'utf8')
const NOW = '2026-11-30T20:14:00.000Z'

/** An admin client that records what it was asked, and answers what the test hands it. */
function admin(answer: { error?: unknown; data?: unknown } | Error = {}) {
  const calls: Array<{ table: string; patch?: unknown; select?: string; id?: string }> = []
  return {
    calls,
    from(table: string) {
      const call: { table: string; patch?: unknown; select?: string; id?: string } = { table }
      calls.push(call)
      const done = async () => {
        if (answer instanceof Error) throw answer
        return { error: answer.error ?? null, data: answer.data ?? null }
      }
      return {
        update(patch: unknown) {
          call.patch = patch
          return { eq: (_c: string, id: string) => ((call.id = id), done()) }
        },
        select(cols: string) {
          call.select = cols
          return { eq: (_c: string, id: string) => ((call.id = id), { maybeSingle: done }) }
        },
      }
    },
  }
}

describe('what the row keeps', () => {
  it('a link handed over keeps who made it and when', () => {
    expect(paperLinkMakerPatch('link', ' u1 ', NOW)).toEqual({ link_made_by: 'u1', link_made_at: NOW })
  })

  it('an email that went takes the maker off: the email is then the newest send', () => {
    expect(paperLinkMakerPatch('emailed', 'u1', NOW)).toEqual({ link_made_by: null, link_made_at: null })
  })

  it('a link with nobody to name keeps nothing', () => {
    expect(paperLinkMakerPatch('link', '  ', NOW)).toEqual({ link_made_by: null, link_made_at: null })
    expect(paperLinkMakerPatch('link', null, NOW)).toEqual({ link_made_by: null, link_made_at: null })
  })
})

describe('who is told', () => {
  it('is whoever made the link by hand, before whoever emailed it', () => {
    expect(paperSignedTeller({ linkMadeBy: 'maker', sentBy: 'sender' })).toEqual({ userId: 'maker', by: 'link' })
  })

  it('is the email’s sender when no link was made by hand', () => {
    expect(paperSignedTeller({ linkMadeBy: null, sentBy: ' sender ' })).toEqual({ userId: 'sender', by: 'email' })
  })

  it('is nobody when the paper keeps neither', () => {
    expect(paperSignedTeller({ linkMadeBy: ' ', sentBy: undefined })).toBeNull()
  })
})

describe('the mark and its read are best effort', () => {
  it('the mark writes the two columns on the one paper', async () => {
    const a = admin()
    expect(await markPaperLinkMaker(a, 'd2', 'link', 'u1', NOW)).toBe(true)
    expect(a.calls).toEqual([{ table: 'person_contract_documents', patch: { link_made_by: 'u1', link_made_at: NOW }, id: 'd2' }])
  })

  it('a refusal, as on a database behind the migration, is answered false and never thrown', async () => {
    expect(await markPaperLinkMaker(admin({ error: { code: '42703', message: 'column does not exist' } }), 'd2', 'link', 'u1', NOW)).toBe(false)
    expect(await markPaperLinkMaker(admin(new Error('offline')), 'd2', 'link', 'u1', NOW)).toBe(false)
  })

  it('the read answers the maker, and nobody when none is kept or the read is refused', async () => {
    expect(await readPaperLinkMaker(admin({ data: { link_made_by: ' u1 ' } }), 'd2')).toBe('u1')
    expect(await readPaperLinkMaker(admin({ data: { link_made_by: null } }), 'd2')).toBeNull()
    expect(await readPaperLinkMaker(admin({ data: null }), 'd2')).toBeNull()
    expect(await readPaperLinkMaker(admin({ error: { code: '42703' } }), 'd2')).toBeNull()
    expect(await readPaperLinkMaker(admin(new Error('offline')), 'd2')).toBeNull()
  })
})

describe('the send function and the migration', () => {
  const fn = source('functions/send-contract-for-signature/index.ts')

  it('a link made with nothing emailed keeps its maker, after the link is made', () => {
    const made = fn.indexOf("await markPaperEmail(admin, doc.id, 'link')")
    const kept = fn.indexOf("await markPaperLinkMaker(admin, doc.id, 'link', user.id)")
    expect(made).toBeGreaterThan(-1)
    expect(kept).toBeGreaterThan(made)
    // It rides no write the link depends on: the link is live before the mark is tried.
    expect(kept).toBeGreaterThan(fn.indexOf("public_token_hash: tokenHash,"))
  })

  it('an email that goes takes the maker off, and one that does not go keeps the office as the maker', () => {
    expect(fn).toContain("await markPaperLinkMaker(admin, doc.id, sent.success ? 'emailed' : 'link', user.id)")
    // No mail key: no email went, and the office holds the link.
    expect(fn.match(/await markPaperLinkMaker\(admin, doc\.id, 'link', user\.id\)/g)).toHaveLength(2)
  })

  it('the migration adds the two columns, with a lock timeout and no reference to users', () => {
    const sql = source('migrations/20261130081355_paper_link_made_by.sql')
    expect(sql.startsWith("SET lock_timeout = '3s';")).toBe(true)
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS link_made_by uuid,')
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS link_made_at timestamptz;')
    expect(sql).not.toMatch(/REFERENCES\s+public\.users/i)
  })
})
