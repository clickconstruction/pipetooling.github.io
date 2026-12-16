import { describe, expect, it } from 'vitest'
import { buildLienTimelineFromDesk, buildLienTimelineFromWindow, lienTimelineMonthsFromDesk, lienTimelineMonthsWithNoticeRecords, lienAffidavitDraftStands, lienWindowDeskAffidavit, lienWindowDeskNotice } from './lienTimelineDesk'
import type { LienAffidavitEntry, LienAffidavitGateKey } from './lienDeskAffidavits'
import { buildLienDeskQueue, type LienDeskItemRow, type LienNoticeMonthRow } from './lienDesk'
import { filingDeadlineForMonth, type JobLienFilingRow } from './lienDeadlines'
import { lienLastWorkDay } from './lienLastWorkDay'
import type { JobWorkMonths } from './forecastWorkMonths'

const TODAY = '2026-09-23'
const filing = (over: Partial<JobLienFilingRow>): JobLienFilingRow =>
  ({ id: 'f', job_id: 'j1', kind: 'notice_53_056', amount: 0, county: '', created_at: '2026-09-01T12:00:00Z', created_by: null, fields: {}, filed_at: '2026-09-01', invoice_ids: [], months_covered: [], recording_number: '', sends: [], serve_due: null, served_at: null, voided_at: null, ...over }) as JobLienFilingRow

const month = (key: string, due: string, daysLeft: number): JobWorkMonths['months'][number] => ({ key, label: key, weeks: [], people: ['M'], hours: 20, pendingHours: 0, dayCount: 3, hoursShare: 50, notice: { due, daysLeft, state: daysLeft < 0 ? 'closed' : 'open' } as never })

describe('buildLienTimelineFromWindow (v2.3781)', () => {
  it('only the window opts into the confirmed retainage date, and the deadline stays the same', () => {
    const src = {
      workMonths: null, job: { id: 'j1', created_at: '2026-09-01T12:00:00Z', last_work_date: null, lien_contract_ended_on: '2026-09-10' },
      filings: [filing({ kind: 'retainage_53_057', filed_at: '2026-09-18' })],
      isSub: true, propertyKind: 'non_residential', openBalance: 1500, todayYmd: TODAY,
    }
    const original = buildLienTimelineFromWindow(src)
    expect(buildLienTimelineFromWindow({ ...src, retainageMailedYmd: '' })).toEqual(original)
    const due = original.steps.find(s => s.kind === 'retainage')!
    expect(due.state).toBe('due')
    const mailed = buildLienTimelineFromWindow({ ...src, retainageMailedYmd: '2026-09-18' })
    expect(mailed.steps.find(s => s.kind === 'retainage')).toMatchObject({ state: 'done', words: 'sent', date: due.date })
    expect(mailed.next.kind).not.toBe('retainage')
  })

  it('reads the months from the forecast’s sessions and the sent ones from the notice filings; a closed month says only that the window closed', () => {
    const wm: JobWorkMonths = { jobId: 'j1', role: 'sub', propertyKind: 'non_residential', months: [month('2026-06', '2026-09-15', -8), month('2026-07', '2026-10-15', 22)], totalHours: 40, sessionCount: 6, pendingSessions: 0, lastMonthKey: '2026-07', affidavitDue: '2026-11-16' }
    const t = buildLienTimelineFromWindow({ workMonths: wm, filings: [filing({ months_covered: ['2026-07'] })], job: { id: 'j1', created_at: '2026-05-02T00:00:00Z', last_work_date: '2026-07-20' }, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY })
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['notice:2026-06']!.state).toBe('missed')
    expect(by['notice:2026-06']!.words).toBe('window closed')
    expect(by['notice:2026-07']!.state).toBe('done')
    expect(by['affidavit']!.date).toBe('2026-11-16')
    expect(t.next.kind).toBe('affidavit')
    expect(t.next.aside).toBe('')
  })
  it('a job with no sessions is dated from its creation month, and a filed affidavit runs the tail', () => {
    const t = buildLienTimelineFromWindow({ workMonths: null, filings: [], job: { id: 'j1', created_at: '2026-07-09T14:00:00Z', last_work_date: null }, isSub: true, propertyKind: '', openBalance: 4_100, todayYmd: TODAY })
    expect(t.steps[0]!.words).toBe('dated from the job’s creation · no clock hours')
    // No kind set: July's notice dates as residential, the 2nd month (v2.5031); commercial would be Oct 15.
    expect(t.steps.find((s) => s.kind === 'notice')?.date).toBe('2026-09-15')
    expect(t.kindUnknown).toBe(true)
    const filed = buildLienTimelineFromWindow({ workMonths: null, filings: [filing({ id: 'a', kind: 'affidavit', filed_at: '2026-07-14', served_at: '2026-07-16', recording_number: '2026-0412', county: 'Comal' })], job: { id: 'j1', created_at: '2026-01-05T00:00:00Z', last_work_date: '2026-03-28' }, isSub: true, propertyKind: 'non_residential', openBalance: 12_400, todayYmd: TODAY })
    expect(filed.steps.find((s) => s.kind === 'affidavit')?.dateWords).toBe('filed Jul 14')
    expect(filed.steps.find((s) => s.kind === 'suit')?.date).toBe('2027-07-15')
    expect(filed.next.kind).toBe('suit')
  })
  it('a direct job’s sessions still fold into months, and the path names no § 53.056 notice on them (v2.6102, punch list #213)', () => {
    const wm: JobWorkMonths = { jobId: 'j1', role: 'direct', propertyKind: 'non_residential', months: [month('2026-07', '2026-10-15', 22), month('2026-08', '2026-11-16', 54)], totalHours: 40, sessionCount: 6, pendingSessions: 0, lastMonthKey: '2026-08', affidavitDue: '2026-12-15' }
    const t = buildLienTimelineFromWindow({ workMonths: wm, filings: [], job: { id: 'j1', created_at: '2026-05-02T00:00:00Z', last_work_date: '2026-08-20' }, isSub: false, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY })
    expect(t.steps.filter((s) => s.kind === 'notice').map((s) => s.words)).toEqual(['not required · contracted with the owner'])
    expect(t.next.kind).toBe('affidavit')
    expect(t.waitingOn?.words).toBe('the affidavit to be filed')
  })
})

