/**
 * Who a change on a job reaches (punch list #494, PR 1). The owner's answer of 2026-12-08: the job's team and whoever
 * is scheduled on it this week. A job's rows in, the people out, each with why they are on the list, their days on the
 * job this week and the next one from today. Nobody else is told.
 *
 * This is not `jobs/jobPeople.ts`, whose people are the ones `is_job_people` lets write the customer's word on paying.
 * It is a narrower list than `helper_on_job` (v2.5526), which also counts a block last week, so every person here may
 * already read the job's thread, where a change is held until they press **I saw it**.
 *
 * Do what is ready: a name that cannot be told (an archived account, a digital twin, a row with no account, the person
 * who made the change) is left out with its reason, and the rest are told. Pure. The read is the sender's, in PR 2.
 * Cards #498, #502, #503 and #507 send to this same list.
 */
import { daysFrom, isYmd, weekOf } from './days'

/** Why a person is on the list: on the job's team (`jobs_ledger_team_members`), or on a schedule block this week. */
export type OnTheJobWhy = 'team' | 'scheduled'

/** One person a change on the job reaches. */
export interface OnTheJobPerson {
  userId: string
  /** Their name as `users.name` has it; *A teammate* when the row has none. */
  name: string
  /** Their role, which decides where a push's tap lands; null when the row has none. */
  role: string | null
  /** Why they are on the list, the team first. Never empty. */
  why: OnTheJobWhy[]
  /** Their days on the job this week, Monday to Sunday, earliest first. Empty for a person on the team alone. */
  days: string[]
  /** Their next day on the job from today on, inside this week; null when there is none. */
  nextDay: string | null
}

/** Why a name on the job is not told. */
export type OnTheJobLeftOutReason = 'made_the_change' | 'archived' | 'digital_twin' | 'no_account'

export interface OnTheJobLeftOut {
  userId: string
  /** Null when the account's row was not found. */
  name: string | null
  reason: OnTheJobLeftOutReason
}

/** An account as the list reads it. */
export interface OnTheJobUser {
  id: string
  name: string | null
  role?: string | null
  archived_at?: string | null
  is_digital_twin?: boolean | null
}

export interface OnTheJobInput {
  /** The job's rows of `jobs_ledger_team_members`, in the team's own order. */
  team: ReadonlyArray<{ user_id: string | null }>
  /** The job's rows of `job_schedule_blocks`, any days: the kernel keeps this week's. */
  blocks: ReadonlyArray<{ assignee_user_id: string | null; work_date: string | null }>
  /** The accounts of the people those rows name. */
  users: ReadonlyArray<OnTheJobUser>
  /** Today in the app's zone, `YYYY-MM-DD`. */
  todayYmd: string
  /** The person who made the change, when one of ours did: they know, so they are not told. */
  madeBy?: string | null
}

export interface OnTheJobResult {
  /** The people to tell: the team in its own order, then the people on the schedule alone by their next day. */
  people: OnTheJobPerson[]
  /** The names on the job who are not told, each with why. */
  leftOut: OnTheJobLeftOut[]
  /** The week read, Monday to Sunday; null when today is not a day, and then the schedule adds nobody. */
  week: { firstDay: string; lastDay: string } | null
}

const clean = (text: string | null | undefined): string => (text ?? '').trim()

/** The week a read of the job's blocks asks for, so the sender and the kernel agree on it. */
export function onTheJobWeek(todayYmd: string): { firstDay: string; lastDay: string } | null {
  return weekOf(todayYmd)
}

/** The people a change on a job reaches, and the names it leaves out. */
export function onTheJob(input: OnTheJobInput): OnTheJobResult {
  const week = weekOf(input.todayYmd)
  const users = new Map<string, OnTheJobUser>()
  for (const u of input.users) {
    const id = clean(u.id)
    if (id && !users.has(id)) users.set(id, u)
  }

  // Each person's days on the job this week, off the blocks.
  const daysBy = new Map<string, Set<string>>()
  if (week) {
    for (const b of input.blocks) {
      const id = clean(b.assignee_user_id)
      const day = clean(b.work_date)
      if (!id || !isYmd(day) || day < week.firstDay || day > week.lastDay) continue
      const days = daysBy.get(id)
      if (days) days.add(day)
      else daysBy.set(id, new Set([day]))
    }
  }

  // The team in its own order, then the people the schedule alone names.
  const order: string[] = []
  const onTeam = new Set<string>()
  for (const m of input.team) {
    const id = clean(m.user_id)
    if (!id || onTeam.has(id)) continue
    onTeam.add(id)
    order.push(id)
  }
  for (const id of daysBy.keys()) if (!onTeam.has(id)) order.push(id)

  const madeBy = clean(input.madeBy)
  const people: OnTheJobPerson[] = []
  const leftOut: OnTheJobLeftOut[] = []
  for (const id of order) {
    const user = users.get(id)
    const name = user ? clean(user.name) || null : null
    const reason: OnTheJobLeftOutReason | null = !user
      ? 'no_account'
      : clean(user.archived_at)
        ? 'archived'
        : user.is_digital_twin === true
          ? 'digital_twin'
          : madeBy !== '' && id === madeBy
            ? 'made_the_change'
            : null
    if (reason) {
      leftOut.push({ userId: id, name, reason })
      continue
    }
    const days = [...(daysBy.get(id) ?? [])].sort()
    const why: OnTheJobWhy[] = []
    if (onTeam.has(id)) why.push('team')
    if (days.length > 0) why.push('scheduled')
    people.push({
      userId: id,
      name: name ?? 'A teammate',
      role: clean(user?.role) || null,
      why,
      days,
      nextDay: days.find((d) => (daysFrom(input.todayYmd, d) ?? -1) >= 0) ?? null,
    })
  }

  // The team keeps its order. The schedule's own people follow, soonest on site first, then by name.
  const teamCount = people.filter((p) => p.why.includes('team')).length
  const scheduledOnly = people.slice(teamCount).sort((a, b) => {
    const dayA = a.nextDay ?? a.days[0] ?? ''
    const dayB = b.nextDay ?? b.days[0] ?? ''
    if ((a.nextDay != null) !== (b.nextDay != null)) return a.nextDay != null ? -1 : 1
    return dayA.localeCompare(dayB) || a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId)
  })
  return { people: [...people.slice(0, teamCount), ...scheduledOnly], leftOut, week }
}

/** The ids a push goes to, in the list's order. */
export function onTheJobUserIds(people: ReadonlyArray<Pick<OnTheJobPerson, 'userId'>>): string[] {
  return people.map((p) => p.userId)
}

export const ON_THE_JOB_LEFT_OUT_WORDS: Record<OnTheJobLeftOutReason, string> = {
  made_the_change: 'made the change',
  archived: 'has left the company',
  digital_twin: 'is a robot, with no phone',
  no_account: 'has no account',
}
