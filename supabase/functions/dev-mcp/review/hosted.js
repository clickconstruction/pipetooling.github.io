import { getBrief } from './brief.js'
import { searchEvidence } from './evidence.js'
import { resolveJob } from './sources.js'
import { sourceRegister } from './register.js'
import { compareBalances, checkReplacement } from './balances.js'
import { memory } from './evidence-store.js'

export function office(user) {
  return (
    !!user &&
    !user.archived_at &&
    !user.read_only &&
    !user.is_digital_twin &&
    !user.is_sample &&
    ['dev', 'assistant', 'controller', 'master_technician'].includes(user.role)
  )
}
const mailReads = new Set([
  'search_mail',
  'read_mail_file',
  'read_mail_file_text',
])
const allowed = new Set([
  'find_job',
  'get_job',
  'read_rows',
  'call_read',
  ...mailReads,
])
export async function hostedReview(
  name,
  args,
  { who, read, authorize, admin, sourceRows, reader, keyFor, env },
) {
  if (!office(who)) throw Error('Office access required.')
  if (!['get_job_case_brief', 'search_job_evidence'].includes(name))
    throw Error('Unknown review operation.')
  // The client supplies no identity, provider address, table, key or storage path.
  const call = async (verb, query) => {
    if (verb === 'whoami')
      return { reads_as: { id: who.userId, email: who.email } }
    if (!allowed.has(verb)) throw Error('Read unavailable.')
    if (mailReads.has(verb) && who.role !== 'dev')
      throw Error('Company mailbox search requires developer access.')
    return read(verb, query)
  }
  const id = await resolveJob(args.job_id, call)
  if ((await authorize(id)) !== true) throw Error('Job access required.')
  const registerFor = async (job) => {
    if (job !== id) throw Error('Job changed.')
    return sourceRegister(await sourceRows(id), id)
  }
  const request = { ...args, job_id: id }
  if (name === 'get_job_case_brief') {
    return getBrief(request, call, registerFor, {
      base: memory(admin, who.userId, id, 'brief'),
      providers: { env },
      checkBalances: async (financials) => {
        const report = await compareBalances(financials, id, reader, keyFor)
        if (!report.invoices.length) return report
        const { data, error } = await admin
          .from('job_bill_consolidations')
          .select('replacement,plan,plan_hash,state')
          .eq('job_id', id)
          .maybeSingle()
        if (error) {
          report.gaps.push(
            'Consolidation registry unavailable. Verify Stripe before sharing any bill.',
          )
          return report
        }
        return checkReplacement(report, data, keyFor)
      },
    })
  }
  if (
    who.role !== 'dev' &&
    (args.attachment ||
      (args.sources ?? (args.reviewed ? [] : ['mail'])).includes('mail'))
  )
    throw Error(
      'Company mailbox search requires developer access. Select app sources.',
    )
  return searchEvidence(request, {
    call,
    registerFor,
    base: memory(admin, who.userId, id, 'evidence'),
  })
}
