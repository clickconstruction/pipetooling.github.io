#!/usr/bin/env node
/**
 * The dev seat's command line (punch list #478, steps 3 to 5): reads, help, plans and writes. One plain Node file with no import
 * outside Node, so a fresh worktree runs it before `npm ci`. `src/lib/seatClient.test.ts` pins it.
 *
 *   node scripts/seat.mjs verbs [word]            every verb with its kind and one line
 *   node scripts/seat.mjs help <verb>             one verb's description and arguments
 *   node scripts/seat.mjs read <verb> [name=value …] [--json <file>] [--out <file>] [--count [--by <column>]]
 *   node scripts/seat.mjs plan <verb> [name=value …] [--json <file>] [--out <file>]
 *   node scripts/seat.mjs write <plan file>
 *
 * It is one road, not two: every line is a POST of the seat's own JSON-RPC, with the seat's own key, so the
 * row rules, the redactions and the call log are the server's and none of them is repeated here.
 *
 * - **The first word is the kind.** `read` runs a verb only when the seat itself says the verb reads
 *   (`tools/list`, `_meta.kind`, server 0.140.0), and `plan` only one the seat says plans. A verb filed under
 *   the wrong word is refused before it is called, and so is every verb of a seat too old to say.
 * - **A plan is a dry run and a file.** `plan` runs the seat's own dry run, prints the plan in outline with
 *   its hash, and writes the verb, its arguments, the hash and the whole plan to a file a person can open.
 * - **A write takes a plan file and nothing else.** `write` reads the file `plan` wrote and sends the plan's
 *   own arguments with its hash to the verb's apply. It takes no argument of its own, so an agent cannot write
 *   what it did not plan, and the server still refuses a hash that is not the plan it runs again.
 * - **A write is a person's.** `write` runs only at a terminal. It prints the plan in outline and waits for
 *   the person to type the first four of the hash. A line with no terminal, as an agent's is, is refused
 *   before anything is sent, and a permission rule of the account's own denies an agent the line outright.
 * - **The key comes from the environment** (`PT_DEV_MCP_TOKEN`, the name `.mcp.json` already uses). A key on
 *   the command line is refused: a flag is kept in the transcript and in the shell's history. The key is
 *   never printed, and it is sent to an https address or to this machine only.
 */

import { pathToFileURL } from 'node:url'

export const KEY_ENV = 'PT_DEV_MCP_TOKEN'
export const URL_ENV = 'PT_DEV_MCP_URL'
export const SEAT_URL_DEFAULT = 'https://mcp.clicktooling.com/dev'
export const KEY_HEADER = 'X-Dev-Token'
/** The seat hands a table read 200 rows at most, so a count pages by this many. */
export const COUNT_PAGE = 200
/** A count stops here and says so, instead of running all day: 1,000 pages is 200,000 rows. */
export const COUNT_MAX_PAGES = 1000
export const TIMEOUT_DEFAULT_SEC = 60
export const KINDS = ['read', 'plan', 'write']
/** Where a plan file goes when no --out names one. `.cache` is ignored by git, and a plan can hold a person's facts. */
export const PLAN_DIR = '.cache/seat-plans'

export const USAGE = [
  'The dev seat from a shell. It reads, it helps, it plans, and it writes what was planned.',
  '',
  '  seat verbs [word]         every verb with its kind and one line, or the ones a word matches',
  '  seat help <verb>          one verb, its kind and its arguments',
  '  seat read <verb> [name=value …]',
  '      --json <file>         the arguments as a JSON file. A name=value beside it wins',
  '      --out <file>          write the reply to a file and print one line',
  '      --count               print the count alone. A read_rows is paged to its end',
  '      --by <column>         the column a count pages by. It must not repeat. Default id',
  '      --timeout <seconds>   how long to wait for the seat. Default 60',
  '  seat plan <verb> [name=value …]',
  '      --json <file>         the arguments as a JSON file. A name=value beside it wins',
  `      --out <file>          where the plan file goes. Default ${PLAN_DIR}/<verb>-<hash>.json`,
  '  seat write <plan file>    apply a plan from the file `seat plan` wrote. It takes nothing else.',
  '                            A person runs it at a terminal and types the first four of the hash',
  '',
  `The key is read from ${KEY_ENV}. A key on the command line is refused.`,
].join('\n')

