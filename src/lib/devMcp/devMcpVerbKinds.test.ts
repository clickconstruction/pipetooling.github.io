import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WRITE_VERBS } from '../../../supabase/functions/_shared/devMcpWrites'
import { OTHER_VERB_KINDS, READ_VERBS, verbKind, withVerbKind } from '../../../supabase/functions/_shared/devMcpVerbKinds'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const from = SERVER.indexOf('const TOOLS: McpTool[] = [')
const TOOL_NAMES = [...SERVER.slice(from, SERVER.indexOf('\n]\n', from)).matchAll(/^ {4}name: '([a-z_0-9]+)'/gm)].map((m) => m[1]!)

describe('each verb says its kind (punch list #478, step 2)', () => {
  it('reads the seat’s own list of verbs', () => {
    expect(TOOL_NAMES.length).toBeGreaterThan(200)
    expect(new Set(TOOL_NAMES).size).toBe(TOOL_NAMES.length)
  })

  it('leaves no verb unmarked', () => {
    expect(TOOL_NAMES.filter((n) => verbKind(n) === null)).toEqual([])
  })

  it('marks no verb that the seat does not have, and none twice', () => {
    const marked = [...READ_VERBS, ...Object.keys(OTHER_VERB_KINDS)]
    expect(marked.filter((n) => !TOOL_NAMES.includes(n))).toEqual([])
    expect(marked.filter((n) => n in WRITE_VERBS)).toEqual([])
    expect(new Set(marked).size).toBe(marked.length)
  })

  it('a plan is a plan, and every other write verb is a write', () => {
    expect(verbKind('plan_cost_batch')).toBe('plan')
    expect(verbKind('apply_cost_batch')).toBe('write')
    expect(verbKind('revert_cost_batch')).toBe('write')
    expect(verbKind('drop_kept_plan')).toBe('write')
    expect(verbKind('mint_twin_setup_code')).toBe('write')
    expect(verbKind('plan_mail_file')).toBe('plan')
    expect(verbKind('apply_mail_untag')).toBe('write')
  })

  it('no verb named plan_ or apply_ reads', () => {
    expect(READ_VERBS.filter((n) => /^(plan|apply|revert|drop|mint)_/.test(n))).toEqual([])
    for (const n of TOOL_NAMES.filter((t) => t.startsWith('apply_'))) expect(verbKind(n)).toBe('write')
    for (const n of TOOL_NAMES.filter((t) => t.startsWith('plan_'))) expect(verbKind(n)).toBe('plan')
  })

  it('a read is a read', () => {
    for (const n of ['whoami', 'read_rows', 'call_read', 'get_bid', 'get_person_file', 'view_as', 'search_mail', 'list_kept_plans']) expect(verbKind(n)).toBe('read')
  })

  it('answers the protocol’s hint and the seat’s kind, and a verb nobody marked as a write', () => {
    expect(withVerbKind({ name: 'read_rows', description: 'd' })).toEqual({ name: 'read_rows', description: 'd', annotations: { readOnlyHint: true }, _meta: { kind: 'read' } })
    expect(withVerbKind({ name: 'plan_bill' })).toMatchObject({ annotations: { readOnlyHint: false }, _meta: { kind: 'plan' } })
    expect(withVerbKind({ name: 'apply_bill' })).toMatchObject({ annotations: { readOnlyHint: false }, _meta: { kind: 'write' } })
    expect(withVerbKind({ name: 'a_verb_of_tomorrow' })).toMatchObject({ annotations: { readOnlyHint: false }, _meta: { kind: 'write' } })
  })

  it('the server lists its verbs through it', () => {
    expect(SERVER).toContain("import { withVerbKind } from '../_shared/devMcpVerbKinds.ts'")
    expect(SERVER).toContain('tools: TOOLS.map(withVerbKind),')
  })
})
