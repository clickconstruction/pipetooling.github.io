/**
 * The kinds of offset the Person offset form writes, and the draft it can open with (`PersonOffsetFormModal`).
 * Their home is here, under `src/lib`, so the kernels that prefill the form can name them without reading it
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/pay/PersonOffsetFormModal.tsx` exports them again.
 */

export type PersonOffsetKind = 'backcharge' | 'damage' | 'employee_credit' | 'advance'

export type PersonOffsetInitialDraft = {
  personName: string
  type: PersonOffsetKind
  amount: string
  description: string
  occurredDate: string
}