const KEY_FLAGS = new Set(['--key', '--token', '--dev-token', '--x-dev-token', '--bearer', '--authorization'])
const KEY_NAMES = new Set(['key', 'token', 'dev_token', 'x-dev-token', 'authorization', 'bearer', KEY_ENV.toLowerCase()])
const VALUE_FLAGS = new Set(['--json', '--out', '--by', '--timeout'])
const BARE_FLAGS = new Set(['--count'])

export const KEY_ON_LINE_WORDS = `A key on the command line is refused: it would stay in the transcript and the shell's history. Set ${KEY_ENV} in the environment. Nothing was sent.`
export const WRITE_VERB_WORDS = 'A write is run by `seat write <plan file>`, from the file `seat plan` wrote, and by no verb\'s name.'
export const WRITE_TAKES_A_FILE_WORDS = 'write takes one plan file, the one `seat plan` wrote, and nothing else: no argument and no flag but --timeout. Nothing was sent.'
export const KEPT_PLAN_WORDS = 'A plan kept for a yes is a row on the server, and it shows on People → HR. Keep it through the connector.'
export const WRITE_NEEDS_A_PERSON_WORDS = 'write is run by a person at a terminal, who reads the plan and types the first four of its hash. This line has no terminal. Hand the line to the person. Nothing was sent.'
export const WRITE_QUESTION = 'Type the first four of the hash to write it, or anything else to stop: '
const NOT_CALLED = 'The verb was not called.'

/**
 * The command line as a command, or the words that refuse it. Pure.
 * @param {string[]} argv the words after `seat`
 */
export function parseCommand(argv) {
  const refuse = (error) => ({ ok: false, error })
  const [command, ...rest] = argv
  if (!command || command === '--help' || command === '-h') return { ok: true, command: 'usage' }
  for (const word of rest) {
    const flag = word.split('=')[0].toLowerCase()
    if (KEY_FLAGS.has(flag)) return refuse(KEY_ON_LINE_WORDS)
    if (!word.startsWith('--') && word.includes('=') && KEY_NAMES.has(flag)) return refuse(KEY_ON_LINE_WORDS)
  }
  if (command !== 'verbs' && command !== 'help' && command !== 'read' && command !== 'plan' && command !== 'write') {
    return refuse(`"${command}" is not a command. The commands are verbs, help, read, plan and write.`)
  }

  const flags = { json: null, out: null, by: null, timeoutSec: TIMEOUT_DEFAULT_SEC, count: false }
  const words = []
  const pairs = []
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i]
    if (BARE_FLAGS.has(word)) {
      flags.count = true
    } else if (VALUE_FLAGS.has(word)) {
      const value = rest[++i]
      if (value == null || value.startsWith('--')) return refuse(`${word} needs a value.`)
      if (word === '--timeout') {
        const seconds = Number(value)
        if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 600) return refuse('--timeout is a number of seconds, from 1 to 600.')
        flags.timeoutSec = seconds
      } else {
        flags[word.slice(2)] = value
      }
    } else if (word.startsWith('--')) {
      return refuse(`${word} is not a flag this command knows.`)
    } else if (word.includes('=') && words.length > 0) {
      const at = word.indexOf('=')
      pairs.push([word.slice(0, at), word.slice(at + 1)])
    } else {
      words.push(word)
    }
  }

  if (command === 'verbs') {
    if (words.length > 1 || pairs.length > 0) return refuse('verbs takes one word at most.')
    return { ok: true, command, word: words[0] ?? null, flags }
  }
  if (command === 'write') {
    const extra = pairs.length > 0 || flags.json != null || flags.out != null || flags.count || flags.by != null
    if (extra || words.length !== 1) return refuse(WRITE_TAKES_A_FILE_WORDS)
    return { ok: true, command, file: words[0], flags }
  }
  if (words.length !== 1) return refuse(`${command} takes one verb. \`seat verbs\` lists them.`)
  if (command === 'help') {
    if (pairs.length > 0) return refuse('help takes a verb and nothing else.')
    return { ok: true, command, verb: words[0], flags }
  }
  if (command === 'plan' && (flags.count || flags.by != null)) return refuse('A plan has no count. --count and --by go with read.')
  if (flags.by != null && !flags.count) return refuse('--by goes with --count.')
  if (flags.count && flags.out != null) return refuse('--count prints a count alone, so it takes no --out.')
  return { ok: true, command, verb: words[0], pairs, flags }
}

