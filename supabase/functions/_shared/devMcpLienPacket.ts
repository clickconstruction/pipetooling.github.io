import type { McpTool } from './mcpJsonRpc.ts'
import { propertyLienGaps, propertyRecordInput, type Json } from './devMcpPropertyRecord.ts'
import { lienDestinations } from './gcKernels/lib/jobs/lienDestinations.ts'
import { resolveLienProperty, type CustomerAddressRow, type JobPropertyOwnerLike } from './gcKernels/lib/jobs/lienProperty.ts'
import {
  buildLienNoticeFieldsForJob,
  homesteadStatementApplies,
  parseLienDeskDraftFields,
} from './gcKernels/lib/jobs/lienNoticeDraft.ts'
import { noticeBills, noticeLetter, retainageLetter } from './gcKernels/lib/jobs/lienPacketContent.ts'
import { lienNoticeParted } from './gcKernels/lib/jobs/lienNoticeParted.ts'
import { claimSplit, claimSplitWords, correctedClaim } from './gcKernels/lib/jobs/lienClaimCorrection.ts'
import { lienOfferFromItem } from './gcKernels/lib/jobs/lienPayOffer.ts'
import { ownerFromRollUnconfirmed } from './gcKernels/lib/jobs/ownerConfirm.ts'
import { buildLienSupplierJobs, type LienSupplierInvoiceInput } from './gcKernels/lib/jobs/lienJobSuppliers.ts'
import { openAmount } from './gcKernels/lib/materials/payments/supplyPayment.ts'
import { HOMESTEAD_NOTICE_STATEMENT } from './gcKernels/lib/jobsDocuments/homesteadNotice.ts'
import { lienRowUnsigned } from './lienFieldsHash.ts'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz } from './appTimeZone.ts'

