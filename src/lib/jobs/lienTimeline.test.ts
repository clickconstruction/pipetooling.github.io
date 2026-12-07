import { describe, expect, it } from 'vitest'
import { buildLienTimeline, keepDatesWhole, LIEN_KIND_UNKNOWN_WORDS, lienDateWords, lienFirmMoveWords, lienFirmNext, lienFirmWaitingOn, lienLastWorkStepIsStandIn, lienTimelineFoldSummary, lienNoticeOpensOn, lienOpensWords, lienWindowSpan, suitDeadlineFor, type LienTimelineInput } from './lienTimeline'

const TODAY = '2026-09-23'

function base(over: Partial<LienTimelineInput> = {}): LienTimelineInput {
  return {
    todayYmd: TODAY,
    isSub: true,
    propertyKind: 'non_residential',
    lastMonth: '2026-08',
    lastMonthFromCreation: false,
    months: [
      { key: '2026-07', deadline: '2026-10-15', fromCreation: false, outcome: 'open', at: '' },
      { key: '2026-08', deadline: '2026-11-16', fromCreation: false, outcome: 'open', at: '' },
    ],
    noticeState: 'to_draft',
    retainage: null,
    affidavit: null,
    originalContractCompletedOn: null,
    releasedAt: null,
    paid: false,
    ...over,
  }
}

const kinds = (t: ReturnType<typeof buildLienTimeline>) => t.steps.map((s) => `${s.kind}${s.monthKey ? ':' + s.monthKey : ''}=${s.state}`)

describe('a notice whose month is still running (finding 1011)', () => {
  // Work in September, read on Sep 23: the month's notice opens Oct 1 and the desk lists the job from that day.
  const running = base({ lastMonth: '2026-09', months: [{ key: '2026-09', deadline: '2026-12-15', fromCreation: false, outcome: 'open', at: '' }], noticeState: '' })
  it('says when it opens and offers no press to a list that does not hold the job yet', () => {
    const t = buildLienTimeline(running)
    expect(t.next).toMatchObject({ kind: 'none', tone: 'quiet', words: 'Nothing due yet.', aside: 'The Sep notice opens Oct 1. Mail it by Dec 15.', date: '2026-12-15' })
    expect(t.next.act.kind).toBe('none')
    expect(t.waitingOn).toBeNull()
    // The stop itself still says its day and when it opens.
    expect(t.steps.find((s) => s.key === 'notice:2026-09')).toMatchObject({ state: 'due', opensWords: 'opens Oct 1' })
  })
  it('a retainage notice that is due leads, since its list holds the job now', () => {
    const t = buildLienTimeline({ ...running, retainage: { contractEndedOn: '2026-09-10', deadline: '2026-10-12', noticed: false } })
    expect(t.next).toMatchObject({ kind: 'retainage', aside: 'The Sep notice opens Oct 1.' })
    expect(t.next.words).toMatch(/^Send the § 53\.057 retainage notice — /)
    expect(t.next.act).toEqual({ kind: 'retainage', label: 'Send the retainage notice ›' })
  })
  it('reads as before once the month is over, while an earlier month is open, and when the desk hands its step', () => {
    // Oct 1: the window is open.
    expect(buildLienTimeline({ ...running, todayYmd: '2026-10-01' }).next).toMatchObject({ kind: 'notice', words: 'Draft the Sep notice — 75 days.' })
    // August is open already: the notice is the desk's now, and September rides on it.
    const two = buildLienTimeline({ ...running, months: [{ key: '2026-08', deadline: '2026-11-16', fromCreation: false, outcome: 'open', at: '' }, ...running.months] })
    expect(two.next.kind).toBe('notice')
    // The desk says where its paper stands: its word wins.
    expect(buildLienTimeline({ ...running, noticeState: 'to_draft' }).next.kind).toBe('notice')
  })
})

describe('suitDeadlineFor / lienDateWords', () => {
  it('is one year after the filing deadline, weekend-rolled', () => {
    expect(suitDeadlineFor('2026-12-15')).toBe('2027-12-15') // Wednesday
    expect(suitDeadlineFor('2026-11-16')).toBe('2027-11-16') // Tuesday
    expect(suitDeadlineFor('2026-10-15')).toBe('2027-10-15') // Friday
    expect(suitDeadlineFor('2026-01-16')).toBe('2027-01-18') // Sat → Mon
    expect(suitDeadlineFor('')).toBe('')
  })
  it('drops the year inside this year and keeps it otherwise', () => {
    expect(lienDateWords('2026-10-15', TODAY)).toBe('Oct 15')
    expect(lienDateWords('2027-12-15', TODAY)).toBe('Dec 15, 2027')
    expect(lienDateWords('', TODAY)).toBe('')
  })
})

describe('buildLienTimeline — a commercial sub job with two open months (891 Tune 5)', () => {
  const t = buildLienTimeline(base())
  it('draws the path in order with the dates the desk computes', () => {
    expect(kinds(t)).toEqual(['last_work=done', 'notice:2026-07=due', 'notice:2026-08=due', 'retainage=undated', 'affidavit=later', 'serve=later', 'suit=later'])
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['notice:2026-07']!.dateWords).toBe('Oct 15')
    expect(by['notice:2026-07']!.words).toBe('22 days · to draft')
    expect(by['notice:2026-08']!.words).toBe('54 days · on the same notice')
    expect(by['affidavit']!.date).toBe('2026-12-15') // 4th month after Aug
    expect(by['affidavit']!.words).toBe('83 days')
    expect(by['serve']!.dateWords).toBe('+5 days')
    expect(by['suit']!.date).toBe('2027-12-15')
    expect(by['suit']!.dateWords).toBe('Dec 15, 2027')
    expect(by['retainage']!.door).toBe('contract_end')
  })
  it('names the next step as the earliest open notice, in the desk’s verb', () => {
    expect(t.next.kind).toBe('notice')
    expect(t.next.words).toBe('Draft the Jul + Aug notice — 22 days.')
    expect(t.next.tone).toBe('quiet')
    expect(t.todayIndex).toBe(1)
    expect(t.kindUnknown).toBe(false)
    expect(t.lienGone).toBe(false)
  })
})

