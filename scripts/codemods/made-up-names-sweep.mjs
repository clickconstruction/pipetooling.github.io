#!/usr/bin/env node
/**
 * Replace a real name with a made-up one, the same everywhere (AGENTS.md, rule 12: the repo is public).
 *
 * This script holds no name. The words to take out and the made-up words that take their place come from a map file
 * kept OUTSIDE the repo, so the script can live here without writing down what it removes. A rebase that conflicts
 * with the sweep re-runs it on the new main with the same map, and nobody resolves the markers by hand
 * (CLAUDE.md, *Mechanical sweeps merge alone*).
 *
 *   node scripts/codemods/made-up-names-sweep.mjs --map /path/outside/the/repo/map.json           # rewrite
 *   node scripts/codemods/made-up-names-sweep.mjs --map /path/outside/the/repo/map.json --check   # count only, exit 1 if any is left
 *
 * The map file:
 *   {
 *     "pairs": [["RealWord", "MadeUp"], ["realword", "madeup"]],   // exact text, case kept: list each case that stands
 *     "keep":  ["RealWord Typeface"],                              // phrases that hold a real word and are something else
 *     "skip":  ["supabase/migrations/", "supabase/functions/"],    // path prefixes left as they are
 *     "only":  ["\\.test\\.tsx?$", "^e2e/"]                          // when given, only paths one of these patterns matches
 *   }
 *
 * A pair is matched as written, anywhere in a line, so a slug or an id that carries the word changes with it. Pairs
 * run longest first, so a longer phrase is not cut by a shorter one inside it. Binary files are left alone. An
 * applied migration is never rewritten (its version is immutable), and neither is this script.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const args = process.argv.slice(2)
const mapAt = args.indexOf('--map')
const check = args.includes('--check')
if (mapAt < 0 || !args[mapAt + 1]) {
  console.error('usage: made-up-names-sweep.mjs --map <map.json outside the repo> [--check]')
  process.exit(2)
}
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
const mapPath = resolve(args[mapAt + 1])
if (mapPath.startsWith(root + '/') && !args.includes('--map-inside-is-a-test')) {
  console.error('The map holds the real words: keep it outside the repo.')
  process.exit(2)
}
const map = JSON.parse(readFileSync(mapPath, 'utf8'))
const pairs = [...(map.pairs ?? [])].sort((a, b) => b[0].length - a[0].length)
const keep = map.keep ?? []
const skip = ['supabase/migrations/', 'scripts/codemods/made-up-names-sweep.mjs', ...(map.skip ?? [])]
/** A sweep of one kind of file (the tests, say) names it here: a path no pattern matches is not read at all. */
const only = (map.only ?? []).map((pattern) => new RegExp(pattern))
if (pairs.length === 0 || pairs.some((p) => !Array.isArray(p) || p.length !== 2 || !p[0] || p[0] === p[1])) {
  console.error('The map needs "pairs": [[real, made-up], …], each real word non-empty and unlike its made-up one.')
  process.exit(2)
}

/** A phrase to keep is hidden behind a mark no file holds while the pairs run, then put back. */
const mark = (i) => `\u0000keep${i}\u0000`

/** One file's text with every pair replaced; `hits` counts each real word found. */
export function sweepText(text, hits = new Map()) {
  let out = text
  keep.forEach((phrase, i) => {
    out = out.split(phrase).join(mark(i))
  })
  for (const [real, madeUp] of pairs) {
    const parts = out.split(real)
    if (parts.length > 1) {
      hits.set(real, (hits.get(real) ?? 0) + parts.length - 1)
      out = parts.join(madeUp)
    }
  }
  keep.forEach((phrase, i) => {
    out = out.split(mark(i)).join(phrase)
  })
  return out
}

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', cwd: root, maxBuffer: 1 << 28 }).split('\0').filter(Boolean)
const hits = new Map()
let changed = 0
let skipped = 0
for (const file of files) {
  if (only.length > 0 && !only.some((pattern) => pattern.test(file))) continue
  const path = resolve(root, file)
  if (!existsSync(path)) continue
  const buf = readFileSync(path)
  if (buf.includes(0)) continue
  const text = buf.toString('utf8')
  if (!pairs.some(([real]) => text.includes(real))) continue
  const fileHits = new Map()
  const out = sweepText(text, fileHits)
  if (out === text) continue
  if (skip.some((prefix) => file.startsWith(prefix))) {
    skipped++
    console.log(`left as it is (skipped): ${file}`)
    continue
  }
  for (const [k, n] of fileHits) hits.set(k, (hits.get(k) ?? 0) + n)
  changed++
  if (!check) writeFileSync(path, out)
}
// The counts name the pair by its place in the map, never by the real word.
const counts = pairs.map(([real], i) => `pair ${i + 1}: ${hits.get(real) ?? 0}`).join(', ')
console.log(`${check ? 'would rewrite' : 'rewrote'} ${changed} file(s); ${counts}; ${skipped} file(s) skipped by path.`)
if (check && changed > 0) process.exit(1)
