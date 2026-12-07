// A job's team from the dev seat (v2.9444 / 0.141.0). The owner, 2026-12-07, after one person had to be put on one
// job's team by hand in Edit Job because the seat had no verb for it: "add a verb so you can do stuff like this in the
// future". plan_job_team → apply_job_team add people to a job's team and take people off it: the rows of
// jobs_ledger_team_members, the write the Edit Job form's Team row makes (src/lib/jobs/jobFormSliceWrites.ts
// writeTeamSlice) and the people window on Job activity / notes makes (ManageJobPeopleModal). No RPC exists for a
// team row and none is owed: the app inserts and deletes under RLS, so the seat does too, as the dev.
//
// One set of rules with the form. The wanted team is built as the picker builds it, the chips taken off and the ticks
// added, and the form's own diff (`diffTeamMemberIds`, _shared/jobTeam.ts) says the inserts and the deletes. Who may
// be added is who the picker lists: the roster's own predicate (`isActiveRosterPerson`) and the picker's roles
// (`JOB_TEAM_PICKER_ROLES`, a dev's row for a dev). A person already on the team may always come off it, archived or
// not, as the chip's × takes them off.
//
// What follows from a row is said in the plan, each line read in a migration or a function and none guessed:
//   - the crew_added / crew_removed line on the job's Activity (jobs_ledger_team_members_to_activity, 20260619120000);
//   - the Account Man cleared when that person leaves (clear_job_account_manager_on_team_removal, 20260808153737);
//   - a billing-only job refuses a team row (refuse_billing_only_job, 20261009130000);
//   - a Helper or a subcontractor has a job on Tally only while on its team (list_jobs_for_tally, 20261118020000);
//   - a job that requires papers is shut to a field person until each is signed (job_shut_to_user and
//     site_paper_covers_user, 20261127052337), and the papers roster lists the team as crew (job_papers_roster_now),
//     which the GC's page counts with no name (job_papers_gc_page, 20261124160000);
//   - a superintendent on the team hears a sub's report by email (_shared/jobWatchersCore.ts);
//   - the Schedule puts a person on the team when a block is saved for them
//     (ensure_job_team_member_from_schedule_block, the baseline).
// None of the table's triggers sends anything.
//
// The plan commits to the team as read, row by row, so a team changed since refuses the apply, and an apply that
// landed changes the team its own plan read: the same plan cannot land twice (stateGuarded in devMcpWrites.ts).
// Pure: no env reads, no network; the reads come in through the Reader (src/lib/devMcp/devMcpJobTeam.test.ts).

import type { Reader, Row } from './devMcpComposites.ts'
import type { RowFilter } from './devMcpDoor.ts'
import { jobShortLabel } from './devMcpJobs.ts'
import { isActiveRosterPerson } from './gcKernels/lib/people/activeRoster.ts'
import { JOB_TEAM_DEV_ROLE, JOB_TEAM_PICKER_ROLES, diffTeamMemberIds, jobTeamPickerOffersRole } from './jobTeam.ts'

export const JOB_TEAM_VERBS = ['plan_job_team', 'apply_job_team'] as const
export type JobTeamVerb = (typeof JOB_TEAM_VERBS)[number]

export function isJobTeamVerb(name: string): name is JobTeamVerb {
  return (JOB_TEAM_VERBS as readonly string[]).includes(name)
}

/** The table the Team row writes. */
export const JOB_TEAM_TABLE = 'jobs_ledger_team_members'
/** The most people one plan adds or takes off. */
export const JOB_TEAM_MAX = 50
/** A team is read whole: no job carries this many people. */
const TEAM_READ = 200
/** Ids per `in` read: each is about forty characters of the URL, which the door holds to 6,000. */
const IDS_PER_READ = 100
/** The roles the papers gate never holds (job_shut_to_user). */
export const PAPERS_GATE_FREE_ROLES = ['dev', 'master_technician', 'assistant', 'controller', 'primary'] as const
/** The roles whose phone lists a job only while they are on its team (list_jobs_for_tally). */
export const TALLY_TEAM_ROLES = ['helpers', 'subcontractor'] as const
/** The refusal the database raises for a team row on a billing-only job (refuse_billing_only_job). */
export const BILLING_ONLY_WORDS = "That job only carries a GC job's bills. Pick the job the work is on."

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HASH_RE = /^[0-9a-f]{64}$/
const PERSON_SELECT = 'id,name,role,archived_at,is_digital_twin,is_sample,is_walk_tester'

