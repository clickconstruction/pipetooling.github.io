/**
 * The dev seat's loader for State roll finds (punch list #454): plan_roll_finds → apply_roll_finds over
 * dev_roll_finds_load. The pins hold the verbs to the table and the server, the input to the keys the loader reads,
 * and the log to a row count. Every license number, company and link here is made up.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WRITE_VERBS, applyVerbFor, isWriteVerb, planReply, planVerbFor, stateGuarded, writeRpcBody } from '../../../supabase/functions/_shared/devMcpWrites'
import { ROLL_FIND_KEYS, ROLL_FINDS_ROWS_MAX, isRollFindsVerb, rollFindsArgsForLog, rollFindsInput } from '../../../supabase/functions/_shared/devMcpRollFinds'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')

const ROW = {
  license_class: 'journeyman',
  license_number: ' J-90001 ',
  kind: 'phone',
  value: '(210) 555-0142',
  owner_kind: 'employer',
  source_url: 'https://permits.example/p/1',
  source_kind: 'permit',
  match_basis: 'city_employer',
  found_on: '2026-11-29',
}
const HASH = 'a'.repeat(64)

describe('the roll finds pair', () => {
  it('is on the table over the loader, on the server as two tools and two cases', () => {
    for (const v of ['plan_roll_finds', 'apply_roll_finds'] as const) {
      expect(isWriteVerb(v)).toBe(true)
      expect(isRollFindsVerb(v)).toBe(true)
      expect(WRITE_VERBS[v].rpc).toBe('dev_roll_finds_load')
      expect(SERVER).toContain(`case '${v}':`)
      expect(SERVER).toContain(`name: '${v}',`)
    }
    expect(planVerbFor('apply_roll_finds')).toBe('plan_roll_finds')
    expect(applyVerbFor('plan_roll_finds')).toBe('apply_roll_finds')
    expect(String(planReply('plan_roll_finds', {}, HASH).next)).toContain('apply_roll_finds')
  })

  it('is refused a replay by its own counts, not by the log', () => {
    expect(stateGuarded('apply_roll_finds')).toBe(true)
  })

  it('posts the rows inside p, a dry run at plan and the write at apply', () => {
    const plan = writeRpcBody('plan_roll_finds', { finds: { rows: [ROW] } })
    expect(plan).toMatchObject({ ok: true, rpc: 'dev_roll_finds_load', step: 'plan', target: '1 find' })
    if (!plan.ok) throw new Error('refused')
    expect(plan.body).toEqual({ p: { rows: [{ ...ROW, license_number: 'J-90001' }] }, p_dry_run: true })
    const apply = writeRpcBody('apply_roll_finds', { finds: { rows: [ROW, ROW] }, plan_hash: HASH })
    expect(apply).toMatchObject({ ok: true, step: 'apply', target: '2 finds', planHash: HASH })
    if (!apply.ok) throw new Error('refused')
    expect(apply.body.p_dry_run).toBe(false)
    expect(apply.dryRunBody).toEqual({ p: apply.body.p, p_dry_run: true })
  })

  it('needs the plan’s hash to apply', () => {
    const out = writeRpcBody('apply_roll_finds', { finds: { rows: [ROW] } })
    expect(out.ok).toBe(false)
    if (!out.ok) expect(out.error).toContain('plan_roll_finds')
  })

  it('keeps the loader’s keys and drops every other column of a row', () => {
    const out = rollFindsInput('plan_roll_finds', { finds: { rows: [{ ...ROW, person_name: 'Pat Sample', note: 'a column the search kept beside them', value: '  (210) 555-0142  ', owner_kind: '' }] } })
    if (!out.ok) throw new Error(out.error)
    const row = out.p.rows[0] ?? {}
    expect(Object.keys(row).every((k) => (ROLL_FIND_KEYS as readonly string[]).includes(k))).toBe(true)
    expect(row).not.toHaveProperty('person_name')
    expect(row).not.toHaveProperty('note')
    expect(row).not.toHaveProperty('owner_kind')
    expect(row.value).toBe('(210) 555-0142')
  })

  it('gives every row that names no search the call’s found_by', () => {
    const out = rollFindsInput('plan_roll_finds', { finds: { found_by: ' Roll search ', rows: [ROW, { ...ROW, found_by: 'Another search' }] } })
    if (!out.ok) throw new Error(out.error)
    expect(out.p.rows.map((r) => r.found_by)).toEqual(['Roll search', 'Another search'])
  })

  it('refuses no rows, too many rows and a row that is not an object, in the shape’s words', () => {
    for (const finds of [undefined, {}, { rows: [] }, { rows: 'x' }, { rows: [ROW, 'x'] }, { rows: Array.from({ length: ROLL_FINDS_ROWS_MAX + 1 }, () => ROW) }]) {
      const out = rollFindsInput('plan_roll_finds', { finds })
      expect(out.ok).toBe(false)
      if (!out.ok) expect(out.error).toContain('plan_roll_finds needs finds')
    }
    expect(rollFindsInput('plan_roll_finds', { finds: { rows: Array.from({ length: ROLL_FINDS_ROWS_MAX }, () => ROW) } }).ok).toBe(true)
  })

  it('leaves a bad value to the database, which counts it as refused', () => {
    const out = rollFindsInput('plan_roll_finds', { finds: { rows: [{ ...ROW, kind: 'cell', found_on: 'yesterday' }] } })
    expect(out.ok).toBe(true)
  })

  it('logs how many rows a call carried and the hash, never a row', () => {
    const logged = rollFindsArgsForLog('apply_roll_finds', { finds: { rows: [ROW, ROW] }, plan_hash: ` ${HASH.toUpperCase()} ` })
    expect(logged).toEqual({ finds: { rows: '2 (not logged)' }, plan_hash: HASH })
    expect(JSON.stringify(logged)).not.toContain('555')
    expect(JSON.stringify(rollFindsArgsForLog('plan_roll_finds', { finds: { rows: [ROW] } }))).not.toContain('permits.example')
    expect(SERVER).toContain('if (isRollFindsVerb(name)) return rollFindsArgsForLog(name, args)')
  })

  it('says on the server that a load waits on the owner’s yes and that the reply names no person', () => {
    expect(SERVER).toContain("Loading finds onto real people waits on the owner's own yes")
    expect(SERVER).toContain('The reply names no person.')
  })
})