describe('buildLienTimeline — residential, one month missed and unnoted, the next awaiting approval (273 Dunmere)', () => {
  const t = buildLienTimeline(
    base({
      propertyKind: 'residential',
      months: [
        { key: '2026-07', deadline: '2026-09-15', fromCreation: false, outcome: 'missed', at: '' },
        { key: '2026-08', deadline: '2026-10-15', fromCreation: false, outcome: 'open', at: '' },
      ],
      noticeState: 'awaiting',
    }),
  )
  it('keeps the missed month where it fell and moves nothing', () => {
    expect(kinds(t)).toEqual(['last_work=done', 'notice:2026-07=missed', 'notice:2026-08=due', 'retainage=undated', 'affidavit=later', 'serve=later', 'suit=later'])
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['notice:2026-07']!.words).toBe('window closed · not noted')
    expect(by['notice:2026-08']!.words).toBe('22 days · awaiting approval')
    expect(by['affidavit']!.date).toBe('2026-11-16') // 3rd month after Aug; Nov 15 is a Sunday
    expect(by['suit']!.date).toBe('2027-11-16')
    expect(t.todayIndex).toBe(2)
  })
  it('says approve, and that Jul’s lien is gone but its dollars ride on the letter', () => {
    expect(t.next.words).toBe('Approve the Aug notice — 22 days.')
    expect(t.next.aside).toBe('Jul’s lien is gone; its dollars ride on this notice’s letter, not its form.')
  })
})

describe('buildLienTimeline — every window closed, nothing sent, and the affidavit window closed too (650 AXO Schertz, read Oct 20)', () => {
  const t = buildLienTimeline(
    base({
      todayYmd: '2026-10-20',
      lastMonth: '2026-06',
      months: [{ key: '2026-06', deadline: '2026-09-15', fromCreation: false, outcome: 'missed', at: '' }],
      noticeState: 'to_draft',
    }),
  )
  it('blocks the affidavit and everything after it', () => {
    expect(t.lienGone).toBe(true)
    expect(kinds(t)).toEqual(['last_work=done', 'notice:2026-06=missed', 'retainage=undated', 'affidavit=blocked', 'serve=blocked', 'suit=blocked'])
    expect(t.steps.find((s) => s.kind === 'affidavit')?.words).toBe('blocked · no notice on record')
  })
  it('says the honest thing', () => {
    expect(t.next.kind).toBe('lien_gone')
    expect(t.next.words).toBe('Lien: gone. Money: still owed — chase it in Collections.')
    expect(t.next.aside).toContain('Write the closed window down')
    expect(t.next.tone).toBe('red')
  })
  it('the law firm reads the fact, with no office screen named and no waiting line (punch list #85, item 3)', () => {
    expect(lienFirmNext(t.next)).toEqual({ words: 'The lien window closed with nothing filed. The lien is gone; the money is still owed.', aside: 'The office referred the account to you.' })
    expect(lienFirmWaitingOn(t)).toBeNull()
    expect(t.next.words).toContain('Collections')
    expect(lienFirmMoveWords('ours')).toBe('the office')
    expect(lienFirmMoveWords('counsel')).toBe('you')
    expect(lienFirmMoveWords('gc')).toBe('the GC')
  })
  it('once someone notes the miss, the aside goes quiet', () => {
    const noted = buildLienTimeline(base({ todayYmd: '2026-10-20', lastMonth: '2026-06', months: [{ key: '2026-06', deadline: '2026-09-15', fromCreation: false, outcome: 'missed', at: '2026-09-21T15:00:00Z' }] }))
    expect(noted.next.aside).toBe('')
    expect(noted.steps.find((s) => s.kind === 'notice')?.words).toBe('window closed · noted')
  })
})

describe('buildLienTimeline — every window closed unsent while the affidavit window is still open: the late notice (v2.4708, 890 Dunmere Mallin read Oct 6)', () => {
  // The owner's reading of 2026-10-06, against counsel's 2026-09-22 memo (answer 6): a late § 53.056 notice still carries the affidavit.
  const late = buildLienTimeline(base({ todayYmd: '2026-10-06', propertyKind: 'residential', lastMonth: '2026-07', months: [{ key: '2026-07', deadline: '2026-09-15', fromCreation: false, outcome: 'missed', at: '' }], noticeState: '' }))
  it('the lien is not gone; the affidavit is due, waiting on the late notice', () => {
    expect(late.lienGone).toBe(false)
    expect(kinds(late)).toEqual(['last_work=done', 'notice:2026-07=missed', 'retainage=undated', 'affidavit=due', 'serve=later', 'suit=later'])
    const a = late.steps.find((s) => s.kind === 'affidavit')!
    expect(a.words).toBe('9 days · send the late notice first')
    expect(a.opensWords).toBe('opens when the late notice is mailed')
    expect(a.dateWords).toBe('Oct 15')
    expect(late.steps.find((s) => s.kind === 'notice')?.words).toBe('window closed · not noted')
  })
  it('Next says to send it late, then file; Waiting on is us; the Windows aside still speaks', () => {
    expect(late.next.kind).toBe('late_notice')
    expect(late.next.words).toBe('Send the Jul notice late, then file the affidavit — 9 days.')
    expect(late.next.aside).toBe('The notice window closed; the affidavit can still be filed by Oct 15.')
    expect(late.next.tone).toBe('amber')
    expect(late.waitingOn).toEqual({ who: 'ours', words: 'the late notice, then the affidavit by Oct 15' })
    expect(late.windowsAside).toContain('the lien can be filed any day until Oct 15')
    expect(lienFirmNext(late.next).words).toBe(late.next.words)
  })
  it('once the affidavit window closes too, the lien is gone as before', () => {
    const gone = buildLienTimeline(base({ todayYmd: '2026-10-20', propertyKind: 'residential', lastMonth: '2026-07', months: [{ key: '2026-07', deadline: '2026-09-15', fromCreation: false, outcome: 'missed', at: '' }], noticeState: '' }))
    expect(gone.lienGone).toBe(true)
    expect(gone.next.kind).toBe('lien_gone')
  })
})

