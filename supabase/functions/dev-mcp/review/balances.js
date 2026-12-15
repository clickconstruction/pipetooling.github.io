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

// Check a registry entry only after job authorization. A saved draft alone
// never clears conflicts. Keep hosted invoice URLs out of history and prompts.
export async function checkReplacement(report, saved, keyFor, fetcher = fetch) {
  if (!saved || saved.state === 'paid') return report
  const { replacement, plan, state } = saved
  const hold = () => ({
    ...report,
    conflicts: [
      ...report.conflicts,
      {
        code: 'replacement_pending',
        summary:
          'A consolidated invoice is pending or could not be verified. Hold every link and check Stripe before billing.',
        sources: ['Stripe', 'ClickTooling'],
      },
    ],
  })
  if (
    state !== 'collecting' ||
    !/^in_[a-zA-Z0-9]+$/.test(replacement) ||
    report.gaps.length ||
    report.invoices.length !== plan.lines.length ||
    !plan.lines.every((l) =>
      report.invoices.some(
        (i) =>
          i.invoice_id === l.id &&
          i.status === 'void' &&
          i.mode === plan.mode &&
          Math.round(i.ledger_open * 100) === l.due,
      ),
    )
  )
    return hold()
  try {
    const key = keyFor(plan.mode)
    if (!key) return hold()
    const response = await fetcher(
      'https://api.stripe.com/v1/invoices/' + replacement,
      {
        headers: {
          Authorization: 'Bearer ' + key,
          'Stripe-Version': '2024-06-20',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      },
    )
    if (!response.ok) return hold()
    const inv = await response.json()
    if (
      inv.id !== replacement ||
      inv.livemode !== (plan.mode === 'live') ||
      inv.customer !== plan.customer ||
      inv.status !== 'open' ||
      inv.currency !== 'usd' ||
      !inv.number ||
      inv.amount_remaining !== plan.total ||
      inv.total !== plan.total ||
      inv.metadata?.pt_consolidation !== saved.plan_hash
    )
      return hold()
    return {
      ...report,
      conflicts: report.conflicts.filter((c) => c.code !== 'bill_balance'),
      combined: {
        number: inv.number,
        open: plan.total / 100,
        originals: plan.lines.map((l) => l.number),
      },
    }
  } catch {
    return hold()
  }
}
