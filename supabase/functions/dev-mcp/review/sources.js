// Fixed projections only. No generic MCP row or RPC access from this review.
export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
export const eq = (column, value) => ({ column, op: 'eq', value })
export const within = (column, value) => ({ column, op: 'in', value })
export const clean = (s) =>
  String(s ?? '')
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(
      /(?:\b(?:PW|pwd|password|passcode|token|secret|authorization|login code|sign-in code|verification code)\s*[:=]?|Bearer )\s*\S+.*/gi,
      '[private]',
    )
    .trim()
export const brief = (s, n = 220) => clean(s).replace(/\s+/g, ' ').slice(0, n)
export const uniq = (a) => [...new Set(a.filter(Boolean))]
export { todayYmdInAppTz as day } from '../../_shared/appTimeZone.ts'
export function reader(call, gaps) {
  let active = 0
  const wait = []
  async function run(name, args) {
    // Bound concurrent reads within a review.
    if (active >= 4) await new Promise((resolve) => wait.push(resolve))
    else active++
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          return await call(name, args)
        } catch (error) {
          if (
            attempt >= 2 ||
            !/Email link is invalid or has expired|^fetch failed$|HTTP 50[234]/i.test(
              error.message,
            )
          )
            throw error
          await new Promise((resolve) =>
            setTimeout(resolve, (attempt + 1) * 550),
          )
        }
      }
    } finally {
      if (wait.length) wait.shift()()
      else active--
    }
  }
  async function rows(table, select, filters, order, limit = 100) {
    const result = await run('read_rows', {
      table,
      select,
      filters,
      limit,
      order: order ? [{ column: order, ascending: false }] : [],
    })
    if (!Array.isArray(result?.data)) throw Error('Invalid row response')
    if (result.data.length >= limit)
      gaps.push(table + ' reached ' + limit + ' rows. More may exist.')
    return result.data
  }
  async function safe(label, fn, fallback = []) {
    try {
      return await fn()
    } catch (err) {
      gaps.push(label + ' unavailable: ' + brief(err.message, 145))
      return fallback
    }
  }
  async function group(tasks) {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(tasks).map(async ([key, fn]) => [
          key,
          await safe(key, fn),
        ]),
      ),
    )
  }
  return { run, rows, safe, group }
}

