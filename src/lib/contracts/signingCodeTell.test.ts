/**
 * How whoever showed a signing code is told of a signature (punch list #458, step 7): the pick on the code's row,
 * what a signature sends for it, and the read that finds it. Every name here is made up.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CODE_TELL_KEYS,
  CODE_TELL_START,
  codeTell,
  codeTellKey,
  codeTellOfKey,
  codeTellPosted,
  noticeEmailGoes,
  noticePlan,
  readPaperCodeTell,
  tellForTeller,
} from '../../../supabase/functions/_shared/signingCodeTell'

const source = (file: string): string => readFileSync(resolve(__dirname, '../../../supabase/functions', file), 'utf8')
const LEADER = '11111111-2222-4333-8444-555555555555'

describe('a code’s pick', () => {
  it('starts on a push and no email', () => {
    expect(CODE_TELL_START).toEqual({ push: true, email: false })
    for (const none of [null, undefined, {}, 'push', [], { push: true }, { push: 'yes', email: false }]) expect(codeTell(none), JSON.stringify(none)).toEqual(CODE_TELL_START)
  })

  it('is read as it was kept, each way yes or no', () => {
    for (const push of [true, false]) for (const email of [true, false]) expect(codeTell({ push, email, more: 1 })).toEqual({ push, email })
    expect(codeTellPosted({ push: false, email: false })).toEqual({ push: false, email: false })
    expect(codeTellPosted({ push: 1, email: 0 })).toBeNull()
  })

  it('has four picks, and each key stands for one', () => {
    expect(CODE_TELL_KEYS).toEqual(['push', 'push_email', 'email', 'here'])
    for (const key of CODE_TELL_KEYS) expect(codeTellKey(codeTellOfKey(key)!)).toBe(key)
    expect(codeTellOfKey('text')).toBeNull()
    expect(codeTellOfKey(undefined)).toBeNull()
  })
})

describe('what a signature sends', () => {
  it('a paper off no code is told both ways, as before the picks', () => {
    expect(noticePlan(null)).toEqual({ push: true, email: true, emailIfNoDevice: false })
    expect(noticeEmailGoes(noticePlan(null), 'no_device')).toBe(true)
    expect(noticeEmailGoes(noticePlan(null), undefined)).toBe(true)
  })

  it('the starting pick sends a push, and the email only when the push finds no device', () => {
    const plan = noticePlan(CODE_TELL_START)
    expect(plan).toEqual({ push: true, email: false, emailIfNoDevice: true })
    expect(noticeEmailGoes(plan, 'sent')).toBe(false)
    expect(noticeEmailGoes(plan, 'held')).toBe(false)
    expect(noticeEmailGoes(plan, 'failed')).toBe(false)
    expect(noticeEmailGoes(plan, 'no_device')).toBe(true)
  })

  it('both picked sends both, email alone sends no push, and neither sends nothing', () => {
    expect(noticePlan({ push: true, email: true })).toEqual({ push: true, email: true, emailIfNoDevice: false })
    const emailOnly = noticePlan({ push: false, email: true })
    expect(emailOnly).toEqual({ push: false, email: true, emailIfNoDevice: false })
    expect(noticeEmailGoes(emailOnly, undefined)).toBe(true)
    const here = noticePlan({ push: false, email: false })
    expect(here).toEqual({ push: false, email: false, emailIfNoDevice: false })
    // No push was tried, so nothing says there is no device: no email goes in its place.
    expect(noticeEmailGoes(here, undefined)).toBe(false)
    expect(noticeEmailGoes(here, 'no_device')).toBe(false)
  })
})

describe('whose pick it is', () => {
  it('is the pick of whoever showed the code, and only when they are the one told', () => {
    expect(tellForTeller({ shown_by: LEADER, tell: { push: false, email: true } }, LEADER)).toEqual({ push: false, email: true })
    expect(tellForTeller({ shown_by: LEADER, tell: null }, LEADER)).toEqual(CODE_TELL_START)
    // Someone else made the paper's link since: they never picked, so they are told both ways.
    expect(tellForTeller({ shown_by: 'someone-else', tell: { push: false, email: false } }, LEADER)).toBeNull()
    expect(tellForTeller(null, LEADER)).toBeNull()
    expect(tellForTeller({ shown_by: null, tell: { push: true, email: true } }, LEADER)).toBeNull()
  })

  const admin = (paper: unknown, code: unknown) => {
    const read: Array<{ table: string; columns: string; id: unknown }> = []
    return {
      read,
      from(table: string) {
        const q = { table, columns: '', id: null as unknown }
        const chain = {
          select(columns: string) {
            q.columns = columns
            return chain
          },
          eq(_column: string, value: unknown) {
            q.id = value
            return chain
          },
          maybeSingle: async () => {
            read.push(q)
            const answer = table === 'person_contract_documents' ? paper : code
            if (answer instanceof Error) return { data: null, error: { message: answer.message } }
            return { data: answer, error: null }
          },
        }
        return chain
      },
    }
  }

  it('is read from the paper’s code, with two small reads', async () => {
    const db = admin({ signing_code_id: 'code-1' }, { shown_by: LEADER, tell: { push: true, email: true } })
    expect(await readPaperCodeTell(db, 'doc-1', LEADER)).toEqual({ push: true, email: true })
    expect(db.read).toEqual([
      { table: 'person_contract_documents', columns: 'signing_code_id', id: 'doc-1' },
      { table: 'signing_codes', columns: 'shown_by, tell', id: 'code-1' },
    ])
  })

  it('a paper off no code, and a read that is refused, answer none: the notice goes both ways', async () => {
    const offNoCode = admin({ signing_code_id: null }, null)
    expect(await readPaperCodeTell(offNoCode, 'doc-1', LEADER)).toBeNull()
    expect(offNoCode.read).toHaveLength(1)
    expect(await readPaperCodeTell(admin(new Error('down'), null), 'doc-1', LEADER)).toBeNull()
    expect(await readPaperCodeTell(admin({ signing_code_id: 'code-1' }, new Error('down')), 'doc-1', LEADER)).toBeNull()
    expect(await readPaperCodeTell(admin({ signing_code_id: 'code-1' }, null), 'doc-1', LEADER)).toBeNull()
  })
})

describe('the signed notice follows the pick', () => {
  const io = source('_shared/paperSignedNoticeSend.ts')

  it('reads the pick only for a link made by hand, before the push', () => {
    const plan = io.indexOf("const plan = noticePlan(teller.by === 'link' ? await readPaperCodeTell(admin, row.id, teller.userId) : null)")
    expect(plan).toBeGreaterThan(-1)
    expect(plan).toBeLessThan(io.indexOf('const push = here && plan.push ? await pushPaperSigned('))
  })

  it('sends no email that was not picked, and says so before it looks for an address', () => {
    const notPicked = io.indexOf("if (!noticeEmailGoes(plan, push)) return { told: false, reason: 'not_picked', ...(push ? { push } : {}) }")
    expect(notPicked).toBeGreaterThan(io.indexOf('const push = here && plan.push'))
    expect(notPicked).toBeLessThan(io.indexOf("if (!('to' in who))"))
    expect(notPicked).toBeLessThan(io.indexOf('sendEmailViaResend('))
  })

  it('the function takes the pick with a code and by itself', () => {
    const fn = source('signing-code/index.ts')
    expect(fn).toContain("if (body.action === 'tell') return json(await tellSigningCode(admin, deps, { userId: user.id, codeId: body.code_id, tell: body.tell }))")
    expect(fn).toContain("'action must be make, end, witness or tell'")
  })
})
