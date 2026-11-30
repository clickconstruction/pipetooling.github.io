/**
 * The review of a GC's levels for one job (punch list #456, step 4): how the picks a GC made on the builder's
 * published words land on the settings list a job's paper is built from, and what the review says of each topic.
 *
 * The two stores are not joined. The builder says a paper in topics and levels (`PaperDef`, `documentBuilder.ts`),
 * and a GC's picks are a level a topic (`PaperSettings`). A job's paper is built from a Contract library entry's
 * settings list (`SettingsDef`, `../contracts/paperSettings.ts`), and a job's picks are one choice a setting. So the
 * match is by key, in two places: a topic's key against a setting's key, and a level's id against a level's key. It is
 * the rule the job's own walk already keeps (`picksFromFlow`, `../contracts/jobPaperFlow.ts`): a topic's level is the
 * choice that level picks for that setting, and Off is the choice that leaves the topic out.
 *
 * Where a key matches on both sides the pick lands. Where one side lacks it, the line says so and nothing is guessed:
 *
 *   - a topic the paper does not have is listed and sets nothing;
 *   - a setting the GC was never asked starts on the paper's level;
 *   - a level the paper does not have, a level that sets nothing on a topic, and Off on a topic no paper can leave
 *     out each leave the topic unset, and the levels cannot be kept until someone picks it.
 *
 * The office then changes a level where it sits. `gcLevelRows` draws the two columns, `gcLevelsChanged` counts how
 * many topics differ from what the GC picked, and `keepProblem` says why the levels cannot be kept yet.
 *
 * No clause wording is here. Pure: no React, no supabase, no clock.
 */
import { choiceOf, picksProblem, type PaperPicks, type PaperSetting, type SettingsDef } from '../contracts/paperSettings'
import { PAPER_OFF, plural, type PaperDef, type PaperSettings, type PaperStop } from './documentBuilder'

/** Why a GC's pick did not land on a choice. `none`: it landed. */
export type GcLevelGap = 'none' | 'not-asked' | 'no-level' | 'no-off' | 'not-on-paper'

/** One topic of the match: what the GC picked, and the choice it lands on. */
export interface GcLevelLine {
  /** The setting's key, or the builder topic's key for a topic the paper does not have. */
  key: string
  label: string
  /** What the GC picked, by the level's name: *Elevated*, *Off*, or that they were not asked. */
  gcSays: string
  /** The choice their pick lands on, by the library's key. Null when it lands on none. */
  gcChoice: string | null
  gap: GcLevelGap
  /** The gap, in words. Empty when the pick landed. */
  note: string
  /** False for a topic the paper does not have: it is read, and it sets nothing. */
  onPaper: boolean
}

export interface GcLevelsMatch {
  /** The GC switched the whole paper off. There are no levels to keep. */
  off: boolean
  /** The level the GC picked for the whole paper, by its name. */
  gcBasisSays: string
  /** The library level the review opens on, by key. Null when the list has no level. */
  basis: string | null
  /** Said when their level for the whole paper is not a level of this paper. Empty when it is. */
  basisNote: string
  /** The paper's topics in its own order, then the topics the paper does not have. */
  lines: GcLevelLine[]
  /** The picks the review opens on: their choice where it landed, the paper's level where they were not asked. */
  start: PaperPicks
}

export const GC_LEVELS_WORDS = {
  topic: 'Topic',
  gcPicked: 'The GC picked',
  onPaper: 'On the paper',
  wholePaper: 'Whole paper',
  changedMark: 'you changed it',
  changedLabel: "Changed from the GC's picks",
  notPicked: 'Not picked yet',
  notAsked: 'Not asked',
  notOnPaper: 'Not on this paper',
  keep: 'Keep these levels',
  decline: 'Decline their levels',
  off: 'The GC says this job needs no paper. There are no levels to keep.',
  noPaper: 'The Contract library has no paper built from settings for these levels. Write one in Contracts and clauses first.',
  foot: 'Nothing is on the paper until you press. Keeping the levels requires nothing of anyone yet.',
  waitsOn: 'These levels wait on a dev or the controller.',
} as const