export type Json = Record<string, unknown>
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v))
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const by = (column: string, value: unknown): RowFilter[] => [{ column, op: 'eq', value }]
const list = (words: readonly string[]): string => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

export type JobTeamPayload = { job_id: string; add: string[]; remove: string[] }

export type JobTeamInput = { ok: true; p: JobTeamPayload; target: string; planHash: string | null } | { ok: false; error: string }

const SHAPE = `needs team — { job_id (find_job), add?: [users ids from find_person], remove?: [users ids] }, with at least one person on one of the two lists and at most ${JOB_TEAM_MAX} on each.`

/** plan_job_team / apply_job_team's input, shaped. apply_ must quote a 64-hex plan_hash. */
export function jobTeamInput(verb: JobTeamVerb, input: Json): JobTeamInput {
  const src = obj(input.team)
  if (!src) return { ok: false, error: `${verb} ${SHAPE}` }
  const fail = (why: string): JobTeamInput => ({ ok: false, error: `${verb}: ${why}` })
  const jobId = typeof src.job_id === 'string' ? src.job_id.trim().toLowerCase() : ''
  if (!UUID_RE.test(jobId)) return fail(`job_id is the job's id, which find_job gives. ${SHAPE}`)
  const ids = (key: 'add' | 'remove'): string[] | string => {
    const v = src[key]
    if (v == null) return []
    if (!Array.isArray(v)) return `${key} is a list of users ids, or left out.`
    const out: string[] = []
    for (const raw of v) {
      const id = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
      if (!UUID_RE.test(id)) return `${key} holds ${JSON.stringify(raw)}, which is not a users id. find_person gives a person's id; a name is not taken here, so the plan can never pick the wrong person of two.`
      if (!out.includes(id)) out.push(id)
    }
    if (out.length > JOB_TEAM_MAX) return `${key} names ${out.length} people; the most a plan takes is ${JOB_TEAM_MAX}.`
    return out
  }
  const add = ids('add')
  if (typeof add === 'string') return fail(add)
  const remove = ids('remove')
  if (typeof remove === 'string') return fail(remove)
  if (add.length === 0 && remove.length === 0) return fail(`it names nobody to add and nobody to take off. ${SHAPE}`)
  let planHash: string | null = null
  if (verb === 'apply_job_team') {
    const h = typeof input.plan_hash === 'string' ? input.plan_hash.trim().toLowerCase() : ''
    if (!HASH_RE.test(h)) return fail('needs plan_hash — the 64-hex value plan_job_team replied with.')
    planHash = h
  }
  return { ok: true, p: { job_id: jobId, add, remove }, target: jobId, planHash }
}

// ── the world the plan reads ─────────────────────────────────────────────────────────────────────────────────────

export type JobTeamPerson = { id: string; name: string; role: string | null; archived: boolean; twin: boolean; sample: boolean; walk_tester: boolean }
export type JobTeamRow = { id: string; user_id: string }
export type JobTeamPaper = { id: string; paper_name: string; site_secrecy_id: string | null }
/** One signed copy a person being added holds: of which paper, and the site that wrote that paper, if one did. */
export type JobTeamSigned = { user_id: string; paper_id: string; site_secrecy_id: string | null }

export type JobTeamWorld = {
  job: { id: string; click_number: string | null; hcp_number: string | null; job_name: string | null; billing_only: boolean; account_manager_user_id: string | null } | null
  /** The team on record, oldest row first. */
  team: JobTeamRow[]
  /** Every account read: the team's, and each id the call names. An id with no entry has no users row you can read. */
  people: Record<string, JobTeamPerson>
  /** The papers the job requires today (job_required_papers, not taken off). Read only when the call adds someone. */
  papers: JobTeamPaper[]
  /** The signed copies held by the people being added whom the gate can hold. */
  signed: JobTeamSigned[]
}

