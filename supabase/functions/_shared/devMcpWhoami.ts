/**
 * `whoami`, short first (punch list #484). The seat tells every thread to call `whoami` first, and the reply named
 * all of the write verbs and every table the door never reads: 3,600 to 5,200 characters a call, about 1,300
 * tokens, in every thread that opens the seat. The short reply says who the key reads as, the door's limits and how
 * many of each thing there is. `detail: true` answers the whole reply, as it was.
 */

export type WhoamiInput = {
  who: { name: string | null; email: string | null; role: string | null }
  rowLimit: number
  neverRead: readonly string[]
  writeVerbs: readonly string[]
  tables: number
  rpcs: number
  server: string
}

export const WHOAMI_DOOR_METHOD = 'GET only — the database runs it in a read-only transaction'
export const WHOAMI_SECRETS = 'token / hash / password columns are redacted'

/** The write rule, whole. */
export const WHOAMI_WRITE_RULE =
  'plan_ first (a dry run), then apply_ quoting the plan_hash; apply re-runs the dry run and writes only when it still matches. Each is one dev-gated RPC as you — or, for a set of drawings and a paper on a plan part, the rows the Plans section writes under the same RLS — audited with your name. Never through view_as.'

/** The write rule in one line, for the short reply. */
export const WHOAMI_WRITE_RULE_SHORT = 'plan_ first (a dry run), then apply_ quoting the plan_hash. Never through view_as.'

/** What the short reply left out, and the call that answers it. */
export const WHOAMI_MORE = 'whoami { detail: true } names every write verb and every table the door never reads, with the write rule whole.'

export function whoamiReply(input: WhoamiInput, detail: boolean): Record<string, unknown> {
  const reads_as = { name: input.who.name, email: input.who.email, role: input.who.role }
  const catalog = { tables_and_views: input.tables, rpcs: input.rpcs }
  if (detail) {
    return {
      reads_as,
      door: { method: WHOAMI_DOOR_METHOD, row_limit: input.rowLimit, secrets: WHOAMI_SECRETS, never_read: [...input.neverRead] },
      writes: { verbs: [...input.writeVerbs], rule: WHOAMI_WRITE_RULE },
      catalog,
      server: input.server,
    }
  }
  return {
    reads_as,
    door: { method: WHOAMI_DOOR_METHOD, row_limit: input.rowLimit, secrets: WHOAMI_SECRETS, never_read: input.neverRead.length },
    writes: { verbs: input.writeVerbs.length, rule: WHOAMI_WRITE_RULE_SHORT },
    catalog,
    server: input.server,
    more: WHOAMI_MORE,
  }
}
