/**
 * Where a signed copy goes, asked at the signing (punch list #471, step 3): which paper asks, what reads right, where
 * the paper is filed once the answer is known, and the signing page's side of it. Every name and address is made up.
 */
import { describe, expect, it } from 'vitest'
import { SIGNING_CODE_WORDS, paperAsksReach, signerReach, signingDevice, walkUpEntry } from '../../../supabase/functions/_shared/signingCode'
import { placeSignerReach } from '../../../supabase/functions/_shared/signingCodeReach'
import { signReachBoxOf, signReachCheck, signReachPart } from './signingCodePage'

describe('which paper asks', () => {
  it('a paper off a code that holds no email and no mobile', () => {
    expect(paperAsksReach({ signing_code_id: 'code-1', signer_email: null, signer_phone: null })).toBe(true)
    expect(paperAsksReach({ signing_code_id: 'code-1', signer_email: '  ', signer_phone: '' })).toBe(true)
  })
  it('never a paper that holds one, a paper that came by a link of its own, or no paper', () => {
    expect(paperAsksReach({ signing_code_id: 'code-1', signer_email: 'lena@example.com', signer_phone: null })).toBe(false)
    expect(paperAsksReach({ signing_code_id: 'code-1', signer_email: null, signer_phone: '5125550142' })).toBe(false)
    expect(paperAsksReach({ signing_code_id: null, signer_email: null, signer_phone: null })).toBe(false)
    expect(paperAsksReach({})).toBe(false)
    expect(paperAsksReach(null)).toBe(false)
  })
})

describe('what reads right', () => {
  it('an email, or a mobile as ten digits', () => {
    expect(signerReach({ email: ' lena@example.com ' })).toEqual({ ok: true, reach: { email: 'lena@example.com', mobile: null, channel: { kind: 'email', value: 'lena@example.com' } } })
    expect(signerReach({ mobile: '1 (512) 555-0142' })).toEqual({ ok: true, reach: { email: null, mobile: '5125550142', channel: { kind: 'phone', value: '5125550142' } } })
  })
  it('one of the two is needed, and one that was typed must read right', () => {
    expect(signerReach({})).toEqual({ ok: false, box: 'reach', error: SIGNING_CODE_WORDS.reach })
    expect(signerReach(null)).toMatchObject({ ok: false, box: 'reach' })
    expect(signerReach({ email: 'lena@example' })).toEqual({ ok: false, box: 'email', error: SIGNING_CODE_WORDS.email })
    expect(signerReach({ mobile: '555-0142' })).toEqual({ ok: false, box: 'mobile', error: SIGNING_CODE_WORDS.mobile })
    expect(signerReach({ email: 'lena@example.com', mobile: '5' })).toMatchObject({ ok: false, box: 'mobile' })
  })
})

describe('one person on a code, before any contact is typed', () => {
  const device = 'A1b2-'.repeat(4)
  it('is their name with the device it was typed on', () => {
    expect(signingDevice(device)).toBe('a1b2-'.repeat(4))
    const read = walkUpEntry({ name: 'Lena  Park', device })
    expect(read).toMatchObject({ ok: true, entry: { name: 'Lena Park', email: null, mobile: null, channel: null, key: `device:${'a1b2-'.repeat(4)}|name:lena park` } })
  })
  it('two names on one phone are two people, and one name on two phones is two', () => {
    const key = (name: string, d: string) => {
      const read = walkUpEntry({ name, device: d })
      return read.ok ? read.entry.key : ''
    }
    expect(key('Lena Park', device)).not.toBe(key('Dana Ruiz', device))
    expect(key('Lena Park', device)).not.toBe(key('Lena Park', 'f'.repeat(32)))
    expect(key('Lena Park', device)).toBe(key('lena park', device.toUpperCase()))
  })
  it('a device that reads wrong is no device: the email or the mobile is asked, as before', () => {
    for (const bad of ['short', 'x'.repeat(65), 'has spaces in it!!', 42, null]) {
      expect(signingDevice(bad)).toBeNull()
      expect(walkUpEntry({ name: 'Lena Park', device: bad })).toMatchObject({ ok: false, box: 'reach' })
    }
  })
  it('an email or a mobile sent with the device is still read, and still must read right', () => {
    expect(walkUpEntry({ name: 'Lena Park', device, email: 'lena@example' })).toMatchObject({ ok: false, box: 'email' })
    expect(walkUpEntry({ name: 'Lena Park', device, mobile: '512 555 0142' })).toMatchObject({ ok: true, entry: { key: 'phone:5125550142|name:lena park', channel: { kind: 'phone', value: '5125550142' } } })
  })
})

type Row = Record<string, unknown>
/** A made-up admin: a contact, its channels and its papers, and the two database calls the placing makes. */
function fakeAdmin(world: { contact?: Row | null; channels?: Row[]; papers?: Row[]; placed?: string | null; fails?: string }) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = []
  const reads: string[] = []
  const rows = (table: string): unknown => (table === 'contacts' ? (world.contact ?? null) : table === 'contact_channels' ? (world.channels ?? []) : (world.papers ?? [{ id: 'doc-1' }]))
  return {
    calls,
    reads,
    from(table: string) {
      reads.push(table)
      const answer = async () => (world.fails === table ? { data: null, error: new Error(`no ${table}`) } : { data: rows(table), error: null })
      const chain: Record<string, unknown> = { select: () => chain, eq: () => chain, limit: () => chain, maybeSingle: answer, then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => answer().then(ok, bad) }
      return chain
    },
    rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args })
      if (world.fails === fn) return Promise.resolve({ data: null, error: new Error(`no ${fn}`) })
      return Promise.resolve({ data: fn === 'contacts_fold' ? null : [{ placed_contact: world.placed ?? null }], error: null })
    },
  }
}