const str = { type: 'string' }
const id = { type: 'string', format: 'uuid' }
const object = (properties: Json, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const evidence = object({ source: str, source_id: str, date: { type: 'string', format: 'date' }, detail: str, entry_id: id }, [
  'source',
  'source_id',
  'date',
  'detail',
])
const role = object({ name: str, address: str, email: str }, ['name', 'address'])
const notice = { job_id: id, item_id: id }
const verification = object(
  {
    owner_mode: str,
    owner_name: str,
    owner_company: str,
    owner_mailing_address: str,
    parcel_id: str,
    parcel_tax_year: str,
    county: str,
    legal_description: str,
  },
  [],
)
const pair = (suffix: string, description: string, target: Json): McpTool[] =>
  ['plan', 'apply'].map((step) => ({
    name: step + '_' + suffix,
    description:
      (step === 'plan' ? 'Preview only. ' : 'Apply the identical reviewed inputs with plan_hash. Stale plans fail. ') +
      description +
      ' Evidence must identify a reviewed source, its reference, date and findings. Include entry_id for an office source on this job. No approval, signing or sending.',
    inputSchema: object({ ...target, evidence, ...(step === 'apply' ? { plan_hash: str } : {}) }),
  }))
export const lienPacketTools: McpTool[] = [
  {
    name: 'get_lien_recipients',
    description:
      'Read the notice destinations, source, courtesy copies and proof. Omit item_id to list the job’s notices and property ID first.',
    inputSchema: object(notice, ['job_id']),
  },
  {
    name: 'preview_lien_packet',
    description:
      'Read one desk notice as the run would assemble it. Compare the form, bills, enclosures and destinations with approval and print records. Never prints or sends.',
    inputSchema: object(notice),
  },
  ...pair(
    'lien_recipients',
    'Replace one or both addresses on this unsigned draft only. Each role needs name and address. Include email to keep electronic contact, including contractor courtesy PDF. Both paper roles remain.',
    { ...notice, set: object({ owner: role, original_contractor: role }, []) },
  ),
  ...pair(
    'property_verification',
    'Review owner, parcel, legal description, mailing address and affected jobs together. Set only examined facts on the shared record. This does not confirm an owner.',
    { job_id: id, property_id: id, set: verification },
  ),
]
export const isLienPacketTool = (name: string) => lienPacketTools.some((t) => t.name === name)

type Snapshot = {
  property: CustomerAddressRow | null
  owner: JobPropertyOwnerLike
  gc: { id: string | null; name: string; address: string; email: string }
  fields: Json
}
type Item = {
  id: string
  status: string
  kind: string
  months: string[]
  fields: Json
  cover_note: boolean
  approved_at: string | null
  printed_at: string | null
  signed_at: string | null
  signed_fields_hash: string | null
  signer_printed_name: string | null
  offer_pct: number
  offer_by: string | null
  mailed_copies: unknown
  sent_at: string | null
  voided_at: string | null
}
type World = Snapshot & {
  job: {
    id: string
    job_address: string
    job_name: string
    trade: string
    click_number: string
    hcp_number: string
    lien_payment_bond: 'yes' | 'no' | 'unknown'
    lien_retainage_held: number | null
    lien_contract_ended_on: string | null
    lien_contract_ended_how: 'complete' | 'terminated' | 'abandoned' | null
  }
  owner_review?: { ready: boolean; stale_paper: boolean } | null
  item: Item
  approval: (Snapshot & Pick<Item, 'months' | 'offer_pct' | 'offer_by' | 'cover_note'>) | null
  printed: { id: string; at: string; paper: { fields: Json; recipients?: Json[]; itemIds: string[] } } | null
  filing: Json | null
  pieces: Json[]
  previous_review: Json | null
  billed_open: number
  correction: { amount_off: number; per_month: Record<string, number> | null; reason: string } | null
  phone: string | null
  issuer: string | null
  in_claim: boolean
  release: Json | null
  invoices: { id: string; amount: number; status: string; sequence_order: number; payable: boolean; memo: string }[] | null
  payments: { invoice_id: string | null; amount: number }[] | null
  supplies: (LienSupplierInvoiceInput & { name: string; amount_paid: number; pct: number })[] | null
  words:
    | {
        supply_house_id: string
        their_balance: number
        notice_on: string
        said_by: string
        note: string
        noted_by_name: string
        noted_at: string
      }[]
    | null
}
function destinations(w: Snapshot, fields: Json, scope?: Pick<World, 'item' | 'job'>) {
  const property = resolveLienProperty(w.property, w.owner)
  const gc = w.gc.id ? w.gc : undefined
  const draft = parseLienDeskDraftFields(fields)
  return lienDestinations(property.owner, gc, draft).map((r) => ({
    ...r,
    mandatory: true,
    courtesy: r.key === 'original_contractor' && r.courtesy,
    scope_id:
      r.source === 'notice'
        ? scope?.item.id
        : r.source === 'property_record'
          ? w.property?.id
          : r.source === 'job_override'
            ? scope?.job.id
            : w.gc.id,
    email_source: !r.email
      ? null
      : r.source === 'notice'
        ? 'notice'
        : r.key === 'original_contractor'
          ? draft?.gcEmail
            ? 'draft'
            : 'gc_customer'
          : w.owner?.owner_email?.trim() && r.source === 'job_override'
            ? 'job_override'
            : 'property_record',
  }))
}

function diff(before: Json, after: Json) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((field) =>
    JSON.stringify(before[field] ?? '') === JSON.stringify(after[field] ?? '')
      ? []
      : [{ field, before: before[field] ?? null, after: after[field] ?? null }],
  )
}

function recipientDiff(before: Json[] | undefined, after: Json[]) {
  return (
    before?.map((r) => {
      const copy = after.find((x) => x.key === r.key) ?? {}
      const select = (v: Json) => ({ name: v.name, address: v.address, email: v.email, courtesy: !!v.courtesy })
      return { role: r.key, changes: diff(select(r), select(copy)) }
    }) ?? null
  )
}

function supplier(w: World) {
  const rows = w.supplies ?? []
  return buildLienSupplierJobs({
    invoices: rows.map((b) => ({ ...b, paidYmd: null, amount: b.is_paid ? b.amount : openAmount(b) })),
    allocations: rows.map((b) => ({ job_id: w.job.id, invoice_id: b.id, pct: b.pct })),
    houses: rows.map((b) => ({ id: b.supply_house_id, name: b.name })),
    wordsByJob: new Map([
      [
        w.job.id,
        (w.words ?? []).map((x) => ({
          houseId: x.supply_house_id,
          balance: x.their_balance,
          noticeYmd: x.notice_on,
          saidBy: x.said_by ?? '',
          note: x.note ?? '',
          notedByName: x.noted_by_name ?? '',
          notedYmd: x.noted_at ? calendarYmdInAppTzFromIso(x.noted_at) : '',
        })),
      ],
    ]),
  }).get(w.job.id)
}

