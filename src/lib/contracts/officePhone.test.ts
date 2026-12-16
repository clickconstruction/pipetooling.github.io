/**
 * The office's number on a dead link's page (punch list #471, step 4, finding 684): where the number comes from, and
 * which answers carry it. Every number here is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { BOX_PAGE_COMPANY_KEY } from '../../../supabase/functions/_shared/boxPage'
import { isEndedCodeAnswer, officeMainLine, officeMainLineOf, withOfficePhoneWhenEnded } from '../../../supabase/functions/_shared/officePhone'
import { PORTAL_COMPANY } from '../../../supabase/functions/_shared/portalCompany'

const SETTINGS_PHONE = '(555) 010-0199'
const block = (phone: unknown) => JSON.stringify({ name: 'Sample Plumbing', phone, email: 'office@example.com' })

/** An admin client that answers the one settings read, and keeps what was asked of it. */
function fakeAdmin(row: { value_text: string | null } | null | 'throws') {
  const asked: Array<{ table: string; columns: string; key: string; value: string }> = []
  const admin = {
    from(table: string) {
      return {
        select(columns: string) {
          return {
            eq(key: string, value: string) {
              return {
                maybeSingle: async () => {
                  asked.push({ table, columns, key, value })
                  if (row === 'throws') throw new Error('no signal')
                  return { data: row, error: null }
                },
              }
            },
          }
        },
      }
    },
  }
  return { admin, asked }
}

describe('the number a dead link offers', () => {
  it('is the Phone of Settings\u2019 company block', () => {
    expect(officeMainLineOf(block(SETTINGS_PHONE))).toBe(SETTINGS_PHONE)
    expect(officeMainLineOf(block(`  ${SETTINGS_PHONE} `))).toBe(SETTINGS_PHONE)
  })

  it('falls back to the public pages\u2019 own number when Settings has none or cannot be read', () => {
    for (const text of [null, undefined, '', 'not json', block(''), block('   '), block(5125550100), JSON.stringify(['x'])]) {
      expect(officeMainLineOf(text), String(text)).toBe(PORTAL_COMPANY.phone)
    }
    expect(PORTAL_COMPANY.phone.trim()).not.toBe('')
  })

  it('reads the one settings row, by its key', async () => {
    const { admin, asked } = fakeAdmin({ value_text: block(SETTINGS_PHONE) })
    expect(await officeMainLine(admin)).toBe(SETTINGS_PHONE)
    expect(asked).toEqual([{ table: 'app_settings', columns: 'value_text', key: 'key', value: BOX_PAGE_COMPANY_KEY }])
  })

  it('never throws: a read that fails, or a row that is missing, gives the fallback', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await officeMainLine(fakeAdmin('throws').admin)).toBe(PORTAL_COMPANY.phone)
    expect(await officeMainLine(fakeAdmin(null).admin)).toBe(PORTAL_COMPANY.phone)
    expect(await officeMainLine(fakeAdmin({ value_text: null }).admin)).toBe(PORTAL_COMPANY.phone)
    warn.mockRestore()
  })
})

describe('which of a signing code\u2019s answers carry it', () => {
  const ended = { status: 410, body: { code: 'ended', error: 'This code has ended.', hint: 'Ask the person who showed it for a new one.' } }

  it('an ended code\u2019s answer does, and gains nothing else', async () => {
    const { admin } = fakeAdmin({ value_text: block(SETTINGS_PHONE) })
    const out = await withOfficePhoneWhenEnded(admin, ended)
    expect(out).toEqual({ status: 410, body: { ...ended.body, phone: SETTINGS_PHONE } })
    expect(Object.keys(out.body).sort()).toEqual(['code', 'error', 'hint', 'phone'])
    // The answer it was handed is left as it was.
    expect(ended.body).not.toHaveProperty('phone')
  })

  it('no other answer does, and the settings are not read for it', async () => {
    const others = [
      { status: 200, body: { company: 'Sample Plumbing', document_name: 'Vendor NDA' } },
      { status: 200, body: { ok: true, accept_url: 'https://app.example.com/contract/accept?t=abc' } },
      { status: 400, body: { code: 'bad_entry', box: 'name' } },
      { status: 409, body: { code: 'full' } },
      { status: 409, body: { code: 'already_signed' } },
      { status: 409, body: { code: 'paper_not_ready' } },
      { status: 429, body: { code: 'slow_down' } },
      { status: 500, body: { code: 'failed' } },
      { status: 410, body: { code: 'expired' } },
      { status: 200, body: { code: 'ended' } },
    ]
    for (const answer of others) {
      const { admin, asked } = fakeAdmin({ value_text: block(SETTINGS_PHONE) })
      expect(isEndedCodeAnswer(answer), JSON.stringify(answer)).toBe(false)
      expect(await withOfficePhoneWhenEnded(admin, answer)).toBe(answer)
      expect(asked).toEqual([])
    }
  })

  it('an ended answer stays as it came when no number can be had', async () => {
    const { admin } = fakeAdmin(null)
    expect(await withOfficePhoneWhenEnded(admin, ended, async () => '   ')).toBe(ended)
  })
})