describe('the demand letter through the window adapter (v2.3877)', () => {
  const letter = (over: Partial<import('./demandLetterTracking').JobDemandLetterRow> = {}) =>
    ({ id: 'd1', job_id: 'j1', amount: 8940, created_at: '2026-09-14T16:00:00Z', created_by: null, deadline_date: '2026-09-28', debtor_party: 'gc', exhibits: [], fields: {}, invoice_ids: ['i1'], recipient_address: '', recipient_email: '', recipient_name: 'Dunmere Mallin', sent_at: '2026-09-14T16:10:00Z', sent_method: 'certified', tracking_number: '', voided_at: null, ...over }) as import('./demandLetterTracking').JobDemandLetterRow
  it('folds the live sent letters, owing up to the job’s balance; a voided letter is dropped; no letters draws nothing', () => {
    const src = { workMonths: null, filings: [], job: { id: 'j1', created_at: '2026-06-09T14:00:00Z', last_work_date: '2026-07-30' }, isSub: true, propertyKind: 'non_residential', openBalance: 8_940, todayYmd: TODAY }
    const t = buildLienTimelineFromWindow({ ...src, demandLetters: [letter(), letter({ id: 'old', voided_at: '2026-09-15T00:00:00Z', sent_at: '2026-09-01T00:00:00Z' })] })
    expect(t.steps.find((s) => s.kind === 'demand')).toMatchObject({ state: 'due', dateWords: 'reply by Sep 28', move: 'gc' })
    expect(t.waitingOn?.who).toBe('gc')
    const paid = buildLienTimelineFromWindow({ ...src, openBalance: 0, demandLetters: [letter()] })
    expect(paid.steps.find((s) => s.kind === 'demand')).toMatchObject({ state: 'done', dateWords: 'paid' })
    expect(buildLienTimelineFromWindow(src).steps.some((s) => s.kind === 'demand')).toBe(false)
  })
})

describe('an evening instant keeps its day on the timeline (v2.4468)', () => {
  // 00:30 UTC is 7:30 pm CDT (6:30 pm CST in winter) the evening before.
  it('dates a job with no sessions from its creation month in the company calendar, as list_lien_notice_months does', () => {
    const fromCreation = (created_at: string) => buildLienTimelineFromWindow({ workMonths: null, filings: [], job: { id: 'j1', created_at, last_work_date: null }, isSub: true, propertyKind: 'non_residential', openBalance: 4_100, todayYmd: TODAY }).steps.find((s) => s.kind === 'notice')
    expect(fromCreation('2026-10-01T00:30:00Z')).toMatchObject({ key: 'notice:2026-09', date: '2026-12-15' })
    expect(fromCreation('2026-12-01T00:30:00+00:00')?.key).toBe('notice:2026-11')
    expect(fromCreation('2026-10-01T12:00:00Z')?.key).toBe('notice:2026-10')
  })

  it('reads a notice recorded by hand on the day it was mailed, not the day it was typed (finding 1036)', () => {
    const wm: JobWorkMonths = { jobId: 'j1', role: 'sub', propertyKind: 'non_residential', months: [month('2026-07', '2026-10-15', 22)], totalHours: 20, sessionCount: 3, pendingSessions: 0, lastMonthKey: '2026-07', affidavitDue: '2026-11-16' }
    const job = { id: 'j1', created_at: '2026-06-09T14:00:00Z', last_work_date: '2026-07-20' }
    const base = { workMonths: wm, job, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY }
    const stop = (f: ReturnType<typeof filing>) => buildLienTimelineFromWindow({ ...base, filings: [f] })
    // Mailed Sep 9 to the owner and Sep 10 to the contractor, typed in on Sep 15: the packet left on the 9th.
    const byHand = filing({ id: 'n', months_covered: ['2026-07'], filed_at: null, created_at: '2026-09-16T00:30:00Z', sends: [{ recipient: 'original_contractor', method: 'hand', sent_on: '2026-09-10' }, { recipient: 'owner', method: 'hand', sent_on: '2026-09-09' }] as never })
    const t = stop(byHand)
    expect(t.steps.find((s) => s.key === 'notice:2026-07')?.words).toBe('sent Sep 9')
    expect(t.steps.find((s) => s.kind === 'affidavit')?.opensOn).toBe('2026-09-09')
    // The mailed day stands over a filed day too, and a record with no mailed day reads as it did.
    expect(stop({ ...byHand, filed_at: '2026-09-15' }).steps.find((s) => s.key === 'notice:2026-07')?.words).toBe('sent Sep 9')
    expect(stop({ ...byHand, sends: [] as never, filed_at: '2026-09-12' }).steps.find((s) => s.key === 'notice:2026-07')?.words).toBe('sent Sep 12')
    expect(stop({ ...byHand, sends: [{ recipient: 'owner', method: 'hand', sent_on: 'soon' }] as never }).steps.find((s) => s.key === 'notice:2026-07')?.words).toBe('sent Sep 15')
  })

  it('reads a notice with no filed day by the day its row was made, and a release that is only saved as saved (finding 809)', () => {
    const wm: JobWorkMonths = { jobId: 'j1', role: 'sub', propertyKind: 'non_residential', months: [month('2026-07', '2026-10-15', 22)], totalHours: 20, sessionCount: 3, pendingSessions: 0, lastMonthKey: '2026-07', affidavitDue: '2026-11-16' }
    const job = { id: 'j1', created_at: '2026-06-09T14:00:00Z', last_work_date: '2026-07-20' }
    const notice = filing({ id: 'n', months_covered: ['2026-07'], filed_at: null, created_at: '2026-09-16T00:30:00Z' })
    const t = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice], job, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY })
    expect(t.steps.find((s) => s.key === 'notice:2026-07')?.words).toBe('sent Sep 15')
    const affidavit = filing({ id: 'a', kind: 'affidavit', filed_at: '2026-07-14', served_at: '2026-07-16' })
    const release = filing({ id: 'r', kind: 'release_of_record', filed_at: null, created_at: '2026-12-02T00:30:00Z' })
    const released = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice, affidavit, release], job, isSub: true, propertyKind: 'non_residential', openBalance: 0, todayYmd: '2026-12-10' })
    // Saved is not released: the day the row was made is the day it was saved, and the suit stop keeps counting.
    expect(released.steps.find((s) => s.kind === 'release')).toMatchObject({ state: 'due', words: 'saved Dec 1 · record it at the county' })
    expect(released.steps.find((s) => s.kind === 'suit')?.state).not.toBe('done')
    expect(released.next).toMatchObject({ kind: 'release', words: 'The release was made Dec 1. Sign it before a notary. Then record it at the county.', act: { kind: 'release', label: 'Record the county’s stamp ›' } })
    expect(released.waitingOn).toEqual({ who: 'ours', words: 'the release to be recorded at the county' })
    // Money open again under a saved release holds it (finding 1006): the stop and the wait line stop asking for the county.
    const held = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice, affidavit, release], job, isSub: true, propertyKind: 'non_residential', openBalance: 100, todayYmd: '2026-12-10' })
    expect(held.steps.find((s) => s.kind === 'release')).toMatchObject({ state: 'later', words: 'saved Dec 1 · held' })
    expect(held.next).toMatchObject({ words: 'The release was made Dec 1. It is held. Do not sign it or record it yet.', act: { kind: 'release', label: 'Open the release of record ›' } })
    expect(held.waitingOn).toEqual({ who: 'ours', words: 'the payment to be recorded' })
    // Two liens, the release saved on the first (finding 1013): the path follows the second, and its Release stop counts the held one.
    const laterLien = filing({ id: 'a2', kind: 'affidavit', filed_at: '2026-07-21', served_at: '2026-07-23', recording_number: '2026-2' })
    const firstRelease = { ...release, fields: { releasesFilingId: 'a' } }
    const two = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice, affidavit, laterLien, firstRelease], job, isSub: true, propertyKind: 'non_residential', openBalance: 100, todayYmd: '2026-12-10' })
    expect(two.steps.find((s) => s.kind === 'release')).toMatchObject({ state: 'later', dateWords: 'when the payment is recorded', words: '1 saved on another lien · held', move: 'ours' })
    expect(two.next.words).not.toContain('The release was made')
    // Let go with money open on a reason: not held.
    const letGo = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice, affidavit, { ...release, fields: { releasedUnpaidReason: 'Settled.' } }], job, isSub: true, propertyKind: 'non_residential', openBalance: 100, todayYmd: '2026-12-10' })
    expect(letGo.steps.find((s) => s.kind === 'release')?.words).toBe('saved Dec 1 · record it at the county')
    // The county's day releases it.
    const recorded = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice, affidavit, { ...release, filed_at: '2026-12-04' }], job, isSub: true, propertyKind: 'non_residential', openBalance: 0, todayYmd: '2026-12-10' })
    expect(recorded.steps.find((s) => s.kind === 'release')?.dateWords).toBe('released Dec 4')
    expect(recorded.next.words).toBe('Released Dec 4 — the clock stopped.')
    // Two liens, one released: the job does not read released, and the path stands on the lien that is not.
    const second = filing({ id: 'a2', kind: 'affidavit', filed_at: '2026-07-20', served_at: '2026-07-22', recording_number: '2026-0500001' })
    const one = buildLienTimelineFromWindow({ workMonths: wm, filings: [notice, { ...affidavit, recording_number: '2026-0412207' }, second, { ...release, filed_at: '2026-12-04', recording_number: '2026-0412207' }], job, isSub: true, propertyKind: 'non_residential', openBalance: 0, todayYmd: '2026-12-10' })
    expect(one.next.words).toBe('Paid — file the release of record.')
  })

  it('reads the desk’s sent, skipped and noted stamps by the Central day', () => {
    const row = { job_id: 'j1', work_month: '2026-07', approved_hours: 20, deadline: '2026-10-15', noticed: true, open_balance: 5_000, customer_id: 'gc', gc_customer_id: 'gc', property_kind: 'non_residential', has_owner: true, desk_item_id: null, desk_status: null, desk_months: null } as LienNoticeMonthRow
    const sent = { id: 'i', job_id: 'j1', kind: 'notice_53_056', status: 'sent', months: ['2026-07'], fields: {}, voided_at: null, created_at: '2026-09-10T15:00:00Z', updated_at: '2026-09-16T00:30:00Z', sent_at: '2026-09-16T00:30:00Z' } as unknown as LienDeskItemRow
    expect(lienTimelineMonthsFromDesk('j1', [row], [sent], TODAY)).toEqual([{ key: '2026-07', deadline: '2026-10-15', fromCreation: false, outcome: 'sent', at: '2026-09-15' }])
    const noted = { ...sent, status: 'missed', months: ['2026-06'], sent_at: null, fields: { notice: {}, gcEmail: '', windowClosed: { name: 'Taunya', at: '2026-12-02T00:30:00Z' } } } as unknown as LienDeskItemRow
    expect(lienTimelineMonthsFromDesk('j1', [], [noted], TODAY, 'non_residential')).toMatchObject([{ key: '2026-06', outcome: 'missed', at: '2026-12-01' }])
    const noon = { ...sent, sent_at: '2026-09-16T12:00:00Z' } as LienDeskItemRow
    expect(lienTimelineMonthsFromDesk('j1', [row], [noon], TODAY)[0]!.at).toBe('2026-09-16')
  })
})

