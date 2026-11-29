import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, expect, type Request } from '@playwright/test'
import { ANSWERS_ANNOTATION, answerKind, answersLine, emptyTally, failureCode, noteEnded, noteSent, type OwnCounts } from '../src/test/smokeAnswers'
import { isOwnWorkerBlockThrow } from '../src/test/smokeOwnThrows'
import { askAgainAfterMs, isHashedAppFile, isOwnAnswerHost, keptFileName, keptHeaders } from '../src/test/smokeAppFiles'
import { googleBoundLabel, heldSummary, isGoogleBound } from '../src/test/smokeNoGoogle'

/**
 * Every smoke spec, the sign-in included, takes `test` and `expect` from here (held by
 * `src/test/smokeNoGoogle.test.ts`).
 *
 * The suite signs in to the live site, so whatever it opens is real use to Google: a Google map
 * load, a geocode, a Street View picture (v2.8049, docs/E2E_SMOKE.md). This fixture runs for every
 * test on its own. It stops each request bound for Google or for an edge function that asks Google
 * (`src/test/smokeNoGoogle.ts`) before it leaves the browser, so the maps fall back to OpenStreetMap
 * the way they do for a person whose Google fails. It notes what it held on the test's report, by
 * host or function name and never by query.
 *
 * The test fails if such a request got any answer anyway, or is still on its way when the test ends.
 * Each one is noted as it starts and waited on at the end: the finished event of an answered request
 * lands a moment after the test's last line, too late to be read then.
 *
 * No test installs the app's service worker (`serviceWorkers: 'block'`, finding 483), so every request
 * passes the context's routes.
 *
 * A second fixture counts how each test's requests ended (`src/test/smokeAnswers.ts`): by where they went
 * and by status or error code, never by URL. A failed test notes the one line, and the quiet reporter
 * prints it, so a page that never came up says whether the site, Supabase or nothing answered.
 *
 * A third fixture asks the host for each of the app's own files once a run (`src/test/smokeAppFiles.ts`). That
 * line showed GitHub Pages answering the runner's address with 429: one page of the app is about 300 files, and
 * every test is a fresh browser. A file whose name holds its hash is kept on the runner's disk and handed back
 * to every later test, and a page, a script or a stylesheet the host held back is waited out and asked again.
 *
 * A spec that holds a page free of uncaught errors takes `pageErrors` and never listens for `pageerror` itself
 * (finding 569): the list leaves out the one error the suite's own `serviceWorkers: 'block'` throws.
 */

/** Where the app's hashed files are kept for the run: the runner's own temp folder, gone with the runner. */
const KEPT_DIR = join(tmpdir(), 'pipetooling-smoke-app-files')
const SETTLE_MS = 5_000

/** The request's answer, or null when it never got one (held, refused, cut); `pending` when it is still out. */
async function settled(request: Request): Promise<'answered' | 'pending' | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'pending'>((resolve) => {
    timer = setTimeout(() => resolve('pending'), SETTLE_MS)
  })
  try {
    const outcome = await Promise.race([request.response().then((r) => (r ? 'answered' : null), () => null), late])
    return outcome
  } finally {
    clearTimeout(timer)
  }
}