function preview(w: World, recipients: ReturnType<typeof destinations>) {
  const { item, job, approval, printed, correction } = w
  const draft = parseLienDeskDraftFields(item.fields)
  if (!draft) throw new Error('No stored notice form to preview.')
  const property = resolveLienProperty(w.property, w.owner)
  const fields = draft.notice
  const todayYmd = todayYmdInAppTz()
  const months = item.months.slice().sort()
  const ret = item.kind === 'retainage_53_057'
  const current = correctedClaim(
    w.billed_open,
    correction && {
      amountOff: correction.amount_off,
      perMonth: correction.per_month,
      reason: correction.reason,
      jobId: job.id,
      carry: true,
      setByName: '',
      setAt: '',
      lookedAt: null,
      lookedByName: '',
    },
  )
  const fresh = buildLienNoticeFieldsForJob({
    todayYmd,
    jobAddress: job.job_address,
    jobName: job.job_name,
    contactPerson: fields.contactPerson,
    issuer: null,
    originalContractorName: w.gc.name ?? '',
    openBalance: ret ? (job.lien_retainage_held ?? 0) : current.claim,
    retainageHeld: ret ? null : job.lien_retainage_held,
    homesteadStatement: homesteadStatementApplies(property),
    claimSplit: ret ? '' : claimSplitWords(claimSplit(months, current.claim, correction?.per_month)),
  })
  const money = {
    claimAmount: fresh.claimAmount,
    retainageIncluded: fresh.retainageIncluded ?? '',
    claimSplit: fresh.claimSplit ?? '',
  }
  const parted = lienNoticeParted(ret ? { claimAmount: fields.claimAmount } : fields, money, !ret && correction ? 'hand' : 'bills')
  const bills = noticeBills(w.invoices ?? [], w.payments ?? []).map(({ inv, open }) => ({
    ...inv,
    open,
    pay_line: draft.payLines?.[inv.id] ?? inv.memo,
  }))
  const issuer = w.issuer ? (JSON.parse(w.issuer) as { phone?: string }) : null
  const letter = {
    fields,
    property,
    job: { ...job, service_type: { name: job.trade } },
    gc: w.gc.id ? w.gc : undefined,
    phone: w.phone?.trim() || issuer?.phone?.trim() || '',
    cover: item.cover_note,
  }
  const release = ret ? null : w.release
  const cover = ret
    ? retainageLetter({
        ...letter,
        e: {
          inClaim: w.in_claim,
          paymentBond: job.lien_payment_bond,
          contractEndedOn: job.lien_contract_ended_on,
          contractEndedHow: job.lien_contract_ended_how,
        },
      })
    : noticeLetter({
        ...letter,
        draft,
        months,
        jobNumber: job.hcp_number?.trim() || job.click_number?.trim() || '—',
        todayYmd,
        supplier: supplier(w),
        release: !!release,
      })
  const paper = { ...fields, homesteadStatement: fields.homesteadStatement ? 'yes' : '' }
  const approved = approval && parseLienDeskDraftFields(approval.fields)
  return {
    form: fields,
    homestead_statement: fields.homesteadStatement ? HOMESTEAD_NOTICE_STATEMENT : null,
    cover_letter: cover,
    bills,
    release,
    missing_release: draft.releaseId && !release ? draft.releaseId : null,
    offer: lienOfferFromItem(item),
    amounts: { billed_open: w.billed_open, correction, stored_claim: fields.claimAmount, current: money, parted },
    copies: recipients.map((r) => ({
      role: r.key,
      pages: [
        ...(r.key === 'owner' && cover ? ['cover letter'] : []),
        ...(r.key === 'owner' && release ? ['conditional release'] : []),
        item.kind,
        ...(r.key !== 'owner' && release ? ['conditional release'] : []),
        ...(r.key === 'owner' && bills.some((b) => b.payable) ? ['pay codes'] : []),
        ...bills.map((b) => b.id),
      ],
    })),
    signature: { at: item.signed_at, signer: item.signer_printed_name, unsigned_or_stale: lienRowUnsigned(item, item.fields) },
    drift: {
      approved:
        approved && approval
          ? {
              form: diff(approved.notice, fields),
              destinations: recipientDiff(destinations(approval, approval.fields), recipients),
              terms: diff(
                { months: approval.months, offer: lienOfferFromItem(approval), cover: approval.cover_note },
                { months: item.months, offer: lienOfferFromItem(item), cover: item.cover_note },
              ),
            }
          : null,
      printed: printed
        ? {
            id: printed.id,
            at: printed.at,
            combined: printed.paper.itemIds.length > 1,
            form: diff(printed.paper.fields, paper),
            current_money: diff(printed.paper.fields, { ...paper, ...money }),
            destinations: recipientDiff(printed.paper.recipients, recipients),
          }
        : null,
      property_statement_changed: !!fields.homesteadStatement !== !!fresh.homesteadStatement,
      contractor_changed: fields.originalContractorName !== w.gc.name,
      note: 'Null means no matching baseline. Combined prints show the full paper. Compare the stored claim to current money even when the form has not changed.',
    },
    scope:
      'Single stored notice with current enclosures. No optional combining, live Stripe lookup, QR generation or delivery. Review gates in the desk before use.',
  }
}

