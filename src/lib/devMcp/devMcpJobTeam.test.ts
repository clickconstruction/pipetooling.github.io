/** A job's team from the dev seat (v2.9444): the call's shape, the form's own rules, what the plan says follows from a row, and where the verbs are named. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BILLING_ONLY_WORDS,
  JOB_TEAM_MAX,
  JOB_TEAM_TABLE,
  JOB_TEAM_VERBS,
  PAPERS_GATE_FREE_ROLES,
  TALLY_TEAM_ROLES,
  isJobTeamVerb,
  jobTeamAppliedWords,
  jobTeamDryRun,
  jobTeamInput,
  jobTeamRow,
  notOfferedWhy,
  papersOwed,
  readJobTeamWorld,
  type JobTeamPayload,
  type JobTeamPerson,
  type JobTeamWorld,
} from '../../../supabase/functions/_shared/devMcpJobTeam'
import { WRITE_VERBS, isWriteVerb, planHash, planVerbFor, stateGuarded, writeRpcBody } from '../../../supabase/functions/_shared/devMcpWrites'
import { WATCH_DEFAULTS } from '../../../supabase/functions/_shared/jobWatchersCore'
import { JOB_TEAM_PICKER_ROLES } from '../jobs/jobTeam'
import { catalogReader } from './catalogReader'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')
const FORM_WRITES = readFileSync('src/lib/jobs/jobFormSliceWrites.ts', 'utf8')
const migration = (name: string) => readFileSync(`supabase/migrations/${name}`, 'utf8')

const JOB = '77777777-1111-4111-8111-111111111111'
const ANA = 'aaaaaaaa-1111-4111-8111-111111111111'
const BEN = 'bbbbbbbb-1111-4111-8111-111111111111'
const CAL = 'cccccccc-1111-4111-8111-111111111111'
const DEE = 'dddddddd-1111-4111-8111-111111111111'
const ROW_ANA = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const HASH = 'a'.repeat(64)

const person = (id: string, name: string, role: string | null, over: Partial<JobTeamPerson> = {}): JobTeamPerson => ({ id, name, role, archived: false, twin: false, sample: false, walk_tester: false, ...over })
const PEOPLE = { [ANA]: person(ANA, 'ZZ Ana Field', 'master_technician'), [BEN]: person(BEN, 'ZZ Ben Field', 'helpers'), [CAL]: person(CAL, 'ZZ Cal Field', 'subcontractor'), [DEE]: person(DEE, 'ZZ Dee Field', 'superintendent') }
const worldOf = (over: Partial<JobTeamWorld> = {}): JobTeamWorld => ({
  job: { id: JOB, click_number: '901', hcp_number: null, job_name: 'ZZ Test job', billing_only: false, account_manager_user_id: null },
  team: [{ id: ROW_ANA, user_id: ANA }],
  people: PEOPLE,
  papers: [],
  signed: [],
  ...over,
})
const P = (over: Partial<JobTeamPayload> = {}): JobTeamPayload => ({ job_id: JOB, add: [], remove: [], ...over })
const refusal = (p: JobTeamPayload, world: JobTeamWorld): string => {
  const dry = jobTeamDryRun(p, world)
  if (dry.ok) throw new Error('expected a refusal')
  return dry.refused
}
const plan = (p: JobTeamPayload, world: JobTeamWorld) => {
  const dry = jobTeamDryRun(p, world)
  if (!dry.ok) throw new Error(dry.refused)
  return dry
}
const inputRefusal = (team: unknown, verb: 'plan_job_team' | 'apply_job_team' = 'plan_job_team'): string => {
  const built = jobTeamInput(verb, { team })
  if (built.ok) throw new Error('expected a refusal')
  return built.error
}

describe('the team verbs are on the allowlist, and the write is the form\'s own', () => {
  it('are two write verbs, plan before apply, named by the server and the README', () => {
    expect(JOB_TEAM_VERBS).toEqual(['plan_job_team', 'apply_job_team'])
    for (const v of JOB_TEAM_VERBS) {
      expect(isJobTeamVerb(v)).toBe(true)
      expect(isWriteVerb(v)).toBe(true)
      expect(WRITE_VERBS[v].rpc).toBeNull()
      expect(SERVER).toContain(`name: '${v}'`)
      expect(SERVER).toContain(`case '${v}':`)
      expect(README).toContain(v)
    }
    expect(planVerbFor('apply_job_team')).toBe('plan_job_team')
    expect(stateGuarded('apply_job_team')).toBe(true)
    expect(SERVER).toContain('plan_job_team → apply_job_team')
    expect(SERVER).toContain("const SERVER_VERSION = '0.148.0'")
    expect(SERVER).toContain('Writes are one hundred and sixty-two verbs and nothing else:')
    expect(Object.keys(WRITE_VERBS)).toHaveLength(164)
  })

  it('writes the rows the Team row writes, one at a time, as the dev and never the service role', () => {
    expect(JOB_TEAM_TABLE).toBe('jobs_ledger_team_members')
    expect(jobTeamRow(JOB, BEN)).toEqual({ job_id: JOB, user_id: BEN })
    expect(FORM_WRITES).toContain(`supabase.from('${JOB_TEAM_TABLE}').insert({ job_id: jobId, user_id: uid })`)
    expect(FORM_WRITES).toContain(`supabase.from('${JOB_TEAM_TABLE}').delete().eq('job_id', jobId).eq('user_id', uid)`)
    const branch = SERVER.slice(SERVER.indexOf("case 'apply_job_team': {"), SERVER.indexOf("case 'plan_bill_consolidation':"))
    expect(branch).toContain("restRows(session, 'POST', JOB_TEAM_TABLE, 'select=id', jobTeamRow(p.job_id, person.id))")
    expect(branch).toContain('restDelete(session, JOB_TEAM_TABLE, `job_id=eq.${p.job_id}&user_id=eq.${person.id}`)')
    expect(branch.indexOf('for (const person of dry.toAdd)')).toBeLessThan(branch.indexOf('for (const person of dry.toRemove)'))
    expect(branch).not.toContain('admin.')
    expect(branch).not.toContain('SERVICE_ROLE')
    // State guarded: the branch never asks the call log.
    expect(branch).not.toContain('hooks.priorApply')
  })

  it('holds its words to the migrations and the function it read them in', () => {
    expect(migration('20261009130000_billing_only_jobs.sql')).toContain(`RAISE EXCEPTION '${BILLING_ONLY_WORDS.replace(/'/g, "''")}'`)
    expect(migration('20261009130000_billing_only_jobs.sql')).toContain('BEFORE INSERT OR UPDATE OF job_id ON public.jobs_ledger_team_members')
    const gate = migration('20261127052337_site_secrecy.sql')
    expect(gate).toContain(`WHERE u.id = p_user_id AND u.role::text IN (${PAPERS_GATE_FREE_ROLES.map((r) => `'${r}'`).join(', ')})`)
    expect(gate).toContain("EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id AND u.role::text = 'subcontractor')")
    expect(gate).toContain("SELECT m.user_id, 'crew' FROM public.jobs_ledger_team_members m WHERE m.job_id = p_job_id")
    const lists = migration('20261118020000_job_papers_lists.sql')
    expect(lists).toContain('INNER JOIN public.jobs_ledger_team_members jtm ON jtm.job_id = jl.id AND jtm.user_id = auth.uid()')
    expect(lists).toContain(`WHERE id = auth.uid() AND role IN (${TALLY_TEAM_ROLES.map((r) => `'${r}'`).join(', ')})`)
    expect(migration('20260619120000_guard_activity_events_on_job_delete.sql')).toContain("(case when v_type = 'crew_removed' then ' removed from crew' else ' added to crew' end)")
    expect(migration('20260808153737_job_account_manager.sql')).toContain('AFTER DELETE ON public.jobs_ledger_team_members')
    expect(migration('20260808153737_job_account_manager.sql')).toContain('AND account_manager_user_id = OLD.user_id')
    expect(migration('20261124160000_job_papers_gc_page.sql')).toContain('No worker is named.')
    // A superintendent on the team hears progress and done by default, and not dates.
    expect(WATCH_DEFAULTS).toEqual({ progress: true, done: true, dates: false })
  })
})

describe('the call\'s shape', () => {
  it('takes a job id and users ids, trims, lowers and names each id once', () => {
    const built = jobTeamInput('plan_job_team', { team: { job_id: ` ${JOB.toUpperCase()} `, add: [BEN, BEN.toUpperCase()], remove: [ANA] } })
    expect(built).toEqual({ ok: true, p: { job_id: JOB, add: [BEN], remove: [ANA] }, target: JOB, planHash: null })
    const viaWrites = writeRpcBody('apply_job_team', { team: { job_id: JOB, add: [BEN] }, plan_hash: HASH })
    expect(viaWrites).toMatchObject({ ok: true, rpc: null, step: 'apply', body: { p: { job_id: JOB, add: [BEN], remove: [] } }, target: JOB, planHash: HASH })
  })

  it('refuses in words: no team, no job id, a name, nobody named, too many, no hash on the apply', () => {
    expect(jobTeamInput('plan_job_team', {})).toMatchObject({ ok: false, error: expect.stringContaining('needs team') })
    expect(inputRefusal({ job_id: 'JP901', add: [BEN] })).toContain("job_id is the job's id, which find_job gives")
    expect(inputRefusal({ job_id: JOB, add: ['ZZ Ben Field'] })).toContain('which is not a users id. find_person gives a person\'s id')
    expect(inputRefusal({ job_id: JOB, add: BEN })).toContain('add is a list of users ids')
    expect(inputRefusal({ job_id: JOB })).toContain('names nobody to add and nobody to take off')
    expect(inputRefusal({ job_id: JOB, add: [], remove: [] })).toContain('names nobody')
    const many = Array.from({ length: JOB_TEAM_MAX + 1 }, (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`)
    expect(inputRefusal({ job_id: JOB, remove: many })).toContain(`names ${JOB_TEAM_MAX + 1} people; the most a plan takes is ${JOB_TEAM_MAX}`)
    expect(inputRefusal({ job_id: JOB, add: [BEN] }, 'apply_job_team')).toContain('needs plan_hash')
  })
})

describe('who the Team row\'s picker lists', () => {
  it('lists an active person in one of its roles, a dev among them for the seat', () => {
    for (const role of [...JOB_TEAM_PICKER_ROLES, 'dev']) expect(notOfferedWhy(person(BEN, 'ZZ Ben Field', role))).toBeNull()
  })

  it('says why it does not list an archived person, a twin, a sample, the walk tester, or a role outside its list', () => {
    expect(notOfferedWhy(person(BEN, 'ZZ Ben Field', 'helpers', { archived: true }))).toBe("ZZ Ben Field is archived, and the Team row's picker does not list someone who has left.")
    for (const over of [{ twin: true }, { sample: true }, { walk_tester: true }]) expect(notOfferedWhy(person(BEN, 'ZZ Ben Field', 'helpers', over))).toContain('is a digital twin, a sample account or the walk tester')
    expect(notOfferedWhy(person(BEN, 'ZZ Ben Field', 'owner'))).toContain("ZZ Ben Field's role is owner, which the Team row's picker does not list. It lists assistant, master_technician")
    expect(notOfferedWhy(person(BEN, 'ZZ Ben Field', null))).toContain("role is not set")
  })
})

describe('the dry run', () => {
  it('shows the team before and after by name with each role, and what it writes', () => {
    const dry = plan(P({ add: [BEN], remove: [ANA] }), worldOf())
    expect(dry.toAdd.map((x) => x.id)).toEqual([BEN])
    expect(dry.toRemove.map((x) => x.id)).toEqual([ANA])
    expect(dry.reply).toMatchObject({
      job: { id: JOB, label: 'JP901' },
      team_before: [{ row: ROW_ANA, user_id: ANA, name: 'ZZ Ana Field', role: 'master_technician' }],
      add: [{ user_id: BEN, name: 'ZZ Ben Field', role: 'helpers' }],
      remove: [{ user_id: ANA, name: 'ZZ Ana Field', role: 'master_technician' }],
      dropped: [],
      team_after: [{ user_id: BEN, name: 'ZZ Ben Field', role: 'helpers' }],
      reads: "JP901's team: add ZZ Ben Field, take off ZZ Ana Field.",
      writes: ['one jobs_ledger_team_members row for ZZ Ben Field, inserted as you', "ZZ Ana Field's jobs_ledger_team_members row, deleted as you"],
    })
    expect(dry.reply.sends).toContain('Nothing is sent when a team row lands or goes.')
    expect(dry.reply.through).toContain('No function and no service role.')
  })

  it('drops what already holds and names it, and still plans the rest', () => {
    const dry = plan(P({ add: [ANA, BEN], remove: [CAL] }), worldOf())
    expect(dry.reply.dropped).toEqual([{ user_id: ANA, name: 'ZZ Ana Field', why: 'already on the team' }, { user_id: CAL, name: 'ZZ Cal Field', why: 'not on the team' }])
    expect(dry.toAdd.map((x) => x.id)).toEqual([BEN])
    expect(dry.toRemove).toEqual([])
    expect((dry.reply.team_after as Array<{ user_id: string }>).map((x) => x.user_id)).toEqual([ANA, BEN])
  })

  it('refuses a plan that changes nothing, and says how the team reads', () => {
    expect(refusal(P({ add: [ANA], remove: [BEN] }), worldOf())).toBe('Nothing to change on JP901: ZZ Ana Field is already on the team and ZZ Ben Field is not on the team. The team reads: ZZ Ana Field.')
    expect(refusal(P({ remove: [BEN] }), worldOf({ team: [] }))).toContain('The team is empty.')
  })

  it('refuses a job it cannot read, a person on both lists and an account it cannot read', () => {
    expect(refusal(P({ add: [BEN] }), worldOf({ job: null }))).toBe(`No job ${JOB} — it does not exist, or RLS hides it from you. find_job gives a job's id.`)
    expect(refusal(P({ add: [BEN, CAL], remove: [BEN] }), worldOf())).toBe('ZZ Ben Field is on both lists. A person is added or taken off, never both in one plan.')
    const stranger = 'eeeeeeee-1111-4111-8111-111111111111'
    expect(refusal(P({ add: [stranger] }), worldOf())).toContain(`No account ${stranger}`)
    expect(refusal(P({ remove: [stranger] }), worldOf())).toContain(`No account ${stranger}`)
  })

  it('refuses a person the picker does not list, and adds nobody else of that plan', () => {
    const gone = worldOf({ people: { ...PEOPLE, [BEN]: person(BEN, 'ZZ Ben Field', 'helpers', { archived: true }) } })
    expect(refusal(P({ add: [CAL, BEN] }), gone)).toBe("ZZ Ben Field is archived, and the Team row's picker does not list someone who has left. Nobody was added and nobody taken off.")
    const twin = worldOf({ people: { ...PEOPLE, [BEN]: person(BEN, 'ZZ Ben Field', 'estimator', { twin: true }) } })
    expect(refusal(P({ add: [BEN] }), twin)).toContain('is a digital twin, a sample account or the walk tester')
    const owner = worldOf({ people: { ...PEOPLE, [BEN]: person(BEN, 'ZZ Ben Field', 'owner') } })
    expect(refusal(P({ add: [BEN] }), owner)).toContain("role is owner, which the Team row's picker does not list")
  })

  it('takes an archived person off the team, as the chip\'s × does', () => {
    const world = worldOf({ people: { ...PEOPLE, [ANA]: person(ANA, 'ZZ Ana Field', 'helpers', { archived: true }) } })
    expect(plan(P({ remove: [ANA] }), world).toRemove.map((x) => x.id)).toEqual([ANA])
  })

  it('refuses an add on a billing-only job in the database\'s own words, and still takes a person off one', () => {
    const world = worldOf({ job: { ...worldOf().job!, billing_only: true } })
    expect(refusal(P({ add: [BEN] }), world)).toBe(`JP901 only carries a GC job's bills, and the database refuses a team row on it: "${BILLING_ONLY_WORDS}"`)
    expect(plan(P({ remove: [ANA] }), world).toRemove).toHaveLength(1)
  })

  it('says what follows from each row: the Activity lines, Tally, the Account Man, the superintendent\'s email, the Schedule', () => {
    const world = worldOf({ job: { ...worldOf().job!, account_manager_user_id: ANA }, team: [{ id: ROW_ANA, user_id: ANA }, { id: '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa', user_id: CAL }] })
    const dry = plan(P({ add: [BEN, DEE], remove: [ANA, CAL] }), world)
    const add = dry.reply.add as Array<{ user_id: string; then?: string[] }>
    const remove = dry.reply.remove as Array<{ user_id: string; then?: string[] }>
    expect(add.find((x) => x.user_id === BEN)!.then).toEqual(["As a Helper they see JP901 on their phone's Tally, with its boxes under On site, only while they are on its team."])
    expect(add.find((x) => x.user_id === DEE)!.then![0]).toContain('As a superintendent on the team they are emailed at their own sign-in address when a sub reports progress or done')
    expect(remove.find((x) => x.user_id === ANA)!.then).toEqual(["They are JP901's Account Man, and the database clears that when they leave the team."])
    expect(remove.find((x) => x.user_id === CAL)!.then).toEqual(['As a subcontractor they no longer see JP901 on Tally or its boxes under On site.'])
    expect(dry.reply.follows).toEqual([
      'The database writes "<name> added to crew" on JP901\'s Activity for each person added, in your name.',
      'The database writes "<name> removed from crew" on JP901\'s Activity for each person taken off, in your name.',
      'The Schedule puts a person back on the team when a schedule block on this job is saved for them, so someone still scheduled here returns with their next block.',
    ])
  })

  it('says what the papers gate does to a job newly opened to each person', () => {
    const last = (words: string[]): string => words[words.length - 1] ?? ''
    const papers = [{ id: 'p-own', paper_name: 'ZZ Site rules', site_secrecy_id: null }, { id: 'p-site', paper_name: 'ZZ Site secrecy', site_secrecy_id: 's-1' }]
    const world = worldOf({ papers, signed: [{ user_id: DEE, paper_id: 'p-own', site_secrecy_id: null }, { user_id: DEE, paper_id: 'p-elsewhere', site_secrecy_id: 's-1' }] })
    const dry = plan(P({ add: [BEN, CAL, DEE], remove: [ANA] }), world)
    const add = dry.reply.add as Array<{ user_id: string; then: string[] }>
    expect(last(add.find((x) => x.user_id === BEN)!.then)).toBe('JP901 is shut to them until they sign ZZ Site rules and ZZ Site secrecy: until then every list shows them its number alone, with no name and no address.')
    // A site's paper asks nothing of a subcontractor; the job's own paper still does.
    expect(last(add.find((x) => x.user_id === CAL)!.then)).toContain('is shut to them until they sign ZZ Site rules:')
    // A signed copy on another job of the site meets the site's paper.
    expect(last(add.find((x) => x.user_id === DEE)!.then)).toBe("They hold a signed copy of every paper JP901 requires, or the site's paper asks nothing of them, so the job is open to them.")
    expect(last(dry.reply.follows as string[])).toContain('JP901 requires 2 papers before it opens: ZZ Site rules and ZZ Site secrecy. Each person added is listed on its papers roster as crew.')
    expect(last(dry.reply.follows as string[])).toContain('no worker is named there')
    const office = plan(P({ add: [ANA] }), worldOf({ team: [], papers }))
    expect((office.reply.add as Array<{ then: string[] }>)[0]!.then).toEqual(['The papers gate never holds their role, so JP901 is open to them.'])
  })

  it('commits to the team as read: a row that changed moves the hash, and the same world hashes the same', async () => {
    const p = P({ add: [BEN] })
    const first = await planHash('plan_job_team', p, plan(p, worldOf()).reply)
    expect(await planHash('apply_job_team', p, plan(p, worldOf()).reply)).toBe(first)
    const moved = worldOf({ team: [{ id: ROW_ANA, user_id: ANA }, { id: '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa', user_id: CAL }] })
    expect(await planHash('apply_job_team', p, plan(p, moved).reply)).not.toBe(first)
  })
})

describe('papersOwed is the gate\'s own rule', () => {
  const own = { id: 'p-own', paper_name: 'ZZ Site rules', site_secrecy_id: null }
  const site = { id: 'p-site', paper_name: 'ZZ Site secrecy', site_secrecy_id: 's-1' }
  it('never holds the office roles', () => {
    for (const role of PAPERS_GATE_FREE_ROLES) expect(papersOwed(person(ANA, 'ZZ Ana', role), [own, site], [])).toEqual([])
  })
  it('holds a field person to each paper with no signed copy', () => {
    for (const role of ['helpers', 'estimator', 'superintendent']) expect(papersOwed(person(BEN, 'ZZ Ben', role), [own, site], [])).toEqual([own, site])
    expect(papersOwed(person(BEN, 'ZZ Ben', 'helpers'), [own, site], [{ user_id: BEN, paper_id: 'p-own', site_secrecy_id: null }])).toEqual([site])
    expect(papersOwed(person(BEN, 'ZZ Ben', 'helpers'), [own], [{ user_id: CAL, paper_id: 'p-own', site_secrecy_id: null }])).toEqual([own])
  })
  it('asks a site\'s paper of no subcontractor, and takes a signed copy from any job of the site', () => {
    expect(papersOwed(person(CAL, 'ZZ Cal', 'subcontractor'), [own, site], [])).toEqual([own])
    expect(papersOwed(person(BEN, 'ZZ Ben', 'helpers'), [site], [{ user_id: BEN, paper_id: 'p-other-job', site_secrecy_id: 's-1' }])).toEqual([])
    expect(papersOwed(person(BEN, 'ZZ Ben', 'helpers'), [site], [{ user_id: BEN, paper_id: 'p-other-job', site_secrecy_id: 's-2' }])).toEqual([site])
  })
})

describe('the reads name only what the catalog has', () => {
  it('reads the job, the team, the accounts, the papers and the signed copies through the door', async () => {
    const reader = catalogReader({
      rows: {
        jobs_ledger: [{ id: JOB, click_number: '901', hcp_number: null, job_name: 'ZZ Test job', billing_only: false, account_manager_user_id: null }],
        jobs_ledger_team_members: [{ id: ROW_ANA, user_id: ANA, created_at: '2026-12-01T00:00:00Z' }],
        users: [
          { id: ANA, name: 'ZZ Ana Field', role: 'master_technician', archived_at: null, is_digital_twin: false, is_sample: false, is_walk_tester: false },
          { id: BEN, name: 'ZZ Ben Field', role: 'helpers', archived_at: null, is_digital_twin: false, is_sample: false, is_walk_tester: false },
        ],
        job_required_papers: [{ id: 'p-own', paper_name: 'ZZ Site rules', site_secrecy_id: null }],
        people: [{ id: 'file-ben', account_user_id: BEN }],
        person_contract_documents: [{ person_id: 'file-ben', job_required_paper_id: 'p-own' }],
      },
    })
    const world = await readJobTeamWorld(reader, P({ add: [BEN] }))
    expect(reader.asked).toEqual(['rows:jobs_ledger', 'rows:jobs_ledger_team_members', 'rows:users', 'rows:job_required_papers', 'rows:people', 'rows:person_contract_documents'])
    expect(world.team).toEqual([{ id: ROW_ANA, user_id: ANA }])
    expect(world.people[BEN]).toEqual(person(BEN, 'ZZ Ben Field', 'helpers'))
    expect(world.signed).toEqual([{ user_id: BEN, paper_id: 'p-own', site_secrecy_id: null }])
    expect(papersOwed(world.people[BEN]!, world.papers, world.signed)).toEqual([])
  })

  it('reads no paper when the plan only takes people off, and stops at a job it cannot read', async () => {
    const reader = catalogReader({ rows: { jobs_ledger: [{ id: JOB, click_number: '901' }], jobs_ledger_team_members: [{ id: ROW_ANA, user_id: ANA }], users: [{ id: ANA, name: 'ZZ Ana Field', role: 'helpers' }] } })
    await readJobTeamWorld(reader, P({ remove: [ANA] }))
    expect(reader.asked).toEqual(['rows:jobs_ledger', 'rows:jobs_ledger_team_members', 'rows:users'])
    const none = catalogReader({ rows: {} })
    expect((await readJobTeamWorld(none, P({ add: [BEN] }))).job).toBeNull()
    expect(none.asked).toEqual(['rows:jobs_ledger'])
  })
})

describe('what the apply answers with', () => {
  const now = { team: [{ id: 'r-2', user_id: BEN }], people: PEOPLE }
  it('names who landed, who was held and why, and the team as it reads now', () => {
    const reply = jobTeamAppliedWords(worldOf(), [
      { act: 'add', user_id: BEN, name: 'ZZ Ben Field', landed: true },
      { act: 'add', user_id: CAL, name: 'ZZ Cal Field', landed: false, why: 'The app\'s API answered 403 (42501): new row violates row-level security policy' },
      { act: 'remove', user_id: ANA, name: 'ZZ Ana Field', landed: true },
    ], now)
    expect(reply).toMatchObject({
      job_id: JOB,
      done: "JP901's team: Added ZZ Ben Field. Took off ZZ Ana Field. 1 held, named under held with the reason.",
      added: ['ZZ Ben Field'],
      removed: ['ZZ Ana Field'],
      held: [{ name: 'ZZ Cal Field', user_id: CAL, was_to: 'be added', why: expect.stringContaining('row-level security') }],
      team_now: [{ user_id: BEN, name: 'ZZ Ben Field', role: 'helpers' }],
    })
    expect(reply.next).toContain('Plan again for the people held')
  })

  it('says so when nothing landed and when the team could not be read back', () => {
    const reply = jobTeamAppliedWords(worldOf(), [{ act: 'remove', user_id: ANA, name: 'ZZ Ana Field', landed: false }], null)
    expect(reply.done).toBe("JP901's team: Nothing landed. 1 held, named under held with the reason.")
    expect(reply.held).toEqual([{ name: 'ZZ Ana Field', user_id: ANA, was_to: 'be taken off', why: 'the table gave no reason' }])
    expect(reply.team_now).toBe('The team could not be read back; get_job reads it.')
  })
})