describe('buildLienTimeline — unknown kind, dated from creation, owner missing (864 Michael Palvern)', () => {
  const t = buildLienTimeline(
    base({
      propertyKind: '',
      // A kind not set dates as residential (v2.5031): August's notice closes Oct 15, the affidavit Nov 15 (a Sunday, so Nov 16).
      lastMonth: '2026-08',
      lastMonthFromCreation: true,
      months: [{ key: '2026-08', deadline: '2026-10-15', fromCreation: true, outcome: 'open', at: '' }],
      noticeState: 'needs_owner',
    }),
  )
  it('shows residential dates, the earlier ones, and says the kind is unknown', () => {
    expect(t.kindUnknown).toBe(true)
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['last_work']!.words).toBe('dated from the job’s creation · no clock hours')
    expect(by['notice:2026-08']!.words).toBe('22 days · owner of record missing · dated from creation')
    expect(by['affidavit']!.date).toBe('2026-11-16')
    expect(t.next.words).toBe('Find the owner, then send the Aug notice — 22 days.')
  })
})

describe('buildLienTimeline — the tail after filing', () => {
  const filed = base({
    lastMonth: '2026-03',
    months: [
      { key: '2026-02', deadline: '2026-05-15', fromCreation: false, outcome: 'sent', at: '2026-05-12T16:00:00Z' },
      { key: '2026-03', deadline: '2026-06-15', fromCreation: false, outcome: 'sent', at: '2026-06-12T16:00:00Z' },
    ],
    noticeState: '',
    affidavit: { deadline: '2026-07-15', filedAt: '2026-07-14', recordingNumber: '2026-0412', county: 'Comal', servedAt: null, serveDue: '2026-07-20', missingGates: [] },
  })
  it('names the filing’s county once, however it was typed (finding 877)', () => {
    const words = (county: string) => buildLienTimeline({ ...filed, affidavit: { ...filed.affidavit!, county } }).steps.find((st) => st.kind === 'affidavit')?.words
    expect(words('Comal')).toBe('#2026-0412 · Comal County')
    expect(words('Comal County')).toBe('#2026-0412 · Comal County')
  })
  it('asks for service first when the copy has not gone', () => {
    const t = buildLienTimeline(filed)
    expect(kinds(t)).toEqual(['last_work=done', 'notice:2026-02=done', 'notice:2026-03=done', 'affidavit=done', 'serve=missed', 'hold=undated', 'suit=later', 'release=later'])
    expect(t.next.kind).toBe('serve')
    expect(t.next.words).toBe('Serve the filed affidavit — overdue.')
    expect(t.next.tone).toBe('red')
  })
  it('once served, the year runs and counsel is named 90 days out', () => {
    const t = buildLienTimeline({ ...filed, affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['serve']!.dateWords).toBe('served Jul 16')
    expect(by['serve']!.words).toBe('2 days')
    expect(by['suit']!.date).toBe('2027-07-15')
    expect(by['suit']!.words).toBe('295 days · counsel by Apr 16, 2027')
    expect(by['release']!.state).toBe('later')
    expect(t.next.kind).toBe('suit')
    expect(t.next.words).toBe('Nothing due. Paid → file the release. Unpaid by Apr 16, 2027 → counsel on the suit.')
    expect(t.todayIndex).toBe(5) // last work, two notices, the affidavit, the service
  })
  it('inside 90 days the suit step is due and the tone is amber', () => {
    const t = buildLienTimeline({ ...filed, todayYmd: '2027-05-01', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(t.steps.find((s) => s.kind === 'suit')?.state).toBe('due')
    expect(t.next.tone).toBe('amber')
  })
  it('past the suit day the path leads with the lapse, served or not (finding 1008)', () => {
    // The suit day is Jul 15, 2027. The copies were never recorded as served.
    const unserved = buildLienTimeline({ ...filed, todayYmd: '2027-07-20' })
    expect(unserved.steps.find((s) => s.kind === 'suit')?.state).toBe('missed')
    expect(unserved.next).toMatchObject({ kind: 'suit', tone: 'red', date: '2027-07-15', words: 'The year to sue has run — talk to counsel.', aside: 'Its copies were never recorded as served. The office says what happened to it on the Lien desk, under Suit day passed.' })
    // No press for a mailing, and nobody is told the copies are what we wait on.
    expect(unserved.next.act.kind).toBe('none')
    expect(unserved.waitingOn).toEqual({ who: 'counsel', words: 'the suit — the year has run' })
    expect(JSON.stringify(unserved.next)).not.toContain('Serve the filed affidavit')
    // Served: the same lead, with the door's words and no word on the copies.
    const served = buildLienTimeline({ ...filed, todayYmd: '2027-07-20', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(served.next).toMatchObject({ kind: 'suit', words: 'The year to sue has run — talk to counsel.', aside: 'The office says what happened to it on the Lien desk, under Suit day passed.' })
    // The day before the suit day runs out, an unserved lien still asks for its copies.
    expect(buildLienTimeline({ ...filed, todayYmd: '2027-07-15' }).next.kind).toBe('serve')
    // Paid wins over the lapse: the release is what the path owes.
    expect(buildLienTimeline({ ...filed, todayYmd: '2027-07-20', paid: true }).next.kind).toBe('release')
  })
  it('paid by a check the bank has not cleared: the path says the release waits and for whom, and does not say to file it (v2.9092)', () => {
    const served = { ...filed, paid: true, todayYmd: '2026-11-30', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } }
    const waits = buildLienTimeline({ ...served, releaseWaits: { ymd: '2026-12-02' } })
    expect(waits.next).toMatchObject({ kind: 'release', words: 'Paid. The release waits for the check to clear Dec 2.', tone: 'amber', date: '2026-12-02', daysLeft: 2 })
    expect(waits.next.aside).toBe('A check can still come back until the bank clears it. A leader, a controller or a dev can release it sooner.')
    expect(waits.waitingOn).toEqual({ who: 'bank', words: 'the check to clear' })
    const stop = waits.steps.find((s) => s.kind === 'release')!
    expect([stop.state, stop.date, stop.words, stop.move]).toEqual(['later', '2026-12-02', 'paid · waits for the check to clear', 'bank'])
    // No day yet: the bank is still being asked, or it has not posted the check.
    const noDay = buildLienTimeline({ ...served, releaseWaits: { ymd: null } })
    expect(noDay.next.words).toBe('Paid. The release waits for the check to clear.')
    expect(noDay.steps.find((s) => s.kind === 'release')!.dateWords).toBe('when the check clears')
    // Nothing waits: as before.
    const owed = buildLienTimeline({ ...served, releaseWaits: null })
    expect(owed.next.words).toBe('Paid — file the release of record.')
    expect(owed.waitingOn).toEqual({ who: 'ours', words: 'the release of record to be filed' })
    // Unpaid, the fact is not read.
    expect(buildLienTimeline({ ...served, paid: false, releaseWaits: { ymd: '2026-12-02' } }).next.kind).not.toBe('release')
  })
  it('nothing open and no payment on the job: the path asks for the payment, and does not say to file the release (punch list #477, finding 810)', () => {
    const served = { ...filed, paid: true, todayYmd: '2026-11-30', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } }
    const none = buildLienTimeline({ ...served, releaseNoPayment: true })
    expect(none.next).toMatchObject({ kind: 'release', words: 'No payment is recorded on this job. Record the payment first.', tone: 'amber', date: '', daysLeft: null })
    expect(none.next.act).toEqual({ kind: 'release', label: 'Open the release of record ›' })
    expect(none.waitingOn).toEqual({ who: 'ours', words: 'the payment to be recorded' })
    const stop = none.steps.find((s) => s.kind === 'release')!
    expect([stop.state, stop.dateWords, stop.words, stop.move]).toEqual(['later', 'when a payment is recorded', 'no payment recorded', 'ours'])
    // A saved release is the county's to stamp, and money still open reads unpaid: the fact is not read for either.
    expect(buildLienTimeline({ ...served, releaseNoPayment: true, releaseSavedAt: '2026-11-28' }).next.act).toEqual({ kind: 'release', label: 'Record the county’s stamp ›' })
    expect(buildLienTimeline({ ...served, paid: false, releaseNoPayment: true }).next.kind).not.toBe('release')
  })
  it('nothing open, no payment and the copies not served: the copies come first, with their day (card #479, run 24)', () => {
    const owed = buildLienTimeline({ ...filed, paid: true, releaseNoPayment: true })
    const serve = owed.steps.find((s) => s.kind === 'serve')!
    expect(owed.next.kind).toBe('serve')
    expect(owed.next.words).toBe(`Serve the filed affidavit — ${serve.state === 'missed' ? 'overdue' : `by ${serve.dateWords}`}.`)
    expect(owed.next.date).toBe(serve.date)
    expect(owed.next.aside).toBe('A copy to the owner and the GC within five days of filing (§ 53.055). No payment is recorded on this job, so the release waits on one.')
    expect(owed.waitingOn).toEqual({ who: 'ours', words: 'the filed affidavit to be served' })
    // Served, the line asks for the payment, as before.
    const served = buildLienTimeline({ ...filed, paid: true, releaseNoPayment: true, affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(served.next.words).toBe('No payment is recorded on this job. Record the payment first.')
  })
  it('paid and filed asks for the release; released stops the clock', () => {
    const paid = buildLienTimeline({ ...filed, paid: true, affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(paid.next.kind).toBe('release')
    expect(paid.steps.find((s) => s.kind === 'release')?.state).toBe('due')
    const released = buildLienTimeline({ ...filed, paid: true, releasedAt: '2026-09-01', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(released.next.words).toBe('Released Sep 1 — the clock stopped.')
    expect(released.steps.find((s) => s.kind === 'suit')?.state).toBe('done')
  })
  it('a release that is saved and not recorded is not released (finding 809)', () => {
    const saved = buildLienTimeline({ ...filed, paid: true, releaseSavedAt: '2026-08-28', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(saved.next).toMatchObject({ kind: 'release', tone: 'green', words: 'The release was made Aug 28. Sign it before a notary. Then record it at the county.' })
    expect(saved.next.act).toEqual({ kind: 'release', label: 'Record the county’s stamp ›' })
    expect(saved.steps.find((s) => s.kind === 'release')).toMatchObject({ state: 'due', words: 'saved Aug 28 · record it at the county', move: 'ours' })
    // The lien stands on the county's record: the suit stop keeps counting.
    expect(saved.steps.find((s) => s.kind === 'suit')?.words).not.toContain('released')
    expect(saved.waitingOn).toEqual({ who: 'ours', words: 'the release to be recorded at the county' })
    // Money open again, or a release let go with money open: the path says so and points at Payoffs.
    const owing = buildLienTimeline({ ...filed, paid: false, releaseSavedAt: '2026-08-28', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    expect(owing.next).toMatchObject({ kind: 'release', tone: 'amber', words: 'The release was made Aug 28. The bills show money still open.' })
    // The county's day wins over the saved day.
    expect(buildLienTimeline({ ...filed, paid: true, releasedAt: '2026-09-01', releaseSavedAt: '2026-08-28' }).next.words).toBe('Released Sep 1 — the clock stopped.')
  })
  it('a held release on another lien is counted on the Release stop of the lien the path follows (finding 1013)', () => {
    const unpaid = { ...filed, paid: false, affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } }
    // This lien has no release and the bills owe: the stop says when paid, the owner's move.
    expect(buildLienTimeline(unpaid).steps.find((s) => s.kind === 'release')).toMatchObject({ state: 'later', dateWords: 'when paid', words: 'release of record' })
    const one = buildLienTimeline({ ...unpaid, releasesHeldElsewhere: 1 }).steps.find((s) => s.kind === 'release')
    expect(one).toMatchObject({ state: 'later', dateWords: 'when the payment is recorded', words: '1 saved on another lien · held', move: 'ours', daysLeft: null })
    expect(buildLienTimeline({ ...unpaid, releasesHeldElsewhere: 2 }).steps.find((s) => s.kind === 'release')?.words).toBe('2 saved on other liens · held')
    // The head still follows this lien: the count changes the stop alone.
    expect(buildLienTimeline({ ...unpaid, releasesHeldElsewhere: 1 }).next).toEqual(buildLienTimeline(unpaid).next)
    // This lien's own release speaks for itself, and a paid job holds nothing.
    expect(buildLienTimeline({ ...unpaid, releaseSavedAt: '2026-08-28', releaseHeld: true, releasesHeldElsewhere: 1 }).steps.find((s) => s.kind === 'release')?.words).toBe('saved Aug 28 · held')
    expect(buildLienTimeline({ ...unpaid, paid: true, releasesHeldElsewhere: 1 }).steps.find((s) => s.kind === 'release')?.words).toBe('paid · file the release of record')
  })
  it('a saved release that is held says the hold on the stop, the wait line and the press (finding 1006)', () => {
    const base = { ...filed, paid: false, releaseSavedAt: '2026-08-28', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } }
    const held = buildLienTimeline({ ...base, releaseHeld: true })
    // The tab's and Payoffs' own words: nothing on the path says to sign it or record it.
    expect(held.next).toMatchObject({ kind: 'release', tone: 'amber', words: 'The release was made Aug 28. It is held. Do not sign it or record it yet.', aside: 'Money is open on this job’s bills again. Record the payment first.' })
    expect(held.next.act).toEqual({ kind: 'release', label: 'Open the release of record ›' })
    expect(held.steps.find((s) => s.kind === 'release')).toMatchObject({ state: 'later', dateWords: 'when the payment is recorded', words: 'saved Aug 28 · held', daysLeft: null })
    expect(held.waitingOn).toEqual({ who: 'ours', words: 'the payment to be recorded' })
    expect(JSON.stringify(held)).not.toContain('record it at the county')
    expect(JSON.stringify(held)).not.toContain('to be recorded at the county')
    // Let go with money open on a reason: not held, so the county's day is still what the path owes.
    const letGo = buildLienTimeline(base)
    expect(letGo.steps.find((s) => s.kind === 'release')?.words).toBe('saved Aug 28 · record it at the county')
    expect(letGo.next.act).toEqual({ kind: 'release', label: 'Record the county’s stamp ›' })
    // The county's day wins over a hold: a recorded release is never held.
    expect(buildLienTimeline({ ...base, releaseHeld: true, releasedAt: '2026-09-01' }).next.words).toBe('Released Sep 1 — the clock stopped.')
  })
  it('the § 53.101 hold dates from the original contract’s completion once known', () => {
    const t = buildLienTimeline({ ...filed, originalContractCompletedOn: '2026-08-31', affidavit: { ...filed.affidavit!, servedAt: '2026-07-16' } })
    const hold = t.steps.find((s) => s.kind === 'hold')!
    expect(hold.date).toBe('2026-09-30')
    expect(hold.state).toBe('later')
  })
})

describe('buildLienTimeline — the retainage clock once the contract-end date exists (#33 §1)', () => {
  it('dates the § 53.057 step and makes it the next step when no notice is open', () => {
    const t = buildLienTimeline(
      base({
        months: [{ key: '2026-08', deadline: '2026-11-16', fromCreation: false, outcome: 'sent', at: '2026-09-20T12:00:00Z' }],
        noticeState: '',
        retainage: { contractEndedOn: '2026-09-10', deadline: '2026-10-12', noticed: false },
      }),
    )
    const r = t.steps.find((s) => s.kind === 'retainage')!
    expect(r.state).toBe('due')
    expect(r.words).toBe('19 days · contract ended Sep 10')
    expect(t.next.kind).toBe('retainage')
    expect(t.next.words).toBe('Send the § 53.057 retainage notice — 19 days.')
  })
})

describe('buildLienTimeline — an original contractor and a held notice', () => {
  it('needs no monthly notice and goes straight to the affidavit', () => {
    const t = buildLienTimeline(base({ isSub: false, months: [], noticeState: '' }))
    expect(kinds(t)).toEqual(['last_work=done', 'notice=done', 'retainage=undated', 'affidavit=due', 'serve=later', 'suit=later'])
    expect(t.next.kind).toBe('affidavit')
    expect(t.next.words).toBe('File the affidavit — 83 days.')
  })
  it('a held notice says when it re-asks', () => {
    const t = buildLienTimeline(base({ noticeState: 'held', holdUntil: '2026-10-12' }))
    expect(t.next.words).toBe('Held — the Jul + Aug notice re-asks Oct 12; mail by Oct 15.')
    expect(t.steps.find((s) => s.key === 'notice:2026-07')?.words).toBe('22 days · held · re-asks Oct 12')
  })
  it('with open work months on the job, the path still skips the notice: the affidavit, or the retainage notice when the contract-end day is set (v2.6102, punch list #213)', () => {
    // base() carries two open months (Jul and Aug) the window adapter folds from a direct job's approved sessions.
    const t = buildLienTimeline(base({ isSub: false, noticeState: '' }))
    expect(kinds(t)).toEqual(['last_work=done', 'notice=done', 'retainage=undated', 'affidavit=due', 'serve=later', 'suit=later'])
    expect(t.steps.find((s) => s.kind === 'notice')?.words).toBe('not required · contracted with the owner')
    expect(t.next).toMatchObject({ kind: 'affidavit', words: 'File the affidavit — 83 days.' })
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the affidavit to be filed' })
    expect(t.windowsAside).toBe('')
    expect(lienTimelineFoldSummary(t).closed).toBe('')
    const dated = buildLienTimeline(base({ isSub: false, noticeState: '', retainage: { contractEndedOn: '2026-09-10', deadline: '2026-10-12', noticed: false } }))
    expect(dated.next).toMatchObject({ kind: 'retainage', words: 'Send the § 53.057 retainage notice — 19 days.' })
    expect(dated.waitingOn?.words).toBe('the § 53.057 retainage notice to be sent')
    // A closed month on a direct job is no lien gone and no closed window: the notice was never required.
    const closed = buildLienTimeline(base({ isSub: false, noticeState: '', months: [{ key: '2026-05', deadline: '2026-08-17', fromCreation: false, outcome: 'missed', at: '' }] }))
    expect(closed.lienGone).toBe(false)
    expect(closed.next.kind).toBe('affidavit')
    expect(lienTimelineFoldSummary(closed).closed).toBe('')
  })
})

describe('first days — Steps · Windows (v2.3815, punch list #42)', () => {
  it('a month’s notice opens the 1st of the next month, December into January', () => {
    expect(lienNoticeOpensOn('2026-07')).toBe('2026-08-01')
    expect(lienNoticeOpensOn('2026-12')).toBe('2027-01-01')
    expect(lienNoticeOpensOn('')).toBe('')
  })
  it('says open since once the day has come, opens before it', () => {
    expect(lienOpensWords('2026-08-01', TODAY)).toBe('open since Aug 1')
    expect(lienOpensWords('2026-09-23', TODAY)).toBe('open since Sep 23')
    expect(lienOpensWords('2026-10-01', TODAY)).toBe('opens Oct 1')
    expect(lienOpensWords('', TODAY)).toBe('')
  })
  it('measures a window and how much of it is gone', () => {
    // J473's July notice on 2026-09-24: Aug 1 → Oct 15, 75 days, 54 gone.
    expect(lienWindowSpan('2026-08-01', '2026-10-15', '2026-09-24')).toEqual({ opensOn: '2026-08-01', closesOn: '2026-10-15', totalDays: 75, usedDays: 54, leftDays: 21 })
    expect(lienWindowSpan('2026-10-01', '2026-12-15', TODAY)?.usedDays).toBe(0)
    expect(lienWindowSpan('2026-04-01', '2026-06-15', TODAY)?.leftDays).toBe(0)
    expect(lienWindowSpan('', '2026-06-15', TODAY)).toBeNull()
    expect(lienWindowSpan('2026-07-01', '2026-06-15', TODAY)).toBeNull()
  })
  it('open notices carry their first day; the lien waits on the notice', () => {
    const t = buildLienTimeline(base())
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['notice:2026-07']!.opensOn).toBe('2026-08-01')
    expect(by['notice:2026-07']!.opensWords).toBe('open since Aug 1')
    expect(by['notice:2026-08']!.opensWords).toBe('open since Sep 1')
    expect(by['affidavit']!.opensOn).toBe('')
    expect(by['affidavit']!.opensWords).toBe('opens when the notice is mailed')
    expect(by['serve']!.opensWords ?? '').toBe('')
    expect(t.windowsAside).toBe('Once it is mailed, the lien can be filed any day until Dec 15. Filing it is the leader’s call.')
    expect(t.todayYmd).toBe(TODAY)
  })
  it('the old words stay as they were — the first day is a field of its own', () => {
    const by = Object.fromEntries(buildLienTimeline(base()).steps.map((s) => [s.key, s]))
    expect(by['notice:2026-07']!.words).toBe('22 days · to draft')
    expect(by['affidavit']!.words).toBe('83 days')
  })
  it('once a notice is sent, the lien is open from its send day', () => {
    const t = buildLienTimeline(base({ months: [
      { key: '2026-07', deadline: '2026-10-15', fromCreation: false, outcome: 'sent', at: '2026-09-10T15:00:00Z' },
      { key: '2026-08', deadline: '2026-11-16', fromCreation: false, outcome: 'open', at: '' },
    ] }))
    const by = Object.fromEntries(t.steps.map((s) => [s.key, s]))
    expect(by['notice:2026-07']!.opensWords).toBe('')
    expect(by['affidavit']!.opensOn).toBe('2026-09-10')
    expect(by['affidavit']!.opensWords).toBe('open since Sep 10')
  })
  it('a closed month keeps its first day for the Windows view but no line on Steps', () => {
    const t = buildLienTimeline(base({ months: [
      { key: '2026-03', deadline: '2026-06-15', fromCreation: false, outcome: 'missed', at: '' },
      { key: '2026-08', deadline: '2026-11-16', fromCreation: false, outcome: 'open', at: '' },
    ] }))
    const march = t.steps.find((s) => s.key === 'notice:2026-03')!
    expect(march.opensOn).toBe('2026-04-01')
    expect(march.opensWords).toBe('')
  })
  it('an original contractor’s lien opens the month after the last month worked', () => {
    const t = buildLienTimeline(base({ isSub: false, months: [] }))
    const aff = t.steps.find((s) => s.kind === 'affidavit')!
    expect(aff.opensOn).toBe('2026-09-01')
    expect(aff.opensWords).toBe('open since Sep 1')
    expect(t.windowsAside).toBe('')
  })
  it('a dated retainage clock opens the day our contract ended', () => {
    const t = buildLienTimeline(base({ retainage: { contractEndedOn: '2026-09-10', deadline: '2026-10-12', noticed: false } }))
    const r = t.steps.find((s) => s.kind === 'retainage')!
    expect(r.opensOn).toBe('2026-09-10')
    expect(r.opensWords).toBe('open since Sep 10')
  })
})

describe('buildLienTimeline — the demand letter on the strip, whose move it is (v2.3877, punch list #32)', () => {
  const sentBoth = (over: Partial<LienTimelineInput> = {}) =>
    base({
      lastMonth: '2026-07',
      months: [
        { key: '2026-06', deadline: '2026-09-15', fromCreation: false, outcome: 'sent', at: '2026-08-14T15:00:00Z' },
        { key: '2026-07', deadline: '2026-10-15', fromCreation: false, outcome: 'sent', at: '2026-09-12T15:00:00Z' },
      ],
      noticeState: 'sent',
      ...over,
    })
  const letter = (over: Partial<NonNullable<LienTimelineInput['demandLetters']>[number]> = {}) => ({ sentAt: '2026-09-14T16:00:00Z', deadlineDate: '2026-09-28', amount: 8940, openRemaining: 8940, debtorParty: 'gc', ...over })

  it('draws nothing when the caller loaded no letters, and every live step carries a move', () => {
    const t = buildLienTimeline(sentBoth())
    expect(t.steps.some((s) => s.kind === 'demand')).toBe(false)
    expect(t.steps.map((s) => `${s.key}=${s.move ?? '-'}`)).toEqual(['last_work=-', 'notice:2026-06=-', 'notice:2026-07=-', 'retainage=ours', 'affidavit=ours', 'serve=ours', 'suit=counsel'])
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the affidavit to be filed' })
  })

  it('a sent letter with a reply owed sits by its date between the notice and the affidavit, the GC’s move, and Waiting on names it', () => {
    const t = buildLienTimeline(sentBoth({ demandLetters: [letter()] }))
    const keys = t.steps.map((s) => s.key)
    expect(keys.indexOf('demand')).toBeGreaterThan(keys.indexOf('notice:2026-07'))
    expect(keys.indexOf('demand')).toBeLessThan(keys.indexOf('affidavit'))
    const d = t.steps.find((s) => s.kind === 'demand')!
    expect(d).toMatchObject({ label: 'Demand letter', date: '2026-09-28', dateWords: 'reply by Sep 28', state: 'due', words: '5 days · sent Sep 14 · $8,940', daysLeft: 5, move: 'gc' })
    expect(t.waitingOn).toEqual({ who: 'gc', words: 'a reply to the Sep 14 demand letter by Sep 28 · $8,940' })
    expect(t.next.kind).toBe('affidavit')
    expect(t.todayIndex).toBe(2) // last work and June; July's node is dated on its Oct 15 deadline, as before
  })

  it('past its date with money open it is missed, the move comes back to us, and the fee clock line says so', () => {
    const t = buildLienTimeline(sentBoth({ todayYmd: '2026-10-01', demandLetters: [letter()] }))
    const d = t.steps.find((s) => s.kind === 'demand')!
    expect(d).toMatchObject({ state: 'missed', dateWords: 'Sep 28', words: 'overdue 3 days · the fee clock runs', move: 'ours' })
    expect(t.waitingOn).toEqual({ who: 'ours', words: 'the GC’s reply date passed — the move came back to us' })
    expect(t.todayIndex).toBe(2)
  })

  it('paid closes it like a notice; no reply date leaves it undated and never nags; a voided or unsent letter is not a step; the newest sent letter wins', () => {
    const paid = buildLienTimeline(sentBoth({ demandLetters: [letter({ openRemaining: 0, paidAt: '2026-10-03' })], todayYmd: '2026-10-06', paid: true }))
    expect(paid.steps.find((s) => s.kind === 'demand')).toMatchObject({ state: 'done', dateWords: 'paid Oct 3', words: '$8,940 · in full', move: null })
    const undated = buildLienTimeline(sentBoth({ demandLetters: [letter({ deadlineDate: null })] }))
    expect(undated.steps.find((s) => s.kind === 'demand')).toMatchObject({ state: 'undated', dateWords: 'sent Sep 14', words: 'no reply date · $8,940' })
    expect(undated.waitingOn).toEqual({ who: 'ours', words: 'the affidavit to be filed' })
    const none = buildLienTimeline(sentBoth({ demandLetters: [letter({ sentAt: '' })] }))
    expect(none.steps.some((s) => s.kind === 'demand')).toBe(false)
    const two = buildLienTimeline(sentBoth({ demandLetters: [letter({ sentAt: '2026-08-01T00:00:00Z', deadlineDate: '2026-08-15', amount: 100 }), letter({ debtorParty: 'owner' })] }))
    expect(two.steps.filter((s) => s.kind === 'demand')).toHaveLength(1)
    expect(two.steps.find((s) => s.kind === 'demand')).toMatchObject({ words: '5 days · sent Sep 14 · $8,940', move: 'owner' })
  })

  it('the moves and the Waiting-on line down the path: the open notice, the hold, the suit, the release', () => {
    const open = buildLienTimeline(base({ noticeState: 'needs_owner' }))
    expect(open.steps.find((s) => s.key === 'notice:2026-07')?.move).toBe('ours')
    expect(open.waitingOn).toEqual({ who: 'ours', words: 'the owner’s name for the notice' })
    const filed = base({
      todayYmd: '2026-08-01',
      lastMonth: '2026-03',
      months: [{ key: '2026-03', deadline: '2026-06-15', fromCreation: false, outcome: 'sent', at: '2026-05-20T15:00:00Z' }],
      noticeState: 'sent',
      affidavit: { deadline: '2026-07-15', filedAt: '2026-07-14', recordingNumber: '2026-0412', county: 'Comal', servedAt: '2026-07-16', serveDue: '2026-07-19', missingGates: [] },
    })
    const tail = buildLienTimeline(filed)
    expect(tail.steps.map((s) => `${s.key}=${s.move ?? '-'}`)).toEqual(['last_work=-', 'notice:2026-03=-', 'affidavit=-', 'serve=-', 'hold=owner', 'suit=counsel', 'release=gc'])
    expect(tail.waitingOn).toEqual({ who: 'gc', words: 'payment · counsel on the suit by Apr 16, 2027' })
    const paid = buildLienTimeline({ ...filed, paid: true })
    expect(paid.steps.find((s) => s.kind === 'release')?.move).toBe('ours')
    expect(paid.waitingOn).toEqual({ who: 'ours', words: 'the release of record to be filed' })
    const released = buildLienTimeline({ ...filed, paid: true, releasedAt: '2026-09-01' })
    expect(released.waitingOn).toBeNull()
    const original = buildLienTimeline({ ...filed, isSub: false, months: [], noticeState: '' })
    expect(original.steps.find((s) => s.kind === 'release')?.move).toBe('owner')
  })
})

describe('the strip folds consecutive closed months into one node (v2.4111)', () => {
  const closed = (key: string, deadline: string, at = '2026-09-21T15:00:00Z') => ({ key, deadline, fromCreation: false, outcome: 'missed' as const, at })
  it('four closed months, all noted → one node: the cite, the run, the count, the state; the months ride along', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-09', months: [closed('2026-05', '2026-08-17'), closed('2026-06', '2026-09-15'), closed('2026-07', '2026-09-15'), closed('2026-08', '2026-09-15'), { key: '2026-09', deadline: '2026-10-15', fromCreation: false, outcome: 'open', at: '' }] }))
    const fold = t.steps.find((s) => s.fold)!
    expect(fold).toMatchObject({ kind: 'notice', key: 'notice-fold:2026-05:2026-08', label: '§ 53.056 · May–Aug', state: 'missed', dateWords: '4 windows closed', words: 'all noted', daysLeft: null, move: null })
    expect(fold.fold).toMatchObject({ count: 4, noted: 4, unnoted: 0, unknown: 0, fromMonthKey: '2026-05', toMonthKey: '2026-08' })
    expect(fold.fold!.steps.map((s) => s.monthKey)).toEqual(['2026-05', '2026-06', '2026-07', '2026-08'])
    expect(kinds(t)).toEqual(['last_work=done', 'notice=missed', 'notice:2026-09=due', 'retainage=undated', 'affidavit=later', 'serve=later', 'suit=later'])
    expect(t.todayIndex).toBe(2) // last work + the fold are past
  })
  it('one month not noted keeps its voice inside the fold', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-08', months: [closed('2026-05', '2026-08-17'), closed('2026-06', '2026-09-15'), closed('2026-07', '2026-09-15'), closed('2026-08', '2026-09-15', '')] }))
    const fold = t.steps.find((s) => s.fold)!
    expect(fold.words).toBe('3 noted · 1 to note')
    expect(fold.fold).toMatchObject({ noted: 3, unnoted: 1 })
  })
  it('a single closed month, a skipped month or a sent month between closed months do not fold', () => {
    const one = buildLienTimeline(base({ lastMonth: '2026-06', months: [closed('2026-06', '2026-09-15')] }))
    expect(one.steps.some((s) => s.fold)).toBe(false)
    const broken = buildLienTimeline(base({ lastMonth: '2026-08', months: [closed('2026-05', '2026-08-17'), { key: '2026-06', deadline: '2026-09-15', fromCreation: false, outcome: 'sent', at: '2026-09-01T15:00:00Z' }, closed('2026-07', '2026-09-15'), { key: '2026-08', deadline: '2026-09-15', fromCreation: false, outcome: 'skipped', at: '2026-09-20T15:00:00Z' }] }))
    expect(broken.steps.filter((s) => s.kind === 'notice').map((s) => `${s.monthKey}=${s.words}`)).toEqual(['2026-05=window closed · noted', '2026-06=sent Sep 1', '2026-07=window closed · noted', '2026-08=skipped on purpose'])
  })
  it('the Lien window without desk items folds too, and says only that the windows closed', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-07', months: [{ ...closed('2026-05', '2026-08-17', ''), noteUnknown: true }, { ...closed('2026-06', '2026-09-15', ''), noteUnknown: true }] }))
    const fold = t.steps.find((s) => s.fold)!
    expect(fold.words).toBe('window closed')
    expect(fold.fold).toMatchObject({ count: 2, unknown: 2 })
  })
})

describe('the Lien window’s folded strip on a phone (v2.4398)', () => {
  const closed = (key: string, deadline: string, at = '2026-09-21T15:00:00Z') => ({ key, deadline, fromCreation: false, outcome: 'missed' as const, at })
  const open = (key: string, deadline: string) => ({ key, deadline, fromCreation: false, outcome: 'open' as const, at: '' })
  it('one closed month and an open one: the Next sentence whole, who we wait on, and the closed window', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-09', months: [closed('2026-06', '2026-09-15'), open('2026-07', '2026-10-15')], noticeState: 'to_draft' }))
    const f = lienTimelineFoldSummary(t)
    expect(f.next).toBe(t.next.words)
    expect(f.tone).toBe(t.next.tone)
    expect(f.waitingOn).toBe('waiting on us')
    expect(f.closed).toBe('1 window closed')
  })
  it('a folded node counts every month it holds', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-09', months: [closed('2026-05', '2026-08-17'), closed('2026-06', '2026-09-15'), closed('2026-07', '2026-09-15'), open('2026-09', '2026-10-15')] }))
    expect(t.steps.some((s) => s.fold)).toBe(true)
    expect(lienTimelineFoldSummary(t).closed).toBe('3 windows closed')
  })
  it('nothing closed and nobody waited on: both are empty, never a zero', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-09', months: [open('2026-09', '2026-12-15')] }))
    const f = lienTimelineFoldSummary({ ...t, waitingOn: null })
    expect(f.closed).toBe('')
    expect(f.waitingOn).toBe('')
  })
  it('a month skipped on purpose is not a closed window', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-09', months: [{ key: '2026-08', deadline: '2026-09-15', fromCreation: false, outcome: 'skipped', at: '2026-09-01T15:00:00Z' }, open('2026-09', '2026-10-15')] }))
    expect(lienTimelineFoldSummary(t).closed).toBe('')
  })
  it('carries the aside and the unknown-kind warning as notes', () => {
    const gone = buildLienTimeline(base({ lastMonth: '2026-06', months: [closed('2026-06', '2026-09-15', '')], noticeState: 'to_draft' }))
    expect(lienTimelineFoldSummary(gone).notes).toEqual([gone.next.aside])
    const unknown = buildLienTimeline(base({ propertyKind: '', lastMonth: '2026-09', months: [open('2026-09', '2026-10-15')] }))
    expect(unknown.kindUnknown).toBe(true)
    expect(lienTimelineFoldSummary(unknown).notes).toContain(LIEN_KIND_UNKNOWN_WORDS)
  })
})

describe('keepDatesWhole (v2.4633)', () => {
  it('binds the month to its day, the day to its year, and a month to its year; the words around them still wrap', () => {
    expect(keepDatesWhole('open since Aug 1')).toBe('open since Aug\u00a01')
    expect(keepDatesWhole('Jan 17, 2028')).toBe('Jan\u00a017,\u00a02028')
    expect(keepDatesWhole('Sep 2026 clock hours')).toBe('Sep\u00a02026 clock hours')
    expect(keepDatesWhole('42 days · on the same notice')).toBe('42 days · on the same notice')
    expect(keepDatesWhole('sent Oct 1 · noted')).toBe('sent Oct\u00a01 · noted')
  })
})

describe('the last day of work set by hand (v2.4676)', () => {
  it('the LAST WORK node says so, and the creation words give way', () => {
    const t = buildLienTimeline(base({ lastMonth: '2026-08', lastMonthFromCreation: false, lastMonthByHand: true }))
    expect(t.steps[0]!.words).toBe('last day set by hand')
    const c = buildLienTimeline(base({ lastMonth: '2026-08', lastMonthFromCreation: true }))
    expect(c.steps[0]!.words).toBe('dated from the job’s creation · no clock hours')
  })
})

describe('lienLastWorkStepIsStandIn (v2.7684) — the LAST WORK stop whose day no one has said', () => {
  const lastWork = (over: Partial<LienTimelineInput>) => buildLienTimeline(base(over)).steps.find((s) => s.kind === 'last_work')!
  it('a month from the job’s creation or from a bill is a stand-in; clock hours and a hand day are not', () => {
    expect(lienLastWorkStepIsStandIn(lastWork({ lastMonthFromCreation: true }))).toBe(true)
    expect(lienLastWorkStepIsStandIn(lastWork({ lastMonthFromCreation: true, lastMonthFromBill: true }))).toBe(true)
    expect(lienLastWorkStepIsStandIn(lastWork({}))).toBe(false)
    expect(lienLastWorkStepIsStandIn(lastWork({ lastMonthByHand: true }))).toBe(false)
    expect(lienLastWorkStepIsStandIn(lastWork({ lastMonthByHand: true, laterHoursDay: '2026-09-02' }))).toBe(false)
  })
  it('only the LAST WORK stop is asked: a notice month dated from creation is not one', () => {
    const t = buildLienTimeline(base({ lastMonthFromCreation: true, months: [{ key: '2026-08', deadline: '2026-11-16', fromCreation: true, outcome: 'open', at: '' }] }))
    expect(t.steps.filter(lienLastWorkStepIsStandIn).map((s) => s.key)).toEqual(['last_work'])
  })
})