export function lienPacketReply(name: string, raw: Json): Json {
  if (raw.applied || raw.notices) return raw
  const w = raw as unknown as World
  const plan = { plan_hash: raw.plan_hash, before: raw.before, after: raw.after, evidence: raw.evidence, source_entry: raw.entry }
  if (name === 'plan_property_verification') {
    const after = raw.after as Json
    const jobs = raw.affected_jobs as Json[]
    return {
      ...plan,
      job_id: w.job.id,
      property_id: w.property?.id,
      address: w.property?.address,
      owner_review: w.owner_review ?? null,
      previous_review: w.previous_review,
      affected_jobs: jobs,
      conflicts: diff(raw.before as Json, after).filter((c) => c.before),
      jobs_with_owner_overrides: jobs
        .filter((j) => resolveLienProperty(null, j.override as JobPropertyOwnerLike).owner.source === 'job_override')
        .map((j) => j.id),
      still_missing: [...propertyLienGaps(after), ...(!after.parcel_id ? ['parcel ID'] : [])],
      confirmation: 'This changes shared facts. It never confirms ownership or replaces job or notice overrides.',
    }
  }
  const it = w.item
  const recipients = destinations(w, it.fields, w)
  return {
    job_id: w.job.id,
    property_id: w.property?.id,
    item_id: it.id,
    kind: it.kind,
    months: it.months,
    status: it.status,
    approved_at: it.approved_at,
    printed_at: it.printed_at,
    sent_at: it.sent_at,
    voided_at: it.voided_at,
    recipients,
    previous_review: w.previous_review,
    owner_review: w.owner_review ?? null,
    unconfirmed_property_owner: w.owner_review ? !w.owner_review.ready : ownerFromRollUnconfirmed(w.property),
    proof: {
      mail_pieces: w.pieces,
      mailed_copies: it.mailed_copies,
      filing_id: w.filing?.id,
      sends: w.filing?.sends,
      document: w.filing?.document_url,
      courtesy: it.fields.courtesy,
      printed_copy: w.printed ?? null,
    },
    ...(name === 'plan_lien_recipients'
      ? {
          ...plan,
          proposed: destinations(w, { ...it.fields, noticeRecipients: raw.after }, w),
          scope: 'Only this draft. The shared property, job owner, GC, notice wording and all approvals are untouched.',
        }
      : {}),
    ...(name === 'preview_lien_packet' ? preview(w, recipients) : {}),
  }
}

export function checkLienInput(name: string, args: Json) {
  if (name.startsWith('apply_') && (typeof args.plan_hash !== 'string' || !/^[0-9a-f]{64}$/.test(args.plan_hash)))
    throw new Error('Use the reviewed plan_hash.')
  if (name.endsWith('_verification') && args.set && typeof args.set === 'object') {
    const { parcel_id, parcel_tax_year, ...set } = args.set as Json
    if (parcel_id === null || parcel_tax_year === null) throw new Error('Parcel fields must be text.')
    if (Object.keys(set).length) {
      const result = propertyRecordInput('plan_property_record', { record: { property_id: args.property_id, set } })
      if (!result.ok) throw new Error(result.error)
    }
  }
}
