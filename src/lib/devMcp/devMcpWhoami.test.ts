import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WRITE_VERBS } from '../../../supabase/functions/_shared/devMcpWrites'
import { WHOAMI_MORE, WHOAMI_WRITE_RULE, WHOAMI_WRITE_RULE_SHORT, whoamiReply, type WhoamiInput } from '../../../supabase/functions/_shared/devMcpWhoami'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const NOTES = readFileSync('docs/dev-mcp/SERVER_NOTES.md', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')

/** The seat as it stands: every write verb by its real name, and a made-up person. */
const input: WhoamiInput = {
  who: { name: 'ZZ Test Dev', email: 'zz.dev@example.com', role: 'dev' },
  rowLimit: 200,
  neverRead: ['dev_mcp_keys', 'vault_secrets', 'auth_tokens'],
  writeVerbs: Object.keys(WRITE_VERBS),
  tables: 400,
  rpcs: 900,
  server: 'pipetooling-dev-mcp 0.138.0',
}

describe('whoami, short first (punch list #484)', () => {
  it('answers who the key reads as and counts the rest', () => {
    const short = whoamiReply(input, false)
    expect(short.reads_as).toEqual({ name: 'ZZ Test Dev', email: 'zz.dev@example.com', role: 'dev' })
    expect(short.door).toMatchObject({ row_limit: 200, never_read: 3 })
    expect(short.writes).toEqual({ verbs: Object.keys(WRITE_VERBS).length, rule: WHOAMI_WRITE_RULE_SHORT })
    expect(short.catalog).toEqual({ tables_and_views: 400, rpcs: 900 })
    expect(short.server).toBe('pipetooling-dev-mcp 0.138.0')
    expect(short.more).toBe(WHOAMI_MORE)
  })

  it('stays short however many write verbs the seat has', () => {
    const short = JSON.stringify(whoamiReply(input, false))
    const whole = JSON.stringify(whoamiReply(input, true))
    expect(short.length).toBeLessThan(700)
    expect(whole.length).toBeGreaterThan(short.length * 4)
    expect(short).not.toContain('plan_cost_batch')
  })

  it('still says the two things a thread must know before it writes', () => {
    expect(WHOAMI_WRITE_RULE_SHORT).toContain('plan_ first')
    expect(WHOAMI_WRITE_RULE_SHORT).toContain('plan_hash')
    expect(WHOAMI_WRITE_RULE_SHORT).toContain('Never through view_as')
  })

  it('answers the whole reply on asking, as it was', () => {
    const whole = whoamiReply(input, true)
    expect(whole).toEqual({
      reads_as: { name: 'ZZ Test Dev', email: 'zz.dev@example.com', role: 'dev' },
      door: { method: 'GET only — the database runs it in a read-only transaction', row_limit: 200, secrets: 'token / hash / password columns are redacted', never_read: ['dev_mcp_keys', 'vault_secrets', 'auth_tokens'] },
      writes: { verbs: Object.keys(WRITE_VERBS), rule: WHOAMI_WRITE_RULE },
      catalog: { tables_and_views: 400, rpcs: 900 },
      server: 'pipetooling-dev-mcp 0.138.0',
    })
    expect(whole.more).toBeUndefined()
  })

  it('the server, the README and the notes carry it', () => {
    expect(SERVER).toContain("import { whoamiReply } from '../_shared/devMcpWhoami.ts'")
    expect(SERVER).toContain('asksTrue(args.detail),')
    expect(SERVER).toContain("detail: { type: 'boolean'")
    expect(NOTES).toContain('0.138.0 (v2.9220, punch list #484')
    expect(README).toContain('`whoami`')
    expect(README).toContain('detail: true')
  })
})
