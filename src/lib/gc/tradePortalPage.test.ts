/**
 * The trade portal page's reads (P1b-ii-b): the function's answer, the plans' links, the messages as they went and
 * the home's words, through the sample `gc-trade-portal` answers for the sample token.
 */
import { describe, expect, it } from 'vitest'
import { gcTradePortalSample, gcTradePortalSampleSchedules, gcTradePortalSampleScheduleWork, SAMPLE_TRADE_IDS as ID } from '../../../supabase/functions/_shared/gcTradePortalSample'
import { TRADE_SUBMIT_ERROR_KEYS } from '../../../supabase/functions/_shared/gcTradeSubmit'
import { portalAsks, portalTodos } from './portal'
import { PORTAL_SPANISH_ON, portalShownLang, portalString } from './portalI18n'
import { WAIVER_SIGN_LIVE } from './drawEmail'
import { gcTradePortalSampleThread } from '../../../supabase/functions/_shared/gcTradePortalSample'
import { askChips, askWhen, changedTodos, paperworkLineOf, pastWords, portalHomeGroups, portalHomeTodos, readTradePortalAnswer, sentMessages, setDriveUrl, todoWaitsOnWaivers, TRADE_ERROR_WORDS, tradeChangesByProject, tradeErrorWords, tradePortalPath, tradePortalUrl } from './tradePortalPage'
import { tradePortalState } from './tradePortalState'

const TODAY = '2026-10-08'
const slice = gcTradePortalSample(TODAY)
const { state, partnerId } = tradePortalState(slice, TODAY)

describe('the function’s answer', () => {
  it('reads a slice it can draw, and says whether it is the sample', () => {
    const a = readTradePortalAnswer(true, { today: TODAY, slice, sample: true })
    expect(a.kind === 'ready' && [a.today, a.sample, a.slice.company.name]).toEqual([TODAY, true, 'Sample Electric Co.'])
    const b = readTradePortalAnswer(true, { today: TODAY, slice })
    expect(b.kind === 'ready' && b.sample).toBe(false)
  })

  it('keeps the thread beside the slice, and reads none from a function deployed before it (punch list #205, PR 5)', () => {
    const thread = gcTradePortalSampleThread(TODAY)
    const a = readTradePortalAnswer(true, { today: TODAY, slice, thread })
    expect(a.kind === 'ready' && a.thread).toEqual(thread)
    const b = readTradePortalAnswer(true, { today: TODAY, slice })
    expect(b.kind === 'ready' && b.thread).toBeNull()
    expect(sentMessages(slice)[0]?.at).toBe(`${TODAY.slice(0, 8)}30T15:00:00Z`.replace('2026-10-30', '2026-09-30'))
  })

  it('turns every refusal into a key the page says in the company’s language', () => {
    expect(readTradePortalAnswer(false, { error: 'linkOff' })).toEqual({ kind: 'error', key: 'linkOff' })
    expect(readTradePortalAnswer(false, { error: 'badRequest' })).toEqual({ kind: 'error', key: 'linkBad' })
    expect(readTradePortalAnswer(false, { error: 'failed' })).toEqual({ kind: 'error', key: 'linkFailed' })
    expect(readTradePortalAnswer(false, null)).toEqual({ kind: 'error', key: 'linkFailed' })
  })

  it('refuses a shape it cannot draw rather than drawing half a page', () => {
    expect(readTradePortalAnswer(true, { today: TODAY })).toEqual({ kind: 'error', key: 'linkFailed' })
    expect(readTradePortalAnswer(true, { today: TODAY, slice: { ...slice, invites: null } })).toEqual({ kind: 'error', key: 'linkFailed' })
    expect(readTradePortalAnswer(true, { today: TODAY, slice: { ...slice, company: [] } })).toEqual({ kind: 'error', key: 'linkFailed' })
  })

  it('keeps the charts beside the slice, reads none from a function deployed before them, and drops one it cannot draw (the schedule’s PR 14b)', () => {
    const schedules = gcTradePortalSampleSchedules(TODAY)
    const a = readTradePortalAnswer(true, { today: TODAY, slice, schedules })
    expect(a.kind === 'ready' && a.schedules).toEqual(schedules)
    const b = readTradePortalAnswer(true, { today: TODAY, slice })
    expect(b.kind === 'ready' && b.schedules).toEqual({})
    const c = readTradePortalAnswer(true, { today: TODAY, slice, schedules: { ...schedules, broken: { mine: 'all of it' } } })
    expect(c.kind === 'ready' && Object.keys(c.schedules)).toEqual([ID.job])
  })

  it('keeps the schedule work and its to-dos, reads none from a function deployed before them, and drops what it cannot read (P5d-ii)', () => {
    const { scheduleWork, scheduleTodos } = gcTradePortalSampleScheduleWork(TODAY)
    const todo = { key: `dates:${ID.move1}`, projectId: ID.job, text: 'New dates on Sample Dental Office to answer.', tone: 'amber', by: null, anchor: 'dates' }
    const a = readTradePortalAnswer(true, { today: TODAY, slice, scheduleWork, scheduleTodos: [...scheduleTodos, todo] })
    expect(a.kind === 'ready' && a.scheduleWork).toEqual(scheduleWork)
    expect(a.kind === 'ready' && a.scheduleTodos).toEqual([todo])
    const b = readTradePortalAnswer(true, { today: TODAY, slice })
    expect(b.kind === 'ready' && [b.scheduleWork, b.scheduleTodos]).toEqual([{}, []])
    const c = readTradePortalAnswer(true, { today: TODAY, slice, scheduleWork: { ...scheduleWork, broken: { dates: 'all' } }, scheduleTodos: [todo, { key: 1 }] })
    expect(c.kind === 'ready' && [Object.keys(c.scheduleWork), c.scheduleTodos.length]).toEqual([[ID.job], 1])
  })

  it('opens a company’s link at /t/', () => {
    expect(tradePortalPath('abc 1')).toBe('/t/abc%201')
    expect(tradePortalUrl('https://clicktooling.com', 'abc')).toBe('https://clicktooling.com/t/abc')
  })
})

