/**
 * The reads and the three presses behind a held check (punch list #437, piece 3). The rule is `heldCheck.ts`.
 *
 * The read is small until there is something to say: the holds that are live or ended in the last few days,
 * their lines, and the bank's check deposits. Only when a check is there to hold, or a hold is live, does it
 * read the sent bills that still owe, so a Dashboard with no check at the bank asks for four small things.
 *
 * The office's four read the bank's rows and every hold under their own row policies. The presses are the
 * database's (`hold_check_for_bills`, `let_held_check_go`, `pair_held_check`): each answers `{ ok }` or
 * `{ error }`, and an error is thrown here with its own words.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { ymdAddDays } from '../../utils/dateUtils'
import { readBankChecks } from './checkClearedIo'
import { HELD_CHECK_COLUMNS, HELD_CHECK_LINE_COLUMNS, HELD_CHECK_NEWS_DAYS, checksToHold, heldCheckOpenBills, holdLinesPayload, type HeldCheckBillRows, type HeldCheckFacts, type HeldCheckLineRow, type HeldCheckRow, type HoldDraftLine } from './heldCheck'


const CHUNK = 100
const chunks = <T,>(list: ReadonlyArray<T>): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK))
  return out
}

const JOB_COLUMNS = 'id, hcp_number, click_number, job_name, job_address, customer_id, customer_name, status, revenue'

/** Throws when a read fails, so the screen can say why. */
export async function readHeldCheckFacts(todayYmd: string): Promise<HeldCheckFacts> {
  const since = `${ymdAddDays(todayYmd, -(HELD_CHECK_NEWS_DAYS + 1))}T00:00:00Z`
  const holds = ((await withSupabaseRetry(() => supabase.from('held_checks').select(HELD_CHECK_COLUMNS).or(`ended_at.is.null,ended_at.gte.${since}`).order('held_at', { ascending: false }), 'held checks: holds')) ?? []) as unknown as HeldCheckRow[]
  const lines: HeldCheckLineRow[] = []
  for (const ids of chunks(holds.map((h) => h.id))) {
    lines.push(...(((await withSupabaseRetry(() => supabase.from('held_check_lines').select(HELD_CHECK_LINE_COLUMNS).in('held_check_id', ids), 'held checks: lines')) ?? []) as unknown as HeldCheckLineRow[]))
  }
  const bank = await readBankChecks(
    todayYmd,
    holds.map((h) => h.mercury_transaction_id),
  )
  const applied = new Set<string>()
  const bankPayer: Record<string, string> = {}
  for (const ids of chunks(bank.map((b) => b.id))) {
    const [paid, named] = await Promise.all([
      withSupabaseRetry(() => supabase.from('jobs_ledger_payments').select('mercury_transaction_id').in('mercury_transaction_id', ids), 'held checks: applied'),
      withSupabaseRetry(() => supabase.from('mercury_transactions').select('id, counterparty_name').in('id', ids), 'held checks: payers'),
    ])
    for (const p of (paid ?? []) as Array<{ mercury_transaction_id: string | null }>) if (p.mercury_transaction_id) applied.add(p.mercury_transaction_id)
    for (const t of (named ?? []) as Array<{ id: string; counterparty_name: string | null }>) bankPayer[t.id] = (t.counterparty_name ?? '').trim()
  }
  const toHold = checksToHold(bank, holds, applied, todayYmd)
  const live = holds.filter((h) => !h.ended_at)
  const facts: HeldCheckFacts = { holds, lines, bank, bankPayer, toHold, bills: [], jobLabel: {}, lienedJobIds: [], todayYmd }
  if (toHold.length === 0 && holds.length === 0) return facts

  const rows = await readBillRows(lines.map((l) => l.job_id), toHold.length > 0 || live.length > 0)
  const liveIds = new Set(live.map((h) => h.id))
  const heldByInvoice: Record<string, number> = {}
  for (const l of lines) if (liveIds.has(l.held_check_id) && !l.counted_at) heldByInvoice[l.invoice_id] = (heldByInvoice[l.invoice_id] ?? 0) + (Number(l.amount) || 0)
  const built = heldCheckOpenBills({ ...rows, heldByInvoice })
  return { ...facts, bills: built.bills, jobLabel: built.jobLabel, lienedJobIds: rows.lienedJobIds }
}

