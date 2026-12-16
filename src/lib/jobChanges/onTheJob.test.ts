import { describe, expect, it } from 'vitest'
import { ON_THE_JOB_LEFT_OUT_WORDS, onTheJob, onTheJobUserIds, onTheJobWeek, type OnTheJobUser } from './onTheJob'

// 2026-12-08 is a Tuesday. The week is Mon Dec 7 to Sun Dec 13. Every name here is made up.
const TODAY = '2026-12-08'

const LEE: OnTheJobUser = { id: 'u-lee', name: 'Lee Okafor', role: 'helpers' }
const DANA: OnTheJobUser = { id: 'u-dana', name: 'Dana Whitlock', role: 'subcontractor' }
const SAM: OnTheJobUser = { id: 'u-sam', name: 'Sam Ibarra', role: 'master_technician' }
const RUTH: OnTheJobUser = { id: 'u-ruth', name: 'Ruth Avery', role: 'helpers' }
const USERS = [LEE, DANA, SAM, RUTH]

const block = (assignee_user_id: string | null, work_date: string | null) => ({ assignee_user_id, work_date })

describe('onTheJob', () => {
  it('lists the team in its own order, each as on the team', () => {
    const { people, leftOut } = onTheJob({ team: [{ user_id: 'u-sam' }, { user_id: 'u-lee' }], blocks: [], users: USERS, todayYmd: TODAY })
    expect(people.map((p) => p.name)).toEqual(['Sam Ibarra', 'Lee Okafor'])
    expect(people.every((p) => p.why.join() === 'team' && p.days.length === 0 && p.nextDay === null)).toBe(true)
    expect(leftOut).toEqual([])
  })

  it('adds whoever is on the schedule this week, with their days', () => {
    const { people } = onTheJob({
      team: [{ user_id: 'u-lee' }],
      blocks: [block('u-dana', '2026-12-11'), block('u-dana', '2026-12-09'), block('u-dana', '2026-12-11')],
      users: USERS,
      todayYmd: TODAY,
    })
    expect(people).toEqual([
      { userId: 'u-lee', name: 'Lee Okafor', role: 'helpers', why: ['team'], days: [], nextDay: null },
      { userId: 'u-dana', name: 'Dana Whitlock', role: 'subcontractor', why: ['scheduled'], days: ['2026-12-09', '2026-12-11'], nextDay: '2026-12-09' },
    ])
  })

  it('says both reasons for a person on the team and on the schedule', () => {
    const { people } = onTheJob({ team: [{ user_id: 'u-lee' }], blocks: [block('u-lee', '2026-12-10')], users: USERS, todayYmd: TODAY })
    expect(people).toHaveLength(1)
    expect(people[0]!.why).toEqual(['team', 'scheduled'])
    expect(people[0]!.nextDay).toBe('2026-12-10')
  })

  it('keeps this week alone: a block last week or next week adds nobody', () => {
    const { people } = onTheJob({
      team: [],
      blocks: [block('u-dana', '2026-12-06'), block('u-ruth', '2026-12-14'), block('u-lee', '2026-12-13')],
      users: USERS,
      todayYmd: TODAY,
    })
    expect(people.map((p) => p.userId)).toEqual(['u-lee'])
  })

  it('counts a day earlier this week, and the next day is the first from today on', () => {
    const { people } = onTheJob({ team: [], blocks: [block('u-dana', '2026-12-07'), block('u-dana', '2026-12-12')], users: USERS, todayYmd: TODAY })
    expect(people[0]!.days).toEqual(['2026-12-07', '2026-12-12'])
    expect(people[0]!.nextDay).toBe('2026-12-12')
  })

  it('counts today as the next day, and a person whose days are all behind has none', () => {
    const { people } = onTheJob({ team: [], blocks: [block('u-dana', TODAY), block('u-ruth', '2026-12-07')], users: USERS, todayYmd: TODAY })
    expect(people.find((p) => p.userId === 'u-dana')!.nextDay).toBe(TODAY)
    expect(people.find((p) => p.userId === 'u-ruth')!.nextDay).toBeNull()
  })

  it('orders the schedule’s own people soonest on site first, then by name, after the team', () => {
    const { people } = onTheJob({
      team: [{ user_id: 'u-sam' }],
      blocks: [block('u-ruth', '2026-12-07'), block('u-lee', '2026-12-11'), block('u-dana', '2026-12-09'), block('u-sam', '2026-12-13')],
      users: USERS,
      todayYmd: TODAY,
    })
    expect(people.map((p) => p.userId)).toEqual(['u-sam', 'u-dana', 'u-lee', 'u-ruth'])
  })

  it('names nobody twice', () => {
    const { people } = onTheJob({
      team: [{ user_id: 'u-lee' }, { user_id: 'u-lee' }, { user_id: ' u-lee ' }],
      blocks: [block('u-lee', '2026-12-09'), block('u-lee', '2026-12-09')],
      users: [LEE, LEE],
      todayYmd: TODAY,
    })
    expect(people).toHaveLength(1)
    expect(people[0]!.days).toEqual(['2026-12-09'])
  })

  it('leaves out the person who made the change, and tells the rest', () => {
    const { people, leftOut } = onTheJob({ team: [{ user_id: 'u-sam' }, { user_id: 'u-lee' }], blocks: [], users: USERS, todayYmd: TODAY, madeBy: 'u-sam' })
    expect(people.map((p) => p.userId)).toEqual(['u-lee'])
    expect(leftOut).toEqual([{ userId: 'u-sam', name: 'Sam Ibarra', reason: 'made_the_change' }])
  })

  it('leaves out an archived account, a digital twin and a row with no account, each with its reason', () => {
    const { people, leftOut } = onTheJob({
      team: [{ user_id: 'u-gone' }, { user_id: 'u-twin' }, { user_id: 'u-missing' }, { user_id: 'u-lee' }],
      blocks: [],
      users: [LEE, { id: 'u-gone', name: 'Noel Park', archived_at: '2026-11-01T15:00:00Z' }, { id: 'u-twin', name: 'Twin 4', is_digital_twin: true }],
      todayYmd: TODAY,
    })
    expect(people.map((p) => p.userId)).toEqual(['u-lee'])
    expect(leftOut).toEqual([
      { userId: 'u-gone', name: 'Noel Park', reason: 'archived' },
      { userId: 'u-twin', name: 'Twin 4', reason: 'digital_twin' },
      { userId: 'u-missing', name: null, reason: 'no_account' },
    ])
  })

  it('tells a person with no name, as a teammate', () => {
    const { people } = onTheJob({ team: [{ user_id: 'u-x' }], blocks: [], users: [{ id: 'u-x', name: '  ' }], todayYmd: TODAY })
    expect(people[0]).toMatchObject({ name: 'A teammate', role: null })
  })

  it('skips a row with no person or no day', () => {
    const { people, leftOut } = onTheJob({
      team: [{ user_id: null }, { user_id: '' }],
      blocks: [block(null, '2026-12-09'), block('u-lee', null), block('u-lee', 'soon')],
      users: USERS,
      todayYmd: TODAY,
    })
    expect(people).toEqual([])
    expect(leftOut).toEqual([])
  })

  it('still tells the team when today is not a day, and the schedule adds nobody', () => {
    const { people, week } = onTheJob({ team: [{ user_id: 'u-lee' }], blocks: [block('u-dana', '2026-12-09')], users: USERS, todayYmd: '' })
    expect(week).toBeNull()
    expect(people.map((p) => p.userId)).toEqual(['u-lee'])
  })

  it('hands back the week it read', () => {
    expect(onTheJob({ team: [], blocks: [], users: [], todayYmd: TODAY }).week).toEqual({ firstDay: '2026-12-07', lastDay: '2026-12-13' })
    expect(onTheJobWeek(TODAY)).toEqual({ firstDay: '2026-12-07', lastDay: '2026-12-13' })
  })
})

describe('onTheJobUserIds', () => {
  it('is the list’s ids in its order', () => {
    const { people } = onTheJob({ team: [{ user_id: 'u-sam' }, { user_id: 'u-lee' }], blocks: [], users: USERS, todayYmd: TODAY })
    expect(onTheJobUserIds(people)).toEqual(['u-sam', 'u-lee'])
  })
})

describe('ON_THE_JOB_LEFT_OUT_WORDS', () => {
  it('has words for every reason', () => {
    expect(Object.keys(ON_THE_JOB_LEFT_OUT_WORDS).sort()).toEqual(['archived', 'digital_twin', 'made_the_change', 'no_account'])
    expect(Object.values(ON_THE_JOB_LEFT_OUT_WORDS).every((w) => w.trim().length > 0)).toBe(true)
  })
})
