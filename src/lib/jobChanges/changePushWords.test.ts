import { describe, expect, it } from 'vitest'
import {
  JOB_CHANGE_TEMPLATE,
  changePushUrl,
  changePushUserIds,
  changePushes,
  changeWordsFor,
  clipWords,
  dayMoveSentence,
  readerDaySentence,
  saysScheduleImpact,
  type ChangeOrderSignedFacts,
  type ChangeReader,
  type DayMovedFacts,
  type RfiAnsweredFacts,
} from './changePushWords'
import { onTheJob } from './onTheJob'

// 2026-12-08 is a Tuesday. Every name, place and figure here is made up.
const TODAY = '2026-12-08'
const JOB = { id: 'job-1', name: 'Cedar Hollow Lofts' }

const LEE: ChangeReader = { userId: 'u-lee', role: 'helpers', nextDay: '2026-12-11' }
const DANA: ChangeReader = { userId: 'u-dana', role: 'subcontractor', nextDay: '2026-12-09' }
const RUTH: ChangeReader = { userId: 'u-ruth', role: 'helpers', nextDay: '2026-12-11' }
const SAM: ChangeReader = { userId: 'u-sam', role: 'master_technician', nextDay: null }

const SIGNED: ChangeOrderSignedFacts = { kind: 'change_order_signed', changeId: 'co-4', what: 'Add two hose bibs at the east wall', scheduleImpact: '+1 working day' }
const ANSWERED: RfiAnsweredFacts = { kind: 'rfi_answered', changeId: 'rfi-7', number: 7, answer: 'Use the 3 inch stack at grid C4', askedBy: 'u-lee', clears: 'Rough-in, level 2' }

describe('changePushUrl', () => {
  it('lands the office on the job’s own window and everyone else on the Dashboard', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) expect(changePushUrl(role, 'job 1')).toBe('/jobs?jobDetail=job%201')
    for (const role of ['helpers', 'subcontractor', 'primary', 'superintendent', 'estimator', null]) expect(changePushUrl(role, 'job-1')).toBe('/dashboard')
  })
})

describe('clipWords', () => {
  it('leaves short words alone and tidies the space', () => {
    expect(clipWords('  Add two\n hose bibs ')).toBe('Add two hose bibs')
    expect(clipWords(null)).toBe('')
  })

  it('cuts long words on a word, with an ellipsis', () => {
    const long = 'Replace the water heater in the mechanical room and run a new gas line to the roof top unit above it'
    const cut = clipWords(long, 60)
    expect(cut.length).toBeLessThanOrEqual(60)
    expect(cut.endsWith('…')).toBe(true)
    expect(long.startsWith(cut.slice(0, -1))).toBe(true)
    expect(cut.slice(0, -1).endsWith(' ')).toBe(false)
  })
})

describe('saysScheduleImpact', () => {
  it('is true for words that say something', () => {
    expect(saysScheduleImpact('+2 working days')).toBe(true)
    expect(saysScheduleImpact('Pushes the top-out to Friday')).toBe(true)
  })

  it('is false for blank, and for a word that means none', () => {
    for (const none of ['', '   ', null, undefined, 'none', 'None.', 'N/A', 'na', 'no impact', 'No change', '0 days', '0 working days', '-', 'TBD']) {
      expect(saysScheduleImpact(none)).toBe(false)
    }
  })
})

describe('readerDaySentence', () => {
  it('says the reader’s next day as a person says it', () => {
    expect(readerDaySentence('2026-12-11', TODAY)).toBe('You are on this job Friday.')
    expect(readerDaySentence(TODAY, TODAY)).toBe('You are on this job today.')
    expect(readerDaySentence('2026-12-09', TODAY)).toBe('You are on this job tomorrow.')
  })

  it('says nothing for a reader with no day this week', () => {
    expect(readerDaySentence(null, TODAY)).toBe('')
  })
})

describe('dayMoveSentence', () => {
  it('names both days of a day that moved', () => {
    expect(dayMoveSentence({ was: '2026-12-10', now: '2026-12-11' }, TODAY)).toBe('Your Thursday is now Friday.')
    expect(dayMoveSentence({ was: '2026-12-10', now: '2026-12-09' }, TODAY)).toBe('Your Thursday is now tomorrow.')
    expect(dayMoveSentence({ was: '2026-12-11', now: '2026-12-16' }, TODAY)).toBe('Your Friday is now Wed, Dec 16.')
  })

  it('says a gained day and a lost day', () => {
    expect(dayMoveSentence({ was: null, now: '2026-12-11' }, TODAY)).toBe('You are now on this job Friday.')
    expect(dayMoveSentence({ was: '2026-12-11', now: null }, TODAY)).toBe('You are off this job Friday.')
  })

  it('is null when nothing changed for the reader', () => {
    expect(dayMoveSentence({ was: '2026-12-11', now: '2026-12-11' }, TODAY)).toBeNull()
    expect(dayMoveSentence({ was: null, now: null }, TODAY)).toBeNull()
    expect(dayMoveSentence({ was: 'soon', now: '' }, TODAY)).toBeNull()
  })
})

