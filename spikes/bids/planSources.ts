export type PlanLink = { label: string; url: string; detail: string }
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
  const id =
    drive &&
    (url.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1] ??
      (url.pathname === '/open' ? url.searchParams.get('id') : null))
  const folder = drive && url.pathname.includes('/folders/')
  let preview: string | null = null
  if (id && /^[\w-]+$/.test(id)) {
    const viewer = new URL('/file/d/' + id + '/preview', url.origin)
    const key = url.searchParams.get('resourcekey')
    if (key) viewer.searchParams.set('resourcekey', key)
    preview = viewer.href
  }
  return { ...link, url: url.href, preview, folder, host: url.hostname }
}

export function findSheets(pages: SheetIndexRow[], q: string) {
  const terms = q.toLowerCase().trim().split(/\s+/)
  return pages.filter((row) => {
    const label = [row.sheet, row.title, row.page].join(' ').toLowerCase()
    return terms.every((term) => label.includes(term))
  })
}

export async function readPlans(
  key: string,
  signal: AbortSignal,
): Promise<PlanSet> {
  const res = await fetch('/bid-plans', {
    method: 'POST',
    headers: { 'X-Bids-Preview': '1', 'X-Plan-Key': key },
    credentials: 'omit',
    cache: 'no-store',
    signal,
  })
  if (!res.ok) throw new Error('Could not read the drawing links.')
  const data = await res.json()
  if (!Array.isArray(data.links) || !Array.isArray(data.pages))
    throw new Error('Invalid plan set.')
  return data
}
