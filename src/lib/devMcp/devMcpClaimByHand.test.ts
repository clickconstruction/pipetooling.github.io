/**
 * The dev seat's claim set by hand (v2.9736; server 0.145.0; punch list #513, piece 1): plan_claim_by_hand →
 * apply_claim_by_hand. The kernel runs here against a made-up world; the pins hold the server, its instructions, the
 * README and the function docs to it, and hold the verb to the Lien desk's own claim box: its row, its amount off
 * and its clear.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CLAIM_BY_HAND_AMOUNT_MAX,
  CLAIM_BY_HAND_COLS,
  CLAIM_BY_HAND_REASON_MAX,
  CLAIM_BY_HAND_VERBS,
  claimByHandAppliedWords,
  claimByHandArgsForLog,
  claimByHandDryRun,
  claimByHandInput,
  isClaimByHandVerb,
  readClaimByHandWorld,
  type ClaimByHandPayload,
  type ClaimByHandStanding,
  type ClaimByHandWorld,
} from '../../../supabase/functions/_shared/devMcpClaimByHand'
import { affidavitDeskEntry, affidavitDraftDryRun, type AffidavitDraftWorld } from '../../../supabase/functions/_shared/devMcpAffidavitDraft'
import { WRITE_VERBS, isWriteVerb, planHash, planVerbFor, stateGuarded, writeRpcBody } from '../../../supabase/functions/_shared/devMcpWrites'
import { correctedClaim } from '../jobs/lienClaimCorrection'
import type { LienAffidavitRow } from '../jobs/lienDeskAffidavits'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')
const EDGE = readFileSync('docs/EDGE_FUNCTIONS.md', 'utf8')
const BOX = readFileSync('src/components/jobs/LienClaimBox.tsx', 'utf8')
const BOX_IO = readFileSync('src/lib/jobs/lienClaimCorrectionIo.ts', 'utf8')
const AFFIDAVIT_KERNEL = readFileSync('supabase/functions/_shared/devMcpAffidavitDraft.ts', 'utf8')

const JOB = '99999999-1111-4111-8111-111111111111'
const PROPERTY = 'aaaaaaaa-1111-4111-8111-111111111111'
const GC = 'cccccccc-1111-4111-8111-111111111111'
const DEV = 'ffffffff-1111-4111-8111-111111111111'
const MASTER = 'eeeeeeee-1111-4111-8111-111111111111'
const ITEM = 'dddddddd-1111-4111-8111-111111111111'
const HASH = 'a'.repeat(64)
const TODAY = '2026-11-14'
const NOW = '2026-11-14T15:00:00.000Z'
const WHO = { userId: DEV, name: 'Dev Person' }
const LABEL = 'JP608'

const windowRow = (over: Partial<LienAffidavitRow> = {}): LienAffidavitRow => ({
  job_id: JOB, last_month: '2026-09', deadline: '2026-12-15', is_sub: true, noticed: true, filed: false, open_balance: 1200, customer_id: null, gc_customer_id: GC,
  property_kind: 'residential', has_owner: true, has_legal: true, homestead: false, desk_item_id: null, desk_status: null, month_source: 'hand',
  ...over,
})
const desk = (over: Partial<AffidavitDraftWorld> = {}): AffidavitDraftWorld => ({
  job: { id: JOB, job_name: 'ZZ Test 608', job_address: '12 Sample Rd, Marlow, TX 78000', hcp_number: '608', click_number: '', customer_address_id: PROPERTY, gc_customer_id: GC, master_user_id: MASTER, service_type_id: null, first_work_date: '2026-03-31', last_work_date: '2026-04-01', lien_last_work_on: '2026-09-11' },
  row: windowRow(),
  items: [],
  address: { id: PROPERTY, county: 'Marlow', legal_description: 'LOT 1 BLK 2', property_kind: 'residential', homestead: false, homestead_answered_at: '2026-11-01T00:00:00Z', owner_name: 'Pat Sample', owner_company: '', owner_mailing_address: '9 Owner Ln, Marlow, TX 78000', owner_mode: 'person' },
  ownerOverride: null,
  gc: { id: GC, name: 'ZZ Test Builders', address: '5 Builder Way, Marlow, TX 78000', email: 'gc@example.test' },
  correctionOff: null,
  monthsByHand: null,
  filings: [{ kind: 'notice_53_056', months_covered: ['2026-08'], sends: [{ recipient: 'owner', method: 'certified_mail', sent_on: '2026-09-22', tracking: '' }], voided_at: null }],
  signer: { id: MASTER, name: 'Sam Sample', notes: 'Sam Sample, Master Plumber' },
  issuer: { companyName: 'ZZ Test Plumbing', addressText: '1 Main St\nMarlow, TX 78000' },
  serviceTypeName: 'Plumbing',
  ...over,
})
const STANDING: ClaimByHandStanding = { amountOff: 300, reason: 'A release on record covers the first bill.', carry: true, hasSplit: false, setByName: 'Office Person', setAt: '2026-11-10T15:00:00Z' }
const world = (over: Partial<AffidavitDraftWorld> = {}, standing: ClaimByHandStanding | null = null): ClaimByHandWorld => ({ desk: desk({ ...over, correctionOff: standing ? standing.amountOff : null }), standing })
const item = (status: string) => [{ id: ITEM, job_id: JOB, kind: 'affidavit', status, fields: {}, voided_at: null, created_at: '2026-11-13T00:00:00Z', sent_at: null }]

const REASON = 'A signed release covers the first bill, so the paper claims the second alone.'
const setPayload = (amount = 800, reason = REASON): ClaimByHandPayload => {
  const built = claimByHandInput('plan_claim_by_hand', { claim: { job_id: JOB, action: 'set', amount, reason } })
  if (!built.ok) throw new Error(built.error)
  return built.p
}
const clearPayload = (): ClaimByHandPayload => {
  const built = claimByHandInput('plan_claim_by_hand', { claim: { job_id: JOB, action: 'clear', reason: 'The release was withdrawn.' } })
  if (!built.ok) throw new Error(built.error)
  return built.p
}
const planned = (p: ClaimByHandPayload, w: ClaimByHandWorld) => {
  const dry = claimByHandDryRun(p, w, WHO, TODAY, NOW)
  if (!dry.ok) throw new Error(dry.refused)
  return dry
}
const refusal = (p: ClaimByHandPayload, w: ClaimByHandWorld) => {
  const dry = claimByHandDryRun(p, w, WHO, TODAY, NOW)
  if (dry.ok) throw new Error('expected a refusal')
  return dry.refused
}

describe('the verbs — in the table, on the server, in the docs', () => {
  it('is a pair that names no RPC, declared and handled by the server at 0.145.0', () => {
    expect(CLAIM_BY_HAND_VERBS).toEqual(['plan_claim_by_hand', 'apply_claim_by_hand'])
    for (const v of CLAIM_BY_HAND_VERBS) {
      expect(isClaimByHandVerb(v)).toBe(true)
      expect(isWriteVerb(v)).toBe(true)
      expect(WRITE_VERBS[v].rpc).toBeNull()
      expect(SERVER).toContain(`case '${v}':`)
      expect(SERVER).toContain(`name: '${v}',`)
    }
    expect(isClaimByHandVerb('plan_affidavit_draft')).toBe(false)
    expect(planVerbFor('apply_claim_by_hand')).toBe('plan_claim_by_hand')
    expect(stateGuarded('apply_claim_by_hand')).toBe(true)
    expect(Object.keys(WRITE_VERBS)).toHaveLength(164)
    expect(SERVER).toContain("const SERVER_VERSION = '0.150.0'")
    expect(SERVER).toContain('Writes are one hundred and sixty-two verbs and nothing else:')
    expect(SERVER).toContain("plan_claim_by_hand → apply_claim_by_hand (0.145.0: a job's lien claim set by hand or cleared")
    expect(README).toContain('`plan_claim_by_hand(claim)` · `apply_claim_by_hand(claim, plan_hash)`')
    expect(README).toContain("one hundred and sixty-two since v2.9736's claim set by hand")
    expect(EDGE).toContain('**v2.9736 (server 0.145.0)')
  })

  it('writes the claim box’s own row, and stands on the desk’s own queue', () => {
    // The box: an amount off the balance, a reason, and a save that asks for a look again.
    expect(BOX).toContain('onSave({ amountOff: Math.max(0, balance) - Math.max(0, typed), perMonth: perMonth && Object.keys(perMonth).length ? perMonth : null, reason: reason.trim(), carry })')
    for (const key of ['job_id: input.jobId', 'amount_off: input.amountOff', 'per_month: input.perMonth', 'reason: input.reason.trim()', 'carry: input.carry', 'set_by: input.userId', 'set_by_name: input.userName.trim()', 'set_at: now', 'looked_at: null', "looked_by_name: ''", 'updated_at: now']) expect(BOX_IO).toContain(key)
    expect(BOX_IO).toContain("{ onConflict: 'job_id' }")
    expect(BOX_IO).toContain("table().delete().eq('job_id', jobId)")
    // The seat: the same row made, changed or deleted, and read back.
    expect(SERVER).toContain("await restRows(session, 'POST', 'job_lien_claim_corrections', 'select=job_id', dry.write.row)")
    expect(SERVER).toContain("await restRows(session, 'PATCH', 'job_lien_claim_corrections', `job_id=eq.${dry.write.jobId}`, dry.write.patch)")
    expect(SERVER).toContain("await restRows(session, 'DELETE', 'job_lien_claim_corrections', `job_id=eq.${dry.write.jobId}`, null)")
    expect(SERVER).toContain('back = await rowsOf(\'job_lien_claim_corrections\', `select=job_id,amount_off,reason&job_id=eq.${p.job_id}`)')
    // No look in the call log: the handler has no priorApply between its hash check and its write.
    const start = SERVER.indexOf("case 'plan_claim_by_hand':")
    const block = SERVER.slice(start, SERVER.indexOf("case 'read_lien_filings':", start))
    expect(block).not.toContain('hooks.priorApply')
    expect(block).toContain("if (who.role !== 'dev') return refused(")
    expect(block.indexOf('if (fresh !== built.planHash)')).toBeLessThan(block.indexOf("await restRows(session, 'POST'"))
    // The affidavit draft and the claim read one queue.
    expect(AFFIDAVIT_KERNEL).toContain('const entry = affidavitDeskEntry(world, todayYmd)')
    for (const col of ['amount_off', 'per_month', 'reason', 'carry', 'set_by_name', 'set_at']) expect(CLAIM_BY_HAND_COLS).toContain(col)
  })

  it('logs the job, the act, the figure and the reason, since a clear keeps its reason nowhere else', () => {
    expect(SERVER).toContain('if (isClaimByHandVerb(name)) return claimByHandArgsForLog(args)')
    expect(claimByHandArgsForLog({ claim: { job_id: JOB, action: 'clear', reason: ' The release was withdrawn. ', extra: 'x' }, plan_hash: HASH })).toEqual({ claim: { job_id: JOB, action: 'clear', amount: null, reason: 'The release was withdrawn.' }, plan_hash: HASH })
  })
})

describe('claimByHandInput — the shape', () => {
  it('takes a set with a figure and a reason, and a clear with a reason', () => {
    expect(claimByHandInput('plan_claim_by_hand', { claim: { job_id: JOB.toUpperCase(), action: 'set', amount: 800.5, reason: ` ${REASON} ` } })).toEqual({ ok: true, p: { action: 'claim_set', job_id: JOB, amount: 800.5, reason: REASON }, target: JOB, planHash: null })
    expect(claimByHandInput('apply_claim_by_hand', { claim: { job_id: JOB, action: 'clear', reason: 'Withdrawn.' }, plan_hash: HASH.toUpperCase() })).toEqual({ ok: true, p: { action: 'claim_clear', job_id: JOB, reason: 'Withdrawn.' }, target: JOB, planHash: HASH })
    expect(claimByHandInput('plan_claim_by_hand', { claim: { job_id: JOB, action: 'set', amount: 0, reason: REASON } })).toMatchObject({ ok: true, p: { amount: 0 } })
  })

  it('refuses each bad shape in words', () => {
    const bad = (claim: unknown, verb: 'plan_claim_by_hand' | 'apply_claim_by_hand' = 'plan_claim_by_hand', rest: Record<string, unknown> = {}) => {
      const built = claimByHandInput(verb, { claim, ...rest })
      if (built.ok) throw new Error('expected a refusal')
      return built.error
    }
    expect(bad(undefined)).toContain('needs claim')
    expect(bad({ job_id: 'JP608', action: 'set', amount: 1, reason: REASON })).toContain('needs claim')
    expect(bad({ job_id: JOB, action: 'change', amount: 1, reason: REASON })).toContain('needs claim')
    expect(bad({ job_id: JOB, action: 'set', amount: 1, reason: '  ' })).toContain('needs claim.reason')
    expect(bad({ job_id: JOB, action: 'clear' })).toContain('needs claim.reason')
    expect(bad({ job_id: JOB, action: 'set', amount: 1, reason: 'x'.repeat(CLAIM_BY_HAND_REASON_MAX + 1) })).toContain(`the seat takes ${CLAIM_BY_HAND_REASON_MAX}`)
    expect(bad({ job_id: JOB, action: 'set', reason: REASON })).toContain('needs claim.amount')
    expect(bad({ job_id: JOB, action: 'set', amount: '800', reason: REASON })).toContain('needs claim.amount')
    expect(bad({ job_id: JOB, action: 'set', amount: -1, reason: REASON })).toContain('needs claim.amount')
    expect(bad({ job_id: JOB, action: 'set', amount: 1.005, reason: REASON })).toContain('more than two decimals')
    expect(bad({ job_id: JOB, action: 'set', amount: CLAIM_BY_HAND_AMOUNT_MAX + 1, reason: REASON })).toContain('slipped digit')
    expect(bad({ job_id: JOB, action: 'clear', amount: 5, reason: REASON })).toContain('takes no claim.amount')
    expect(bad({ job_id: JOB, action: 'clear', reason: REASON }, 'apply_claim_by_hand', { plan_hash: 'short' })).toContain('needs plan_hash')
  })

  it('goes through the seat’s one write door', () => {
    const plan = writeRpcBody('plan_claim_by_hand', { claim: { job_id: JOB, action: 'set', amount: 800, reason: REASON } })
    expect(plan).toMatchObject({ ok: true, rpc: null, step: 'plan', target: JOB, body: { p: { action: 'claim_set', job_id: JOB, amount: 800, reason: REASON } } })
    const apply = writeRpcBody('apply_claim_by_hand', { claim: { job_id: JOB, action: 'clear', reason: REASON }, plan_hash: HASH })
    expect(apply).toMatchObject({ ok: true, rpc: null, step: 'apply', planHash: HASH, body: { p: { action: 'claim_clear' } } })
    expect(writeRpcBody('plan_claim_by_hand', { claim: { job_id: JOB } }).ok).toBe(false)
  })
})

describe('readClaimByHandWorld — the desk’s reads and the row that stands', () => {
  it('reads the claim that stands with its reason and its split', async () => {
    const asked: string[] = []
    const reads = {
      rows: async (table: string, query: string) => {
        asked.push(`${table}?${query}`)
        if (table === 'jobs_ledger') return [{ ...desk().job }]
        if (table === 'job_lien_claim_corrections') return [{ job_id: JOB, amount_off: '300.00', per_month: { '2026-08': 900 }, reason: ' Agreed portion. ', carry: false, set_by_name: 'Office Person', set_at: '2026-11-10T15:00:00Z' }]
        return []
      },
      windows: async () => [{ ...windowRow(), open_balance: '1200.00' }],
    }
    const w = await readClaimByHandWorld(reads, setPayload())
    expect(w.standing).toEqual({ amountOff: 300, reason: 'Agreed portion.', carry: false, hasSplit: true, setByName: 'Office Person', setAt: '2026-11-10T15:00:00Z' })
    expect(w.desk.row?.open_balance).toBe(1200)
    expect(asked).toContain(`job_lien_claim_corrections?select=${CLAIM_BY_HAND_COLS}&job_id=eq.${JOB}`)
  })

  it('reads nothing more for a job that is not visible', async () => {
    const asked: string[] = []
    const w = await readClaimByHandWorld({ rows: async (table) => { asked.push(table); return [] }, windows: async () => [] }, setPayload())
    expect(w).toMatchObject({ standing: null, desk: { job: null } })
    expect(asked.filter((t) => t === 'job_lien_claim_corrections')).toEqual([])
  })
})

describe('claimByHandDryRun — a set', () => {
  it('says the worked-out amount, the new amount, the reason and what the paper would say, and plans the box’s row', () => {
    const dry = planned(setPayload(800), world())
    expect(dry.reply).toMatchObject({
      action: 'claim_set',
      job: { id: JOB, label: LABEL },
      desk: { pile: 'To send', file_by: '2026-12-15', has_a_draft: false },
      worked_out: 1200,
      before: null,
      after: { claim: 800, set_by_hand: true, amount_off: 400, over_what_the_bills_owe: false },
      reason: REASON,
      paper_would_say: `The affidavit would claim $800.00: the $1,200.00 its sent bills owe less the $400.00 set by hand, “${REASON}”.`,
      writes: { a_new_row: 'job_lien_claim_corrections', job_id: JOB },
      says: `${LABEL}: the claim is set by hand to $800.00, $400.00 under the $1,200.00 its sent bills owe.`,
    })
    expect(String(dry.reply.kept_as_an_amount_off)).toContain('never the figure itself')
    expect(String(dry.reply.the_notice_reads_it_too)).toContain('monthly notices')
    expect(String(dry.reply.not_done)).toContain('Send for approval, approve, sign, notarize and record with the county stay with people.')
    expect(dry.reply).not.toHaveProperty('over_what_the_bills_owe')
    expect(dry.reply).not.toHaveProperty('clears_the_split')
    expect(dry.reply).not.toHaveProperty('the_draft')
    // The box's row, key for key; the stamps are the apply's and stay out of the plan.
    expect(dry.write).toEqual({ kind: 'insert', row: { job_id: JOB, amount_off: 400, per_month: null, reason: REASON, carry: true, set_by: DEV, set_by_name: 'Dev Person', looked_at: null, looked_by_name: '', set_at: NOW, updated_at: NOW } })
    expect(dry.reply.row).toEqual({ amount_off: 400, per_month: null, reason: REASON, carry: true, set_by: DEV, set_by_name: 'Dev Person', looked_at: null, looked_by_name: '' })
  })

  it('the claim it plans is the claim the box’s kernel and the affidavit dry run work out from the row', () => {
    const dry = planned(setPayload(800), world())
    const off = (dry.reply.after as { amount_off: number }).amount_off
    expect(correctedClaim(1200, { amountOff: off } as never).claim).toBe(800)
    const paper = affidavitDraftDryRun({ action: 'affidavit_draft', job_id: JOB }, desk({ correctionOff: off }), WHO, TODAY)
    if (!paper.ok) throw new Error(paper.refused)
    expect(paper.reply.paper_today).toMatchObject({ claim: 800, claim_set_by_hand: true })
  })

  it('changes the row that stands, says what it read before, and says a split by month is cleared', () => {
    const dry = planned(setPayload(700), world({}, { ...STANDING, hasSplit: true }))
    expect(dry.reply.before).toEqual({ claim: 900, amount_off: 300, reason: STANDING.reason, set_by: 'Office Person', set_at: STANDING.setAt, carries: true, split_by_month: true })
    expect(dry.reply.writes).toEqual({ changes_the_row: 'job_lien_claim_corrections', job_id: JOB })
    expect(String(dry.reply.clears_the_split)).toContain('the split is cleared')
    expect(dry.write).toMatchObject({ kind: 'update', jobId: JOB, patch: { amount_off: 500, per_month: null, looked_at: null, set_at: NOW } })
    expect(dry.write).not.toHaveProperty('row')
  })

  it('takes a claim over what the bills owe and says so plainly', () => {
    const dry = planned(setPayload(1500), world())
    expect(dry.reply.after).toEqual({ claim: 1500, set_by_hand: true, amount_off: -300, over_what_the_bills_owe: true })
    expect(String(dry.reply.over_what_the_bills_owe)).toContain('more than the app says is unpaid')
    expect(String(dry.reply.paper_would_say)).toContain('plus the $300.00 set by hand')
    expect(String(dry.reply.says)).toContain('$300.00 over the $1,200.00')
  })

  it('takes a claim on a job still waiting on its notice or a property fact, and names a standing draft', () => {
    expect(planned(setPayload(), world({ row: windowRow({ noticed: false }) })).reply.desk).toMatchObject({ pile: 'Waiting on its notice' })
    expect(planned(setPayload(), world({ gc: { id: GC, name: 'ZZ Test Builders', address: '', email: '' } })).reply.desk).toMatchObject({ pile: 'Needs property info' })
    const drafted = planned(setPayload(), world({ items: item('drafted') }))
    expect(drafted.reply.desk).toMatchObject({ pile: 'To send', has_a_draft: true })
    expect(String(drafted.reply.the_draft)).toContain('plan_affidavit_draft → apply_affidavit_draft refreshes the figure the draft row keeps')
  })

  it('refuses a set that changes nothing', () => {
    expect(refusal(setPayload(1200), world())).toContain('nothing to set by hand')
    expect(refusal(setPayload(1200), world({}, STANDING))).toContain('call with action "clear"')
    expect(refusal(setPayload(900, STANDING.reason), world({}, STANDING))).toContain('Nothing would change')
    // The same figure for a new reason, or over a row that does not carry, is a change.
    expect(planned(setPayload(900), world({}, STANDING)).reply.after).toMatchObject({ claim: 900 })
    expect(planned(setPayload(900, STANDING.reason), world({}, { ...STANDING, carry: false })).reply.after).toMatchObject({ claim: 900 })
  })
})

describe('claimByHandDryRun — a clear', () => {
  it('puts the claim back to what the sent bills owe and plans the box’s delete', () => {
    const dry = planned(clearPayload(), world({}, STANDING))
    expect(dry.write).toEqual({ kind: 'delete', jobId: JOB })
    expect(dry.reply).toMatchObject({
      action: 'claim_clear',
      worked_out: 1200,
      before: { claim: 900, amount_off: 300, reason: STANDING.reason },
      after: { claim: 1200, set_by_hand: false },
      reason: 'The release was withdrawn.',
      writes: { deletes_the_row: 'job_lien_claim_corrections', job_id: JOB },
      says: `${LABEL}: the claim set by hand ($900.00) is cleared. Its papers claim $1,200.00 again.`,
    })
    expect(String(dry.reply.reason_is_kept)).toContain('call log alone')
    expect(String(dry.reply.paper_would_say)).toContain('with no claim set by hand')
  })

  it('refuses a clear with nothing to clear', () => {
    expect(refusal(clearPayload(), world())).toContain('no claim is set by hand on this job')
  })
})

describe('claimByHandDryRun — where it stops', () => {
  it('refuses a job not visible and one the desk lists no window for', () => {
    expect(refusal(setPayload(), { desk: desk({ job: null }), standing: null })).toContain('No job')
    expect(refusal(setPayload(), world({ row: null }))).toContain('lists no affidavit window')
    expect(refusal(clearPayload(), world({ row: null }, STANDING))).toContain('lists no affidavit window')
  })

  it('refuses in words once the paper is sent for approval, approved, held, filed or missed, for a set and a clear alike', () => {
    for (const p of [setPayload(), clearPayload()]) {
      expect(refusal(p, world({ items: item('awaiting_approval') }, STANDING))).toContain('its affidavit is sent for approval')
      expect(refusal(p, world({ items: item('approved') }, STANDING))).toContain('its affidavit is approved')
      expect(refusal(p, world({ items: item('held') }, STANDING))).toContain('its affidavit is on hold')
      expect(refusal(p, world({ row: windowRow({ deadline: '2026-11-01' }) }, STANDING))).toContain('its filing window has closed')
      expect(refusal(p, world({ row: windowRow({ filed: true }) }, STANDING))).toMatch(/its affidavit is filed|was filed and has left the desk/)
      expect(refusal(p, world({ items: item('approved') }, STANDING))).toContain('past a draft')
    }
    // The piles the seat stops at are the desk's own, read through the same entry the affidavit draft reads.
    expect(affidavitDeskEntry(desk({ items: item('awaiting_approval') }), TODAY)?.pile).toBe('awaiting')
    expect(affidavitDeskEntry(desk({ items: item('approved') }), TODAY)?.pile).toBe('ready')
    expect(affidavitDeskEntry(desk({ row: null }), TODAY)).toBeUndefined()
  })

  it('the hash moves with the claim that stands, the bills and the figure asked for, and not with the minute', async () => {
    const hash = (p: ClaimByHandPayload, w: ClaimByHandWorld, now = NOW) => {
      const dry = claimByHandDryRun(p, w, WHO, TODAY, now)
      if (!dry.ok) throw new Error(dry.refused)
      return planHash('plan_claim_by_hand', p, dry.reply)
    }
    const a = await hash(setPayload(800), world())
    expect(await hash(setPayload(800), world(), '2026-11-14T16:30:00.000Z')).toBe(a)
    expect(await hash(setPayload(700), world())).not.toBe(a)
    expect(await hash(setPayload(800), world({ row: windowRow({ open_balance: 1300 }) }))).not.toBe(a)
    expect(await hash(setPayload(800), world({}, STANDING))).not.toBe(a)
  })
})

describe('claimByHandAppliedWords — the row read back', () => {
  it('says the claim that stands and where a person sees it', () => {
    const done = claimByHandAppliedWords(setPayload(800), LABEL, 1200, { amountOff: 400, reason: REASON })
    expect(done).toMatchObject({ action: 'claim_set', ok: true, claim: 800, set_by_hand: true, amount_off: 400 })
    expect(String(done.next)).toContain('Nothing was drafted, sent for approval, approved or filed.')
    expect(claimByHandAppliedWords(clearPayload(), LABEL, 1200, null)).toMatchObject({ action: 'claim_clear', ok: true, claim: 1200, set_by_hand: false })
  })

  it('says so when the row read back is not the one planned', () => {
    expect(claimByHandAppliedWords(setPayload(800), LABEL, 1200, null)).toMatchObject({ ok: false })
    expect(claimByHandAppliedWords(setPayload(800), LABEL, 1200, { amountOff: 300, reason: REASON })).toMatchObject({ ok: false })
    expect(claimByHandAppliedWords(setPayload(800), LABEL, 1200, { amountOff: 400, reason: 'Another reason.' })).toMatchObject({ ok: false })
    expect(claimByHandAppliedWords(clearPayload(), LABEL, 1200, { amountOff: 300, reason: STANDING.reason })).toMatchObject({ ok: false })
  })
})