describe('the Lien window’s header names the desk’s step on a notice in work (v2.7077, punch list #325, PR 6)', () => {
  // A commercial sub job worked in July: the notice by Oct 15, 22 days out.
  const wm: JobWorkMonths = { jobId: 'j1', role: 'sub', propertyKind: 'non_residential', months: [month('2026-07', '2026-10-15', 22)], totalHours: 20, sessionCount: 3, pendingSessions: 0, lastMonthKey: '2026-07', affidavitDue: '2026-11-16' }
  const src = { workMonths: wm, filings: [], job: { id: 'j1', created_at: '2026-05-02T00:00:00Z', last_work_date: '2026-07-20' }, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY }
  const entry = (pile: string, hold_until: string | null = null) => ({ pile, item: hold_until ? { hold_until } : null }) as never

  it('with no word from the desk the header reads Draft, as before', () => {
    const t = buildLienTimelineFromWindow(src)
    expect(t.next.words).toBe('Draft the Jul notice — 22 days.')
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the notice to be drafted and mailed' })
    expect(buildLienTimelineFromWindow({ ...src, deskNotice: null }).next.words).toBe(t.next.words)
  })

  it.each([
    ['needs_owner', 'Find the owner, then send the Jul notice — 22 days.', 'the owner’s name for the notice', '22 days · owner of record missing'],
    ['to_draft', 'Draft the Jul notice — 22 days.', 'the notice to be drafted and mailed', '22 days · to draft'],
    ['awaiting', 'Approve the Jul notice — 22 days.', 'the leader’s approval of the notice', '22 days · awaiting approval'],
    ['ready', 'Print and mail the Jul notice — 22 days.', 'the notice to be mailed', '22 days · approved to print'],
    ['printed', 'Enter mail numbers for the Jul notice — 22 days.', 'the envelope’s certified number to be typed in', '22 days · approved to mail'],
  ])('a notice on the %s pile: %s', (pile, next, waiting, stepWords) => {
    const t = buildLienTimelineFromWindow({ ...src, deskNotice: lienWindowDeskNotice(entry(pile)) })
    expect(t.next.kind).toBe('notice')
    expect(t.next.words).toBe(next)
    expect(t.waitingOn).toEqual({ who: 'ours', words: waiting })
    expect(t.steps.find((s) => s.key === 'notice:2026-07')!.words).toBe(stepWords)
  })

  it('a held notice says when it asks again', () => {
    const t = buildLienTimelineFromWindow({ ...src, deskNotice: lienWindowDeskNotice(entry('held', '2026-10-05')) })
    expect(t.next.words).toBe('Held — the Jul notice re-asks Oct 5; mail by Oct 15.')
    expect(t.waitingOn?.words).toBe('the hold to lift')
  })

  it('a job with no desk entry, or one on a pile that is no step, hands over nothing', () => {
    expect(lienWindowDeskNotice(null)).toBeNull()
    expect(lienWindowDeskNotice(undefined)).toBeNull()
    expect(lienWindowDeskNotice(entry('missed'))).toBeNull()
    expect(lienWindowDeskNotice(entry('printed'))).toEqual({ state: 'printed', holdUntil: null })
  })

  it('the desk’s word never reaches a job that sends no notice: an original contractor still reads File the affidavit', () => {
    const direct = buildLienTimelineFromWindow({ ...src, isSub: false, deskNotice: { state: 'awaiting', holdUntil: null } })
    expect(direct.next.kind).toBe('affidavit')
    expect(direct.next.words.startsWith('File the affidavit')).toBe(true)
  })
})