const NOTES = {
  notOnPaper: "This job's paper has no such topic. It sets nothing.",
  notAsked: "The GC was not asked this. It starts on the paper's level.",
  noLevel: (name: string) => `This paper has no level called ${name}. Pick one.`,
  levelSetsNothing: (name: string) => `${name} sets nothing on this topic. Pick one.`,
  noOff: 'This paper cannot leave this topic out. Pick a level.',
  gone: 'Neither the builder nor this paper has this topic now. It sets nothing.',
} as const

const has = (bag: Record<string, unknown>, key: string): boolean => Object.prototype.hasOwnProperty.call(bag, key)

/** A stop by its name: the builder's name for the level, else the paper's, else the id as it was sent. */
function stopSays(builder: PaperDef, book: SettingsDef, stop: PaperStop): string {
  if (stop === PAPER_OFF) return 'Off'
  return builder.levels.find((l) => l.id === stop)?.name || book.levels.find((l) => l.key === stop)?.label || stop
}

/** Where one stop lands on one setting. */
function landOn(builder: PaperDef, book: SettingsDef, setting: PaperSetting, stop: PaperStop): Pick<GcLevelLine, 'gcChoice' | 'gap' | 'note'> {
  if (stop === PAPER_OFF) {
    const out = setting.choices.find((c) => c.out)
    return out ? { gcChoice: out.key, gap: 'none', note: '' } : { gcChoice: null, gap: 'no-off', note: NOTES.noOff }
  }
  const name = stopSays(builder, book, stop)
  const level = book.levels.find((l) => l.key === stop)
  if (!level) return { gcChoice: null, gap: 'no-level', note: NOTES.noLevel(name) }
  const choice = choiceOf(book, setting.key, level.picks[setting.key])
  return choice ? { gcChoice: choice.key, gap: 'none', note: '' } : { gcChoice: null, gap: 'no-level', note: NOTES.levelSetsNothing(name) }
}

/** The level the review opens on: theirs when the paper has it, else the level most of their topics sit on, the loosest on a tie. */
function openingBasis(book: SettingsDef, gc: PaperSettings): string | null {
  if (book.levels.some((l) => l.key === gc.basis)) return gc.basis
  const count = (key: string) => book.settings.filter((s) => gc.topics[s.key] === key).length
  const first = book.levels[0]
  return first ? book.levels.reduce((a, l) => (count(l.key) > count(a.key) ? l : a), first).key : null
}

/**
 * A GC's picks, matched onto a job's settings list. `builder` is the builder as published now: it names the topics and
 * the levels the GC saw. Picks made on an older revision still land by key, and a level the builder no longer has is
 * named by the paper, or by its id.
 */
export function matchGcLevels(builder: PaperDef, gc: PaperSettings, book: SettingsDef): GcLevelsMatch {
  const basis = openingBasis(book, gc)
  const basisLevel = book.levels.find((l) => l.key === basis) ?? null
  const gcBasisSays = stopSays(builder, book, gc.basis)
  const basisNote = basis === gc.basis ? '' : basisLevel ? `This paper has no level called ${gcBasisSays}. The review opens on ${basisLevel.label}.` : `This paper has no level called ${gcBasisSays}.`
  const lines: GcLevelLine[] = []
  const start: PaperPicks = {}
  for (const s of book.settings) {
    if (!has(gc.topics, s.key)) {
      const own = basisLevel ? choiceOf(book, s.key, basisLevel.picks[s.key]) : null
      if (own) start[s.key] = own.key
      lines.push({ key: s.key, label: s.label, gcSays: GC_LEVELS_WORDS.notAsked, gcChoice: null, gap: 'not-asked', note: NOTES.notAsked, onPaper: true })
      continue
    }
    const stop = gc.topics[s.key] ?? PAPER_OFF
    const landed = landOn(builder, book, s, stop)
    if (landed.gcChoice) start[s.key] = landed.gcChoice
    lines.push({ key: s.key, label: s.label, gcSays: stopSays(builder, book, stop), ...landed, onPaper: true })
  }
  const onPaper = new Set(book.settings.map((s) => s.key))
  const listed = new Set<string>()
  for (const t of builder.topics) {
    if (onPaper.has(t.key) || !has(gc.topics, t.key)) continue
    listed.add(t.key)
    lines.push({ key: t.key, label: t.label, gcSays: stopSays(builder, book, gc.topics[t.key] ?? PAPER_OFF), gcChoice: null, gap: 'not-on-paper', note: NOTES.notOnPaper, onPaper: false })
  }
  // A topic of an older revision that neither side has now is still said, by the key it was sent under.
  for (const key of Object.keys(gc.topics).sort()) {
    if (onPaper.has(key) || listed.has(key)) continue
    lines.push({ key, label: key, gcSays: stopSays(builder, book, gc.topics[key] ?? PAPER_OFF), gcChoice: null, gap: 'not-on-paper', note: NOTES.gone, onPaper: false })
  }
  return { off: gc.off, gcBasisSays, basis, basisNote, lines, start }
}

