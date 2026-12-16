/** US, single-unit public catalogs. The only search input sent to a store is the model. */
export const stores = [
  ['General Plumbing Supply', 'generalplumbingsupply.net'],
  ['Plumbing Planet', 'www.plumbingplanet.com'],
] as const
export const validModel = (m: string) => /^[A-Z0-9][A-Z0-9.#_/-]{2,47}$/i.test(m) && /\d/.test(m)
type Item = {
  title: string
  vendor: string
  variants: Array<{ sku: string; id: number; price: number; available: boolean; title: string }>
}
type Results = { resources: { results: { products: Array<{ handle: string }> } } }
const same = (a: string, b: string) => a?.toUpperCase().trim() === b.toUpperCase().trim()
export function match(item: Item, maker: string, model: string) {
  if (!validModel(model) || !item?.vendor || !item?.variants?.length) return []
  const brand = item.vendor.toUpperCase().trim()
  if (!same(brand, maker) && !(brand === 'SLOAN VALVE COMPANY' && same(maker, 'Sloan'))) return []
  return item.variants.flatMap((v) => {
    const inTitle = item.variants.length === 1 && item.title.split(/\s+/).some((word) => same(word, model))
    if (!same(v.sku, model) && !inTitle) return []
    if (!Number.isSafeInteger(v.price) || v.price <= 0 || !Number.isSafeInteger(v.id)) return []
    if (/\b(pack|case|carton|pair|dozen|bundle|set of)\b/i.test(item.title + ' ' + v.title)) return []
    return [
      {
        cents: v.price,
        available: v.available === true,
        variant: v.id,
        evidence: same(v.sku, model) ? 'Exact SKU' : 'Model in title',
      },
    ]
  })
}
export async function lookup(maker: string, model: string, fetcher = fetch) {
  if (!validModel(model) || !maker || maker.length > 55) throw Error('Check manufacturer and model')
  const signal = AbortSignal.timeout(12000)
  async function read<T>(url: string): Promise<T> {
    const response = await fetcher(url, { redirect: 'error', signal, headers: { accept: 'application/json' } })
    if (!response.ok) throw Error('Store unavailable')
    const raw = await response.text()
    if (raw.length > 2_000_000) throw Error('Too much data')
    return JSON.parse(raw)
  }
  const results = await Promise.allSettled(
    stores.map(async ([seller, host]) => {
      const base = 'https://' + host
      const data = await read<Results>(
        base + '/search/suggest.json?q=' + encodeURIComponent(model) + '&resources%5Btype%5D=product',
      )
      const hits = data.resources.results.products.filter((p) => /^[a-z0-9-]{1,180}$/.test(p.handle)).slice(0, 6)
      const offers = []
      for (const hit of hits) {
        const url = base + '/products/' + hit.handle
        const item = await read<Item>(url + '.js')
        for (const { variant, ...m } of match(item, maker, model))
          offers.push({ ...m, maker, model, seller, url: url + '?variant=' + variant })
      }
      return offers
    }),
  )
  return {
    offers: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
    failed: stores.filter((_, i) => results[i]?.status === 'rejected').map((s) => s[0]),
  }
}

// A person may add a public listing to compare. It is never fetched by the server.
export function manual(item: { url?: unknown; cents?: unknown }, maker: string, model: string) {
  if (
    !item ||
    typeof item.url !== 'string' ||
    item.url.length > 1200 ||
    typeof item.cents !== 'number' ||
    !Number.isSafeInteger(item.cents) ||
    item.cents < 1 ||
    item.cents > 99999999
  )
    return null
  try {
    const link = new URL(item.url)
    if (
      link.protocol !== 'https:' ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(link.hostname) ||
      link.username ||
      link.password ||
      link.port ||
      link.pathname === '/'
    )
      return null
    link.hash = ''
    return {
      maker,
      model,
      cents: item.cents,
      url: link.href,
      seller: link.hostname.replace(/^www\./, ''),
      available: true,
      evidence: 'Estimator entry',
    }
  } catch {
    return null
  }
}
