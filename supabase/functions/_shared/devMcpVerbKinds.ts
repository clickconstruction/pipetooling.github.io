/**
 * Each verb's kind, said in `tools/list` (punch list #478, step 2). The seat always knew which verbs read and which
 * write, and a client could not learn it: the names do not say. `revert_cost_batch`, `drop_kept_plan` and
 * `mint_twin_setup_code` change something and start with neither `plan_` nor `apply_`, and eight plan and apply
 * verbs live outside `WRITE_VERBS`.
 *
 * - **read**: answers and changes nothing. (A search of the mail is logged; that is the seat's own audit, not a write.)
 * - **plan**: a dry run. It writes nothing to the app's own rows. With `keep: true` it keeps the plan itself.
 * - **write**: changes something: an apply, the one revert, the one drop, and the mint of a twin's setup code.
 *
 * A new verb must be given its kind here, or `devMcpVerbKinds.test.ts` fails: no verb is left unmarked.
 */
import { WRITE_VERBS, isWriteVerb } from './devMcpWrites.ts'

export type VerbKind = 'read' | 'plan' | 'write'

/** Every verb that reads, by name. */
export const READ_VERBS: readonly string[] = [
  'whoami', 'find_rpc', 'find_table', 'get_table', 'call_read', 'read_rows', 'find_job', 'find_bid', 'find_customer', 'find_person',
  'get_job', 'get_customer', 'get_bid', 'get_submittals', 'check_sampler', 'check_connections', 'check_locks', 'check_migration_ledger',
  'check_edge_boot', 'check_query_plan', 'search_mail', 'read_mail', 'read_mail_file', 'read_mail_file_text', 'read_drive_folder',
  'check_license', 'list_kept_plans', 'get_login_state', 'read_twin_keys', 'get_history', 'read_trips', 'get_case_brief',
  'get_document_history', 'get_person_document', 'get_matter_document', 'search_case', 'get_person_file', 'get_hours_statement',
  'read_lien_filings', 'find_task', 'get_task', 'read_on_site', 'read_file_index_status', 'view_as',
]

/** The plan and apply verbs that are not in `WRITE_VERBS`, and the one write with no plan before it. */
export const OTHER_VERB_KINDS: Readonly<Record<string, VerbKind>> = {
  plan_mail_file: 'plan',
  apply_mail_file: 'write',
  plan_mail_tag: 'plan',
  apply_mail_tag: 'write',
  plan_mail_untag: 'plan',
  apply_mail_untag: 'write',
  plan_index_backfill: 'plan',
  apply_index_backfill: 'write',
  mint_twin_setup_code: 'write',
}

const READS = new Set(READ_VERBS)

/** The verb's kind, or null for a verb nobody has marked. */
export function verbKind(name: string): VerbKind | null {
  if (isWriteVerb(name)) return WRITE_VERBS[name].step === 'plan' ? 'plan' : 'write'
  if (Object.prototype.hasOwnProperty.call(OTHER_VERB_KINDS, name)) return OTHER_VERB_KINDS[name]!
  return READS.has(name) ? 'read' : null
}

/**
 * A verb as `tools/list` answers it: the protocol's own `annotations.readOnlyHint` (true for a read alone, since a
 * plan can keep itself), and the seat's kind under `_meta`. A verb nobody marked is answered as a write, the safe side.
 */
export function withVerbKind<T extends { name: string }>(tool: T): T & { annotations: { readOnlyHint: boolean }; _meta: { kind: VerbKind } } {
  const kind = verbKind(tool.name) ?? 'write'
  return { ...tool, annotations: { readOnlyHint: kind === 'read' }, _meta: { kind } }
}
