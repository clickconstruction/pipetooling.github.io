/**
 * Whether a paper's Please sign email went, kept on its row (punch list #439, finding 513's row half): the patch, the
 * best-effort write, and where send-contract-for-signature writes it. No email is sent by any of this.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PAPER_EMAIL_FAILED_COLUMN, markPaperEmail, paperEmailFailedPatch } from '../../../supabase/functions/_shared/paperEmailFailed'

const NOW = '2026-11-29T18:15:00.000Z'

describe('what the row keeps after a send', () => {
  it('the moment the email did not go, and nothing once one went or a link was handed over', () => {
    expect(paperEmailFailedPatch('not-emailed', NOW)).toEqual({ email_failed_at: NOW, next_reminder_at: null })
    expect(paperEmailFailedPatch('emailed', NOW)).toEqual({ email_failed_at: null })
    expect(paperEmailFailedPatch('link', NOW)).toEqual({ email_failed_at: null })
    expect(Object.keys(paperEmailFailedPatch('emailed', NOW))).toEqual([PAPER_EMAIL_FAILED_COLUMN])
  })

  it('a paper whose email did not go is not reminded: each reminder would end the link the office handed over by hand', () => {
    expect(paperEmailFailedPatch('not-emailed', NOW).next_reminder_at).toBeNull()
    // An email that went leaves the reminder the send's own write set, and so does a link.
    expect(paperEmailFailedPatch('emailed', NOW)).not.toHaveProperty('next_reminder_at')
    expect(paperEmailFailedPatch('link', NOW)).not.toHaveProperty('next_reminder_at')
  })
})

describe('the write', () => {
  const admin = (answer: { error: unknown } | Error) => {
    const calls: unknown[] = []
    return {
      calls,
      from: (table: string) => ({
        update: (patch: unknown) => ({
          eq: async (column: string, value: string) => {
            calls.push([table, patch, column, value])
            if (answer instanceof Error) throw answer
            return answer
          },
        }),
      }),
    }
  }

  it('writes the one column on the one paper', async () => {
    const a = admin({ error: null })
    expect(await markPaperEmail(a, 'p1', 'not-emailed', NOW)).toBe(true)
    expect(a.calls).toEqual([['person_contract_documents', { email_failed_at: NOW, next_reminder_at: null }, 'id', 'p1']])
  })

  it('a database with no such column, and a lost signal, are logged and never thrown: the send’s own answer stands', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await markPaperEmail(admin({ error: { code: '42703', message: 'column does not exist' } }), 'p1', 'emailed', NOW)).toBe(false)
    expect(await markPaperEmail(admin(new Error('network down')), 'p1', 'link', NOW)).toBe(false)
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })
})

describe('send-contract-for-signature, the function’s own source', () => {
  const source = readFileSync(join(process.cwd(), 'supabase/functions/send-contract-for-signature/index.ts'), 'utf8')
  const count = (needle: string) => source.split(needle).length - 1

  it('marks the row after each way a send ends, and never inside the write that makes the link', () => {
    // A person's or a party's paper: the email's own answer, no mail key, and a link handed over.
    expect(count("await markPaperEmail(admin, doc.id, sent.success ? 'emailed' : 'not-emailed')")).toBe(2)
    expect(count("await markPaperEmail(admin, doc.id, 'not-emailed')")).toBe(1)
    expect(count("await markPaperEmail(admin, doc.id, 'link')")).toBe(1)
    // The link's own write names no such column: a database behind the migration still makes a link.
    expect(source).not.toContain('email_failed_at')
  })

  it('writes the mark before it answers that the email did not go', () => {
    const mark = source.lastIndexOf("await markPaperEmail(admin, doc.id, sent.success ? 'emailed' : 'not-emailed')")
    const answer = source.indexOf('email_error: sent.error,', mark)
    expect(mark).toBeGreaterThan(0)
    expect(answer).toBeGreaterThan(mark)
  })
})

describe('remind-person-papers, the function’s own source (punch list #439)', () => {
  const source = readFileSync(join(process.cwd(), 'supabase/functions/remind-person-papers/index.ts'), 'utf8')

  it('writes a reminder to whoever signs, never to a party’s stored name', () => {
    expect(source).toContain("'id, person_id, person_name, party_name, signer_name, document_name, doc_type,")
    expect(source).toContain('const forWords = paperForWords(c)')
    expect(source).toContain('personName: forWords,')
    expect(source).toContain("recipientName: forWords,")
    expect(source).not.toContain('personName: c.person_name')
    expect(source).not.toContain('recipientName: c.person_name')
  })

  it('still does nothing while the Settings switch is off', () => {
    expect(source).toContain("if (!switchOn && !dryRun) return json({ ok: true, skipped: 'off', sent: 0 })")
  })
})