/** Where the key may be sent: an https address, or this machine. Null when the address is fine. Pure. */
export function seatUrlRefusal(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return `${URL_ENV} is not an address.`
  }
  if (parsed.protocol === 'https:') return null
  const local = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '[::1]'
  if (parsed.protocol === 'http:' && local) return null
  return `${URL_ENV} must be an https address. The key is not sent over plain http.`
}

/** The kind the seat itself gives a verb, or null when it says none. Pure. */
export function verbKindOf(tool) {
  const kind = tool?._meta?.kind
  return KINDS.includes(kind) ? kind : null
}

/** Why `seat read` will not run this verb, or null when it may. Pure. */
export function readRefusal(tool, verb) {
  if (!tool) return `The seat has no verb named "${verb}". \`seat verbs\` lists them.`
  const kind = verbKindOf(tool)
  if (kind === 'read') return null
  if (kind == null) return `The seat does not say what kind of verb "${verb}" is, so it is not run as a read. It needs server 0.140.0 or later. ${NOT_CALLED}`
  if (kind === 'plan') return `"${verb}" is a plan verb, not a read. \`seat plan ${verb}\` runs it. ${NOT_CALLED}`
  return `"${verb}" is a write verb, not a read. ${WRITE_VERB_WORDS} ${NOT_CALLED}`
}

/** Why `seat plan` will not run this verb, or null when it may. Pure. */
export function planRefusal(tool, verb) {
  if (!tool) return `The seat has no verb named "${verb}". \`seat verbs\` lists them.`
  const kind = verbKindOf(tool)
  if (kind === 'plan') return null
  if (kind == null) return `The seat does not say what kind of verb "${verb}" is, so it is not run as a plan. It needs server 0.140.0 or later. ${NOT_CALLED}`
  if (kind === 'read') return `"${verb}" is a read verb, not a plan. \`seat read ${verb}\` runs it. ${NOT_CALLED}`
  return `"${verb}" is a write verb, not a plan. ${WRITE_VERB_WORDS} ${NOT_CALLED}`
}

/** A description's first sentence on one line, cut to fit. Pure. */
export function firstSentence(description, max = 96) {
  const flat = String(description ?? '').replace(/\s+/g, ' ').trim()
  const end = flat.search(/[.!?](\s|$)/)
  const sentence = end > 0 ? flat.slice(0, end) : flat
  return sentence.length <= max ? sentence : `${sentence.slice(0, max - 1).trimEnd()}…`
}

/** `seat verbs [word]`: the lines and the tail. Pure. */
export function verbsListing(tools, word) {
  const needle = word ? word.toLowerCase() : null
  const shown = needle
    ? tools.filter((t) => t.name.toLowerCase().includes(needle) || String(t.description ?? '').toLowerCase().includes(needle))
    : tools
  const nameWidth = Math.max(0, ...shown.map((t) => t.name.length))
  const lines = shown.map((t) => `${t.name.padEnd(nameWidth)}  ${(verbKindOf(t) ?? '?').padEnd(5)}  ${firstSentence(t.description)}`)
  const count = needle ? `${shown.length} of ${tools.length} verbs` : `${tools.length} verbs`
  const unsaid = shown.some((t) => verbKindOf(t) == null) ? ' A ? is a verb whose kind the seat does not say.' : ''
  lines.push(`${count}. \`seat help <verb>\` prints one verb's arguments.${unsaid}`)
  return lines
}

