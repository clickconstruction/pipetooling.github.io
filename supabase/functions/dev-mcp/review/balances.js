// Only the job-scoped invoice IDs from the authenticated reader are eligible.
// No links, customer data, credentials, modifications or outbound communication.
export async function compareBalances(
  financials,
  jobId,
  reader,
  keyFor,
  fetcher = fetch,
) {
  const conflicts = [],
    gaps = [],
    invoices = []
  const rows = await reader.rows('jobs_ledger_invoices', {
    select: 'id,job_id,stripe_invoice_id,stripe_mode',
    filters: [{ column: 'job_id', op: 'eq', value: jobId }],
    limit: 200,
  })
  const open = financials.invoices.filter((i) => i.status === 'billed')
  if (open.length > 12)
    gaps.push('Only the first 12 billed invoices were checked against Stripe.')
  await Promise.all(
    open.slice(0, 12).map(async (i) => {
      const row = rows.find((x) => x.id === i.id && x.job_id === jobId)
      const stripe = row?.stripe_invoice_id
      const cents =
        Math.round(Number(i.amount) * 100) - Math.round(i.allocated * 100)
      const line = { invoice_id: i.id, ledger_open: cents / 100 }
      invoices.push(line)
      if (!row || !stripe) {
        gaps.push(
          'No visible Stripe reference for bill ' +
            i.id +
            '. Check the original.',
        )
        return
      }
      try {
        if (
          !/^in_[a-zA-Z0-9]+$/.test(stripe) ||
          !['live', 'test'].includes(row.stripe_mode)
        )
          throw Error()
        const secret = keyFor(row.stripe_mode)
        if (!secret) throw Error()
        const res = await fetcher(
          'https://api.stripe.com/v1/invoices/' + stripe,
          {
            method: 'GET',
            headers: {
              Authorization: 'Bearer ' + secret,
              'Stripe-Version': '2024-06-20',
            },
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
          },
        )
        if (!res.ok) throw Error()
        const data = await res.json()
        if (
          data.id !== stripe ||
          data.livemode !== (row.stripe_mode === 'live') ||
          data.currency !== 'usd' ||
          !Number.isSafeInteger(data.amount_remaining) ||
          !Number.isSafeInteger(cents)
        )
          throw Error()
        Object.assign(line, {
          number: data.number,
          mode: row.stripe_mode,
          status: data.status,
          stripe_remaining: data.amount_remaining / 100,
        })
        if (data.amount_remaining !== cents || data.status !== 'open') {
          conflicts.push({
            code: 'bill_balance',
            summary:
              'Hold the payment link for bill ' +
              (line.number || i.id) +
              '. Stripe shows $' +
              line.stripe_remaining.toFixed(2) +
              ' (' +
              data.status +
              '), the job shows $' +
              line.ledger_open.toFixed(2) +
              ' after linked payments. Reconcile before sharing or rebilling.',
            sources: [i.id, 'Stripe'],
          })
        }
      } catch {
        gaps.push(
          'Stripe balance unavailable for bill ' +
            i.id +
            '. Check before sharing the payment link.',
        )
      }
    }),
  )
  return {
    invoices,
    conflicts: conflicts.sort((a, b) => a.summary.localeCompare(b.summary)),
    gaps: gaps.sort(),
  }
}