const personOf = (r: Row): JobTeamPerson => ({ id: str(r.id), name: str(r.name).trim() || 'No name', role: strOrNull(r.role), archived: r.archived_at != null, twin: r.is_digital_twin === true, sample: r.is_sample === true, walk_tester: r.is_walk_tester === true })

async function rowsByIds(reader: Reader, table: string, select: string, column: string, ids: readonly string[], more: RowFilter[] = []): Promise<Row[]> {
  const out: Row[] = []
  for (let i = 0; i < ids.length; i += IDS_PER_READ) {
    const slice = ids.slice(i, i + IDS_PER_READ)
    out.push(...(await reader.rows(table, { select, filters: [{ column, op: 'in', value: slice }, ...more], limit: TEAM_READ })))
  }
  return out
}

/** The team on record with each person's row, oldest first: the plan's read and the apply's read-back. */
export async function readJobTeam(reader: Reader, jobId: string, also: readonly string[] = []): Promise<{ team: JobTeamRow[]; people: Record<string, JobTeamPerson> }> {
  const rows = await reader.rows(JOB_TEAM_TABLE, { select: 'id,user_id,created_at', filters: by('job_id', jobId), order: [{ column: 'created_at', ascending: true }, { column: 'id', ascending: true }], limit: TEAM_READ })
  const team: JobTeamRow[] = rows.map((r) => ({ id: str(r.id), user_id: str(r.user_id) }))
  const ids = [...new Set([...team.map((t) => t.user_id), ...also])]
  const users = ids.length ? await rowsByIds(reader, 'users', PERSON_SELECT, 'id', ids) : []
  return { team, people: Object.fromEntries(users.map((u) => [str(u.id), personOf(u)])) }
}

/** The job, its team, every account named, and what the papers gate would read about each person being added. */
export async function readJobTeamWorld(reader: Reader, p: JobTeamPayload): Promise<JobTeamWorld> {
  const jobRow = (await reader.rows('jobs_ledger', { select: 'id,click_number,hcp_number,job_name,billing_only,account_manager_user_id', filters: by('id', p.job_id), limit: 1 }))[0]
  if (!jobRow) return { job: null, team: [], people: {}, papers: [], signed: [] }
  const job = { id: str(jobRow.id), click_number: strOrNull(jobRow.click_number), hcp_number: strOrNull(jobRow.hcp_number), job_name: strOrNull(jobRow.job_name), billing_only: jobRow.billing_only === true, account_manager_user_id: strOrNull(jobRow.account_manager_user_id) }
  const { team, people } = await readJobTeam(reader, p.job_id, [...p.add, ...p.remove])
  if (p.add.length === 0) return { job, team, people, papers: [], signed: [] }
  const paperRows = await reader.rows('job_required_papers', { select: 'id,paper_name,site_secrecy_id', filters: [...by('job_id', p.job_id), { column: 'removed_at', op: 'is', value: null }], order: [{ column: 'paper_name', ascending: true }, { column: 'id', ascending: true }], limit: TEAM_READ })
  const papers: JobTeamPaper[] = paperRows.map((r) => ({ id: str(r.id), paper_name: str(r.paper_name).trim() || 'A paper', site_secrecy_id: strOrNull(r.site_secrecy_id) }))
  const held = p.add.filter((id) => people[id] && !(PAPERS_GATE_FREE_ROLES as readonly string[]).includes(people[id]!.role ?? ''))
  if (papers.length === 0 || held.length === 0) return { job, team, people, papers, signed: [] }
  // The gate's own join (job_shut_to_user): a signed copy counts when the person file it sits on is the account's and is not archived.
  const files = await rowsByIds(reader, 'people', 'id,account_user_id', 'account_user_id', held, [{ column: 'archived_at', op: 'is', value: null }])
  const userOfFile = new Map(files.map((f) => [str(f.id), str(f.account_user_id)]))
  const docs = userOfFile.size ? await rowsByIds(reader, 'person_contract_documents', 'person_id,job_required_paper_id', 'person_id', [...userOfFile.keys()], by('status', 'signed')) : []
  const siteOf = new Map(papers.map((r) => [r.id, r.site_secrecy_id]))
  // A site's paper is met by a signed copy on any job of the site, so a copy on another job's row is read for its site.
  const elsewhere = [...new Set(docs.map((d) => str(d.job_required_paper_id)).filter((id) => id && !siteOf.has(id)))]
  if (elsewhere.length && papers.some((r) => r.site_secrecy_id)) {
    for (const r of await rowsByIds(reader, 'job_required_papers', 'id,site_secrecy_id', 'id', elsewhere)) siteOf.set(str(r.id), strOrNull(r.site_secrecy_id))
  }
  const signed: JobTeamSigned[] = docs
    .filter((d) => str(d.job_required_paper_id))
    .map((d) => ({ user_id: userOfFile.get(str(d.person_id)) ?? '', paper_id: str(d.job_required_paper_id), site_secrecy_id: siteOf.get(str(d.job_required_paper_id)) ?? null }))
    .filter((s) => s.user_id)
    .sort((a, b) => (a.user_id + a.paper_id < b.user_id + b.paper_id ? -1 : 1))
  return { job, team, people, papers, signed }
}

