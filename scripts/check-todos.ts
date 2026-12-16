#!/usr/bin/env vite-node
/**
 * `npm run check:todos` — every to-do parses, writes each front-matter key once, cites shipped
 * versions only, and the board renders from them. Exit 1 on an error (CI). Nothing is written: since v2.3623 the punch
 * list is rendered at build time from `to-dos/` (`todoBoardPlugin` in vite.config.ts), so
 * there is no generated file to keep in step and no `--fix`. The next free number it prints
 * is past every claim another branch holds (`scripts/todos/todoClaims.ts`, v2.5998);
 * `npm run claim -- --todo` is what reserves one.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GROUP_LABELS,
  GROUP_ORDER,
  findRepeatedKeyProblems,
  nextTodoNumber,
  openItemCount,
  type Finding,
  type TodoDoc,
} from '../src/lib/todos/todoBoard'
import { readAssignedNumbers, readTodoSources, renderTodoBoardModule } from './todos/readTodos'
import { readClaimedTodoNumbers } from './todos/todoClaims'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function report(findings: readonly Finding[]): void {
  for (const f of findings.filter((x) => x.severity === 'error')) console.error(`  ERROR  ${f.message}`)
  for (const f of findings.filter((x) => x.severity === 'warn')) console.warn(`  warn   ${f.message}`)
}

function summarise(docs: readonly TodoDoc[]): string {
  const counts = GROUP_ORDER.filter((g) => docs.some((d) => d.meta.group === g)).map(
    (g) => `${docs.filter((d) => d.meta.group === g).length} ${GROUP_LABELS[g].toLowerCase()}`,
  )
  return `${openItemCount(docs)} open item(s): ${counts.join(', ')}`
}

function main(): void {
  let rendered: ReturnType<typeof renderTodoBoardModule>
  // The folder alone would refill a retired top number the moment its to-do is deleted, and a
  // number another branch holds (`npm run claim -- --todo`) is given out already: the next free
  // one is past both.
  const claimed = readClaimedTodoNumbers(ROOT)
  const assigned = [...readAssignedNumbers(ROOT), ...claimed.numbers]
  try {
    rendered = renderTodoBoardModule(ROOT, new Date(), assigned)
  } catch (e) {
    console.error(`the punch list could not be rendered: ${(e as Error).message}`)
    process.exit(1)
  }
  const { docs } = rendered
  // A missing ask hides an owner decision from Waiting on me. Keep this advisory for old cards.
  const missing = docs.filter(({ meta }) => meta.group === 'gated' && !meta.pointer && !meta.ask)
  if (missing.length) {
    const numbers = missing.map(({ meta }) => '#' + meta.number).join(', ')
    console.warn(`  warn   Owner decision cards without a question in Waiting on me: ${numbers}`)
  }
  // The reader keeps the last value of a key written twice, so the board would render from such a
  // card without a word: the check reads the lines themselves and refuses it (v2.8171).
  const problems = [...rendered.problems, ...findRepeatedKeyProblems(readTodoSources(ROOT))]
  if (problems.length === 0) {
    const past = claimed.numbers.length > 0 ? `, past the claimed ${claimed.numbers.map((n) => `#${n}`).join(', ')}` : ''
    const asFetched = claimed.fetched ? '' : ' (claims as last fetched)'
    console.log(
      `to-dos OK: ${docs.length} to-do(s) render the punch list. ${summarise(docs)}. Next free number: #${nextTodoNumber(docs, assigned)}${past}${asFetched} — reserve it with \`npm run claim -- --todo\`.`,
    )
    return
  }
  console.error('to-do check found:')
  report(problems)
  const blocking = problems.filter((f) => f.severity === 'error')
  if (blocking.length > 0) {
    console.error(`\n${blocking.length} error(s). Each to-do owns its front matter; the punch list is rendered from it at build time.`)
    process.exit(1)
  }
  console.log(`\nNo errors, ${problems.length} warning(s) — not blocking.`)
}

main()