/** `seat help <verb>`: the verb, its kind, its words and its arguments. Pure. */
export function helpText(tool) {
  const schema = tool.inputSchema ?? {}
  const properties = schema.properties ?? {}
  const required = new Set(Array.isArray(schema.required) ? schema.required : [])
  const names = Object.keys(properties)
  const lines = [`${tool.name} · ${verbKindOf(tool) ?? 'kind not said'}`, '', String(tool.description ?? '').trim(), '']
  if (names.length === 0) {
    lines.push('It takes no arguments.')
    return lines
  }
  lines.push('Arguments:')
  const width = Math.max(...names.map((n) => n.length))
  for (const name of names) {
    const property = properties[name] ?? {}
    const type = Array.isArray(property.enum) ? property.enum.join(' | ') : (property.type ?? 'any')
    const must = required.has(name) ? ', required' : ''
    const words = property.description ? `  ${String(property.description).replace(/\s+/g, ' ').trim()}` : ''
    lines.push(`  ${name.padEnd(width)}  ${type}${must}${words}`)
  }
  return lines
}

/**
 * The verb's arguments, from the JSON file's object and the name=value words, each made the type the seat's
 * own schema names. A name the verb does not take is refused, so a slip is caught before the call. Pure.
 */
export function buildArgs(pairs, fromJson, inputSchema) {
  const refuse = (error) => ({ ok: false, error })
  const properties = inputSchema?.properties ?? {}
  const known = Object.keys(properties)
  const args = {}
  if (fromJson != null) {
    if (typeof fromJson !== 'object' || Array.isArray(fromJson)) return refuse('The --json file must hold one JSON object, the verb\'s arguments.')
    Object.assign(args, fromJson)
  }
  for (const [name, raw] of pairs) {
    if (!name) return refuse(`"=${raw}" names no argument.`)
    const type = properties[name]?.type
    if (type === 'number' || type === 'integer') {
      const n = Number(raw)
      if (raw.trim() === '' || !Number.isFinite(n)) return refuse(`${name} takes a number, and "${raw}" is not one.`)
      args[name] = n
    } else if (type === 'boolean') {
      if (raw !== 'true' && raw !== 'false') return refuse(`${name} takes true or false.`)
      args[name] = raw === 'true'
    } else if (type === 'array' || type === 'object') {
      try {
        args[name] = JSON.parse(raw)
      } catch {
        return refuse(`${name} takes JSON, and "${raw}" does not read as JSON.`)
      }
      if ((type === 'array') !== Array.isArray(args[name]) || args[name] == null || typeof args[name] !== 'object') {
        return refuse(`${name} takes ${type === 'array' ? 'a JSON list' : 'a JSON object'}.`)
      }
    } else {
      args[name] = raw
    }
  }
  if (known.length > 0) {
    const stray = Object.keys(args).filter((name) => !known.includes(name))
    if (stray.length > 0) return refuse(`This verb takes no argument named ${stray.map((s) => `"${s}"`).join(', ')}. It takes ${known.join(', ')}.`)
  }
  const missing = (Array.isArray(inputSchema?.required) ? inputSchema.required : []).filter((name) => args[name] == null)
  if (missing.length > 0) return refuse(`This verb needs ${missing.join(', ')}.`)
  return { ok: true, args }
}

const CUT_TAIL = /\n… cut at (\d+) of (\d+) characters/

/** How many rows a reply plainly holds, or null when it is not a list. Pure. */
export function countOf(text) {
  let value
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (Array.isArray(value)) return value.length
  if (value == null || typeof value !== 'object') return null
  if (typeof value.rows === 'number') return value.rows
  const lists = Object.values(value).filter(Array.isArray)
  return lists.length === 1 ? lists[0].length : null
}

const number = (n) => n.toLocaleString('en-US')