// ── the rules ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Why the Team row's picker would not list this account, or null when it would. The seat writes as a dev, so a dev's row is listed. */
export function notOfferedWhy(person: JobTeamPerson): string | null {
  if (person.archived) return `${person.name} is archived, and the Team row's picker does not list someone who has left.`
  if (!isActiveRosterPerson({ is_digital_twin: person.twin, is_sample: person.sample, is_walk_tester: person.walk_tester, role: person.role }, { includeDev: true })) {
    return `${person.name} is a digital twin, a sample account or the walk tester, and the Team row's picker does not list them.`
  }
  if (!jobTeamPickerOffersRole(person.role, true)) {
    return `${person.name}'s role is ${person.role ?? 'not set'}, which the Team row's picker does not list. It lists ${list([...JOB_TEAM_PICKER_ROLES, JOB_TEAM_DEV_ROLE])}.`
  }
  return null
}

/** The papers of the job a person still owes before it opens to them, by the gate's own rule (job_shut_to_user). Empty when the job is open to them. */
export function papersOwed(person: JobTeamPerson, papers: readonly JobTeamPaper[], signed: readonly JobTeamSigned[]): JobTeamPaper[] {
  if ((PAPERS_GATE_FREE_ROLES as readonly string[]).includes(person.role ?? '')) return []
  const mine = signed.filter((s) => s.user_id === person.id)
  return papers.filter((r) => {
    if (mine.some((s) => s.paper_id === r.id)) return false
    // site_paper_covers_user: a site's paper asks nothing of a subcontractor, and is met by a signed copy on any job of the site.
    if (r.site_secrecy_id && (person.role === 'subcontractor' || mine.some((s) => s.site_secrecy_id === r.site_secrecy_id))) return false
    return true
  })
}

/** The row an add inserts, as the form inserts it. */
export function jobTeamRow(jobId: string, userId: string): { job_id: string; user_id: string } {
  return { job_id: jobId, user_id: userId }
}

type Shown = { user_id: string; name: string; role: string | null }
const shown = (p: JobTeamPerson): Shown => ({ user_id: p.id, name: p.name, role: p.role })
const unread = (id: string): JobTeamPerson => ({ id, name: `An account you cannot read (${id})`, role: null, archived: false, twin: false, sample: false, walk_tester: false })

export type JobTeamDryRun = { ok: true; reply: Json; toAdd: JobTeamPerson[]; toRemove: JobTeamPerson[] } | { ok: false; refused: string }

/**
 * The dry run: the team before and after by name, what is dropped because it already holds, and what follows from
 * each row. Refused in words for an unknown or unlisted person, a person on both lists, a billing-only job and a
 * plan that changes nothing.
 */
