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

/**
 * The kind the form opens on when it edits a stored offset. An `advance` stays an advance: until v2.9147 the form
 * knew only damage and credit, so opening an advance and pressing Save turned it into a backcharge. A type the form
 * cannot write (a machine-posted one) opens as a backcharge, as it always has.
 */
export function offsetKindForEdit(storedType: string): PersonOffsetKind {
  return storedType === 'damage' || storedType === 'employee_credit' || storedType === 'advance' ? storedType : 'backcharge'
}

/**
 * The words a Less line carries when the Less step takes a pending offset out of a report: the kind, then the
 * offset's own description. An advance says *Advance*. Until v2.9147 it fell through to *Offset*, which told the
 * person reading their pay report nothing.
 */
export function offsetLessLineDescription(type: string, description: string | null): string {
  const label = type === 'backcharge' ? 'Backcharge' : type === 'damage' ? 'Damage' : type === 'employee_credit' ? 'Employee credit' : type === 'advance' ? 'Advance' : 'Offset'
  const d = description?.trim()
  return d ? `${label}: ${d}` : label
}