describe('the Lien window’s header names the desk’s step on an affidavit in work (v2.7187, punch list #335, row 2)', () => {
  // A commercial sub job worked in July, its notice sent Sep 1: the affidavit by Nov 16, 54 days out.
  const wm: JobWorkMonths = { jobId: 'j1', role: 'sub', propertyKind: 'non_residential', months: [month('2026-07', '2026-10-15', 22)], totalHours: 20, sessionCount: 3, pendingSessions: 0, lastMonthKey: '2026-07', affidavitDue: '2026-11-16' }
  const src = { workMonths: wm, filings: [filing({ months_covered: ['2026-07'] })], job: { id: 'j1', created_at: '2026-05-02T00:00:00Z', last_work_date: '2026-07-20' }, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY }
  const GATES: LienAffidavitGateKey[] = ['owner', 'legal', 'contractor', 'notice', 'homestead']
  const entry = (pile: string, missing: LienAffidavitGateKey[] = [], hold_until: string | null = null) =>
    ({ pile, gates: [...new Set([...GATES, ...missing])].map((key) => ({ key, ok: !missing.includes(key), label: key })), item: hold_until ? { hold_until } : null }) as unknown as LienAffidavitEntry
  const affidavitStep = (t: ReturnType<typeof buildLienTimelineFromWindow>) => t.steps.find((s) => s.key === 'affidavit')!

  it('with no word from the desk the header reads File the affidavit, as before', () => {
    const t = buildLienTimelineFromWindow(src)
    expect(t.next).toMatchObject({ kind: 'affidavit', words: 'File the affidavit — 54 days.', date: '2026-11-16', daysLeft: 54 })
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the affidavit to be filed' })
    expect(affidavitStep(t).words).toBe('54 days')
    expect(buildLienTimelineFromWindow({ ...src, deskAffidavit: null }).next.words).toBe(t.next.words)
  })

  // Finding 1022: the desk said *Send for approval* over a drafted paper the window still called *Draft*.
  it('a draft that stands and is not sent reads Send the affidavit for approval, in the window and on the desk’s own strip', () => {
    const drafted = { ...entry('to_draft'), item: { status: 'drafted', voided_at: null, hold_until: null } } as unknown as LienAffidavitEntry
    expect(lienAffidavitDraftStands(drafted)).toBe(true)
    expect(lienWindowDeskAffidavit(drafted)).toEqual({ state: 'to_draft', missing: [], holdUntil: null, drafted: true })
    const t = buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(drafted) })
    expect(t.next).toMatchObject({ kind: 'affidavit', words: 'Send the affidavit for approval — 54 days.', affidavitState: 'to_draft', daysLeft: 54 })
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the affidavit to be sent for approval' })
    expect(affidavitStep(t).words).toBe('54 days · to send for approval')
  })

  it('nothing drafted, a voided draft, and a draft a fact holds each keep their own words', () => {
    expect(lienAffidavitDraftStands(entry('to_draft'))).toBe(false)
    expect(lienWindowDeskAffidavit(entry('to_draft'))).toEqual({ state: 'to_draft', missing: [], holdUntil: null })
    const voided = { ...entry('to_draft'), item: { status: 'drafted', voided_at: '2026-09-01T00:00:00Z', hold_until: null } } as unknown as LienAffidavitEntry
    expect(lienAffidavitDraftStands(voided)).toBe(false)
    expect(buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(voided) }).next.words).toBe('Draft the affidavit — 54 days.')
    const held = { ...entry('needs_property', ['owner']), item: { status: 'drafted', voided_at: null, hold_until: null } } as unknown as LienAffidavitEntry
    expect(lienAffidavitDraftStands(held)).toBe(false)
    expect(lienWindowDeskAffidavit(held)).toEqual({ state: 'needs_property', missing: ['owner'], holdUntil: null })
  })

  it.each([
    ['to_draft', 'Draft the affidavit — 54 days.', 'the affidavit to be drafted', '54 days · to draft'],
    ['awaiting', 'Approve the affidavit — 54 days.', 'the leader’s approval of the affidavit', '54 days · awaiting approval'],
    ['ready', 'File the affidavit — 54 days.', 'the affidavit to be filed', '54 days · ready to file'],
  ])('an affidavit on the %s pile: %s', (pile, next, waiting, stepWords) => {
    const t = buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(entry(pile)) })
    expect(t.next).toMatchObject({ kind: 'affidavit', words: next, affidavitState: pile, date: '2026-11-16', daysLeft: 54 })
    expect(t.waitingOn).toEqual({ who: 'ours', words: waiting })
    expect(affidavitStep(t).words).toBe(stepWords)
  })

  it('an approved paper a gate moved to Held is handed over as held by that fact, not as the leader’s hold (punch list #335)', () => {
    const e = { ...(entry('held', ['homestead_answer']) as object), item: { status: 'approved', hold_until: null } } as unknown as LienAffidavitEntry
    expect(lienWindowDeskAffidavit(e)).toEqual({ state: 'needs_property', missing: ['homestead_answer'], holdUntil: null })
    const t = buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(e) })
    expect(t.next.words).toBe('Answer the homestead question, then file the affidavit — 54 days.')
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'a yes or a no on the homestead question' })
    // The leader's own hold reads as before.
    const led = { ...(entry('held', [], '2026-11-10') as object), item: { status: 'held', hold_until: '2026-11-10' } } as unknown as LienAffidavitEntry
    expect(lienWindowDeskAffidavit(led)).toMatchObject({ state: 'held', missing: [] })
  })

  it.each([
    [['homestead_answer'], 'Answer the homestead question, then file the affidavit — 54 days.', 'a yes or a no on the homestead question', '54 days · the homestead answer missing'],
    [['owner'], 'Find the owner, then file the affidavit — 54 days.', 'the owner of record and a mailing address', '54 days · owner of record missing'],
    [['legal'], 'Add the legal description, then file the affidavit — 54 days.', 'the county and legal description on the property record', '54 days · legal description missing'],
    [['contractor'], 'Add the GC’s address, then file the affidavit — 54 days.', 'the general contractor’s address', '54 days · the general contractor\'s address missing'],
    [['homestead'], 'Homestead, ask the attorney — 54 days.', 'the attorney to be asked about a homestead lien', '54 days · homestead missing'],
    [['legal', 'owner'], 'Fix the property record, then file the affidavit — 54 days · legal description, owner of record missing.', 'the property record to be completed', '54 days · legal description, owner of record missing'],
  ] as Array<[LienAffidavitGateKey[], string, string, string]>)('an affidavit held by %j: %s', (missing, next, waiting, stepWords) => {
    const t = buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(entry('needs_property', missing)) })
    expect(t.next).toMatchObject({ kind: 'affidavit', words: next, affidavitState: 'needs_property', daysLeft: 54 })
    expect(t.waitingOn).toEqual({ who: 'ours', words: waiting })
    expect(affidavitStep(t).words).toBe(stepWords)
  })

  it('an affidavit that waits on its notice names the notice’s own next step when the opener says where the notice stands (v2.7527)', () => {
    const waits = lienWindowDeskAffidavit(entry('needs_notice', ['notice']))
    expect(waits).toMatchObject({ state: 'needs_property', missing: ['notice'] })
    const approved = buildLienTimelineFromWindow({ ...src, deskAffidavit: waits, deskNotice: { state: 'ready', holdUntil: null } })
    expect(approved.next.words).toBe('Print and mail the notice, then file the affidavit — 54 days.')
    const printed = buildLienTimelineFromWindow({ ...src, deskAffidavit: waits, deskNotice: { state: 'printed', holdUntil: null } })
    expect(printed.next.words).toBe('Enter mail numbers, then file the affidavit — 54 days.')
    // With no word on the notice the header keeps the late notice, as before.
    expect(buildLienTimelineFromWindow({ ...src, deskAffidavit: waits }).next.words).toBe('Send the late notice, then file the affidavit — 54 days.')
    // The stop under the header says what is missing: a mailing, not a notice.
    expect(affidavitStep(approved).words).toBe('54 days · a mailed notice missing')
  })

  it('public property has no day to race: the fact, and who to ask', () => {
    const t = buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(entry('needs_property', ['public_owner'])) })
    expect(t.next).toMatchObject({ kind: 'affidavit', words: 'Public property, no lien — ask the attorney about the bond.', date: '', daysLeft: null, tone: 'amber' })
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the attorney to be asked about the payment bond' })
  })

  it('a held affidavit says when it asks again, and its last day', () => {
    const t = buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(entry('held', [], '2026-10-05')) })
    expect(t.next.words).toBe('Held — the affidavit re-asks Oct 5; file by Nov 16.')
    expect(t.waitingOn?.words).toBe('the hold to lift')
    expect(affidavitStep(t).words).toBe('54 days · held · re-asks Oct 5')
    expect(buildLienTimelineFromWindow({ ...src, deskAffidavit: lienWindowDeskAffidavit(entry('held')) }).next.words).toBe('Held — the affidavit waits on its hold; file by Nov 16.')
  })

  it('a job with no affidavit entry, or one that is filed or missed, hands over nothing; the closed gates go only with a paper they hold', () => {
    expect(lienWindowDeskAffidavit(null)).toBeNull()
    expect(lienWindowDeskAffidavit(undefined)).toBeNull()
    expect(lienWindowDeskAffidavit(entry('filed'))).toBeNull()
    expect(lienWindowDeskAffidavit(entry('missed'))).toBeNull()
    expect(lienWindowDeskAffidavit(entry('needs_property', ['owner', 'legal']))).toEqual({ state: 'needs_property', missing: ['legal', 'owner'], holdUntil: null })
    expect(lienWindowDeskAffidavit(entry('to_draft', ['notice']))).toEqual({ state: 'to_draft', missing: [], holdUntil: null })
  })

  it('a notice still to send comes first: the affidavit’s word waits its turn, and a filed lien never reads Draft', () => {
    // No notice filing: July's window is open, so the header is the notice's.
    const owing = buildLienTimelineFromWindow({ ...src, filings: [], deskAffidavit: lienWindowDeskAffidavit(entry('to_draft')) })
    expect(owing.next.kind).toBe('notice')
    expect(owing.next.affidavitState).toBeUndefined()
    // On file: the header moves on to the service, whatever the desk's entry still says.
    const filed = buildLienTimelineFromWindow({ ...src, filings: [...src.filings, filing({ id: 'a', kind: 'affidavit', filed_at: '2026-09-20', serve_due: '2026-09-25' })], deskAffidavit: lienWindowDeskAffidavit(entry('to_draft')) })
    expect(filed.next.kind).toBe('serve')
  })

  it('the desk’s own timeline names the step too, from the entry it already holds', () => {
    const affidavit = { ...entry('awaiting'), jobId: 'j1', isSub: true, lastMonth: '2026-07', lastMonthFromCreation: false, deadline: '2026-11-16', daysLeft: 54 } as LienAffidavitEntry
    const row = { job_id: 'j1', work_month: '2026-07', approved_hours: 20, deadline: '2026-10-15', noticed: true } as unknown as LienNoticeMonthRow
    const sent = { id: 'i1', job_id: 'j1', kind: 'notice_53_056', status: 'sent', months: ['2026-07'], sent_at: '2026-09-01T15:00:00Z', voided_at: null, created_at: '2026-08-30T00:00:00Z', fields: {} } as unknown as LienDeskItemRow
    const t = buildLienTimelineFromDesk('j1', { rows: [row], items: [sent], filings: [], entry: null, affidavit, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY })
    expect(t.next).toMatchObject({ kind: 'affidavit', words: 'Approve the affidavit — 54 days.', affidavitState: 'awaiting' })
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the leader’s approval of the affidavit' })
  })

  it('an affidavit held by its notice gate: the band’s press says what the job’s notice still needs', () => {
    const affidavit = { ...entry('needs_property', ['notice']), jobId: 'j1', isSub: true, lastMonth: '2026-07', lastMonthFromCreation: false, deadline: '2026-11-16', daysLeft: 54 } as LienAffidavitEntry
    const row = { job_id: 'j1', work_month: '2026-07', approved_hours: 20, deadline: '2026-10-15', noticed: true } as unknown as LienNoticeMonthRow
    const sent = { id: 'i1', job_id: 'j1', kind: 'notice_53_056', status: 'sent', months: ['2026-07'], sent_at: '2026-09-01T15:00:00Z', voided_at: null, created_at: '2026-08-30T00:00:00Z', fields: {} } as unknown as LienDeskItemRow
    const act = (notice: { pile: string; dueMonths: string[] } | null) =>
      buildLienTimelineFromDesk('j1', { rows: [row], items: [sent], filings: [], entry: notice as never, affidavit, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY }).next.act
    expect(act({ pile: 'ready', dueMonths: [] })).toEqual({ kind: 'gate:notice', label: 'Mail the notice first ›' })
    expect(act({ pile: 'awaiting', dueMonths: [] })).toEqual({ kind: 'gate:notice', label: 'Open the notice ›' })
    expect(act(null)).toEqual({ kind: 'gate:notice', label: 'Send the notice first ›' })
  })
})