export function jobTeamDryRun(p: JobTeamPayload, world: JobTeamWorld): JobTeamDryRun {
  const no = (refused: string): JobTeamDryRun => ({ ok: false, refused })
  const job = world.job
  if (!job) return no(`No job ${p.job_id} — it does not exist, or RLS hides it from you. find_job gives a job's id.`)
  const label = jobShortLabel(job)
  const nameOf = (id: string): string => world.people[id]?.name ?? id
  const both = p.add.filter((id) => p.remove.includes(id))
  if (both.length) return no(`${list(both.map(nameOf))} ${both.length === 1 ? 'is' : 'are'} on both lists. A person is added or taken off, never both in one plan.`)
  const onTeam = new Set(world.team.map((t) => t.user_id))
  for (const id of [...p.add, ...p.remove]) {
    if (!world.people[id] && !onTeam.has(id)) return no(`No account ${id} — it does not exist, or RLS hides it from you. Pass a users id (find_person gives one).`)
  }
  for (const id of p.add) {
    if (onTeam.has(id)) continue
    const why = notOfferedWhy(world.people[id]!)
    if (why) return no(`${why} Nobody was added and nobody taken off.`)
  }
  const dropped = [
    ...p.add.filter((id) => onTeam.has(id)).map((id) => ({ user_id: id, name: nameOf(id), why: 'already on the team' })),
    ...p.remove.filter((id) => !onTeam.has(id)).map((id) => ({ user_id: id, name: nameOf(id), why: 'not on the team' })),
  ]
  const before = world.team.map((t) => t.user_id)
  // The wanted team as the picker builds it: the chips taken off, the ticks added. The form's own diff says the writes.
  const wanted = [...before.filter((id) => !p.remove.includes(id)), ...p.add]
  const diff = diffTeamMemberIds(wanted, before)
  const teamWords = before.length ? `The team reads: ${list(before.map(nameOf))}.` : 'The team is empty.'
  if (diff.toAdd.length === 0 && diff.toRemove.length === 0) {
    return no(`Nothing to change on ${label}: ${list(dropped.map((d) => `${d.name} is ${d.why}`))}. ${teamWords}`)
  }
  if (diff.toAdd.length && job.billing_only) return no(`${label} only carries a GC job's bills, and the database refuses a team row on it: "${BILLING_ONLY_WORDS}"`)
  const toAdd = diff.toAdd.map((id) => world.people[id]!)
  const toRemove = diff.toRemove.map((id) => world.people[id] ?? unread(id))
  const tally = (role: string | null): string | null => ((TALLY_TEAM_ROLES as readonly string[]).includes(role ?? '') ? (role === 'helpers' ? 'a Helper' : 'a subcontractor') : null)
  const gated = world.papers.length > 0
  const add = toAdd.map((person) => {
    const then: string[] = []
    const as = tally(person.role)
    if (as) then.push(`As ${as} they see ${label} on their phone's Tally, with its boxes under On site, only while they are on its team.`)
    if (person.role === 'superintendent') then.push(`As a superintendent on the team they are emailed at their own sign-in address when a sub reports progress or done on ${label} through the sub portal, at most once an hour for each kind, unless their watch settings on the job say otherwise.`)
    if (gated) {
      const owed = papersOwed(person, world.papers, world.signed)
      if ((PAPERS_GATE_FREE_ROLES as readonly string[]).includes(person.role ?? '')) then.push(`The papers gate never holds their role, so ${label} is open to them.`)
      else if (owed.length) then.push(`${label} is shut to them until they sign ${list(owed.map((r) => r.paper_name))}: until then every list shows them its number alone, with no name and no address.`)
      else then.push(`They hold a signed copy of every paper ${label} requires, or the site's paper asks nothing of them, so the job is open to them.`)
    }
    return { ...shown(person), ...(then.length ? { then } : {}) }
  })
  const remove = toRemove.map((person) => {
    const then: string[] = []
    if (job.account_manager_user_id === person.id) then.push(`They are ${label}'s Account Man, and the database clears that when they leave the team.`)
    const as = tally(person.role)
    if (as) then.push(`As ${as} they no longer see ${label} on Tally or its boxes under On site.`)
    return { ...shown(person), ...(then.length ? { then } : {}) }
  })
  const after = wanted.filter((id, i) => wanted.indexOf(id) === i)
  const follows: string[] = []
  if (toAdd.length) follows.push(`The database writes "<name> added to crew" on ${label}'s Activity for each person added, in your name.`)
  if (toRemove.length) {
    follows.push(`The database writes "<name> removed from crew" on ${label}'s Activity for each person taken off, in your name.`)
    follows.push('The Schedule puts a person back on the team when a schedule block on this job is saved for them, so someone still scheduled here returns with their next block.')
  }
  if (gated && toAdd.length) follows.push(`${label} requires ${world.papers.length === 1 ? 'a paper' : `${world.papers.length} papers`} before it opens: ${list(world.papers.map((r) => r.paper_name))}. Each person added is listed on its papers roster as crew. A GC who reads this job's papers on their page sees how many people can open it and how many have signed, and that count moves; no worker is named there.`)
  return {
    ok: true,
    toAdd,
    toRemove,
    reply: {
      job: { id: job.id, label },
      team_before: world.team.map((t) => ({ row: t.id, ...shown(world.people[t.user_id] ?? unread(t.user_id)) })),
      add,
      remove,
      dropped,
      team_after: after.map((id) => shown(world.people[id] ?? unread(id))),
      reads: `${label}'s team: ${[toAdd.length ? `add ${list(toAdd.map((x) => x.name))}` : '', toRemove.length ? `take off ${list(toRemove.map((x) => x.name))}` : ''].filter(Boolean).join(', ')}.`,
      writes: [...toAdd.map((x) => `one ${JOB_TEAM_TABLE} row for ${x.name}, inserted as you`), ...toRemove.map((x) => `${x.name}'s ${JOB_TEAM_TABLE} row, deleted as you`)],
      through: "The Edit Job form's Team row: the same inserts and deletes, one at a time, under the table's own RLS. No function and no service role.",
      follows,
      sends: 'Nothing is sent when a team row lands or goes. The table\'s triggers write the Activity line, clear the Account Man on a removal and refuse a billing-only job; none sends a text, an email or a push, to the person or to anyone else.',
      not_done: ["The job's Account Man: plan_job_update sets account_manager_user_id, and the person must be on the team first.", 'Who hears about the job: the watch settings on the job\'s Activity.', "A schedule block or a day's hours: the Schedule and the clock write those."],
    },
  }
}