describe('the plans’ links and the messages we sent', () => {
  it('opens a set’s Drive link by its number, and nothing that is not an https link', () => {
    expect(setDriveUrl(slice, ID.project, 1)).toBe('https://drive.google.com/drive/folders/sample')
    expect(setDriveUrl(slice, ID.project, 7)).toBe('')
    expect(setDriveUrl({ ...slice, sets: [{ project_id: 'p', rev: 0, drive_url: 'javascript:alert(1)' }] }, 'p', 0)).toBe('')
  })

  it('lists the messages newest first, keeping a titled list and dropping empty lines', () => {
    const messages = sentMessages({
      ...slice,
      messages: [
        ...slice.messages,
        { id: 'm-new', subject: 'Plans changed', sent_on: '2026-10-07', lines: ['', 'A new set.', { title: 'It touches:', items: ['Lighting', ' '] }, { items: [] }], to_names: ['Dana Ortiz', ''] },
      ],
    })
    expect(messages.map((m) => m.id)).toEqual(['m-new', ID.message])
    expect(messages[0]).toEqual({ id: 'm-new', on: '2026-10-07', subject: 'Plans changed', lines: ['A new set.', { title: 'It touches:', items: ['Lighting'] }], to: ['Dana Ortiz'] })
    expect(messages[1]?.lines[2]).toEqual({ items: ['Service and gear', 'Panels and feeders'] })
  })
})

describe('the home’s words', () => {
  const { jobs, bidding, past } = portalHomeGroups(portalAsks(state, partnerId))

  it('puts the job under its jobs, the open ask under Asked to quote and the passed one under Before', () => {
    expect([jobs.map((a) => a.project.name), bidding.map((a) => a.project.name), past.map((a) => a.project.name)]).toEqual([['Sample Dental Office'], ['Sample Retail Shell'], ['Sample Clinic Finish Out']])
    expect(pastWords(past[0]!, 'en')).toBe('you passed')
  })

  it('an ask we took back says so in our words, never that they passed (v2.8490)', () => {
    const ours = { ...past[0]!, invite: { ...past[0]!.invite, declinedWhy: 'withdrawn' as const } }
    expect(pastWords(ours, 'en')).toMatch(/^\S.* took it back$/)
    expect(pastWords(ours, 'en')).not.toMatch(/passed|[{}]/)
    expect(pastWords(ours, 'es')).toMatch(/ la retiró$/)
  })

  it('says when the quote is due and what needs a look', () => {
    const ask = bidding[0]!
    expect(askWhen(ask, TODAY, 'en')).toBe('Due Mon Oct 19, 11 days left.')
    expect(askChips(ask, 'en')).toEqual([{ tone: 'grey', words: 'no quote yet' }])
    expect(askWhen(ask, '2026-10-19', 'en')).toBe('Due today, Mon Oct 19.')
    expect(askWhen(ask, '2026-10-21', 'en')).toBe('Was due Mon Oct 19.')
  })


  it('holds Spanish until a native speaker reads it', () => {
    expect(PORTAL_SPANISH_ON).toBe(false)
    expect([portalShownLang('es'), portalShownLang('en')]).toEqual(['en', 'en'])
  })
})

describe('the words for every refusal a press can get (P2b-i)', () => {
  it('has words in both languages for every key submit-gc-trade-portal can answer', () => {
    for (const key of TRADE_SUBMIT_ERROR_KEYS) {
      const words = portalString(TRADE_ERROR_WORDS[key])
      expect([key, words.en.trim() !== '', words.es.trim() !== '']).toEqual([key, true, true])
      expect(tradeErrorWords(key, 'en'), key).not.toMatch(/[{}]/)
      expect(tradeErrorWords(key, 'es'), key).not.toMatch(/[{}]/)
    }
  })

  it('says each in the company’s words, and an unknown key as did not save', () => {
    expect(tradeErrorWords('tooMany', 'en')).toBe('That is a lot at once. Give us an hour, or call our office.')
    expect(tradeErrorWords('projectLost', 'en')).toBe('Click Construction did not win this project, so nothing more is needed on it.')
    expect(tradeErrorWords('openFirst', 'es')).toBe('Primero abra los planos.')
    expect(tradeErrorWords('somethingNew', 'en')).toBe('That did not save. Try again in a minute.')
  })
})