describe('the day set by hand counts in the Lien window (v2.7193, punch list #335, row 1, the owner’s reading of 2026-11-13)', () => {
  // A commercial sub job: hours in May, the last day set by hand as Jun 12, then hours approved in October.
  const wm: JobWorkMonths = { jobId: 'j1', role: 'sub', propertyKind: 'non_residential', months: [month('2026-05', '2026-08-17', -37), month('2026-10', '2027-01-15', 114)], totalHours: 40, sessionCount: 6, pendingSessions: 0, lastMonthKey: '2026-10', affidavitDue: '2027-02-16' }
  const job = { id: 'j1', created_at: '2026-05-02T00:00:00Z', last_work_date: '2026-10-20', lien_last_work_on: '2026-06-12' }
  const src = { workMonths: wm, filings: [], job, isSub: true, propertyKind: 'non_residential', openBalance: 5_000, todayYmd: TODAY }
  const keys = (t: ReturnType<typeof buildLienTimelineFromWindow>) => t.steps.filter((s) => s.kind === 'notice').map((s) => s.monthKey ?? s.key)

  it('the last month is the hand day’s, the later hours’ month owes no notice, and the node says the hours do not move it', () => {
    const t = buildLienTimelineFromWindow(src)
    const lastWork = t.steps.find((s) => s.kind === 'last_work')!
    expect(lastWork.date).toBe('2026-06-01')
    expect(lastWork.words).toBe('last day set by hand · later hours do not move it')
    // May and June are on the clock; October is not. It read May and October, and counted the affidavit from October.
    const t2 = buildLienTimelineFromWindow({ ...src, filings: [filing({ months_covered: ['2026-05', '2026-06'], filed_at: '2026-07-10' })] })
    expect(keys(t2)).toEqual(['2026-05', '2026-06'])
    expect(t2.steps.find((s) => s.key === 'affidavit')!.date).toBe('2026-10-15')
    expect(t2.next).toMatchObject({ kind: 'affidavit', date: '2026-10-15', daysLeft: 22 })
  })

  it('with no notice sent the window reads what the billed row reads: the late notice while the affidavit’s day is ahead, then gone', () => {
    // Sep 23: May's and June's notice windows are closed, the affidavit's day (Oct 15) is ahead.
    expect(buildLienTimelineFromWindow(src).next.kind).toBe('late_notice')
    const gone = buildLienTimelineFromWindow({ ...src, todayYmd: '2026-11-13' })
    expect(gone.next.kind).toBe('lien_gone')
    expect(gone.lienGone).toBe(true)
  })

  it('a hand day later than the hours owes its own month’s notice in the window, as on the desk and the row', () => {
    const later = buildLienTimelineFromWindow({ ...src, workMonths: { ...wm, months: [month('2026-07', '2026-10-15', 22)], lastMonthKey: '2026-07' }, job: { ...job, last_work_date: '2026-07-20', lien_last_work_on: '2026-08-14' } })
    expect(keys(later)).toEqual(['2026-07', '2026-08'])
    expect(later.steps.find((s) => s.kind === 'last_work')!.words).toBe('last day set by hand')
    expect(later.next.words).toBe('Draft the Jul + Aug notice — 22 days.')
  })

  it('the desk’s own timeline keeps the hand month the RPC marks, whatever the ledger’s later hours say', () => {
    const rows = [
      { job_id: 'j1', work_month: '2026-05', approved_hours: 20, deadline: '2026-08-17', noticed: true, month_source: 'hours' },
      { job_id: 'j1', work_month: '2026-06', approved_hours: 0, deadline: '2026-09-15', noticed: true, month_source: 'hand' },
    ] as unknown as LienNoticeMonthRow[]
    const t = buildLienTimelineFromDesk('j1', { rows, items: [], filings: [], entry: null, affidavit: null, isSub: true, propertyKind: 'non_residential', lastWorkDate: '2026-10-20', openBalance: 5_000, todayYmd: TODAY })
    const lastWork = t.steps.find((s) => s.kind === 'last_work')!
    expect(lastWork.date).toBe('2026-06-01')
    expect(lastWork.words).toBe('last day set by hand · later hours do not move it')
    expect(t.steps.find((s) => s.key === 'affidavit')!.date).toBe('2026-10-15')
  })
})

