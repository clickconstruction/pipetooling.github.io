/**
 * The name of a bill on the Demand letter tab's *Demand covers bill(s)* chips (finding 1024, run 26). A bill with a
 * Stripe invoice number reads by it, the number the customer saw. A bill made outside Stripe has none, and reads
 * *Bill N* as the job's Bill and Documents tabs name it: its order plus one, since the order starts at 0. The chip
 * read `#0` for a job's first bill before. The printed letter is not written here: it names a bill by its own read.
 */
export function demandBillChipName(stripeInvoiceNumber: string | null | undefined, sequenceOrder: number | null | undefined): string {
  const number = (stripeInvoiceNumber ?? '').trim().replace(/^#/, '')
  if (number) return `#${number}`
  return typeof sequenceOrder === 'number' && Number.isFinite(sequenceOrder) ? `Bill ${sequenceOrder + 1}` : 'Bill'
}