const EMAIL = { email: 'lena@example.com', mobile: null, channel: { kind: 'email' as const, value: 'lena@example.com' } }
const MOBILE = { email: null, mobile: '5125550142', channel: { kind: 'phone' as const, value: '5125550142' } }
const byName = { contact: { id: 'own', kind: 'unknown' }, channels: [], papers: [{ id: 'doc-1' }] }

describe('where the paper is filed once the signer says where their copy goes', () => {
  it('under the contact that holds the address, or one started with it: the name-alone contact is folded in', async () => {
    const admin = fakeAdmin({ ...byName, placed: 'holder' })
    expect(await placeSignerReach(admin, { contactId: 'own', name: 'Lena Park', reach: EMAIL })).toBe('folded')
    expect(admin.calls).toEqual([
      { fn: 'email_place_address', args: { p_value: 'lena@example.com', p_name: 'Lena Park' } },
      { fn: 'contacts_fold', args: { p_from: 'own', p_into: 'holder' } },
    ])
  })
  it('by the number for a mobile, as texts place one', async () => {
    const admin = fakeAdmin({ ...byName, placed: 'holder' })
    expect(await placeSignerReach(admin, { contactId: 'own', name: 'Lena Park', reach: MOBILE })).toBe('folded')
    expect(admin.calls[0]).toEqual({ fn: 'quo_place_number', args: { p_value: '5125550142', p_name: 'Lena Park' } })
  })
  it('leaves a company’s own contact, a contact with a channel and a contact that holds another paper as they are', async () => {
    const cases = [
      { contact: { id: 'own', kind: 'supply_house' }, channels: [], papers: [{ id: 'doc-1' }] },
      { contact: { id: 'own', kind: 'unknown' }, channels: [{ id: 'ch-1' }], papers: [{ id: 'doc-1' }] },
      { contact: { id: 'own', kind: 'unknown' }, channels: [], papers: [{ id: 'doc-1' }, { id: 'doc-2' }] },
      { contact: null, channels: [], papers: [{ id: 'doc-1' }] },
    ]
    for (const world of cases) {
      const admin = fakeAdmin({ ...world, placed: 'holder' })
      expect(await placeSignerReach(admin, { contactId: 'own', name: 'Lena Park', reach: EMAIL })).toBe('kept')
      expect(admin.calls).toEqual([])
    }
  })
  it('does nothing for a paper with no contact, and reads nothing', async () => {
    const admin = fakeAdmin(byName)
    expect(await placeSignerReach(admin, { contactId: null, name: 'Lena Park', reach: EMAIL })).toBe('kept')
    expect(admin.reads).toEqual([])
  })
  it('folds nothing when the address lands on the paper’s own contact', async () => {
    const admin = fakeAdmin({ ...byName, placed: 'own' })
    expect(await placeSignerReach(admin, { contactId: 'own', name: 'Lena Park', reach: EMAIL })).toBe('kept')
    expect(admin.calls.map((c) => c.fn)).toEqual(['email_place_address'])
  })
  it('throws when a read, the placing or the fold fails, so the signing can log it and go on', async () => {
    for (const fails of ['contacts', 'contact_channels', 'person_contract_documents', 'email_place_address', 'contacts_fold']) {
      await expect(placeSignerReach(fakeAdmin({ ...byName, placed: 'holder', fails }), { contactId: 'own', name: 'Lena Park', reach: EMAIL })).rejects.toThrow()
    }
  })
})

describe('the signing page’s side', () => {
  it('reads the one box by the function’s own rule, before anything is sent', () => {
    expect(signReachCheck('email', 'lena@example.com')).toBeNull()
    expect(signReachCheck('mobile', '512-555-0142')).toBeNull()
    expect(signReachCheck('email', '')).toBe('reach')
    expect(signReachCheck('email', 'lena@')).toBe('email')
    expect(signReachCheck('mobile', '555')).toBe('mobile')
  })
  it('sends the email or the mobile with the signature, never both', () => {
    expect(signReachPart('email', ' lena@example.com ')).toEqual({ signerEmail: 'lena@example.com' })
    expect(signReachPart('mobile', '512-555-0142')).toEqual({ signerMobile: '512-555-0142' })
  })
  it('reads the box a refusal names, and none from any other answer', () => {
    expect(signReachBoxOf({ code: 'bad_reach', box: 'email' })).toBe('email')
    expect(signReachBoxOf({ code: 'bad_reach', box: 'mobile' })).toBe('mobile')
    expect(signReachBoxOf({ code: 'bad_reach', box: 'reach' })).toBe('reach')
    expect(signReachBoxOf({ code: 'bad_reach' })).toBe('reach')
    expect(signReachBoxOf({ code: 'paper_changed', box: 'email' })).toBeNull()
    expect(signReachBoxOf(null)).toBeNull()
  })
})
