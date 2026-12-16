import { describe, expect, it } from 'vitest'
import { SITE_ASK_MAX_BODY, answerSiteAsk, siteAskBody, type SiteAskIo, type SiteAskLanding } from '../../supabase/functions/_shared/siteAskDoor'
import { SITE_ASK_DOOR_PER_DAY, SITE_ASK_PER_DAY, SITE_ASK_PER_HOUR, SITE_ASK_SOURCE, SITE_ASK_THANKS, SITE_ASK_WORDS, type SiteAskCounts } from '../../supabase/functions/_shared/siteAskGuard'

/** Every name and number is made up. */
const form = { name: 'ZZ Test Visitor', email: 'zz.test@example.com', phone: '(512) 555-0142', company: 'ZZ Test Owner LLC', role: 'Owner', city: 'Austin', project_type: 'Multifamily', stage: 'Stalled', message: 'Our plumber left.', website: '' }
const HASH = 'a'.repeat(64)

/** A made-up database that remembers what the door asked of it. */
function db(counts: SiteAskCounts | Error = { lastHour: 0, lastDay: 0, doorLastDay: 0 }, land: { limited: boolean } | Error = { limited: false }) {
  const calls = { counts: [] as string[], land: [] as SiteAskLanding[] }
  const io: SiteAskIo = {
    async counts(hash) {
      calls.counts.push(hash)
      if (counts instanceof Error) throw counts
      return counts
    },
    async land(l) {
      calls.land.push(l)
      if (land instanceof Error) throw land
      return land
    },
  }
  return { io, calls }
}

describe('the site’s public door: one post, in order (punch list #499)', () => {
  it('a whole ask is counted, then landed once, with the kernel’s limits and words', async () => {
    const { io, calls } = db()
    const answer = await answerSiteAsk(form, HASH, io)
    expect(answer).toEqual({ status: 200, body: { ok: true, thanks: SITE_ASK_THANKS }, outcome: 'landed' })
    expect(calls.counts).toEqual([HASH])
    expect(calls.land).toHaveLength(1)
    expect(calls.land[0]).toMatchObject({ addressHash: HASH, perHour: SITE_ASK_PER_HOUR, perDay: SITE_ASK_PER_DAY, doorPerDay: SITE_ASK_DOOR_PER_DAY, name: 'ZZ Test Visitor', email: 'zz.test@example.com', phone: '+15125550142', city: 'Austin', source: SITE_ASK_SOURCE })
    expect(calls.land[0]?.line.startsWith(`${SITE_ASK_SOURCE}.`)).toBe(true)
    expect(calls.land[0]?.notes).toContain('Company: ZZ Test Owner LLC')
  })

  it('the hidden box filled hears the same thanks, and nothing is read or written', async () => {
    const { io, calls } = db()
    const answer = await answerSiteAsk({ ...form, website: 'https://example.com' }, HASH, io)
    expect(answer.status).toBe(200)
    expect(answer.body).toEqual({ ok: true, thanks: SITE_ASK_THANKS })
    expect(answer.outcome).toBe('trap')
    expect(calls).toEqual({ counts: [], land: [] })
  })

  it('a person’s mistake is said back before anything is read or written', async () => {
    for (const [bad, code] of [
      [{ ...form, email: '', phone: '' }, 'noReach'],
      [{ ...form, name: '' }, 'noName'],
      [{ ...form, message: ' ' }, 'noWords'],
      [{ ...form, email: 'not an address' }, 'badEmail'],
      [{ ...form, phone: '555' }, 'badPhone'],
      [null, 'noName'],
    ] as const) {
      const { io, calls } = db()
      const answer = await answerSiteAsk(bad, HASH, io)
      expect(answer.status).toBe(422)
      expect(answer.body).toEqual({ ok: false, code, error: SITE_ASK_WORDS[code] })
      expect(calls).toEqual({ counts: [], land: [] })
    }
  })

  it('past the limit the count refuses, and nothing is written', async () => {
    for (const counts of [
      { lastHour: SITE_ASK_PER_HOUR, lastDay: SITE_ASK_PER_HOUR, doorLastDay: SITE_ASK_PER_HOUR },
      { lastHour: 0, lastDay: SITE_ASK_PER_DAY, doorLastDay: SITE_ASK_PER_DAY },
      { lastHour: 0, lastDay: 0, doorLastDay: SITE_ASK_DOOR_PER_DAY },
    ]) {
      const { io, calls } = db(counts)
      const answer = await answerSiteAsk(form, HASH, io)
      expect(answer).toEqual({ status: 429, body: { ok: false, code: 'limited', error: SITE_ASK_WORDS.limited }, outcome: 'limited' })
      expect(calls.land).toEqual([])
    }
  })

  it('two posts at once: the write’s own count under its lock refuses the one that slipped the first count', async () => {
    const { io } = db(undefined, { limited: true })
    expect(await answerSiteAsk(form, HASH, io)).toMatchObject({ status: 429, outcome: 'limited' })
  })

  it('a count that does not read lands nothing, and a write that fails says so', async () => {
    const noCount = db(new Error('count'))
    expect(await answerSiteAsk(form, HASH, noCount.io)).toMatchObject({ status: 500, body: { ok: false, code: 'failed' }, outcome: 'failed' })
    expect(noCount.calls.land).toEqual([])
    const noLand = db(undefined, new Error('land'))
    expect(await answerSiteAsk(form, HASH, noLand.io)).toMatchObject({ status: 500, outcome: 'failed' })
  })

  it('nothing in the post chooses an owner, a channel, a role or an id', async () => {
    const { io, calls } = db()
    await answerSiteAsk({ ...form, owner: 'someone', master_user_id: 'x', created_by: 'x', channel: 'text', role_id: 'dev', kind: 'sub', source: 'mine', prospect_id: 'x' }, HASH, io)
    expect(Object.keys(calls.land[0] ?? {}).sort()).toEqual(['addressHash', 'city', 'doorPerDay', 'email', 'line', 'name', 'notes', 'perDay', 'perHour', 'phone', 'source'])
    expect(calls.land[0]?.source).toBe(SITE_ASK_SOURCE)
  })

  it('reads a JSON body or a plain form post, and anything else as no boxes', () => {
    expect(siteAskBody('application/json', JSON.stringify(form))).toEqual(form)
    expect(siteAskBody('application/x-www-form-urlencoded; charset=UTF-8', 'name=ZZ+Test+Visitor&phone=5125550142&message=Hello&website=')).toEqual({ name: 'ZZ Test Visitor', phone: '5125550142', message: 'Hello', website: '' })
    expect(siteAskBody(null, 'not json')).toBeNull()
    expect(SITE_ASK_MAX_BODY).toBeGreaterThan(4000)
  })
})
