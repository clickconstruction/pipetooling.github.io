import { describe, expect, it } from 'vitest'
import { SITE_ASK_CAPS, SITE_ASK_DOOR_PER_DAY, SITE_ASK_PER_DAY, SITE_ASK_PER_HOUR, SITE_ASK_SOURCE, SITE_ASK_WORDS, readSiteAsk, siteAskAllowed, siteAskLine, siteAskNotes, siteAskPhone } from '../../supabase/functions/_shared/siteAskGuard'

/** Every name and number is made up. */
const form = { name: ' ZZ Test Visitor ', email: 'ZZ.Test@Example.com', phone: '(512) 555-0142', company: 'ZZ Test Owner LLC', role: 'Owner', city: 'Austin', project_type: 'Multifamily', stage: 'Stalled', message: 'Our plumber left.\n\nCan you finish  it?', website: '' }

describe('the site’s public door: its guard (punch list #499)', () => {
  it('reads the form’s boxes as an ask, cleaned', () => {
    const read = readSiteAsk(form)
    expect(read).toEqual({
      ok: true,
      ask: { name: 'ZZ Test Visitor', email: 'zz.test@example.com', phone: '+15125550142', company: 'ZZ Test Owner LLC', role: 'Owner', city: 'Austin', projectType: 'Multifamily', stage: 'Stalled', message: 'Our plumber left.\n\nCan you finish it?' },
    })
  })

  it('takes a phone alone or an email alone, and refuses neither', () => {
    expect(readSiteAsk({ ...form, email: '' })).toMatchObject({ ok: true, ask: { email: null, phone: '+15125550142' } })
    expect(readSiteAsk({ ...form, phone: undefined })).toMatchObject({ ok: true, ask: { email: 'zz.test@example.com', phone: null } })
    expect(readSiteAsk({ ...form, email: '', phone: ' ' })).toEqual({ ok: false, why: 'noReach' })
  })

  it('says a person’s mistake back, each in its own words', () => {
    expect(readSiteAsk({ ...form, name: '  ' })).toEqual({ ok: false, why: 'noName' })
    expect(readSiteAsk({ ...form, email: 'zz test at example' })).toEqual({ ok: false, why: 'badEmail' })
    expect(readSiteAsk({ ...form, phone: '555-0142' })).toEqual({ ok: false, why: 'badPhone' })
    expect(readSiteAsk({ ...form, message: '' })).toEqual({ ok: false, why: 'noWords' })
    for (const words of Object.values(SITE_ASK_WORDS)) expect(words).not.toMatch(/website|hidden|trap|robot/i)
  })

  it('the hidden box filled is a trap, whatever else is right', () => {
    expect(readSiteAsk({ ...form, website: 'https://example.com' })).toEqual({ ok: false, why: 'trap' })
    expect(readSiteAsk({ website: 'x' })).toEqual({ ok: false, why: 'trap' })
  })

  it('cuts long words and never refuses them, and reads nothing it does not know', () => {
    const read = readSiteAsk({ ...form, message: 'x'.repeat(9000), name: 'n'.repeat(500), is_admin: true, created_by: 'someone' })
    expect(read.ok && read.ask.message.length).toBe(SITE_ASK_CAPS.message)
    expect(read.ok && read.ask.name.length).toBe(SITE_ASK_CAPS.name)
    expect(read.ok && Object.keys(read.ask).sort()).toEqual(['city', 'company', 'email', 'message', 'name', 'phone', 'projectType', 'role', 'stage'])
    for (const junk of [null, undefined, 'a string', 7, []]) expect(readSiteAsk(junk)).toEqual({ ok: false, why: 'noName' })
    expect(readSiteAsk({ ...form, name: { toString: () => 'x' } })).toEqual({ ok: false, why: 'noName' })
  })

  it('a phone is ten digits of a US number', () => {
    expect(siteAskPhone('512.555.0142')).toBe('+15125550142')
    expect(siteAskPhone('+1 512 555 0142')).toBe('+15125550142')
    expect(siteAskPhone('1-512-555-0142')).toBe('+15125550142')
    for (const bad of ['555-0142', '012 555 0142', '25125550142', '', 'call me']) expect(siteAskPhone(bad)).toBeNull()
  })

  it('the limit per address: the twentieth of a day never lands, nor the sixth of an hour', () => {
    expect(siteAskAllowed({ lastHour: 0, lastDay: 0 })).toBe(true)
    expect(siteAskAllowed({ lastHour: SITE_ASK_PER_HOUR - 1, lastDay: SITE_ASK_PER_HOUR - 1 })).toBe(true)
    expect(siteAskAllowed({ lastHour: SITE_ASK_PER_HOUR, lastDay: SITE_ASK_PER_HOUR })).toBe(false)
    expect(siteAskAllowed({ lastHour: 0, lastDay: SITE_ASK_PER_DAY })).toBe(false)
    expect(SITE_ASK_PER_DAY).toBeLessThanOrEqual(20)
  })
  it('the whole door has a ceiling of its own, whatever the address', () => {
    expect(siteAskAllowed({ lastHour: 0, lastDay: 0, doorLastDay: SITE_ASK_DOOR_PER_DAY - 1 })).toBe(true)
    expect(siteAskAllowed({ lastHour: 0, lastDay: 0, doorLastDay: SITE_ASK_DOOR_PER_DAY })).toBe(false)
  })

  it('the line on Messages opens with the mark, then the job, then their words', () => {
    const read = readSiteAsk(form)
    if (!read.ok) throw new Error('the form reads')
    expect(siteAskLine(read.ask)).toBe(`${SITE_ASK_SOURCE}. Project type: Multifamily. City: Austin. Stage: Stalled.\n\nOur plumber left.\n\nCan you finish it?`)
    expect(siteAskLine({ ...read.ask, projectType: '', city: '', stage: '' })).toBe(`${SITE_ASK_SOURCE}.\n\nOur plumber left.\n\nCan you finish it?`)
  })

  it('the prospect’s notes keep the company and the role, and leave out a box left empty', () => {
    const read = readSiteAsk(form)
    if (!read.ok) throw new Error('the form reads')
    expect(siteAskNotes(read.ask).split('\n')).toEqual([`${SITE_ASK_SOURCE}.`, 'Project type: Multifamily', 'Stage: Stalled', 'City: Austin', 'Company: ZZ Test Owner LLC', 'Role: Owner', '', 'Their words:', 'Our plumber left.', '', 'Can you finish it?'])
    expect(siteAskNotes({ ...read.ask, company: '', role: '', city: '' })).not.toMatch(/Company|Role|City/)
  })
})
