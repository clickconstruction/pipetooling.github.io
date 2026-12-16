/**
 * The Console, the page as it is drawn (punch list #463, step 3). From the chain and what has been read: the
 * three tiles, and each band with its bar's words, its two totals, its top line and its steps, each step with
 * its two sides. Also which bands a reader folded, kept on the device. No React, no Supabase.
 *
 * Step 3 gives the chain's readers their reads a band at a time. `wired` is the list of readers the page reads
 * today. A line whose reader is not on it says *Not read here yet* and keeps its press, so the page never draws
 * a count it did not read and never says a line is empty when nobody looked.
 */
import { STAGE_META, stageUsd, type StageFlow, type StageId } from '../bridge/stageFlow'
import { STRIP_PACE_VERB } from '../bridge/flowStrip'
import type { OnceRead } from './onceRead'
import { val } from '../valuesInPlace'
import { CONSOLE_CHAIN, SIDE_ROADS_JOIN, type ConsoleBand, type ConsoleBandKey, type ConsoleSideKey } from './consoleChain'
import { bandTotalWords, bandTotals, consoleTiles, fullestLines, sideLoad, type ConsoleReads, type ConsoleTiles, type SideLoad, type WiredReaders } from './consoleLoad'

/** A step the reader cannot open, or whose read failed: words alone, and no press. */
export type ClosedSide = { kind: 'closed'; words: string }
export type PeopleSideView = SideLoad | ClosedSide

export type ConsoleStepView = {
  key: string
  name: string
  /** Under the step's name: how many go in for each one that goes on. */
  ratio: string | null
  robots: SideLoad
  people: PeopleSideView
}

export type ConsoleBandView = {
  key: ConsoleBandKey
  name: string
  kind: ConsoleBand['kind']
  /** The words beside the band's name. */
  say: string
  weekly: string | null
  /** The Bridge's narrowest step. */
  lit: boolean
  /** The band's top line, under its bar. */
  source: string | null
  totals: Record<ConsoleSideKey, number>
  totalWords: Record<ConsoleSideKey, string>
  steps: ConsoleStepView[]
  /** The line under the last side road. */
  join: string | null
}

export type ConsoleView = {
  tiles: ConsoleTiles
  stuck: { title: string; detail: string | null }
  bands: ConsoleBandView[]
  /** The chain's lines, and how many of them the page reads today. */
  lines: { all: number; read: number }
}

/** The words beside a band that is not one of the Bridge's five steps. */
export const BAND_SAY: Record<'prospects' | 'hires' | 'subs', string> = {
  prospects: 'Work we could win. It stands before the Bridge’s first step.',
  hires: 'People we could bring on. A side road into Build.',
  subs: 'Trade companies for the bench. A side road into Build.',
}

/** A band's top line where the band has one that no desk reads: where the leads come from. */
export const BAND_SOURCE: Partial<Record<ConsoleBandKey, string>> = {
  prospects: 'Where the leads come from today: building permits, read from five cities each morning. The four steps are the ones on Prospects → Overview.',
}

// Only the pace behind the Bridge's call belongs here. In particular, raw asks cannot stand in for Market's worth.
function weeklyWords(id: StageId, flow: OnceRead<StageFlow>): string {
  if (flow.status === 'reading') return 'Reading weekly pace…'
  if (flow.status === 'failed') return 'Could not read weekly pace'
  const stage = flow.value.stages.find((s) => s.id === id)
  if (!stage?.readable || stage.paceUsd == null || !Number.isFinite(stage.paceUsd)) return 'Weekly pace unavailable'
  const usd = stageUsd(stage.paceUsd)
  return id === 'market' ? `Worth ${usd} a week` : `${usd} ${STRIP_PACE_VERB[id]} a week`
}

function bandSay(band: ConsoleBand, lit: boolean): string {
  if (band.stage == null) return BAND_SAY[band.key as keyof typeof BAND_SAY] ?? ''
  const object = STAGE_META[band.stage].object
  const words = `${object.charAt(0).toUpperCase()}${object.slice(1)}.`
  return lit ? `${words} The narrowest step.` : words
}

