import { expect, it } from 'vitest'
import { lookup, manual, match } from '../../../supabase/functions/fixture-price-search/supplier'

const faucet = { sku: '501LF-HDF', price: 9699, id: 1, title: 'Chrome', available: true }
const product = { vendor: 'Delta', title: 'Faucet', variants: [faucet] }

it('keeps the exact finish, manufacturer and single unit', () => {
  expect(match(product, 'Delta', faucet.sku)).toEqual([
    { cents: 9699, available: true, variant: 1, evidence: 'Exact SKU' },
  ])
  expect(match(product, 'Delta', faucet.sku + '-BL')).toEqual([])
  expect(match(product, 'Kohler', faucet.sku)).toEqual([])
  expect(match({ ...product, title: '6 pack' }, 'Delta', faucet.sku)).toEqual([])
  expect(match({ ...product, variants: [{ ...faucet, price: 0 }] }, 'Delta', faucet.sku)).toEqual([])
})

it('labels a title match and never guesses a variant from a shared title', () => {
  const x = { ...product, title: 'Faucet 501LF-HDF', variants: [{ ...faucet, sku: 'store-1', available: false }] }
  expect(match(x, 'Delta', faucet.sku)).toMatchObject([{ available: false, evidence: 'Model in title' }])
  expect(match({ ...x, variants: [...x.variants, { ...faucet, sku: 'store-2' }] }, 'Delta', faucet.sku)).toEqual([])
})

it('keeps a good store result when the other store is down', async () => {
  const result = await lookup('Delta', faucet.sku, async (request) => {
    const url = new URL(String(request))
    if (url.host === 'www.plumbingplanet.com') throw Error('offline')
    if (url.pathname === '/search/suggest.json') {
      expect(url.searchParams.get('q')).toBe(faucet.sku)
      return Response.json({ resources: { results: { products: [{ handle: 'faucet' }] } } })
    }
    return Response.json(product)
  })
  expect(result.failed).toEqual(['Plumbing Planet'])
  expect(result.offers).toMatchObject([
    { cents: 9699, url: 'https://generalplumbingsupply.net/products/faucet?variant=1' },
  ])
})

it('keeps manual evidence distinct and requires a public product link and positive price', () => {
  const offer = { url: 'https://example.com/faucet', cents: 100 }
  expect(manual(offer, 'Delta', faucet.sku)).toMatchObject({ evidence: 'Estimator entry', seller: 'example.com' })
  expect(manual({ ...offer, cents: -1 }, 'Delta', faucet.sku)).toBeNull()
  expect(manual({ ...offer, url: 'http://example.com/faucet' }, 'Delta', faucet.sku)).toBeNull()
})