/** The one line `--out` prints: the rows, the bytes and the path. Pure. */
export function replySummary(text, path) {
  const rows = countOf(text)
  const cut = CUT_TAIL.exec(text)
  const what = rows == null ? '1 reply' : `${number(rows)} ${rows === 1 ? 'row' : 'rows'}`
  const parts = [what, `${number(new TextEncoder().encode(text).length)} bytes`, path]
  if (cut) parts.push(`cut by the seat at ${number(Number(cut[1]))} of ${number(Number(cut[2]))} characters`)
  return parts.join(' · ')
}

/** The hash a plan's reply carries, or null. The seat puts it at the top of every plan. Pure. */
export function planHashOf(reply) {
  const hash = reply != null && typeof reply === 'object' && !Array.isArray(reply) ? reply.plan_hash : null
  return typeof hash === 'string' && /^[0-9a-f]{16,}$/i.test(hash) ? hash : null
}

/** A hash short enough to read: its first and last four. Pure. */
export function shortHash(hash) {
  return hash.length <= 12 ? hash : `${hash.slice(0, 4)}…${hash.slice(-4)}`
}

/** The plan file's default path: the verb and the first letters of the hash, so the name says what it is. Pure. */
export function planFilePath(verb, hash) {
  return `${PLAN_DIR}/${verb.replace(/[^a-z0-9_]/gi, '_')}-${hash.slice(0, 8).toLowerCase()}.json`
}

/** The plan file: what was asked, when, the hash, and the whole plan as the seat answered it. Pure. */
export function planFileText(verb, args, hash, reply, plannedAt) {
  return `${JSON.stringify({ verb, arguments: args, plan_hash: hash, planned_at: plannedAt, plan: reply }, null, 1)}\n`
}

/**
 * A plan in outline: one line a part of the reply, long words cut and a list or a group as its size. The whole
 * plan is in the file, so the screen gets enough to see what was planned and no more. Pure.
 */