export function consoleView(input: {
  reads: ConsoleReads
  wired?: WiredReaders
  /** The ratio under a step's name, by the step's key. */
  ratios?: ReadonlyMap<string, string>
  /** The people's sides drawn as words alone, by the step's key. */
  closed?: ReadonlyMap<string, string>
  flow?: OnceRead<StageFlow>
  chain?: readonly ConsoleBand[]
}): ConsoleView {
  const flow = input.flow ?? { status: 'reading' }
  const chain = input.chain ?? CONSOLE_CHAIN
  const fullest = fullestLines(chain, input.reads)
  const bands = chain.map((band, i): ConsoleBandView => {
    const lit = band.stage != null && flow.status === 'ok' && band.stage === flow.value.linkId
    const totals = bandTotals(band, input.reads)
    return {
      key: band.key,
      name: band.name,
      kind: band.kind,
      say: bandSay(band, lit),
      weekly: band.stage ? weeklyWords(band.stage, flow) : null,
      lit,
      source: BAND_SOURCE[band.key] ?? null,
      totals,
      totalWords: bandTotalWords(totals),
      steps: band.steps.map((step) => {
        const closedWords = input.closed?.get(step.key)
        return {
          key: step.key,
          name: step.name,
          ratio: input.ratios?.get(step.key) ?? null,
          robots: sideLoad(step, 'robots', input.reads, fullest, input.wired),
          people: closedWords != null && step.people.kind === 'line' ? { kind: 'closed', words: closedWords } : sideLoad(step, 'people', input.reads, fullest, input.wired),
        }
      }),
      join: band.kind === 'side' && chain[i + 1]?.kind !== 'side' ? SIDE_ROADS_JOIN : null,
    }
  })
  const lines = { all: 0, read: 0 }
  for (const band of chain) {
    for (const step of band.steps) {
      for (const side of [step.robots, step.people]) {
        if (side.kind !== 'line') continue
        lines.all += 1
        if (side.reader != null && (input.wired == null || input.wired.has(side.reader))) lines.read += 1
      }
    }
  }
  // A tie, a close pair or a held call still has just one chosen link. Never rank the rounded amounts again.
  const link = bands.find((band) => band.lit)
  const stuck = link
    ? { title: link.name, detail: link.weekly }
    : { title: flow.status === 'reading' ? 'Reading the Bridge…' : flow.status === 'failed' ? 'Could not read the Bridge' : 'No narrowest step yet', detail: null }
  return { tiles: consoleTiles(chain, input.reads, input.wired), bands, lines, stuck }
}

/** "7 of the chain’s 57 lines are read here so far." Null once every line is read. */
export function readHereWords(lines: ConsoleView['lines']): string | null {
  if (lines.read >= lines.all) return null
  return `${val('read', String(lines.read))} of the chain’s ${val('lines', String(lines.all))} lines are read here so far. Each of the rest names the page that counts it.`
}

// Search in chart order, including folded bands, and skip unread or closed steps.
export function firstWaitingStep(bands: readonly ConsoleBandView[]) {
  for (const band of bands) {
    const step = band.steps.find((s) => s.people.kind === 'line' && s.people.count > 0)
    if (step) return { bandKey: band.key, key: step.key, name: step.name }
  }
  return null
}

// ---------- The bands a reader folded, kept on the device ----------

export const CONSOLE_FOLDED_KEY = 'console_folded_bands_v1'
const BAND_KEYS: readonly ConsoleBandKey[] = CONSOLE_CHAIN.map((b) => b.key)

/** The folded bands as kept. Anything that is not a list of the chain's bands reads as nothing folded: the page opens with every band open. */
export function parseFolded(raw: string | null | undefined): ConsoleBandKey[] {
  if (!raw) return []
  try {
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return BAND_KEYS.filter((k) => list.includes(k))
  } catch {
    return []
  }
}

export function toggleFolded(folded: readonly ConsoleBandKey[], key: ConsoleBandKey): ConsoleBandKey[] {
  return folded.includes(key) ? folded.filter((k) => k !== key) : BAND_KEYS.filter((k) => k === key || folded.includes(k))
}

export const allFolded = (): ConsoleBandKey[] => [...BAND_KEYS]
export const HIDE_ALL_WORDS = 'Hide every band’s steps'
export const SHOW_ALL_WORDS = 'Show every band’s steps'
export const HIDE_STEPS_WORDS = 'Hide the steps'
export const SHOW_STEPS_WORDS = 'Show the steps'