export const test = base.extend<{ noGoogle: void; howRequestsEnded: void; appFilesOnce: void; ownCounts: OwnCounts; pageErrors: string[] }>({
  // The page's uncaught errors, for a spec to hold empty. Without the one the suite makes itself: Playwright's
  // own worker line throws in a frame sandboxed without `allow-same-origin` (`src/test/smokeOwnThrows.ts`).
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => {
        if (!isOwnWorkerBlockThrow(error)) errors.push(String(error))
      })
      await use(errors)
    },
    { scope: 'test' },
  ],
  // What the suite did itself in this test, written by `appFilesOnce` and read by `howRequestsEnded`.
  ownCounts: [async ({}, use) => use({ kept: 0, askedAgain: 0 }), { scope: 'test' }],
  appFilesOnce: [
    async ({ context, ownCounts }, use) => {
      mkdirSync(KEPT_DIR, { recursive: true })
      await context.route(
        (url) => (url.protocol === 'http:' || url.protocol === 'https:') && !isOwnAnswerHost(url) && !isGoogleBound(url),
        async (route) => {
          const request = route.request()
          if (request.method() !== 'GET') return route.fallback()
          const url = new URL(request.url())
          const hashed = isHashedAppFile(url)
          const kind = request.resourceType()
          if (!hashed && kind !== 'document' && kind !== 'script' && kind !== 'stylesheet') return route.fallback()
          const kept = join(KEPT_DIR, keptFileName(url))
          try {
            if (hashed && existsSync(kept) && existsSync(`${kept}.type`)) {
              ownCounts.kept += 1
              return await route.fulfill({ status: 200, headers: keptHeaders({ 'content-type': readFileSync(`${kept}.type`, 'utf8') }), body: readFileSync(kept) })
            }
            for (let asked = 0; ; asked += 1) {
              // A redirect goes back to the browser as it is, so the page's own address follows it.
              const response = await route.fetch({ maxRedirects: 0 })
              const wait = askAgainAfterMs(response.status(), response.headers()['retry-after'], asked)
              if (wait !== null) {
                ownCounts.askedAgain += 1
                await new Promise((resolve) => setTimeout(resolve, wait))
                continue
              }
              if (hashed && response.status() === 200) {
                const body = await response.body()
                const part = `${kept}.${process.pid}.part`
                writeFileSync(part, body)
                renameSync(part, kept)
                writeFileSync(`${kept}.type`, response.headers()['content-type'] ?? '')
                return await route.fulfill({ response, body })
              }
              return await route.fulfill({ response })
            }
          } catch {
            // The test ended while this request was out: there is no page left to answer.
          }
        },
      )
      await use()
    },
    { auto: true },
  ],
  howRequestsEnded: [
    async ({ context, baseURL, ownCounts }, use, testInfo) => {
      const tally = emptyTally()
      const site = baseURL ? new URL(baseURL).origin : ''
      const kindOf = (request: Request) => {
        const url = new URL(request.url())
        return url.protocol === 'http:' || url.protocol === 'https:' ? answerKind(url, site) : null
      }
      const onSent = (request: Request) => {
        const kind = kindOf(request)
        if (kind) noteSent(tally, kind)
      }
      const onFinished = (request: Request) => {
        const kind = kindOf(request)
        if (!kind) return
        void request.response().then(
          (response) => noteEnded(tally, kind, response ? String(response.status()) : 'no answer'),
          () => noteEnded(tally, kind, 'no answer'),
        )
      }
      const onFailed = (request: Request) => {
        const kind = kindOf(request)
        if (kind) noteEnded(tally, kind, failureCode(request.failure()?.errorText))
      }
      context.on('request', onSent)
      context.on('requestfinished', onFinished)
      context.on('requestfailed', onFailed)
      await use()
      context.off('request', onSent)
      context.off('requestfinished', onFinished)
      context.off('requestfailed', onFailed)
      if (testInfo.status !== testInfo.expectedStatus) testInfo.annotations.push({ type: ANSWERS_ANNOTATION, description: answersLine(tally, ownCounts) })
    },
    { auto: true },
  ],
  noGoogle: [
    async ({ context }, use, testInfo) => {
      const held: string[] = []
      const bound: Request[] = []
      await context.route(
        (url) => isGoogleBound(url),
        async (route) => {
          held.push(googleBoundLabel(new URL(route.request().url())))
          await route.abort('blockedbyclient')
        },
      )
      const onRequest = (request: Request) => {
        if (isGoogleBound(new URL(request.url()))) bound.push(request)
      }
      context.on('request', onRequest)
      await use()
      context.off('request', onRequest)
      const outcomes = await Promise.all(bound.map(settled))
      const reached = bound
        .map((request, i) => ({ label: googleBoundLabel(new URL(request.url())), outcome: outcomes[i] }))
        .filter((r) => r.outcome != null)
        .map((r) => `${r.label} (${r.outcome})`)
      if (held.length > 0) testInfo.annotations.push({ type: 'Held back from Google', description: heldSummary(held) })
      expect(reached, 'requests that reached Google or an edge function that asks Google').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
