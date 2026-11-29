import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isOwnWorkerBlockThrow } from './smokeOwnThrows'

const repoRoot = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..')
const read = (...parts: string[]) => readFileSync(join(repoRoot, ...parts), 'utf8')

const WORDS =
  "Failed to read the 'serviceWorker' property from 'Navigator': Service worker is disabled because the context is sandboxed and lacks the 'allow-same-origin' flag."

describe('the page error the smoke suite makes itself (finding 569)', () => {
  it('is Playwright’s own worker line throwing in a sandboxed frame: the words, and a stack that names no file', () => {
    // As Chromium reported it on 2026-11-29, Playwright 1.61.1.
    expect(isOwnWorkerBlockThrow({ message: WORDS, stack: `SecurityError: ${WORDS}\n    at <anonymous>:3:15\n    at <anonymous>:5:7` })).toBe(true)
    expect(isOwnWorkerBlockThrow({ message: WORDS, stack: '' })).toBe(true)
    expect(isOwnWorkerBlockThrow({ message: WORDS })).toBe(true)
  })

  it('the same words thrown by a file of the app are the app’s', () => {
    expect(isOwnWorkerBlockThrow({ message: WORDS, stack: `SecurityError: ${WORDS}\n    at register (https://app.example/assets/index-D07KHiyr.js:1:2)` })).toBe(false)
    expect(isOwnWorkerBlockThrow({ message: WORDS, stack: `SecurityError: ${WORDS}\n    at http://localhost:5173/src/main.tsx:9:1` })).toBe(false)
  })

  it('every other error is the page’s, whatever its stack', () => {
    expect(isOwnWorkerBlockThrow({ message: 'x is not a function', stack: 'TypeError: x is not a function\n    at <anonymous>:3:15' })).toBe(false)
    expect(isOwnWorkerBlockThrow({ message: "Failed to read the 'localStorage' property from 'Window'", stack: '    at <anonymous>:1:1' })).toBe(false)
    expect(isOwnWorkerBlockThrow({})).toBe(false)
  })
})

describe('the smoke suite’s wiring for finding 569', () => {
  it('the fixture lists page errors without the suite’s own', () => {
    const fixtures = read('e2e', 'fixtures.ts')
    expect(fixtures).toContain("page.on('pageerror', (error) => {")
    expect(fixtures).toContain('if (!isOwnWorkerBlockThrow(error)) errors.push(String(error))')
  })

  it('no spec listens for page errors by itself: each reads the fixture’s list', () => {
    const specs = readdirSync(join(repoRoot, 'e2e')).filter((name) => name.endsWith('.spec.ts') || name.endsWith('.setup.ts'))
    expect(specs.length).toBeGreaterThan(5)
    for (const name of specs) expect(read('e2e', name), name).not.toContain("'pageerror'")
  })
})