describe('changeWordsFor, a signed change order', () => {
  it('says what changed, who signed, what it does to the schedule and the reader’s own day', () => {
    expect(changeWordsFor(SIGNED, JOB, LEE, TODAY)).toEqual({
      title: 'Cedar Hollow Lofts · the work changed',
      body: 'Add two hose bibs at the east wall. Signed by the customer. Schedule: +1 working day. You are on this job Friday.',
    })
  })

  it('never names the record’s number alone', () => {
    const words = changeWordsFor(SIGNED, JOB, LEE, TODAY)!
    expect(`${words.title} ${words.body}`).not.toMatch(/CO-\d|co-4/)
  })

  it('adds no schedule sentence when the change order says none, and no day for a reader with none', () => {
    expect(changeWordsFor({ ...SIGNED, scheduleImpact: 'None' }, JOB, SAM, TODAY)!.body).toBe('Add two hose bibs at the east wall. Signed by the customer.')
    expect(changeWordsFor({ ...SIGNED, scheduleImpact: undefined }, JOB, SAM, TODAY)!.body).toBe('Add two hose bibs at the east wall. Signed by the customer.')
  })

  it('writes one full stop whatever the words ended with', () => {
    expect(changeWordsFor({ ...SIGNED, what: 'add a floor drain.  ', scheduleImpact: '+2 working days.' }, JOB, SAM, TODAY)!.body).toBe('Add a floor drain. Signed by the customer. Schedule: +2 working days.')
  })

  it('still says a change order was signed when it has no words', () => {
    expect(changeWordsFor({ ...SIGNED, what: '  ', scheduleImpact: null }, JOB, SAM, TODAY)!.body).toBe('The customer signed a change order.')
  })

  it('says the office accepted it when the office recorded the signed copy', () => {
    expect(changeWordsFor({ ...SIGNED, by: 'office' }, JOB, SAM, TODAY)!.body).toBe('Add two hose bibs at the east wall. Accepted by the office. Schedule: +1 working day.')
    expect(changeWordsFor({ ...SIGNED, by: 'office', what: '', scheduleImpact: null }, JOB, SAM, TODAY)!.body).toBe('The office accepted a change order.')
    expect(changeWordsFor({ ...SIGNED, by: 'customer' }, JOB, SAM, TODAY)!.body).toBe(changeWordsFor(SIGNED, JOB, SAM, TODAY)!.body)
  })

  it('stands a job with no name in', () => {
    expect(changeWordsFor(SIGNED, { id: 'job-1', name: ' ' }, SAM, TODAY)!.title).toBe('A job · the work changed')
  })
})

describe('changeWordsFor, an answered RFI', () => {
  it('tells the person who asked that their question is answered, with what it clears', () => {
    expect(changeWordsFor(ANSWERED, JOB, LEE, TODAY)).toEqual({
      title: 'Cedar Hollow Lofts · your question is answered',
      body: 'RFI-007: Use the 3 inch stack at grid C4. Rough-in, level 2 is clear to run.',
    })
  })

  it('tells everyone else that a question is answered', () => {
    expect(changeWordsFor(ANSWERED, JOB, DANA, TODAY)!.title).toBe('Cedar Hollow Lofts · a question is answered')
    expect(changeWordsFor({ ...ANSWERED, askedBy: null }, JOB, LEE, TODAY)!.title).toBe('Cedar Hollow Lofts · a question is answered')
  })

  it('reads without a number, without a hold and without an answer', () => {
    expect(changeWordsFor({ ...ANSWERED, number: null, clears: null }, JOB, DANA, TODAY)!.body).toBe('The answer: Use the 3 inch stack at grid C4.')
    expect(changeWordsFor({ ...ANSWERED, answer: '', clears: '' }, JOB, DANA, TODAY)!.body).toBe('RFI-007: It is answered.')
  })
})

describe('changeWordsFor, a moved day', () => {
  const MOVED: DayMovedFacts = { kind: 'day_moved', changeId: 'block-9', moves: [{ userId: 'u-lee', was: '2026-12-10', now: '2026-12-11' }] }

  it('says the reader’s own day before and after', () => {
    expect(changeWordsFor(MOVED, JOB, LEE, TODAY)).toEqual({ title: 'Cedar Hollow Lofts · your day moved', body: 'Your Thursday is now Friday.' })
  })

  it('is null for a person whose own days did not change', () => {
    expect(changeWordsFor(MOVED, JOB, DANA, TODAY)).toBeNull()
    expect(changeWordsFor({ ...MOVED, moves: [{ userId: 'u-dana', was: '2026-12-09', now: '2026-12-09' }] }, JOB, DANA, TODAY)).toBeNull()
  })
})