export async function resolveJob(job_id, run) {
  if (!['string', 'number'].includes(typeof job_id))
    throw Error('Supply a job UUID or job number.')
  const input = String(job_id).trim()
  if (uuid.test(input)) return input.toLowerCase()
  if (!/^(?:J[P]?|HCP ?|C#? ?)?\d{1,12}$/i.test(input))
    throw Error('Use a job UUID or number from find_job.')
  const { matches } = await run('find_job', { text: input })
  if (matches?.length !== 1 || !uuid.test(matches[0].id))
    throw Error('No unique job. Use find_job and select the exact UUID.')
  const number = input.match(/\d+$/)[0]
  if (
    !String(matches[0].label).match(new RegExp('(?:^|[^0-9])' + number + '$'))
  )
    throw Error('No exact number. Select the UUID with find_job.')
  return matches[0].id
}

// The case key is the immutable job UUID used in all three Review issue dialogs.
// Keep each read small enough for the server even if every entry is long.
export async function issueHistory(r, id, pages = 1) {
  const rows = []
  let before
  for (let i = 0; i < pages; i++) {
    const filters = [eq('job_id', id)]
    if (before != null)
      filters.push({ column: 'entry_no', op: 'lt', value: before })
    const page = await r.safe(
      'Office case history',
      async () => {
        const result = await r.run('read_rows', {
          table: 'job_issue_entries',
          select:
            'id,job_id,entry_no,kind,body,created_at,author_id,author:users!author_id(name)',
          filters,
          order: [{ column: 'entry_no', ascending: false }],
          limit: 8,
        })
        if (
          !Array.isArray(result?.data) ||
          result.data.some(
            (e) =>
              e.job_id !== id ||
              !Number.isSafeInteger(e.entry_no) ||
              e.entry_no >= (before ?? Infinity),
          )
        )
          throw Error('Invalid history response')
        return result.data
      },
      null,
    )
    if (!page) return { rows, status: rows.length ? 'partial' : 'unavailable' }
    rows.push(...page)
    if (page.length < 8) return { rows, status: 'visible entries loaded' }
    before = page.at(-1).entry_no
  }
  return { rows, status: 'older entries possible' }
}

export async function loadCore(r, id) {
  const byId = [eq('id', id)],
    byJob = [eq('job_id', id)]
  const [job, other] = await Promise.all([
    r.run('get_job', { job: id }),
    r.group({
      context: () =>
        r.rows(
          'jobs_ledger',
          'id,first_work_date,last_work_date,customer_address_id,bill_to_party,customer_name,account_manager_user_id,master_user_id,collections_at,collections_note,collections_by,lien_last_work_on,lien_last_work_note,lien_contract_ended_on,lien_contract_ended_how,lien_payment_bond,lien_retainage_held,google_drive_link,job_plans_link,job_pictures_link,project_id,legal_matter_jobs(matter_id),job_contracts(id,status,kind,paper_title,revision,recipient_name,signer_printed_name,our_signer_name,signed_at,paper_signed_on,their_signed_on,co_signed_at,drive_file_id,voided_at),job_property_owners(owner_name,company_name,mailing_address),job_payment_promises(promised_date,amount,said_by,voided_at),job_payment_chase_touches(outcome,note,created_at),job_watchers(user_id)',
          byId,
        ),
      liens: () =>
        r.rows(
          'jobs_ledger',
          'id,job_lien_desk_items(id,kind,months,status,drafted_at,signed_at,approved_at,sent_at,voided_at,signer_printed_name,hold_reason,notice:fields->notice->claimAmount,sent_filing_id),job_lien_filings(id,kind,months_covered,amount,sends,filed_at,county,recording_number,serve_due,served_at,voided_at,retained:fields->retainageIncluded,claimant:fields->claimantName),job_lien_releases(form_type,status,amount,signed_at,voided_at),job_lien_claim_corrections(reason,amount_off,per_month),mail_pieces(kind,name,organization,status,usps_tracking,mailed_at,delivered_at,delivery_status,delivery_as_of,problem)',
          byId,
        ),
      notes: () =>
        r.rows(
          'jobs_ledger_thread_notes',
          'id,created_at,author_user_id,body',
          byJob,
          'created_at',
          40,
        ),
      messages: () =>
        r.rows(
          'messages',
          'id,channel,direction,at,subject,who_text,summary,body,duration_seconds,gmail_thread_id',
          [eq('jobs_ledger_id', id)],
          'at',
          35,
        ),
      field: () =>
        r.rows(
          'clock_sessions',
          'work_date,notes,user_id',
          [
            eq('job_ledger_id', id),
            { column: 'rejected_at', op: 'is', value: null },
            { column: 'revoked_at', op: 'is', value: null },
          ],
          'work_date',
          35,
        ),
      photos: () =>
        r.rows(
          'job_photo_notes',
          'taken_at,by_name,caption,description,drive_file_id',
          byJob,
          'taken_at',
          15,
        ),
      suppliers: () =>
        r.rows(
          'job_supply_house_accounts',
          'status,supply_houses(name,address)',
          byJob,
        ),
      ...Object.fromEntries(
        [
          'affidavit_windows',
          'notice_months',
          'retainage_windows',
          'filed_days',
          'closed_days',
        ].map((key) => [
          key,
          async () => {
            const rows = await r.run('call_read', {
              rpc: 'list_lien_' + key,
              args: key.endsWith('days') ? {} : { p_within_days: 120 },
              limit: 150,
            })
            if (rows.length === 150)
              throw Error('Desk window capped. Check this job in Lien Desk.')
            return rows
              .filter((row) => row.job_id === id)
              .map(
                ({
                  deadline,
                  last_month,
                  month_source,
                  work_month,
                  month,
                  noticed,
                  filed,
                  is_sub,
                  desk_status,
                  in_claim,
                  open_balance,
                  retainage_held,
                }) => ({
                  deadline,
                  last_month,
                  month_source,
                  work_month,
                  month,
                  noticed,
                  filed,
                  is_sub,
                  desk_status,
                  in_claim,
                  open_balance,
                  retainage_held,
                }),
              )
          },
        ]),
      ),
    }),
  ])
  if (job?.job?.id !== id)
    throw Error('The app did not return the requested job.')
  const context = other.context[0] ?? {},
    liens = other.liens[0] ?? {}
  return { job, context, liens, other }
}

export function sameProject(job, bid) {
  const norm = (t) =>
    String(t ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  if (bid.id === job.bid_id) return true
  if (/\b(?:zz|backtest|sample|test)\b/i.test(bid.project_name)) return false
  const a = norm(job.job_address),
    b = norm(bid.address)
  return (
    bid.outcome === 'won' &&
    ((a.length > 7 && a === b) ||
      (norm(job.job_name).length > 5 &&
        norm(job.job_name) === norm(bid.project_name)))
  )
}

const fileSelect =
  'drive_file_id,name,source,source_id,folder_kind,pages,pages_read,text_source,text_why,checked_at,modified_at,indexed_at,matter_id,bid_id'
export async function loadRelated(r, core) {
  const {
    job: { job: j },
    context: c,
    other: o,
  } = core
  const payers = uniq([j.customer_id, j.gc_customer_id]),
    matters = uniq(c.legal_matter_jobs?.map((m) => m.matter_id) ?? [])
  const staff = uniq([
    c.master_user_id,
    c.account_manager_user_id,
    c.collections_by,
    ...(c.job_watchers ?? []).map((w) => w.user_id),
    ...o.notes.map((n) => n.author_user_id),
    ...o.field.map((n) => n.user_id),
  ])
  const bidSelect =
    'id,bid_number,project_name,address,bid_value,outcome,bid_date_sent,customer_id,plans_link,drive_link'
  const files = (column, ids) =>
    ids.length
      ? r.rows(
          'file_index',
          fileSelect,
          [within(column, ids), eq('counsel_only', false)],
          'modified_at',
          160,
        )
      : []
  const data = await r.group({
    customers: () =>
      payers.length
        ? r.rows(
            'customers',
            'id,name,address,customer_contact_persons(name)',
            [within('id', payers)],
          )
        : [],
    property: () =>
      c.customer_address_id
        ? r.rows(
            'customer_addresses',
            'address,owner_company,owner_name,owner_mailing_address,county,legal_description,parcel_id,parcel_source,parcel_tax_year,owner_confirmed_at,property_kind',
            [eq('id', c.customer_address_id)],
          )
        : [],
    staff: () =>
      staff.length ? r.rows('users', 'id,name', [within('id', staff)]) : [],
    linkedBid: () =>
      j.bid_id ? r.rows('bids', bidSelect, [eq('id', j.bid_id)]) : [],
    candidates: () =>
      payers.length && j.job_address
        ? r.rows('bids', bidSelect, [
            within('customer_id', payers),
            eq('address', j.job_address),
            eq('outcome', 'won'),
          ])
        : [],
    matters: () =>
      matters.length
        ? r.rows(
            'legal_matters',
            'id,payer_name,payer_key,stage,handling_name,firm_id,in_house_at,in_house_why,closed_at,narrative_updated_at,updated_at,legal_matter_jobs(job_id),legal_matter_people(name,role,organization,removed_at),legal_matter_claim_lines(title,amount,removed_at,settlement_only),legal_matter_proceedings(title,status,status_on,removed_at),legal_matter_gap_answers(label,answer)',
            [within('id', matters)],
          )
        : [],
    events: () =>
      matters.length
        ? r.rows(
            'legal_matter_entries',
            'id,matter_id,kind,occurred_on,body,amount,done:meta->done_at,expires:meta->expires_on,status:meta->status,direction:meta->direction,notes:meta->notes',
            [
              within('matter_id', matters),
              { column: 'voided_at', op: 'is', value: null },
            ],
            'occurred_on',
            75,
          )
        : [],
    evidence: () =>
      matters.length
        ? r.rows(
            'legal_matter_documents',
            'id,matter_id,title,shows,state,dated_on,sent_on,received_on,added_at',
            [
              within('matter_id', matters),
              eq('counsel_only', false),
              { column: 'voided_at', op: 'is', value: null },
            ],
            'added_at',
            100,
          )
        : [],
    jobFiles: () => files('jobs_ledger_id', [j.id]),
    matterFiles: () => files('matter_id', matters),
  })
  const bids = Array.from(
    new Map(
      [...data.linkedBid, ...data.candidates]
        .filter((b) => sameProject(j, b))
        .map((b) => [
          b.id,
          {
            ...b,
            link:
              b.id === j.bid_id
                ? 'linked'
                : 'candidate by payer + address, confirm',
          },
        ]),
    ).values(),
  )
  const ids = bids.map((b) => b.id)
  const firmIds = uniq(data.matters.map((m) => m.firm_id))
  const extra = await r.group({
    firms: () =>
      firmIds.length
        ? r.rows('legal_firms', 'id,name,handling_name', [
            within('id', firmIds),
          ])
        : [],
    bidFiles: () => files('bid_id', ids),
    planPages: () =>
      ids.length
        ? r.rows(
            'bids_plan_pages',
            'bid_id,page,sheet_no,title,has_text',
            [within('bid_id', ids)],
            'page',
            200,
          )
        : [],
  })
  return { ...data, ...extra, bids }
}
