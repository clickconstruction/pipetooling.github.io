import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * A sign-in keeps what the device holds (v2.8990, punch list #455, step 1).
 *
 * The three ways in each cleared the app's files off the device. A sign-in by link unregistered the service
 * worker and deleted every cache, so the device fetched the whole app again: about 1,000 files. A sign-in by
 * password, or with Google, deleted the caches and left the worker registered. That worker stayed in charge of an
 * empty cache until the next deploy, so the phone held nothing for a day with no signal.
 *
 * The caches hold the app's built files alone, nothing of a person's. A newer build is found by `UpdatePrompt` on
 * any load. So no road clears anything now. Each keeps its reload, which starts the app over with the new session.
 * The ways to clear a device on purpose stay where they were: **Hard Reload** and the fix page.
 */
const read = (fromSrc: string) => readFileSync(fileURLToPath(new URL(`../${fromSrc}`, import.meta.url)), 'utf8')

/** The lines that run, with no comment among them: a comment may name the clear it replaced. */
const code = (source: string) =>
  source
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n')

/** One function's own lines in `App.tsx`, from its opening to the closing brace in the first column. */
function functionBody(source: string, name: string): string {
  const at = source.indexOf(`\nfunction ${name}(`)
  if (at < 0) return ''
  return source.slice(at, source.indexOf('\n}\n', at))
}

const CLEARS = [/\bcaches\b/, /\.unregister\(/, /wipeBeforeLeaving/, /wipeServiceWorkersAndCaches/, /hardReloadFromRoot/]

describe('a sign-in keeps what the device holds', () => {
  it('the sign-in page clears nothing: not by password, not on the way to Google', () => {
    const page = code(read('pages/SignIn.tsx'))
    for (const clear of CLEARS) expect(page).not.toMatch(clear)
    expect(page).toContain('location.reload()')
  })

  it('a sign-in by link sets the session and reloads, with no wipe before it', () => {
    const handler = code(functionBody(read('App.tsx'), 'AuthHandler'))
    expect(handler).toContain('supabase.auth.setSession(')
    expect(handler).toContain('window.location.reload()')
    for (const clear of CLEARS) expect(handler).not.toMatch(clear)
  })

  it('the wipe itself still unregisters before it deletes, for Hard Reload and the fix page', () => {
    const wipe = read('lib/hardReload.ts')
    expect(wipe.indexOf('r.unregister()')).toBeGreaterThan(0)
    expect(wipe.indexOf('r.unregister()')).toBeLessThan(wipe.indexOf('caches.delete(k)'))
  })
})