/** One row's outcome at the apply: landed, or held with the reason. */
export type JobTeamOutcome = { act: 'add' | 'remove'; user_id: string; name: string; landed: boolean; why?: string }

/** What apply_job_team answers with: what landed, what was held with its reason, and the team as it reads now. */
export function jobTeamAppliedWords(world: JobTeamWorld, outcomes: readonly JobTeamOutcome[], now: { team: JobTeamRow[]; people: Record<string, JobTeamPerson> } | null): Json {
  const label = world.job ? jobShortLabel(world.job) : 'the job'
  const names = (act: 'add' | 'remove', landed: boolean): string[] => outcomes.filter((o) => o.act === act && o.landed === landed).map((o) => o.name)
  const added = names('add', true)
  const removed = names('remove', true)
  const held = outcomes.filter((o) => !o.landed).map((o) => ({ name: o.name, user_id: o.user_id, was_to: o.act === 'add' ? 'be added' : 'be taken off', why: o.why ?? 'the table gave no reason' }))
  const did = [added.length ? `Added ${list(added)}.` : '', removed.length ? `Took off ${list(removed)}.` : ''].filter(Boolean).join(' ') || 'Nothing landed.'
  return {
    job_id: world.job?.id ?? null,
    done: `${label}'s team: ${did}${held.length ? ` ${held.length} held, named under held with the reason.` : ''}`,
    added,
    removed,
    ...(held.length ? { held } : {}),
    team_now: now ? now.team.map((t) => shown(now.people[t.user_id] ?? unread(t.user_id))) : 'The team could not be read back; get_job reads it.',
    shows: `On ${label}'s Edit tab under Team, and on its Activity as one crew line for each person who landed.`,
    next: held.length ? `Plan again for the people held, from the team as it reads now: plan_job_team with job_id "${world.job?.id ?? ''}".` : `get_job with job "${world.job?.id ?? ''}" reads the team and the Activity's new lines.`,
  }
}