/** One row of the review: the two columns, whether the office moved it, and what is said of a gap. */
export interface GcLevelRow {
  key: string
  label: string
  gcSays: string
  /** The choice on the paper, by its label. *Not picked yet* for a topic nobody has placed. */
  onPaperSays: string
  /** The choice on the paper, by key. Null for a topic the paper does not have, or one nobody has placed. */
  onPaperChoice: string | null
  /** The office put it somewhere the GC did not. */
  changed: boolean
  /** A value a person can change: false for a topic the paper does not have. */
  onPaper: boolean
  note: string
}

/** True when the paper's choice for a line is not what the GC picked. A topic they were never asked is no change. */
function lineChanged(line: GcLevelLine, pick: string | undefined): boolean {
  if (!line.onPaper || line.gap === 'not-asked' || pick == null || pick === '') return false
  return pick !== line.gcChoice
}

/** The review's rows for the picks as they stand, in the match's order. */
export function gcLevelRows(book: SettingsDef, match: GcLevelsMatch, picks: PaperPicks): GcLevelRow[] {
  return match.lines.map((line) => {
    const choice = line.onPaper ? choiceOf(book, line.key, picks[line.key]) : null
    return {
      key: line.key,
      label: line.label,
      gcSays: line.gcSays,
      onPaperSays: !line.onPaper ? GC_LEVELS_WORDS.notOnPaper : choice ? choice.label : GC_LEVELS_WORDS.notPicked,
      onPaperChoice: choice?.key ?? null,
      changed: lineChanged(line, choice?.key),
      onPaper: line.onPaper,
      // A gap that asked for a pick is answered once someone picks.
      note: choice && (line.gap === 'no-level' || line.gap === 'no-off') ? '' : line.note,
    }
  })
}

/** How many topics the office put somewhere the GC did not. */
export function gcLevelsChanged(book: SettingsDef, match: GcLevelsMatch, picks: PaperPicks): number {
  return match.lines.filter((line) => lineChanged(line, choiceOf(book, line.key, picks[line.key])?.key)).length
}

/** The count under the two columns, as a label and its value. */
export function gcLevelsChangedWords(n: number): { label: string; value: string } {
  return { label: GC_LEVELS_WORDS.changedLabel, value: n === 0 ? 'None' : plural(n, 'topic', 'topics') }
}

/** Why the levels cannot be kept yet, or null when they can. The database holds the same rule. */
export function keepProblem(book: SettingsDef, match: GcLevelsMatch, picks: PaperPicks): string | null {
  if (match.off) return GC_LEVELS_WORDS.off
  const unset = match.lines.find((line) => line.onPaper && !choiceOf(book, line.key, picks[line.key]))
  if (unset) return `Pick a level for ${unset.label} first.`
  return picksProblem(book, picks)
}

/** The picks as they are kept: one choice for each setting on the list, and nothing else. */
export function keptPicks(book: SettingsDef, picks: PaperPicks): PaperPicks {
  const out: PaperPicks = {}
  for (const s of book.settings) {
    const choice = choiceOf(book, s.key, picks[s.key])
    if (choice) out[s.key] = choice.key
  }
  return out
}
