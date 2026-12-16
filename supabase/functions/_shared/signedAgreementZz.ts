/**
 * A ZZ Test row's signature mails nobody (the person's pick, 2026-12-09).
 *
 * A customer's signature mails the staff on the signed-agreements list, and an empty list falls back to every dev,
 * master, assistant and controller. Nothing held a test row back, so a walk that signed a ZZ Test paper on the live
 * site would have mailed the office. This file is the rule and its read: a signed paper is a test row when its own
 * title, its customer, its bid or its job carries a ZZ name (`zzTestJob.ts`, the app's one rule). The notifier
 * (`signedAgreementNotify.ts`) asks it after it has made the job, so the job a signature makes is still made.
 *
 * It fails toward the mail: a name that cannot be read is not a ZZ name, so a real signature is never held back by
 * a read that failed. Never throws. No Deno and no URL import, so `src/lib/estimates/signedAgreementZz.test.ts`
 * reads it as it is.
 */
import { isZzTestName } from './zzTestJob.ts'

/** The names a signed paper carries. Any may be missing. */
export type SignedAgreementNames = {
  title?: string | null
  customerName?: string | null
  projectName?: string | null
  jobName?: string | null
}

/** Which of its names marks a paper as a test row. */
export type SignedAgreementTestMark = 'title' | 'customer' | 'bid' | 'job'

/** The name that marks the paper as a ZZ Test row, or null when none does. */
export function signedAgreementTestMark(names: SignedAgreementNames): SignedAgreementTestMark | null {
  if (isZzTestName(names.title)) return 'title'
  if (isZzTestName(names.customerName)) return 'customer'
  if (isZzTestName(names.projectName)) return 'bid'
  if (isZzTestName(names.jobName)) return 'job'
  return null
}

type Answer = { data: unknown; error: unknown }
/** As much of the Supabase client as the read uses: one row of a table by its id. */
export type SignedAgreementNamesClient = {
  from: (table: string) => { select: (columns: string) => { eq: (column: string, value: string) => { maybeSingle: () => PromiseLike<Answer> } } }
}

/** One row by its id, or null when there is no id, no row, or the read failed. */
async function rowById(admin: SignedAgreementNamesClient, table: string, columns: string, id: string | null | undefined): Promise<Record<string, unknown> | null> {
  if (!id) return null
  try {
    const { data, error } = await admin.from(table).select(columns).eq('id', id).maybeSingle()
    if (error || !data || typeof data !== 'object') return null
    return data as Record<string, unknown>
  } catch {
    return null
  }
}

const text = (v: unknown): string | null => (typeof v === 'string' ? v : null)

/**
 * Whether the signed paper is a ZZ Test row, and by which name. The names the caller already holds are read first,
 * so a ZZ bid's proposal asks the database nothing. Otherwise the paper's own row is read, then its customer, its
 * bid and its job, each by its id. Null when no name is a ZZ name, and null when a read failed.
 */
export async function signedAgreementTestRow(
  admin: SignedAgreementNamesClient,
  estimateId: string,
  given: Pick<SignedAgreementNames, 'title' | 'customerName'> = {},
): Promise<SignedAgreementTestMark | null> {
  const inHand = signedAgreementTestMark({ title: given.title, customerName: given.customerName })
  if (inHand) return inHand
  const paper = await rowById(admin, 'estimates', 'title, customer_id, bid_id, job_ledger_id', estimateId)
  if (!paper) return null
  const own = signedAgreementTestMark({ title: text(paper.title) })
  if (own) return own
  const [customer, bid, job] = await Promise.all([
    rowById(admin, 'customers', 'name', text(paper.customer_id)),
    rowById(admin, 'bids', 'project_name', text(paper.bid_id)),
    rowById(admin, 'jobs_ledger', 'job_name', text(paper.job_ledger_id)),
  ])
  return signedAgreementTestMark({ customerName: text(customer?.name), projectName: text(bid?.project_name), jobName: text(job?.job_name) })
}