describe('the home’s to-dos whose press is a waiver (P5c-3c-i, the owner’s call 2)', () => {
  it('names the to-dos whose press is a waiver: a draw to ask for, one to fix and send again, the final, both waivers', () => {
    for (const key of ['ask1:draw', 'ask1:back', 'ask1:final', 'ask1:finalwaiver', 'ask1:waiver:d1']) expect(todoWaitsOnWaivers(key), key).toBe(true)
    for (const key of ['ask1:punch', 'ask1:submittals', 'ask1:less:d1', 'co1:sign', 'charge1:answer', 'ask1:sow', 'msa']) expect(todoWaitsOnWaivers(key), key).toBe(false)
  })

  it('keeps them in the sample’s Needs you since the owner’s call 2', () => {
    expect(WAIVER_SIGN_LIVE).toBe(true)
    const asks = portalAsks(state, partnerId)
    const all = portalTodos(state, partnerId, asks, 'en')
    expect(all.filter((t) => todoWaitsOnWaivers(t.key)).length).toBeGreaterThan(0)
    expect(portalHomeTodos(state, partnerId, asks, 'en')).toEqual(all)
  })
})

describe('a paperwork to-do opens its line (P5b-1)', () => {
  it('reads the line from the to-do’s key, the certificate’s soon as the certificate', () => {
    expect(['msa', 'coi', 'coi:soon', 'w9', 'vet', 'sow:pkg-1', 'quote:inv-1'].map(paperworkLineOf)).toEqual(['msa', 'coi', 'coi', 'w9', 'vet', null, null])
  })
})

describe('Changed since you last opened, by job (punch list #494, PR 5c)', () => {
  const slice = (changeReceipts: Record<string, unknown>[]) => ({ ...gcTradePortalSample('2026-10-08'), changeReceipts })
  const rows = [
    { id: 'rc-1', project_id: ID.job, change_kind: 'change_order_signed', change_id: 'co-4', told_on: '2026-10-06', number: 4, text: ' Two outlets in exam room 4. ', answer: '' },
    { id: 'rc-2', project_id: ID.job, change_kind: 'rfi_answered', change_id: 'rfi-9', told_on: '2026-10-07', number: 9, text: 'Which finish?', answer: 'Satin.' },
    { id: 'rc-3', project_id: ID.job, change_kind: 'rfi_answered', change_id: 'rfi-7', told_on: '2026-10-07', number: 7, text: 'Does the soffit drop?', answer: 'Yes.' },
    { id: 'rc-4', project_id: ID.job, change_kind: 'change_order_signed', change_id: 'co-5', told_on: '2026-10-07', number: 5, text: 'A floor drain.', answer: '' },
  ]

  it('groups them by job, the newest tell first, then change orders before RFIs, each by its number', () => {
    const byJob = tradeChangesByProject(slice(rows))
    expect(Object.keys(byJob)).toEqual([ID.job])
    expect(byJob[ID.job]?.map((r) => r.receiptId)).toEqual(['rc-4', 'rc-3', 'rc-2', 'rc-1'])
    expect(byJob[ID.job]?.[3]).toEqual({ receiptId: 'rc-1', kind: 'change_order_signed', number: 4, text: 'Two outlets in exam room 4.', answer: '', toldOn: '2026-10-06' })
  })

  it('leaves out a row it cannot name, and reads an older function’s slice as none', () => {
    expect(tradeChangesByProject(slice([{ ...rows[0], change_kind: 'a new kind' }, { ...rows[1], number: null }, { ...rows[2], project_id: '' }, { ...rows[3], id: '' }]))).toEqual({})
    expect(tradeChangesByProject(gcTradePortalSample('2026-10-08'))).toEqual({})
  })

  it('writes one Needs you line a job with its count, landing on the block', () => {
    const projects = [{ id: ID.job, name: 'Sample Dental Office' }, { id: 'other', name: 'Another Job' }]
    expect(changedTodos(tradeChangesByProject(slice(rows)), projects, 'en')).toEqual([
      { key: `changed:${ID.job}`, projectId: ID.job, text: '4 changes on Sample Dental Office. Open each one and press We saw it.', tone: 'amber', by: null, anchor: 'changed' },
    ])
    expect(changedTodos(tradeChangesByProject(slice(rows.slice(0, 1))), projects, 'en')[0]?.text).toBe('1 change on Sample Dental Office. Open it and press We saw it.')
    expect(changedTodos({}, projects, 'en')).toEqual([])
  })
})