describe('the month that dates a job on the desk’s strip (v2.7711)', () => {
  const NOW = '2026-11-17'
  const row = (work_month: string, deadline: string, month_source: string, over: Record<string, unknown> = {}) =>
    ({ job_id: 'j1', work_month, approved_hours: month_source === 'hours' ? 20 : 0, deadline, noticed: false, open_balance: 4_100, customer_id: 'c', gc_customer_id: 'gc', property_kind: 'residential', has_owner: true, desk_item_id: null, desk_status: null, desk_months: null, month_source, ...over }) as unknown as LienNoticeMonthRow
  const sentFor = (months: string[], sent_at: string) => ({ id: `i-${months.join('-')}`, job_id: 'j1', kind: 'notice_53_056', status: 'sent', months, created_at: sent_at, updated_at: sent_at, sent_at, voided_at: null, fields: {}, hold_until: null }) as unknown as LienDeskItemRow
  const strip = (rows: LienNoticeMonthRow[], items: LienDeskItemRow[], over: Partial<Parameters<typeof buildLienTimelineFromDesk>[1]> = {}) => {
    const entry = buildLienDeskQueue(rows, items, {}, NOW).entries.find((e) => e.jobId === 'j1') ?? null
    return buildLienTimelineFromDesk('j1', { rows, items, filings: [], entry, affidavit: null, isSub: true, propertyKind: 'residential', openBalance: 4_100, todayYmd: NOW, ...over })
  }
  const lastWork = (t: ReturnType<typeof strip>) => t.steps.find((s) => s.kind === 'last_work')!
  // Made in August, billed in July: until the bill rule its month was August, and a notice naming August went out.
  const movedJob = { created_at: '2026-08-18T06:00:00Z', lien_last_work_on: null, invoices: [{ status: 'billed', billed_at: '2026-08-18T06:01:00Z', sent_to_customer_at: '2026-07-24T17:00:00Z' }] }

  it('dates a job nobody clocked on from the reader’s month, not from the month a sent notice named', () => {
    const t = strip([row('2026-07', '2026-09-15', 'bill')], [sentFor(['2026-08'], '2026-10-14T20:00:00Z')])
    expect(lastWork(t).dateWords).toBe('Jul 2026')
    expect(lastWork(t).words).toBe('dated from the bill · no clock hours')
    // The affidavit's last day counts from July, as the SQL readers count it, and the notice that went out still shows as a stop.
    expect(t.steps.find((s) => s.key === 'affidavit')!.date).toBe(filingDeadlineForMonth('2026-07-01', 'residential'))
    expect(t.steps.find((s) => s.key === 'notice:2026-08')).toMatchObject({ state: 'done', words: 'sent Oct 14' })
    expect(t.steps.find((s) => s.key === 'notice:2026-07')!.state).toBe('missed')
  })

  it('names the month the months’ line names when the caller hands the job', () => {
    const t = strip([row('2026-07', '2026-09-15', 'bill')], [sentFor(['2026-08'], '2026-10-14T20:00:00Z')], { job: movedJob })
    const line = lienLastWorkDay({ ...movedJob, last_work_date: null })
    expect(line).toMatchObject({ day: '2026-07-24', source: 'bill' })
    expect(lastWork(t).date.slice(0, 7)).toBe(line.day!.slice(0, 7))
    expect(lastWork(t).words).toBe('dated from the bill · no clock hours')
    // A job with no dated unpaid bill reads its creation month, with the reader's row or with none.
    const created = { created_at: '2026-08-18T06:00:00Z', lien_last_work_on: null, invoices: [] }
    expect(lastWork(strip([row('2026-08', '2026-10-15', 'job_created')], [], { job: created }))).toMatchObject({ dateWords: 'Aug 2026', words: 'dated from the job’s creation · no clock hours' })
    expect(lastWork(strip([], [sentFor(['2026-09'], '2026-10-14T20:00:00Z')], { job: created })).dateWords).toBe('Aug 2026')
  })

  it('takes the later bill month from the job when the reader returns only an earlier one', () => {
    // Two unpaid bills: July's window closed with nothing noted (the reader returns it), September's notice went and its window closed (the reader does not).
    const twoBills = { created_at: '2026-06-02T15:00:00Z', lien_last_work_on: null, invoices: [{ status: 'billed', billed_at: '2026-07-10T15:00:00Z', sent_to_customer_at: null }, { status: 'billed', billed_at: '2026-09-04T15:00:00Z', sent_to_customer_at: null }] }
    const t = strip([row('2026-07', '2026-09-15', 'bill')], [sentFor(['2026-09'], '2026-10-20T20:00:00Z')], { job: twoBills })
    expect(lastWork(t)).toMatchObject({ dateWords: 'Sep 2026', words: 'dated from the bill · no clock hours' })
  })

  it('a day set by hand dates the job when the reader no longer returns its month', () => {
    const t = strip([], [sentFor(['2026-06'], '2026-07-20T20:00:00Z')], { job: { created_at: '2026-05-02T15:00:00Z', lien_last_work_on: '2026-06-18', invoices: [] }, lastWorkDate: '2026-08-20' })
    expect(lastWork(t)).toMatchObject({ dateWords: 'Jun 2026', words: 'last day set by hand · later hours do not move it' })
    // A hand day outranks a bill too: the stand-in stands only until a person sets the day.
    expect(lastWork(strip([], [], { job: { ...movedJob, lien_last_work_on: '2026-06-18' } })).words).toBe('last day set by hand')
  })

  it('keeps a worked month the reader no longer returns on a job with clock hours', () => {
    // July closed with nothing noted, August's notice went and its window closed: August is still the last month of work.
    const t = strip([row('2026-07', '2026-09-15', 'hours')], [sentFor(['2026-08'], '2026-10-01T20:00:00Z')], { job: { created_at: '2026-06-02T15:00:00Z', lien_last_work_on: null, invoices: [] } })
    expect(lastWork(t)).toMatchObject({ dateWords: 'Aug 2026', words: 'clock hours' })
  })
})

