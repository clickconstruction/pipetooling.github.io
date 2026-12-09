/**
 * Punch list #501, step 5: the short host's Worker answers a job's photo link with the card shell (the repo's copy of
 * `portal-link-shell`, run here as Cloudflare runs it), and still answers what it answered before.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { photoShareTokenShape } from '../../../supabase/functions/_shared/photoShare'
import { linkHandUrl, linkToken, linkUrl } from './jobPhotoLink'
import { APP_ORIGIN } from '../appOrigin'

type Worker = { fetch: (req: Request) => Promise<Response> }
let worker: Worker

beforeAll(async () => {
  const mod = (await import(/* @vite-ignore */ new URL('../../../scripts/cloudflare/portal-link-shell.worker.js', import.meta.url).href)) as { default: Worker }
  worker = mod.default
})

const ask = (path: string) => worker.fetch(new Request(`https://my.clickplumbing.com${path}`))

describe('the short host’s Worker, a job’s photo link', () => {
  const link = linkToken(new Uint8Array(16).fill(203))

  it('answers the card shell and bounces to the app’s page, the link’s letters kept as they are', async () => {
    expect(photoShareTokenShape(link)).toBe(true)
    expect(link).not.toBe(link.toLowerCase())
    const res = await ask(`/ph/${link}`)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('<meta property="og:title" content="Job photos · Click Plumbing & Electrical">')
    expect(html).toContain('<meta property="og:description" content="Photos from the job, shared with you. No sign-in needed.">')
    expect(html).toContain(`<meta property="og:url" content="https://my.clickplumbing.com/ph/${link}">`)
    expect(html).toContain('<meta property="og:image" content="https://clicktooling.com/portal-og-card.png">')
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=https://clicktooling.com/ph/${link}">`)
    expect(html).toContain(`location.replace("https://clicktooling.com/ph/${link}")`)
    expect(html).toContain('Opening the photos')
  })

  it('is never cached or indexed, and hands no address on to the next site', async () => {
    const res = await ask(`/ph/${link}`)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('a path that is not a link’s shape goes to the company’s home page, with nothing of it in the answer', async () => {
    for (const path of ['/ph/', '/ph/short', '/ph/has space in it here', `/ph/${link}/more`, '/ph/"><script>alert(1)</script>']) {
      const res = await ask(path)
      expect(res.status).toBe(302)
      expect(res.headers.get('location')).toBe('https://clickplumbing.com/')
    }
  })
})

describe('the link the app hands out, and the Worker that answers it (step 5b)', () => {
  it('the production app’s link is one the Worker answers, and it bounces to the page that link names', async () => {
    for (const fill of [0, 7, 203, 255]) {
      const link = linkToken(new Uint8Array(16).fill(fill))
      const handed = linkHandUrl(APP_ORIGIN, link)
      expect(handed).toBe(`https://my.clickplumbing.com/ph/${link}`)
      const res = await worker.fetch(new Request(handed))
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(html).toContain(`<meta property="og:url" content="${handed}">`)
      expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${linkUrl(APP_ORIGIN, link)}">`)
    }
  })

  it('a link handed out from a dev server never names the short host', () => {
    const link = linkToken(new Uint8Array(16).fill(203))
    expect(linkHandUrl('http://localhost:5173', link)).toBe(`http://localhost:5173/ph/${link}`)
  })
})

describe('the short host’s Worker, what it answered before', () => {
  it('a portal address still gets its card, cached for five minutes', async () => {
    const res = await ask('/zz-test-customer')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('public, max-age=300')
    const html = await res.text()
    expect(html).toContain('<title>Zz Test Customer · Click Plumbing & Electrical</title>')
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=https://clicktooling.com/p/zz-test-customer">')
    expect(html).toContain('<body><p>Opening your statement… <a href="https://clicktooling.com/p/zz-test-customer">Continue</a></p></body>')
  })

  it('an estimate, a bill and a receipt still forward with no card', async () => {
    for (const [path, to] of [['/e/ABC123', 'https://clicktooling.com/e/abc123'], ['/pay/XY9', 'https://clicktooling.com/pay/xy9'], ['/r/Q7', 'https://clicktooling.com/r/q7']] as const) {
      const res = await ask(path)
      expect(res.status).toBe(301)
      expect(res.headers.get('location')).toBe(to)
    }
  })
})