export function planOutline(reply, max = 100) {
  const lines = []
  for (const [name, value] of Object.entries(reply)) {
    if (name === 'plan_hash') continue
    let words
    if (typeof value === 'string') {
      const flat = value.replace(/\s+/g, ' ').trim()
      words = flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`
    } else if (Array.isArray(value)) words = `${number(value.length)} ${value.length === 1 ? 'item' : 'items'}`
    else if (value != null && typeof value === 'object') words = `${number(Object.keys(value).length)} ${Object.keys(value).length === 1 ? 'part' : 'parts'}`
    else words = String(value)
    lines.push(`  ${name}: ${words}`)
  }
  return lines
}

/**
 * What `seat write` sends, read from a plan file and held against the seat's own list: the plan's apply verb and
 * the plan's own arguments with its hash. Nothing comes from the command line. The file must be one `seat plan`
 * wrote, its verb one the seat says plans, and its apply one the seat says writes and that takes these
 * arguments. A file changed after the plan still fails on the server, which runs the plan again. Pure.
 */
export function writeFromPlanFile(file, tools) {
  const refuse = (error) => ({ ok: false, error })
  const notOurs = 'This is not a plan file `seat plan` wrote.'
  if (file == null || typeof file !== 'object' || Array.isArray(file)) return refuse(notOurs)
  const { verb, arguments: planned, plan_hash: hash } = file
  if (typeof verb !== 'string' || planned == null || typeof planned !== 'object' || Array.isArray(planned)) return refuse(notOurs)
  if (planHashOf({ plan_hash: hash }) == null) return refuse(`${notOurs} It holds no plan hash.`)
  if (planHashOf(file.plan) !== hash) return refuse('The file\'s hash is not the hash of the plan it holds.')
  if (file.written_at != null) return refuse(`This plan was written at ${String(file.written_at)}. Plan again to write again.`)
  if ('plan_hash' in planned) return refuse(`${notOurs} Its arguments already hold a hash.`)
  const planTool = tools.find((t) => t.name === verb)
  if (!planTool || verbKindOf(planTool) !== 'plan' || !verb.startsWith('plan_')) return refuse(`"${verb}" is not a plan verb the seat lists, so there is nothing to apply.`)
  const applyVerb = `apply_${verb.slice('plan_'.length)}`
  const applyTool = tools.find((t) => t.name === applyVerb)
  if (!applyTool || verbKindOf(applyTool) !== 'write') return refuse(`The seat lists no write verb "${applyVerb}" for this plan.`)
  const takes = Object.keys(applyTool.inputSchema?.properties ?? {})
  if (takes.length > 0) {
    const stray = [...Object.keys(planned), 'plan_hash'].filter((name) => !takes.includes(name))
    if (stray.length > 0) return refuse(`"${applyVerb}" takes no argument named ${stray.map((n) => `"${n}"`).join(', ')}, so this plan is applied through the connector.`)
  }
  return { ok: true, verb: applyVerb, args: { ...planned, plan_hash: hash }, hash }
}

/** Whether what the person typed is the first four of the plan's hash. Pure. */
export function writeAnswerOk(answer, hash) {
  return typeof answer === 'string' && typeof hash === 'string' && hash.length >= 4 && answer.trim().toLowerCase() === hash.slice(0, 4).toLowerCase()
}

/** One page of a count: the key column alone, in order, after the last value read. Pure. */
export function countPageArgs(args, by, last) {
  const filters = Array.isArray(args.filters) ? [...args.filters] : []
  if (last != null) filters.push({ column: by, op: 'gt', value: last })
  return { table: args.table, filters, select: by, order: [{ column: by, ascending: true }], limit: COUNT_PAGE }
}

/**
 * What one page of a count says: its rows, the value the next page starts after, whether it was the last,
 * or the words that stop the count. A key column that repeats or is empty would count wrong, so it stops. Pure.
 */
export function countPageStep(text, by) {
  let reply
  try {
    reply = JSON.parse(text)
  } catch {
    return { ok: false, error: 'The seat\'s reply did not read as JSON, so the count stopped.' }
  }
  const data = Array.isArray(reply?.data) ? reply.data : null
  if (!data) return { ok: false, error: 'The seat\'s reply held no list of rows, so the count stopped.' }
  const values = data.map((row) => row?.[by])
  if (values.some((v) => v == null)) return { ok: false, error: `Some rows have no ${by}, so a count by it would be wrong. Name a column that is never empty with --by.` }
  for (let i = 1; i < values.length; i++) {
    if (values[i] === values[i - 1]) return { ok: false, error: `${by} repeats, so a count by it would be wrong. Name a column that never repeats with --by.` }
  }
  return { ok: true, rows: data.length, last: values[values.length - 1] ?? null, done: data.length < COUNT_PAGE }
}

/** One JSON-RPC call of the seat. The key rides in its header and nowhere else. */
async function rpc(io, url, key, method, params, timeoutSec) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutSec * 1000)
  let res
  let body
  try {
    res = await io.fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', [KEY_HEADER]: key },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: controller.signal,
    })
    body = await res.text()
  } catch (e) {
    if (controller.signal.aborted) throw new Error(`The seat did not answer in ${timeoutSec} ${timeoutSec === 1 ? 'second' : 'seconds'}. --timeout waits longer.`)
    throw new Error(`The seat could not be reached: ${e?.cause?.code ?? e?.message ?? e}`)
  } finally {
    clearTimeout(timer)
  }
  let message
  try {
    message = JSON.parse(body)
  } catch {
    throw new Error(`The seat answered ${res.status} with something that is not JSON.`)
  }
  if (message?.error) throw new Error(`The seat refused the call: ${message.error.message ?? res.status}`)
  if (!res.ok) throw new Error(`The seat answered ${res.status}.`)
  return message.result
}

async function callVerb(io, url, key, verb, args, timeoutSec) {
  const result = await rpc(io, url, key, 'tools/call', { name: verb, arguments: args }, timeoutSec)
  const text = (Array.isArray(result?.content) ? result.content : []).map((c) => (typeof c?.text === 'string' ? c.text : '')).join('')
  return { text, isError: result?.isError === true }
}

/**
 * Runs one command line. Everything it touches comes in through `io`, so the test runs it with no network,
 * no disk and no key of anyone's.
 * @param {string[]} argv the words after `seat`
 * @param {{ env: Record<string, string | undefined>, fetch: typeof fetch, readFile: (path: string) => string, writeFile: (path: string, text: string) => void, now: () => Date, out: (line: string) => void, err: (line: string) => void }} io
 * @returns {Promise<number>} 0 done, 1 the seat refused or failed, 2 the line itself was refused
 */
export async function runSeat(argv, io) {
  const command = parseCommand(argv)
  if (!command.ok) {
    io.err(command.error)
    return 2
  }
  if (command.command === 'usage') {
    io.out(USAGE)
    return 0
  }
  // A write is a person's: with no terminal on the line nothing is sent, not even the question of who is asking.
  if (command.command === 'write' && !(io.person && typeof io.ask === 'function')) {
    io.err(WRITE_NEEDS_A_PERSON_WORDS)
    return 2
  }
  const url = io.env[URL_ENV]?.trim() || SEAT_URL_DEFAULT
  const urlRefusal = seatUrlRefusal(url)
  if (urlRefusal) {
    io.err(urlRefusal)
    return 2
  }
  const key = io.env[KEY_ENV]?.trim()
  if (!key) {
    io.err(`${KEY_ENV} is not set, so the seat cannot know who is reading. Nothing was sent.`)
    return 2
  }
  const { timeoutSec } = command.flags

  try {
    const listed = await rpc(io, url, key, 'tools/list', {}, timeoutSec)
    const tools = Array.isArray(listed?.tools) ? listed.tools : []

    if (command.command === 'verbs') {
      for (const line of verbsListing(tools, command.word)) io.out(line)
      return 0
    }
    if (command.command === 'write') {
      let file
      try {
        file = JSON.parse(io.readFile(command.file))
      } catch (e) {
        io.err(`${command.file} could not be read as a plan file: ${e?.message ?? e}`)
        return 2
      }
      const write = writeFromPlanFile(file, tools)
      if (!write.ok) {
        io.err(`${write.error} ${NOT_CALLED}`)
        return 2
      }
      // The person reads what was planned, where they are asked, and types the hash's first four.
      io.out(`WRITE · ${write.verb} · plan ${shortHash(write.hash)} · ${command.file}`)
      for (const line of planOutline(file.plan)) io.out(line)
      const typed = await io.ask(WRITE_QUESTION)
      if (!writeAnswerOk(typed, write.hash)) {
        io.err(`Not written: what was typed is not the first four of the hash. ${NOT_CALLED}`)
        return 2
      }
      const applied = await callVerb(io, url, key, write.verb, write.args, timeoutSec)
      if (applied.isError) {
        io.err(applied.text)
        return 1
      }
      io.out(`WRITTEN · ${write.verb} · plan ${shortHash(write.hash)}`)
      let reply = null
      try {
        reply = JSON.parse(applied.text)
      } catch { /* a reply that is not JSON is printed as it came */ }
      if (reply != null && typeof reply === 'object' && !Array.isArray(reply)) for (const line of planOutline(reply)) io.out(line)
      else io.out(applied.text)
      // The file is marked as spent, so the same line run twice writes once.
      try {
        io.writeFile(command.file, `${JSON.stringify({ ...file, written_at: io.now().toISOString() }, null, 1)}\n`)
      } catch (e) {
        io.err(`The write went through. The plan file could not be marked as written: ${e?.message ?? e}`)
      }
      return 0
    }
    const tool = tools.find((t) => t.name === command.verb)
    if (command.command === 'help') {
      if (!tool) {
        io.err(`The seat has no verb named "${command.verb}". \`seat verbs\` lists them.`)
        return 2
      }
      for (const line of helpText(tool)) io.out(line)
      return 0
    }

    const refusal = command.command === 'plan' ? planRefusal(tool, command.verb) : readRefusal(tool, command.verb)
    if (refusal) {
      io.err(refusal)
      return 2
    }
    let fromJson = null
    if (command.flags.json != null) {
      try {
        fromJson = JSON.parse(io.readFile(command.flags.json))
      } catch (e) {
        io.err(`${command.flags.json} could not be read as JSON: ${e?.message ?? e}`)
        return 2
      }
    }
    const built = buildArgs(command.pairs, fromJson, tool.inputSchema)
    if (!built.ok) {
      io.err(`${built.error} \`seat help ${command.verb}\` prints its arguments. ${NOT_CALLED}`)
      return 2
    }

    if (command.command === 'plan') {
      if (built.args.keep === true) {
        io.err(`${KEPT_PLAN_WORDS} ${NOT_CALLED}`)
        return 2
      }
      const planned = await callVerb(io, url, key, command.verb, built.args, timeoutSec)
      if (planned.isError) {
        io.err(planned.text)
        return 1
      }
      let plan = null
      try {
        plan = JSON.parse(planned.text)
      } catch { /* a reply the seat cut does not read as JSON, and so carries no hash below */ }
      const hash = planHashOf(plan)
      if (!hash) {
        io.err('The seat answered with no plan_hash, so there is no plan to keep. No file was written. Its reply follows.')
        io.err(planned.text)
        return 1
      }
      const path = command.flags.out ?? planFilePath(command.verb, hash)
      io.writeFile(path, planFileText(command.verb, built.args, hash, plan, io.now().toISOString()))
      io.out('PLAN · nothing is written')
      for (const line of planOutline(plan)) io.out(line)
      io.out(`  hash ${shortHash(hash)} · ${path}`)
      return 0
    }

    if (command.flags.count && command.verb === 'read_rows') {
      const by = command.flags.by ?? 'id'
      let total = 0
      let last = null
      for (let page = 0; page < COUNT_MAX_PAGES; page++) {
        const reply = await callVerb(io, url, key, 'read_rows', countPageArgs(built.args, by, last), timeoutSec)
        if (reply.isError) {
          io.err(reply.text)
          return 1
        }
        const step = countPageStep(reply.text, by)
        if (!step.ok) {
          io.err(step.error)
          return 1
        }
        total += step.rows
        if (step.done) {
          io.out(`${number(total)} ${total === 1 ? 'row' : 'rows'}`)
          return 0
        }
        last = step.last
      }
      io.err(`Over ${number(COUNT_MAX_PAGES * COUNT_PAGE)} rows. The count stopped there. Add a filter.`)
      return 1
    }

    const reply = await callVerb(io, url, key, command.verb, built.args, timeoutSec)
    if (reply.isError) {
      io.err(reply.text)
      return 1
    }
    if (command.flags.count) {
      const rows = countOf(reply.text)
      if (rows == null) {
        io.err('This reply is not a list, so it has no count.')
        return 1
      }
      io.out(`${number(rows)} ${rows === 1 ? 'row' : 'rows'}`)
      return 0
    }
    if (command.flags.out != null) {
      io.writeFile(command.flags.out, reply.text)
      io.out(replySummary(reply.text, command.flags.out))
      return 0
    }
    io.out(reply.text)
    return 0
  } catch (e) {
    io.err(e?.message ?? String(e))
    return 1
  }
}

// Run only as a command, never when a test imports the file. The disk is reached here and nowhere above.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { mkdirSync, readFileSync, writeFileSync } = await import('node:fs')
  const { dirname } = await import('node:path')
  process.exitCode = await runSeat(process.argv.slice(2), {
    env: process.env,
    fetch: globalThis.fetch,
    readFile: (path) => readFileSync(path, 'utf8'),
    writeFile: (path, text) => {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, text)
    },
    now: () => new Date(),
    // A person is a terminal at both ends. An agent's line, a pipe and a script have none.
    person: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    // A terminal that closes before an answer (Ctrl-D) answers nothing, which writes nothing.
    ask: async (question) => {
      const { createInterface } = await import('node:readline')
      return new Promise((resolve) => {
        const rl = createInterface({ input: process.stdin, output: process.stdout })
        let answered = false
        rl.on('close', () => {
          if (!answered) {
            process.stdout.write('\n')
            resolve('')
          }
        })
        rl.question(question, (answer) => {
          answered = true
          rl.close()
          resolve(answer)
        })
      })
    },
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
  })
}