describe('the desk’s path reads the notices on record (punch list #415)', () => {
  // A sub job dated by a hand day in September, on a house: September's notice day is Nov 16.
  const NOV24 = '2026-11-24'
  const affidavit = { jobId: 'j1', isSub: true, lastMonth: '2026-09', lastMonthFromCreation: false, lastMonthByHand: true, deadline: '2026-12-15', daysLeft: 21, pile: 'to_draft', gates: [], item: null } as unknown as LienAffidavitEntry
  const byHand = filing({ id: 'f1', months_covered: ['2026-09'], filed_at: null, created_at: '2026-11-13T22:30:00Z', sends: [{ recipient: 'owner', method: 'hand', sent_on: '2026-11-12' }, { recipient: 'original_contractor', method: 'hand', sent_on: '2026-11-13' }] as never })
  const src = { rows: [] as LienNoticeMonthRow[], items: [] as LienDeskItemRow[], entry: null, affidavit, isSub: true, propertyKind: '', openBalance: 1_200, todayYmd: NOV24, job: { id: 'j1', created_at: '2026-09-02T00:00:00Z', last_work_date: null, lien_last_work_on: '2026-09-10' } as never }
  const stops = (t: ReturnType<typeof buildLienTimelineFromDesk>) => t.steps.filter((s) => s.kind === 'notice').map((s) => `${s.label} · ${s.state} · ${s.words}`)
  const affidavitStop = (t: ReturnType<typeof buildLienTimelineFromDesk>) => t.steps.find((s) => s.kind === 'affidavit')!

  it('identifies a missing parcel on a sent notice, then asks for review without clearing the affidavit gate', () => {
    const held: LienAffidavitEntry = { ...affidavit, pile: 'needs_property', gates: [{ key: 'owner', ok: false, label: 'Owner' }] }
    const path = (parcel: string, name = 'Example Owner') => buildLienTimelineFromDesk('j1', {
      ...src, affidavit: held, filings: [byHand],
      job: { lien_last_work_on: '2026-09-10', ownerReview: {
        ready: false, complete: Boolean(parcel.trim() && name), stale_paper: false, confirmed_at: null, changed_at: null,
        snapshot: { property: 'a', site: '1 Main', job: '1 Main', county: 'County', parcel, source: null, legal: 'Lot 3',
          override: false, mode: null, name, company: null, mailing: 'Box 1', link_revision: null, property_revision: null },
      } },
    })
    const missing = path(' ')
    expect(missing.next.words).toContain('Add the parcel ID')
    expect(missing.next.act).toEqual({ kind: 'gate:owner', label: 'Add the parcel ID ›' })
    expect(affidavitStop(missing).words).toContain('parcel ID missing')
    expect(path('0012-A').next.act).toEqual({ kind: 'gate:owner', label: 'Review the owner and parcel ›' })
    expect(path('', '').next.words).toContain('Find the owner')
  })

  it('a notice recorded by hand with no desk paper keeps its month once the reader has dropped it', () => {
    // The reader returns a noticed month only until its notice day is a week past, and no paper on the desk reads sent.
    const t = buildLienTimelineFromDesk('j1', { ...src, filings: [byHand] })
    expect(stops(t)).toEqual(['§ 53.056 · Sep · done · sent Nov 12'])
    expect(affidavitStop(t).opensWords).not.toBe('opens when the notice is mailed')
    expect(affidavitStop(t).opensOn).toBe('2026-11-12')
    // Last work is dated as it was: the record dates nothing.
    expect(t.steps.find((s) => s.kind === 'last_work')).toMatchObject({ dateWords: 'Sep 2026', words: 'last day set by hand' })
    expect(t.next.kind).toBe('affidavit')
  })

  it('with no record the path reads as before, and a voided record counts for nothing', () => {
    expect(stops(buildLienTimelineFromDesk('j1', { ...src, filings: [] }))).toEqual(['§ 53.056 notice · undated · no work month yet'])
    expect(stops(buildLienTimelineFromDesk('j1', { ...src, filings: [{ ...byHand, voided_at: '2026-11-20T00:00:00Z' }] }))).toEqual(['§ 53.056 notice · undated · no work month yet'])
    // Another job's record, and an affidavit's, name no notice month here.
    expect(lienTimelineMonthsWithNoticeRecords([], [filing({ kind: 'affidavit', months_covered: ['2026-09'] })])).toEqual([])
  })

  it('the same job reads the same on both sides of that week', () => {
    const row = { job_id: 'j1', work_month: '2026-09', approved_hours: 0, deadline: '2026-11-16', noticed: true, month_source: 'hand' } as unknown as LienNoticeMonthRow
    const before = buildLienTimelineFromDesk('j1', { ...src, rows: [row], filings: [byHand], todayYmd: '2026-11-20' })
    const after = buildLienTimelineFromDesk('j1', { ...src, filings: [byHand] })
    expect(stops(before)).toEqual(stops(after))
  })

  it('a record that names several months gives each its stop, and a paper’s own send day stands', () => {
    const many = filing({ id: 'f2', months_covered: ['2026-06', '2026-07', '2026-08', 'soon'], filed_at: null, created_at: '2026-10-06T20:43:00Z', sends: [{ recipient: 'owner', method: 'certified_mail', sent_on: '2026-10-05' }] as never })
    const sentPaper = { id: 'i1', job_id: 'j1', kind: 'notice_53_056', status: 'sent', months: ['2026-08'], sent_at: '2026-10-02T15:00:00Z', voided_at: null, created_at: '2026-09-30T00:00:00Z', fields: {} } as unknown as LienDeskItemRow
    const months = lienTimelineMonthsWithNoticeRecords(lienTimelineMonthsFromDesk('j1', [], [sentPaper], NOV24, ''), [many], { propertyKind: '' })
    expect(months.map((m) => [m.key, m.outcome, m.at, m.deadline])).toEqual([
      ['2026-06', 'sent', '2026-10-05', '2026-08-17'],
      ['2026-07', 'sent', '2026-10-05', '2026-09-15'],
      ['2026-08', 'sent', '2026-10-02', '2026-10-15'],
    ])
  })

  it('the record is the fact: a month a paper calls missed reads sent once a live notice names it', () => {
    const missed = { id: 'i2', job_id: 'j1', kind: 'notice_53_056', status: 'missed', months: ['2026-09'], sent_at: null, voided_at: null, created_at: '2026-11-17T00:00:00Z', updated_at: '2026-11-17T00:00:00Z', fields: {} } as unknown as LienDeskItemRow
    expect(stops(buildLienTimelineFromDesk('j1', { ...src, items: [missed], filings: [] }))[0]).toMatch(/^§ 53\.056 · Sep · missed · window closed/)
    expect(stops(buildLienTimelineFromDesk('j1', { ...src, items: [missed], filings: [byHand] }))).toEqual(['§ 53.056 · Sep · done · sent Nov 12'])
  })

  it('a stand-in month a record names says where the month came from, as the reader’s row would', () => {
    const fromBill = { ...affidavit, lastMonthFromCreation: true, lastMonthFromBill: true, lastMonthByHand: false } as unknown as LienAffidavitEntry
    const t = buildLienTimelineFromDesk('j1', { ...src, affidavit: fromBill, job: { id: 'j1', created_at: '2026-09-02T00:00:00Z', last_work_date: null, lien_last_work_on: null } as never, filings: [byHand] })
    expect(stops(t)).toEqual(['§ 53.056 · Sep · done · sent Nov 12 · dated from the bill'])
  })
})

