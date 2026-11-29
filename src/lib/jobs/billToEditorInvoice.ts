/**
 * A type `components/jobs/JobFormBillToEditor.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */
import type { InvoiceBillToRowFields } from './invoiceBillTo'

export type BillToEditorInvoice = InvoiceBillToRowFields & {
  id: string
  amount: number | string | null
}
