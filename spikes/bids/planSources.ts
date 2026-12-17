export type PlanLink = {
  main?: boolean
  label: string
  url: string
  detail: string
}
export type SheetIndexRow = {
  page: number
  sheet: string | null
  title: string | null
}
export type PlanSet = { links: PlanLink[]; pages: SheetIndexRow[] }

export function planSource(link: PlanLink) {
  let url: URL
  try {
    url = new URL(link.url)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  const drive = url.origin === 'https://drive.google.com'
  const folder = drive && url.pathname.includes('/folders/')
  return { ...link, url: url.href, folder, host: url.hostname }
}

export function findSheets(pages: SheetIndexRow[], q: string) {
  const terms = q.toLowerCase().trim().split(/\s+/)
  return pages.filter((row) => {
    const label = [row.sheet, row.title, row.page].join(' ').toLowerCase()
    return terms.every((term) => label.includes(term))
  })
}

function planRequest(
  path: '/bid-plans' | '/bid-pdf',
  key: string,
  signal: AbortSignal,
) {
  return fetch(path, {
    method: 'POST',
    headers: { 'X-Bids-Preview': '1', 'X-Plan-Key': key },
    credentials: 'omit',
    cache: 'no-store',
    signal,
  })
}

export async function readPlans(
  key: string,
  signal: AbortSignal,
): Promise<PlanSet> {
  const res = await planRequest('/bid-plans', key, signal)
  if (!res.ok) throw new Error('Could not read the drawing links.')
  const data = await res.json()
  if (!Array.isArray(data.links) || !Array.isArray(data.pages))
    throw new Error('Invalid plan set.')
  return data
}

export async function readDrawing(key: string, signal: AbortSignal) {
  const res = await planRequest('/bid-pdf', key, signal)
  if (
    !res.ok ||
    res.headers.get('content-type')?.split(';')[0] !== 'application/pdf'
  )
    throw new Error('Drawing unavailable')
  return res.arrayBuffer()
}

// Runs only in the signed-in reader. The board never gets a session or a bid ID.
// Like BidPlansPanel, plan-fetch records readability, check time and error note.
export async function fetchBidDrawing(
  client: {
    functions: {
      invoke: (
        name: string,
        options: { body: { bid: string } },
      ) => Promise<{ data: unknown; error: unknown }>
    }
  },
  bidId: string,
) {
  const { data, error } = await client.functions.invoke('plan-fetch', {
    body: { bid: bidId },
  })
  if (error || !(data instanceof Blob) || !data.size)
    throw new Error('Unable to load drawing')
  return data
}