/** The jobs with sent bills, their bills and payments, the customers' names and the liens on record. */
async function readBillRows(lineJobIds: ReadonlyArray<string>, withOpenBills: boolean): Promise<HeldCheckBillRows> {
  const jobs: HeldCheckBillRows['jobs'] = []
  if (withOpenBills) {
    jobs.push(...(((await withSupabaseRetry(() => supabase.from('jobs_ledger').select(JOB_COLUMNS).eq('status', 'billed'), 'held checks: billed jobs')) ?? []) as unknown as HeldCheckBillRows['jobs']))
  }
  const have = new Set(jobs.map((j) => j.id))
  for (const ids of chunks([...new Set(lineJobIds.filter((id) => !have.has(id)))])) {
    jobs.push(...(((await withSupabaseRetry(() => supabase.from('jobs_ledger').select(JOB_COLUMNS).in('id', ids), 'held checks: line jobs')) ?? []) as unknown as HeldCheckBillRows['jobs']))
  }
  const invoices: HeldCheckBillRows['invoices'] = []
  const payments: HeldCheckBillRows['payments'] = []
  const filings: Array<{ job_id: string; kind: string; filed_at: string | null }> = []
  for (const ids of chunks(jobs.map((j) => j.id))) {
    const [i, p, f] = await Promise.all([
      withSupabaseRetry(() => supabase.from('jobs_ledger_invoices').select('id, job_id, status, amount, sequence_order, billed_at, stripe_invoice_id').in('job_id', ids), 'held checks: bills'),
      withSupabaseRetry(() => supabase.from('jobs_ledger_payments').select('job_id, invoice_id, amount').in('job_id', ids), 'held checks: payments'),
      withSupabaseRetry(() => supabase.from('job_lien_filings').select('job_id, kind, filed_at').in('kind', ['affidavit', 'release_of_record']).is('voided_at', null).in('job_id', ids), 'held checks: liens'),
    ])
    invoices.push(...((i ?? []) as unknown as HeldCheckBillRows['invoices']))
    payments.push(...((p ?? []) as unknown as HeldCheckBillRows['payments']))
    filings.push(...((f ?? []) as Array<{ job_id: string; kind: string; filed_at: string | null }>))
  }
  const customerNames: Record<string, string> = {}
  for (const ids of chunks([...new Set(jobs.map((j) => j.customer_id).filter((v): v is string => Boolean(v)))])) {
    const got = (await withSupabaseRetry(() => supabase.from('customers').select('id, name').in('id', ids), 'held checks: customers')) ?? []
    for (const c of got as Array<{ id: string; name: string | null }>) customerNames[c.id] = (c.name ?? '').trim()
  }
  // On record: a filed affidavit on a job whose release the county has not recorded.
  const released = new Set(filings.filter((f) => f.kind === 'release_of_record' && f.filed_at).map((f) => f.job_id))
  const lienedJobIds = [...new Set(filings.filter((f) => f.kind === 'affidavit' && f.filed_at && !released.has(f.job_id)).map((f) => f.job_id))]
  return { jobs, invoices, payments, customerNames, lienedJobIds }
}

/**
 * The live holds with a line not yet counted on one of these jobs, for a screen that says a bill has a check held
 * for it (Payoffs, `lienPayoffIo.ts`). Throws when a read fails: the caller decides whether that stops its screen.
 */
export async function readLiveHeldForJobs(jobIds: ReadonlyArray<string>): Promise<{ holds: HeldCheckRow[]; lines: HeldCheckLineRow[] }> {
  const lines: HeldCheckLineRow[] = []
  for (const ids of chunks([...new Set(jobIds)])) {
    lines.push(...(((await withSupabaseRetry(() => supabase.from('held_check_lines').select(HELD_CHECK_LINE_COLUMNS).in('job_id', ids).is('counted_at', null), 'held checks: lines on jobs')) ?? []) as unknown as HeldCheckLineRow[]))
  }
  const holds: HeldCheckRow[] = []
  for (const ids of chunks([...new Set(lines.map((l) => l.held_check_id))])) {
    holds.push(...(((await withSupabaseRetry(() => supabase.from('held_checks').select(HELD_CHECK_COLUMNS).in('id', ids).is('ended_at', null), 'held checks: live holds')) ?? []) as unknown as HeldCheckRow[]))
  }
  const live = new Set(holds.map((h) => h.id))
  return { holds, lines: lines.filter((l) => live.has(l.held_check_id)) }
}

type PressAnswer = { ok?: boolean; error?: string } & Record<string, unknown>

async function press(fn: string, args: Record<string, unknown>, fallback: string): Promise<PressAnswer> {
  const { data, error } = await supabase.rpc(fn as never, args as never)
  if (error) throw error
  const answer = (data ?? {}) as PressAnswer
  if (!answer.ok) throw new Error(typeof answer.error === 'string' && answer.error ? answer.error : fallback)
  return answer
}

/** Hold a deposited check for its bills. The bank's facts are copied by the database: none is sent from here. */
export async function holdCheckForBills(mercuryTransactionId: string, lines: ReadonlyArray<HoldDraftLine>): Promise<void> {
  await press('hold_check_for_bills', { p_mercury_transaction_id: mercuryTransactionId, p_lines: holdLinesPayload(lines) }, 'The check could not be held.')
}

/** End a hold before the check clears. Nothing was counted, so nothing is undone. */
export async function letHeldCheckGo(heldCheckId: string, note: string | null = null): Promise<void> {
  await press('let_held_check_go', { p_held_check_id: heldCheckId, p_note: note }, 'The hold could not be ended.')
}

/** Give a check in the drawer its bank row, once the deposit shows. */
export async function pairHeldCheck(heldCheckId: string, mercuryTransactionId: string): Promise<void> {
  await press('pair_held_check', { p_held_check_id: heldCheckId, p_mercury_transaction_id: mercuryTransactionId }, 'The check could not be paired with its deposit.')
}
