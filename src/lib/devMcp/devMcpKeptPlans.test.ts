/**
 * The dev seat's half of the one approvals list (punch list #315, upgrade 3a): keep: true on a person-file plan verb,
 * list_kept_plans, drop_kept_plan, and an apply that settles the plan it applied. Made-up people and words.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  KEPT_ARGS_MAX_BYTES,
  KEPT_PLAN_LIST_COLUMNS,
  KEPT_PLAN_LIST_MAX,
  KEPT_PLAN_WHOLE_COLUMNS,
  KEPT_REPLY_MAX_BYTES,
  KEPT_WHY_MAX,
  KEPT_WORDS_MAX,
  decideBody,
  dropKeptPlanInput,
  hrEntryReplacedKinds,
  keepAsk,
  keepBody,
  keptPlanByHashQuery,
  keptPlanOffQuery,
  keptPlanOffWords,
  keptPlanPersonOfArgs,
  keptPlanStoredArgs,
  keptPlanVerbOfApply,
  keptPlanWhyTail,
  keptPlanWholeQuery,
  keptPlanWholeReply,
  keptPlansInput,
  keptPlansListQuery,
  keptPlansListReply,
  keptReplyForStore,
  keptWords,
  notKeptWords,
  sameKeptArgs,
  settledWords,
  staleCandidates,
  withReplaces,
  type KeptPlanRead,
} from '../../../supabase/functions/_shared/devMcpKeptPlans'
const PERSON_OF_PLAN = '11111111-2222-4333-8444-555555555555'
import { WRITE_VERBS, isWriteVerb, planCommitment, planHash, planHashNamingCaller, planNamesCaller, stateGuarded, writeRpcBody } from '../../../supabase/functions/_shared/devMcpWrites'
import { CATALOG_RPCS, CATALOG_TABLES } from '../../../supabase/functions/dev-mcp/catalog'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')
const EDGE = readFileSync('docs/EDGE_FUNCTIONS.md', 'utf8')
const HR = readFileSync('docs/HR_FILES.md', 'utf8')
const MIGRATION = readFileSync('supabase/migrations/20261113120000_dev_seat_kept_plans.sql', 'utf8')

const PERSON = '11111111-2222-4333-8444-555555555555'
const OTHER = '22222222-2222-4333-8444-555555555555'
const REPORT = '99999999-2222-4333-8444-555555555555'
const K1 = 'aaaaaaa1-2222-4333-8444-555555555555'
const K2 = 'aaaaaaa2-2222-4333-8444-555555555555'
const K3 = 'aaaaaaa3-2222-4333-8444-555555555555'
const HASH = 'a'.repeat(64)
const WORDS = 'Files one entry on the March 30 call, as Pat told it. Nothing else on the file changes.'
const ENTRY = { person_id: PERSON, entries: [{ entry_date: '2026-03-30', source: 'conversation', content: 'Called in at 6:40.' }] }
const ymdOf = (iso: string) => iso.slice(0, 10)

const row = (id: string, over: Partial<KeptPlanRead> = {}): KeptPlanRead => ({
  id,
  person_id: PERSON,
  verb: 'plan_hr_entry',
  plan_hash: HASH,
  words: WORDS,
  author_label: 'Dev One',
  session_label: 'the Tuesday session',
  kept_at: '2026-11-17T15:00:00Z',
  state: 'waiting',
  decided_label: null,
  decided_at: null,
  decided_why: null,
  ...over,
})

describe('keep: true on a plan (devMcpKeptPlans.ts over the tab\'s kernel)', () => {
  it('a plan that asks nothing is left alone, and an ask is read before any dry run runs', () => {
    expect(keepAsk('plan_hr_entry', { entry: ENTRY })).toBeNull()
    expect(keepAsk('plan_hr_entry', { entry: ENTRY, keep: false })).toBeNull()
    // Another verb's own `keep` is not this list's key: the review of theme marks keeps a list of mark ids.
    expect(keepAsk('plan_theme_review', { keep: ['11111111-2222-4333-8444-555555555555'], take_off: [] })).toBeNull()
    expect(keepAsk('apply_theme_review', { keep: ['11111111-2222-4333-8444-555555555555'], plan_hash: HASH })).toBeNull()
    expect(writeRpcBody('plan_theme_review', { keep: ['11111111-2222-4333-8444-555555555555'] })).toMatchObject({ ok: true, rpc: 'dev_theme_review_write' })
    const ask = keepAsk('plan_hr_entry', { entry: ENTRY, keep: true, words: `  ${WORDS}  `, session: ' the Tuesday session ' })
    expect(ask).toEqual({ ok: true, verb: 'plan_hr_entry', words: WORDS, session: 'the Tuesday session', stored: { entry: ENTRY } })
    // The seat's own keys are never stored: an apply sends the verb's arguments and the hash.
    expect(keptPlanStoredArgs({ entry: ENTRY, keep: true, words: WORDS, session: 's', plan_hash: HASH })).toEqual({ entry: ENTRY })
    expect(keepAsk('plan_person_doc', { doc: { person_id: PERSON, kind: 'summary', markdown: '## Trajectory\nSteady.' }, keep: true, words: WORDS })).toMatchObject({ ok: true, verb: 'plan_person_doc', session: null })
    expect(keepAsk('plan_person_report', { report: { report_id: REPORT, action: 'file' }, keep: true, words: WORDS })).toMatchObject({ ok: true, verb: 'plan_person_report' })
  })

  it('refuses in words: no words, a verb the list does not take, an apply, a file\'s bytes, counsel-only, a plan too large', () => {
    const bad = (verb: string, args: Record<string, unknown>, words: string) => {
      const r = keepAsk(verb, args)
      expect(r && !r.ok ? r.error : `kept: ${JSON.stringify(r)}`, words).toContain(words)
    }
    bad('plan_hr_entry', { entry: ENTRY, keep: 'yes' }, 'keep is true, or left out')
    bad('plan_hr_entry', { entry: ENTRY, keep: true }, 'a kept plan needs words')
    bad('plan_hr_entry', { entry: ENTRY, keep: true, words: 'x'.repeat(KEPT_WORDS_MAX + 1) }, 'a kept plan needs words')
    bad('plan_hr_entry', { entry: ENTRY, keep: true, words: WORDS, session: 'x'.repeat(121) }, 'session is the name this session goes by')
    bad('apply_hr_entry', { entry: ENTRY, keep: true, words: WORDS, plan_hash: HASH }, 'keep goes on the plan, not the apply')
    bad('plan_case', { case: { person_id: PERSON, log: ['x'] }, keep: true, words: WORDS }, 'plan_case is not a plan that can be kept')
    bad('plan_person_evidence', { evidence: { person_id: PERSON, files: [{ name: 'a.pdf', content_base64: 'AAAA' }] }, keep: true, words: WORDS }, 'is not a plan that can be kept')
    bad('plan_person_doc', { doc: { person_id: PERSON, title: 'For counsel', markdown: 'x', counsel_only: true }, keep: true, words: WORDS }, 'A counsel-only plan is not kept')
    bad('plan_person_doc', { doc: { person_id: PERSON, kind: 'narrative', markdown: 'x'.repeat(KEPT_ARGS_MAX_BYTES) }, keep: true, words: WORDS }, 'a plan this large is not kept')
  })

  it('names the person the arguments write to, and leaves a field report\'s to the report', () => {
    expect(keptPlanPersonOfArgs('plan_hr_entry', { entry: { ...ENTRY, person_id: PERSON.toUpperCase() } })).toBe(PERSON)
    expect(keptPlanPersonOfArgs('plan_person_doc', { doc: { person_id: PERSON, kind: 'summary' } })).toBe(PERSON)
    expect(keptPlanPersonOfArgs('plan_person_doc', { doc: { kind: 'summary' } })).toBeNull()
    expect(keptPlanPersonOfArgs('plan_person_report', { report: { report_id: REPORT, action: 'file' } })).toBeNull()
  })

  it('the door\'s body holds the verb\'s own arguments, the plan\'s own hash and the reply as shown; a long reply is cut and says so', () => {
    const ask = keepAsk('plan_hr_entry', { entry: ENTRY, keep: true, words: WORDS, session: 'the Tuesday session' })
    if (!ask || !ask.ok) throw new Error('the ask should be kept')
    const planned = { plan_hash: HASH, next: 'Read this plan.', person: { id: PERSON, name: 'Pat Doe' }, entries_inserted: 1 }
    expect(keepBody(ask, PERSON, HASH, planned)).toEqual({ p: { person_id: PERSON, verb: 'plan_hr_entry', args: { entry: ENTRY }, plan_hash: HASH, reply: planned, words: WORDS, session: 'the Tuesday session' } })
    const long = keptReplyForStore({ plan_hash: HASH, changes: 'é'.repeat(60_000) })
    expect(long).toMatchObject({ shortened: true, plan_hash: HASH })
    expect(new TextEncoder().encode(JSON.stringify(long)).length).toBeLessThanOrEqual(KEPT_REPLY_MAX_BYTES)
    expect(String(long.why)).toContain('Plan again with the kept arguments to read it whole')
    expect(keptReplyForStore('ok')).toEqual({ result: 'ok' })
    // What the plan's reply gains, kept or not.
    expect(keptWords('plan_hr_entry', { kept_id: K1, state: 'waiting', waiting: 2 })).toMatchObject({ kept_id: K1, kept: { state: 'waiting', waiting_on_this_file: 2 } })
    expect(String((keptWords('plan_person_doc', { kept_id: K1 }).kept as { next: string }).next)).toContain('call apply_person_doc with the same arguments and plan_hash')
    expect(notKeptWords('dev_kept_plan_keep: this plan is already kept and waiting')).toMatchObject({ kept_id: null, not_kept: { why: 'dev_kept_plan_keep: this plan is already kept and waiting' } })
  })
})

describe('list_kept_plans', () => {
  it('reads its input, and builds the reads the seat sends as the dev', () => {
    expect(keptPlansInput({})).toEqual({ ok: true, id: null, person: null, show: 'waiting' })
    expect(keptPlansInput({ person: ' Pat Doe ', show: 'all' })).toEqual({ ok: true, id: null, person: 'Pat Doe', show: 'all' })
    expect(keptPlansInput({ id: K1.toUpperCase() })).toEqual({ ok: true, id: K1, person: null, show: 'waiting' })
    expect(keptPlansInput({ id: 'the first one' })).toMatchObject({ ok: false })
    expect(keptPlansInput({ show: 'stale' })).toMatchObject({ ok: false })
    expect(keptPlansListQuery(PERSON, 'waiting')).toBe(`select=${KEPT_PLAN_LIST_COLUMNS}&person_id=eq.${PERSON}&state=in.(waiting,stale)&order=kept_at.desc&limit=${KEPT_PLAN_LIST_MAX}`)
    expect(keptPlansListQuery(null, 'all')).toBe(`select=${KEPT_PLAN_LIST_COLUMNS}&order=kept_at.desc&limit=${KEPT_PLAN_LIST_MAX}`)
    expect(keptPlanWholeQuery(K1)).toBe(`select=${KEPT_PLAN_WHOLE_COLUMNS}&id=eq.${K1}&limit=1`)
    expect(keptPlanByHashQuery('plan_hr_entry', HASH)).toBe(`select=id,person_id,verb,plan_hash,args,state&verb=eq.plan_hr_entry&plan_hash=eq.${HASH}&state=eq.waiting&limit=5`)
    // Nothing that is not a keepable verb and a whole hash ever reaches a query string.
    expect(keptPlanByHashQuery('plan_case', HASH)).toBeNull()
    expect(keptPlanByHashQuery('plan_hr_entry', `${HASH}&state=eq.applied`)).toBeNull()
    // Every column named is one the table has, and the list never reads the arguments.
    const columns = Object.keys(CATALOG_TABLES.dev_seat_kept_plans!.columns)
    for (const c of KEPT_PLAN_WHOLE_COLUMNS.split(',')) expect(columns, c).toContain(c)
    expect(KEPT_PLAN_LIST_COLUMNS.split(',')).not.toContain('args')
    expect(KEPT_PLAN_LIST_COLUMNS.split(',')).not.toContain('reply')
  })

  it('the plans that wait, the longest wait first, then the ones that went stale this week; a waiting row carries its hash', () => {
    const rows = [
      row(K2, { kept_at: '2026-11-19T10:00:00Z', verb: 'plan_person_doc', person_id: OTHER }),
      row(K1, { kept_at: '2026-11-17T15:00:00Z' }),
      row(K3, { state: 'stale', decided_label: 'Dev Two', decided_at: '2026-11-18T09:00:00Z', decided_why: 'the document was saved since' }),
      row('old-stale', { state: 'stale', decided_at: '2026-10-01T09:00:00Z', decided_why: 'old' }),
    ]
    const nameOf = (id: string) => (id === PERSON ? 'Pat Doe' : id === OTHER ? 'Sam Roe' : null)
    const out = keptPlansListReply(rows, { show: 'waiting', person: null }, nameOf, '2026-11-19', ymdOf) as { waiting: number; plans: Record<string, unknown>[]; stale_this_week: Record<string, unknown>[]; next: string }
    expect(out.waiting).toBe(2)
    expect(out.plans.map((p) => p.kept_id)).toEqual([K1, K2])
    expect(out.plans[0]).toEqual({
      kept_id: K1,
      person: { id: PERSON, name: 'Pat Doe' },
      about: 'an HR entry',
      verb: 'plan_hr_entry',
      state: 'waiting',
      words: WORDS,
      kept: 'Kept by Dev One’s agent, the Tuesday session, Nov 17, 2026',
      kept_at: '2026-11-17T15:00:00Z',
      age: 'waiting 2 days',
      plan_hash: HASH,
    })
    expect(out.plans[1]).toMatchObject({ about: 'an HR document', person: { id: OTHER, name: 'Sam Roe' }, age: 'waiting today' })
    expect(out.stale_this_week).toEqual([expect.objectContaining({ kept_id: K3, state: 'stale', decided: { by: 'Dev Two', at: '2026-11-18T09:00:00Z', why: 'the document was saved since' } })])
    expect(out.stale_this_week[0]).not.toHaveProperty('plan_hash')
    expect(out.next).toContain("only on the owner's yes for that plan")
    const all = keptPlansListReply(rows, { show: 'all', person: { id: PERSON, name: 'Pat Doe' } }, nameOf, '2026-11-19', ymdOf) as { plans: unknown[] }
    expect(all.plans).toHaveLength(4)
    expect(all).not.toHaveProperty('stale_this_week')
  })

  it('one plan whole carries the arguments and the call that applies it; a decided plan offers none', () => {
    const whole = keptPlanWholeReply(row(K1, { args: { entry: ENTRY }, reply: { plan_hash: HASH, entries_inserted: 1 } }), 'Pat Doe', '2026-11-19', ymdOf) as Record<string, unknown>
    expect(whole).toMatchObject({ kept_id: K1, plan_hash: HASH, args: { entry: ENTRY }, reply_as_kept: { plan_hash: HASH, entries_inserted: 1 } })
    expect(whole.apply).toMatchObject({ verb: 'apply_hr_entry', arguments: { entry: ENTRY, plan_hash: HASH } })
    expect(String((whole.apply as { rule: string }).rule)).toContain("Only on the owner's yes for this plan")
    const dropped = keptPlanWholeReply(row(K2, { state: 'dropped', decided_at: '2026-11-18T09:00:00Z', decided_why: 'superseded', args: { entry: ENTRY } }), 'Pat Doe', '2026-11-19', ymdOf)
    expect(dropped.apply).toBeNull()
  })
})

describe('an apply settles the kept plan, and drop_kept_plan takes one off', () => {
  it('knows which applies can settle one, and which waiting rows a failed hash turns stale', () => {
    expect([keptPlanVerbOfApply('apply_hr_entry'), keptPlanVerbOfApply('apply_person_doc'), keptPlanVerbOfApply('apply_person_report'), keptPlanVerbOfApply('apply_case'), keptPlanVerbOfApply('plan_hr_entry')]).toEqual(['plan_hr_entry', 'plan_person_doc', 'plan_person_report', null, null])
    // The same arguments in another key order are the same plan; the seat's own keys do not count.
    expect(sameKeptArgs({ entry: { entries: ENTRY.entries, person_id: PERSON } }, { entry: ENTRY, plan_hash: HASH })).toBe(true)
    expect(sameKeptArgs({ entry: ENTRY }, { entry: { ...ENTRY, entries: [] }, plan_hash: HASH })).toBe(false)
    // A session that quoted a kept plan's hash over other arguments does not turn that plan stale.
    expect(staleCandidates([{ id: K1, args: { entry: ENTRY } }, { id: K2, args: { entry: { ...ENTRY, person_id: OTHER } } }], { entry: ENTRY, plan_hash: HASH })).toEqual([K1])
  })

  it('the decision\'s body and the words an apply\'s reply gains', () => {
    expect(decideBody(K1, 'applied')).toEqual({ p_id: K1, p_state: 'applied' })
    expect(decideBody(K1, 'stale', '  the document was saved since  ')).toEqual({ p_id: K1, p_state: 'stale', p_why: 'the document was saved since' })
    expect(String(decideBody(K1, 'stale', 'x'.repeat(KEPT_WHY_MAX + 80)).p_why)).toHaveLength(KEPT_WHY_MAX)
    expect(settledWords([], 'applied', null)).toEqual({})
    expect(settledWords([K1], 'applied', null)).toMatchObject({ kept: { state: 'applied', kept_ids: [K1] } })
    expect(settledWords([K1], 'stale', null)).toMatchObject({ kept: { state: 'stale' } })
    // The write already landed: a decision that fails is said, and never fails the apply.
    expect(settledWords([K1], 'applied', 'permission denied')).toMatchObject({ kept: { state: 'waiting', kept_ids: [K1] } })
  })

  it('drop_kept_plan needs the plan and a reason, and is one write verb over the decision door', () => {
    expect(dropKeptPlanInput({ id: K1.toUpperCase(), why: '  Superseded by the Thursday plan.  ' })).toEqual({ ok: true, body: { p_id: K1, p_state: 'dropped', p_why: 'Superseded by the Thursday plan.' }, target: K1 })
    for (const input of [{}, { id: K1 }, { id: K1, why: '   ' }, { id: 'the first one', why: 'x' }, { id: K1, why: 'x'.repeat(KEPT_WHY_MAX + 1) }]) expect(dropKeptPlanInput(input), JSON.stringify(input)).toMatchObject({ ok: false, error: expect.stringContaining('drop_kept_plan needs id') })
    expect(isWriteVerb('drop_kept_plan')).toBe(true)
    expect(WRITE_VERBS.drop_kept_plan).toEqual({ rpc: 'dev_kept_plan_decide', step: 'drop' })
    expect(writeRpcBody('drop_kept_plan', { id: K1, why: 'Superseded.' })).toEqual({ ok: true, rpc: 'dev_kept_plan_decide', step: 'drop', body: { p_id: K1, p_state: 'dropped', p_why: 'Superseded.' }, dryRunBody: null, target: K1, planHash: null })
    expect(writeRpcBody('drop_kept_plan', { id: K1 })).toMatchObject({ ok: false })
    // The three keepable plans stay what they were in the grammar: keep is the seat's key, not the verb's.
    expect(writeRpcBody('plan_hr_entry', { entry: ENTRY, keep: true, words: WORDS })).toMatchObject({ ok: true, body: { p: ENTRY, p_dry_run: true } })
  })
})

describe('v2.8102: a plan taken off is not applied, a replaced document is committed to, and the log keeps the hash', () => {
  const sent = { entry: ENTRY, plan_hash: HASH }

  it('reads every kept plan under the verb and hash that waits or was taken off', () => {
    expect(keptPlanOffQuery('plan_hr_entry', HASH)).toBe(`select=id,args,state,decided_label,decided_why&verb=eq.plan_hr_entry&plan_hash=eq.${HASH}&state=in.(waiting,dropped,stale)&order=kept_at.desc&limit=20`)
    expect(keptPlanOffQuery('plan_case', HASH)).toBeNull()
    expect(keptPlanOffQuery('plan_hr_entry', `${HASH}&state=eq.applied`)).toBeNull()
  })

  it('refuses a dropped plan with who and why, and a stale one with why', () => {
    const dropped = keptPlanOffWords([{ args: { entry: ENTRY }, state: 'dropped', decided_label: 'Dev One', decided_why: 'Not this week' }], sent)
    expect(dropped).toBe('Nothing written: this plan was kept for a yes and dropped by Dev One: Not this week. A dropped plan is never applied. If it is wanted after all, plan it again with keep: true and wait for the yes.')
    const stale = keptPlanOffWords([{ args: { entry: ENTRY }, state: 'stale', decided_why: 'The narrative was saved since.' }], sent)
    expect(stale).toBe('Nothing written: this plan was kept for a yes and went stale: The narrative was saved since. Plan again, and keep the new plan if it still needs a yes.')
  })

  it('ends the reason with one stop, whatever the reason was written with', () => {
    expect(keptPlanWhyTail('Not this week')).toBe(': Not this week.')
    expect(keptPlanWhyTail('Not this week.')).toBe(': Not this week.')
    expect(keptPlanWhyTail('  Not this week. . ')).toBe(': Not this week.')
    expect(keptPlanWhyTail('Why this one?')).toBe(': Why this one?')
    expect(keptPlanWhyTail('')).toBe('.')
    expect(keptPlanWhyTail(null)).toBe('.')
    // A person's reason that ends in a stop read with two, and the stale check's with none read as one run.
    const dropped = keptPlanOffWords([{ args: { entry: ENTRY }, state: 'dropped', decided_label: 'Dev One', decided_why: 'It failed the list check.' }], sent)
    expect(dropped).toContain('dropped by Dev One: It failed the list check. A dropped plan is never applied.')
    expect(dropped).not.toContain('..')
    const stale = keptPlanOffWords([{ args: { entry: ENTRY }, state: 'stale', decided_why: 'The narrative was saved since' }], sent)
    expect(stale).toContain('went stale: The narrative was saved since. Plan again,')
    expect(keptPlanOffWords([{ args: { entry: ENTRY }, state: 'stale' }], sent)).toContain('went stale. Plan again,')
  })

  it('lets through a plan never kept, one that still waits, one kept again after a drop, and another plan under the same hash', () => {
    expect(keptPlanOffWords([], sent)).toBeNull()
    expect(keptPlanOffWords([{ args: { entry: ENTRY }, state: 'waiting' }], sent)).toBeNull()
    expect(keptPlanOffWords([{ args: { entry: ENTRY }, state: 'waiting' }, { args: { entry: ENTRY }, state: 'dropped', decided_why: 'x' }], sent)).toBeNull()
    expect(keptPlanOffWords([{ args: { entry: { ...ENTRY, person_id: OTHER } }, state: 'dropped', decided_why: 'x' }], sent)).toBeNull()
  })

  it('an HR entry plan names the fixed documents it replaces or adds to, and its reply carries when each last changed', () => {
    expect(hrEntryReplacedKinds(ENTRY)).toEqual([])
    expect(hrEntryReplacedKinds({ ...ENTRY, summary: 'S' })).toEqual(['summary'])
    expect(hrEntryReplacedKinds({ ...ENTRY, narrative: '' })).toEqual(['narrative'])
    expect(hrEntryReplacedKinds({ ...ENTRY, summary: 'S', narrative_append: 'more' })).toEqual(['summary', 'narrative'])
    expect(hrEntryReplacedKinds(null)).toEqual([])
    const reply = { entries_inserted: 0, narrative_written: true }
    expect(withReplaces(reply, [], [])).toBe(reply)
    expect(withReplaces(reply, ['summary', 'narrative'], [{ kind: 'narrative', updated_at: '2026-11-13T05:22:32+00:00' }])).toEqual({ ...reply, replaces: { summary: null, narrative: '2026-11-13T05:22:32+00:00' } })
  })

  it('the server checks the kept plan before it writes, commits an entry plan to what it replaces, and keeps the hash on a cut log row', () => {
    // The check sits after the hash matched and before the one-apply check and the write.
    const gate = SERVER.indexOf('const off = await keptPlanOff(session, name, args, fresh)')
    const write = SERVER.indexOf('const prior = stateGuarded(name) ? null : await hooks.priorApply(name, fresh)')
    expect(gate).toBeGreaterThan(0)
    expect(write).toBeGreaterThan(gate)
    expect(SERVER).toContain("if (off) return refused(off, { target: built.target })")
    // A read of the kept plans that fails refuses the apply: the drop is the owner's no.
    expect(SERVER).toContain('so this plan is not known to still stand')
    // The same reply at plan and at apply, so the two hash alike.
    expect(SERVER).toContain('res.body = await hrEntryReply(session, name, built.body.p, res.body)')
    expect(SERVER).toContain('dry.body = await hrEntryReply(session, name, built.body.p, dry.body)')
    expect(SERVER).toContain("{ truncated: true, ...(typeof args.plan_hash === 'string' ? { plan_hash: args.plan_hash.trim().toLowerCase() } : {}), preview: text.slice(0, 3900) }")
    // A log that cannot be read refuses the apply instead of letting a second one through.
    expect(SERVER).toContain('so whether this plan was already applied is not known')
  })
})

describe('the seat, its docs and the migration carry the list', () => {
  it('the catalog knows the table and both doors, and the migration grants them to a dev alone', () => {
    expect(CATALOG_RPCS.dev_kept_plan_keep).toBeTruthy()
    expect(CATALOG_RPCS.dev_kept_plan_decide).toBeTruthy()
    expect(MIGRATION).toContain("SELECT ARRAY['plan_hr_entry', 'plan_person_doc', 'plan_person_report']")
    expect(MIGRATION).toContain('GRANT EXECUTE ON FUNCTION public.dev_kept_plan_keep(jsonb) TO authenticated;')
    expect(MIGRATION).toContain('GRANT EXECUTE ON FUNCTION public.dev_kept_plan_decide(uuid, text, text) TO authenticated;')
  })

  it('the server keeps a plan only after its dry run, settles one after an apply, and never keeps through view_as', () => {
    for (const v of ['list_kept_plans', 'drop_kept_plan']) {
      expect(SERVER).toContain(`case '${v}':`)
      expect(SERVER).toContain(`name: '${v}',`)
    }
    expect(SERVER).toContain("restPost(session, 'rpc/dev_kept_plan_keep', keepBody(")
    expect(SERVER).toContain("restPost(session, 'rpc/dev_kept_plan_decide', decideBody(")
    expect(SERVER).toContain('list_kept_plans reads the plans kept for a yes')
    // A kept plan's hash is read by the seat's own query: the door's generic reads redact a column named *_hash.
    expect(SERVER).toContain("restGet(session, 'dev_seat_kept_plans', ")
  })

  it('the README, the function reference and the HR reference say what the seat keeps, lists and drops', () => {
    expect(README).toContain('`list_kept_plans(person?, id?, show?)` · `drop_kept_plan(id, why)`')
    expect(README).toContain('`keep: true`')
    expect(EDGE).toContain('a plan kept for a yes from the seat')
    expect(HR).toContain('`list_kept_plans`')
    expect(README).toContain('refused before anything is written (v2.8102 / 0.122.0)')
    expect(EDGE).toContain('**v2.8102 (server 0.122.0) — a plan taken off is not applied**')
    expect(HR).toContain('v2.8102')
  })

  it('the audit · a plan does not commit to who ran it, so any dev may apply a plan kept for a yes', async () => {
    const payload = { person_id: PERSON_OF_PLAN, entries: [{ entry_date: '2026-11-20', content: 'Late on the 3rd.' }] }
    const reply = (by: string) => ({ dry_run: true, person: { id: PERSON_OF_PLAN, name: 'Pat Doe' }, author_label: by, entries: [{ entry_date: '2026-11-20', source: 'conversation', chars: 16 }], entries_inserted: 1 })
    // Two devs' dry runs differ only in the caller's name: one hash.
    const a = await planHash('plan_hr_entry', payload, reply('Dana Dev'))
    expect(await planHash('apply_hr_entry', payload, reply('Lee Dev'))).toBe(a)
    // What the plan says of the file still counts.
    expect(await planHash('plan_hr_entry', payload, { ...reply('Dana Dev'), entries_inserted: 2 })).not.toBe(a)
    // The hash as it was made before names the caller: it differs by dev, and it is the old commitment whole.
    const old = await planHashNamingCaller('plan_hr_entry', payload, reply('Dana Dev'))
    expect(old).not.toBe(a)
    expect(await planHashNamingCaller('apply_hr_entry', payload, reply('Lee Dev'))).not.toBe(old)
    expect(planCommitment('plan_hr_entry', reply('Dana Dev'), true)).toEqual({ person: { id: PERSON_OF_PLAN, name: 'Pat Doe' }, author_label: 'Dana Dev', entries: [{ entry_date: '2026-11-20', source: 'conversation', chars: 16 }], entries_inserted: 1 })
    expect(planCommitment('plan_hr_entry', reply('Dana Dev'))).not.toHaveProperty('author_label')
    // A person's document: the caller's name is left out, and the file's own author, its state before, stays in.
    const doc = (by: string, before: string) => ({ dry_run: true, person: { id: PERSON_OF_PLAN, name: 'Pat Doe' }, document: null, before: { author_label: before, chars: 10 }, after: { chars: 12 }, author_label: by })
    const d = await planHash('plan_person_doc', {}, doc('Dana Dev', 'Sam Earlier'))
    expect(await planHash('plan_person_doc', {}, doc('Lee Dev', 'Sam Earlier'))).toBe(d)
    expect(await planHash('plan_person_doc', {}, doc('Dana Dev', 'Someone Else'))).not.toBe(d)
    // No other verb ever named its caller, so none has a second hash, and its commitment keeps every key.
    expect(planNamesCaller('plan_engagement')).toBe(false)
    expect(await planHashNamingCaller('plan_engagement', {}, { author_label: 'x' })).toBeNull()
    expect(planCommitment('plan_engagement', { dry_run: true, author_label: 'x', done: [] })).toEqual({ author_label: 'x', done: [] })
    // The server honours a quoted hash of either kind, and reads the log under both before it writes.
    expect(SERVER).toContain('const fresh = plain !== built.planHash && named !== null && named === built.planHash ? named : plain')
    expect(SERVER).toContain('const priorOther = otherHash === null || stateGuarded(name) ? null : await hooks.priorApply(name, otherHash)')
  })

  it('the audit · a document id is stored as the write reads it, so the door’s counsel-only check sees it', () => {
    const DOC = 'bbbbbbb1-2222-4333-8444-555555555555'
    const sent = { doc: { person_id: PERSON_OF_PLAN, doc_id: ` ${DOC}\n`, markdown: 'New words.' }, keep: true, words: 'Tighten the summary.' }
    const stored = keptPlanStoredArgs(sent)
    expect(stored).toEqual({ doc: { person_id: PERSON_OF_PLAN, doc_id: DOC, markdown: 'New words.' } })
    // The arguments handed in are not changed, and a clean id is handed back as it was.
    expect(sent.doc.doc_id).toBe(` ${DOC}\n`)
    const clean = { doc: { person_id: PERSON_OF_PLAN, doc_id: DOC } }
    expect(keptPlanStoredArgs(clean).doc).toBe(clean.doc)
    // An apply that sends the id either way is the plan that was kept, whichever way it was stored.
    expect(sameKeptArgs(stored, sent)).toBe(true)
    expect(sameKeptArgs({ doc: { person_id: PERSON_OF_PLAN, doc_id: ` ${DOC}\n`, markdown: 'New words.' } }, { doc: { person_id: PERSON_OF_PLAN, doc_id: DOC, markdown: 'New words.' } })).toBe(true)
    expect(sameKeptArgs(stored, { doc: { person_id: PERSON_OF_PLAN, doc_id: DOC, markdown: 'Other words.' } })).toBe(false)
  })

  it('the audit · a standing is guarded by its own state, so a stretch taken off can be recorded again alike', () => {
    expect(stateGuarded('apply_engagement')).toBe(true)
    // An HR entry has no state of its own to refuse a replay: the log's rule still holds it.
    expect(stateGuarded('apply_hr_entry')).toBe(false)
    expect(stateGuarded('apply_person_doc')).toBe(false)
  })
})