describe('the desk’s path knows what holds a release (punch list #479 step 9, finding 818)', () => {
  const lien = filing({ id: 'f1', job_id: 'j1', kind: 'affidavit', filed_at: '2026-08-10', served_at: '2026-08-12', recording_number: '2026-0412207', county: 'Travis' })
  const src = { rows: [], items: [], filings: [lien], entry: null, affidavit: null, isSub: false, propertyKind: 'residential' as const, openBalance: 0, todayYmd: TODAY }

  it('says to file the release when nothing holds it, as before', () => {
    const t = buildLienTimelineFromDesk('j1', src)
    expect(t.next.words).toBe('Paid — file the release of record.')
    expect(t.next.act).toEqual({ kind: 'release', label: 'File the release ›' })
  })

  it('says the release waits for the check, with the day, and offers no press', () => {
    const t = buildLienTimelineFromDesk('j1', { ...src, releaseHold: { waits: { ymd: '2026-09-30' } } })
    expect(t.next).toMatchObject({ kind: 'release', words: 'Paid. The release waits for the check to clear Sep 30.', tone: 'amber' })
    expect(t.waitingOn).toEqual({ who: 'bank', words: 'the check to clear' })
    expect(t.next.act).toEqual({ kind: 'none', waiting: 'bank' })
    expect(buildLienTimelineFromDesk('j1', { ...src, releaseHold: { waits: { ymd: null } } }).next.words).toBe('Paid. The release waits for the check to clear.')
  })

  it('says to record the payment on a job with nothing open and no payment', () => {
    const t = buildLienTimelineFromDesk('j1', { ...src, releaseHold: { noPayment: true } })
    expect(t.next.words).toBe('No payment is recorded on this job. Record the payment first.')
    expect(t.next.act).toEqual({ kind: 'release', label: 'Open the release of record ›' })
  })

  it('reads no hold while money is still open', () => {
    expect(buildLienTimelineFromDesk('j1', { ...src, openBalance: 900, releaseHold: { waits: { ymd: '2026-09-30' } } }).next.kind).not.toBe('release')
  })
})
