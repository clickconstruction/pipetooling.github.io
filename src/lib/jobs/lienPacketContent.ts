import { demandDate } from '../jobsDocuments/demandDate'
import { demandMoney } from '../jobsDocuments/demandMoney'
import { affidavitMonthWordFor, coverLetterKindFor, counselCoverLetterTemplate, fillCoverLetter } from './gcOnNotice'
import { lienSupplierLetterParagraphFor, type LienSupplierJob } from './lienJobSuppliers'
import { describeNoticeMonths, lienRetainageCoverLetter, type LienDeskDraftFields } from './lienNoticeDraft'

/**
 * The letter's paragraph (Stephen's words, 2026-10-06, with one sentence in front so the owner
 * knows what the extra page is). `amountWords` is the letter's own figure, "$17,585.00".
 */
export function conditionalReleaseParagraph(amountWords: string): string {
  return `A conditional release of lien is enclosed. This release is not effective today. It becomes effective only after ${amountWords} is received and the funds have cleared. Until then, the notice stands.`
}

/** The form's Claim amount as a number ("17585.00" or "$17,585.00"); 0 when it is not one. */
function moneyNumber(s: string): number {
  const n = Number(String(s ?? '').replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

type Letter = {
  fields: LienDeskDraftFields['notice']
  property: { propertyKind: string; homestead: boolean }
  job?: { job_address?: string | null; service_type?: { name?: string | null } | null }
  gc?: { name: string }
  phone: string
  cover: boolean
}

export function noticeLetter({
  cover,
  fields,
  property,
  job,
  gc,
  draft,
  months,
  jobNumber,
  phone,
  todayYmd,
  supplier,
  release,
}: Letter & {
  draft: LienDeskDraftFields | null
  months: string[]
  jobNumber: string
  todayYmd: string
  supplier?: LienSupplierJob
  release: boolean
}) {
  return cover || draft?.coverLetter
    ? fillCoverLetter(
        counselCoverLetterTemplate({
          stored: draft?.coverLetter,
          gcName: gc?.name ?? fields.originalContractorName,
          claimantName: fields.claimantName,
          property,
        }),
        {
          property: (job?.job_address ?? '').trim(),
          months: describeNoticeMonths(months),
          job: jobNumber,
          amount: demandMoney(fields.claimAmount),
          staleNote: draft?.staleNote ?? '',
          contact: fields.contactPerson,
          phone,
          affidavitMonth: affidavitMonthWordFor(property?.propertyKind),
          trade: job?.service_type?.name,
          supplyHouses:
            draft?.housesInLetter === false
              ? ''
              : lienSupplierLetterParagraphFor(supplier, {
                  propertyKind: property.propertyKind ?? '',
                  todayYmd,
                  payerName: gc?.name ?? fields.originalContractorName,
                  claim: moneyNumber(fields.claimAmount),
                }),
          conditionalRelease: release ? conditionalReleaseParagraph(demandMoney(fields.claimAmount)) : '',
        },
      )
    : null
}

export function retainageLetter({
  cover,
  fields,
  property,
  job,
  gc,
  e,
  phone,
}: Letter & {
  e: {
    inClaim: boolean
    contractEndedHow: 'complete' | 'terminated' | 'abandoned' | null
    contractEndedOn: string | null
    paymentBond: 'yes' | 'no' | 'unknown'
  }
}) {
  return cover
    ? lienRetainageCoverLetter({
        claimantName: fields.claimantName,
        gcName: gc?.name ?? fields.originalContractorName,
        property: (job?.job_address ?? '').trim(),
        amount: demandMoney(fields.claimAmount),
        inClaim: e.inClaim,
        endedHow: e.contractEndedHow,
        endedOn: e.contractEndedOn ? demandDate(e.contractEndedOn) : '',
        paymentBond: e.paymentBond,
        kind: coverLetterKindFor(property),
        contact: fields.contactPerson,
        phone,
        trade: job?.service_type?.name,
      })
    : null
}

/** Both the UI enclosure and the read-only preview use this same invoice selection. */
export function noticeBills<T extends { id: string; status: string; amount: number; sequence_order: number }>(
  invoices: readonly T[],
  payments: readonly { invoice_id?: string | null; amount: number | null }[],
) {
  const applied = new Map<string, number>()
  for (const p of payments) {
    if (p.invoice_id) applied.set(p.invoice_id, (applied.get(p.invoice_id) ?? 0) + Number(p.amount ?? 0))
  }
  return invoices
    .map((inv) => ({ inv, open: Number(inv.amount ?? 0) - (applied.get(inv.id) ?? 0) }))
    .filter(({ inv, open }) => inv.status === 'billed' && open > 0.005)
    .sort((a, b) => a.inv.sequence_order - b.inv.sequence_order)
}