describe('changePushes', () => {
  it('sends one push to the people who read the same words at the same door', () => {
    const pushes = changePushes(SIGNED, JOB, [LEE, DANA, RUTH, SAM], TODAY)
    expect(pushes).toEqual([
      {
        userIds: ['u-lee', 'u-ruth'],
        title: 'Cedar Hollow Lofts · the work changed',
        body: 'Add two hose bibs at the east wall. Signed by the customer. Schedule: +1 working day. You are on this job Friday.',
        url: '/dashboard',
        tag: 'job-change-co-4',
        templateType: 'job_change_order_signed',
      },
      {
        userIds: ['u-dana'],
        title: 'Cedar Hollow Lofts · the work changed',
        body: 'Add two hose bibs at the east wall. Signed by the customer. Schedule: +1 working day. You are on this job tomorrow.',
        url: '/dashboard',
        tag: 'job-change-co-4',
        templateType: 'job_change_order_signed',
      },
      {
        userIds: ['u-sam'],
        title: 'Cedar Hollow Lofts · the work changed',
        body: 'Add two hose bibs at the east wall. Signed by the customer. Schedule: +1 working day.',
        url: '/jobs?jobDetail=job-1',
        tag: 'job-change-co-4',
        templateType: 'job_change_order_signed',
      },
    ])
  })

  it('pushes nobody twice', () => {
    const pushes = changePushes(SIGNED, JOB, [LEE, LEE, { ...LEE, nextDay: null }], TODAY)
    expect(changePushUserIds(pushes)).toEqual(['u-lee'])
  })

  it('pushes a moved day only to the people whose own days changed', () => {
    const moved: DayMovedFacts = {
      kind: 'day_moved',
      changeId: 'block-9',
      moves: [
        { userId: 'u-lee', was: '2026-12-10', now: '2026-12-11' },
        { userId: 'u-ruth', was: '2026-12-10', now: '2026-12-11' },
        { userId: 'u-dana', was: '2026-12-09', now: '2026-12-09' },
      ],
    }
    const pushes = changePushes(moved, JOB, [LEE, DANA, RUTH, SAM], TODAY)
    expect(pushes).toHaveLength(1)
    expect(pushes[0]).toMatchObject({ userIds: ['u-lee', 'u-ruth'], body: 'Your Thursday is now Friday.', templateType: 'job_day_moved', tag: 'job-change-block-9' })
  })

  it('splits an answered RFI between the person who asked and the rest', () => {
    const pushes = changePushes(ANSWERED, JOB, [LEE, DANA, RUTH], TODAY)
    expect(pushes.map((p) => [p.title, p.userIds])).toEqual([
      ['Cedar Hollow Lofts · your question is answered', ['u-lee']],
      ['Cedar Hollow Lofts · a question is answered', ['u-dana', 'u-ruth']],
    ])
    expect(pushes.every((p) => p.templateType === 'job_rfi_answered')).toBe(true)
  })

  it('sends nothing to an empty list', () => {
    expect(changePushes(SIGNED, JOB, [], TODAY)).toEqual([])
  })

  it('takes the rows of the job’s people as its readers', () => {
    const { people } = onTheJob({
      team: [{ user_id: 'u-sam' }],
      blocks: [{ assignee_user_id: 'u-lee', work_date: '2026-12-11' }],
      users: [
        { id: 'u-sam', name: 'Sam Ibarra', role: 'master_technician' },
        { id: 'u-lee', name: 'Lee Okafor', role: 'helpers' },
      ],
      todayYmd: TODAY,
    })
    const pushes = changePushes(SIGNED, JOB, people, TODAY)
    expect(pushes.map((p) => [p.userIds, p.url])).toEqual([
      [['u-sam'], '/jobs?jobDetail=job-1'],
      [['u-lee'], '/dashboard'],
    ])
    expect(changePushUserIds(pushes)).toEqual(['u-sam', 'u-lee'])
  })
})

describe('JOB_CHANGE_TEMPLATE', () => {
  it('names a template for each kind, each its own', () => {
    expect(JOB_CHANGE_TEMPLATE).toEqual({ change_order_signed: 'job_change_order_signed', rfi_answered: 'job_rfi_answered', day_moved: 'job_day_moved' })
  })
})

describe('a change on a GC project, for the project’s own people', () => {
  it('lands every tap on the Dashboard, the office’s too, and names the project', () => {
    const pushes = changePushes(
      { kind: 'change_order_signed', changeId: 'co-9', what: 'Add a roof drain', scheduleImpact: null, by: 'office' },
      { id: 'proj-3', name: 'Birch Row Annex', onProject: true },
      [
        { userId: 'sam', role: 'superintendent', nextDay: null },
        { userId: 'pat', role: 'assistant', nextDay: null },
      ],
      '2026-12-08',
    )
    expect(pushes).toEqual([{ userIds: ['sam', 'pat'], title: 'Birch Row Annex · the work changed', body: 'Add a roof drain. Accepted by the office.', url: '/dashboard', tag: 'job-change-co-9', templateType: 'job_change_order_signed' }])
  })
})
