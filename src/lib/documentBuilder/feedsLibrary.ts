/**
 * The builder feeds a job's walk (punch list #456, step 7, its first piece). Pure: no React, no supabase, no clock.
 *
 * The Document builder keeps a walked builder's standard words (`document_builders.published`, a `PaperDef`). A job's
 * walk reads another store, a Contract library paper's settings list (`SettingsDef`), through `flowDefFromBook`
 * (`lib/contracts/jobPaperFlow.ts`). Nothing joined the two, so a word changed on the builder reached no job, and a
 * library with no paper built from settings left the job road with nothing to open.
 *
 * The two say one thing in two shapes: a builder's topic is a list's setting under the same key, and a builder's level
 * is a list's level under the same key, which picks the choice of that key on every setting. So the join is a write:
 * `settingsListFromBuilder` turns a published builder into the settings list a library paper keeps, and
 * `flowDefFromBook` turns that list back into the walk the builder drew. No screen reads two stores.
 *
 * What the list keeps that the builder never had is left as it is: the Spanish beside each word, a blank the office
 * types for a job, a setting the builder has no topic for. What the list held that the builder no longer has is
 * dropped, and said. No clause wording is here or on the builder: a paper's clauses are typed in Settings →
 * Contracts and clauses, each tied to its topic's place and its level's choice.
 */
import { settingsDefJson, settingsDefProblems, type PaperField, type PaperLevel, type PaperNote, type PaperSetting, type SettingChoice, type SettingsDef } from '../contracts/paperSettings'
import { PAPER_OFF, type PaperDef, type PaperTopic } from './documentBuilder'
import { sameContents } from './standing'

/** The key of the choice that leaves a topic out. A level's id is never this: it is the slider's own Off. */
export const FEED_OFF_KEY = PAPER_OFF

/** A list's name for Off, where the builder gives a topic's Off no name of its own. */
const OFF_LABEL = 'Off'

/** The blank a topic's fact fills, when the list has none for it yet: `term_value` for the topic `term`. */
function newFactKey(topicKey: string): string {
  return `${topicKey}_value`.slice(0, 40)
}

/** The blank every kept choice of a setting fills, as `flowDefFromBook` reads a topic's fact. */
function factKeyOf(def: SettingsDef | null, settingKey: string): string | null {
  const kept = (def?.settings.find((s) => s.key === settingKey)?.choices ?? []).filter((c) => !c.out)
  if (kept.length === 0) return null
  const key = Object.keys(kept[0]!.fills).find((k) => kept.every((c) => (c.fills[k] ?? '') !== ''))
  return key && def?.fields.some((f) => f.key === key) ? key : null
}

/** A bag without one key. */
function without(bag: Record<string, string> | undefined, key: string | null): Record<string, string> {
  const out = { ...(bag ?? {}) }
  if (key) delete out[key]
  return out
}

function noteFrom(en: { title: string; lead: string; tick: string; lines: string[] }, had: PaperNote | undefined): PaperNote | undefined {
  const lines = en.lines.map((l) => l.trim()).filter((l) => l !== '')
  if (lines.length === 0) return undefined
  return { title: en.title.trim(), titleEs: had?.titleEs ?? '', lead: en.lead.trim(), leadEs: had?.leadEs ?? '', tick: en.tick.trim(), tickEs: had?.tickEs ?? '', lines, linesEs: had?.linesEs ?? [] }
}

export interface FedList {
  def: SettingsDef
  /** What either side lacks, a line each, for the person to read before the press. */
  notes: string[]
}

/**
 * The settings list a library paper keeps for this builder. `had` is the list the paper holds now, or null for a
 * paper that has none: its Spanish, its typed blanks and its settings the builder has no topic for are kept.
 */
export function settingsListFromBuilder(builder: PaperDef, had: SettingsDef | null): FedList {
  const notes: string[] = []
  const hadSetting = (key: string): PaperSetting | undefined => had?.settings.find((s) => s.key === key)
  const fields: PaperField[] = (had?.fields ?? []).map((f) => ({ ...f }))

  const settingOf = (topic: PaperTopic): PaperSetting => {
    const was = hadSetting(topic.key)
    const wasChoice = (key: string): SettingChoice | undefined => was?.choices.find((c) => c.key === key)
    // A topic that is one wording with a blank: the fact names the blank, and each level's value fills it.
    const fact = (topic.fact ?? '').trim()
    const everyLevelHasValue = builder.levels.every((l) => (topic.levels[l.id]?.blank ?? '').trim() !== '')
    let factKey: string | null = null
    if (fact && everyLevelHasValue) {
      factKey = factKeyOf(had, topic.key) ?? newFactKey(topic.key)
      const at = fields.findIndex((f) => f.key === factKey)
      if (at >= 0) fields[at] = { ...fields[at]!, label: fact }
      else fields.push({ key: factKey, label: fact, labelEs: '' })
    } else if (fact) {
      notes.push(`${topic.label} names a fact, and a level has no value for it. The fact is left out.`)
    }
    const choices: SettingChoice[] = []
    if (!topic.inEveryPaper) {
      const off = wasChoice(FEED_OFF_KEY)
      choices.push({ key: FEED_OFF_KEY, label: OFF_LABEL, labelEs: off?.labelEs ?? '', says: (topic.offSays ?? '').trim() || OFF_LABEL, saysEs: off?.saysEs ?? '', out: true, fills: {}, fillsEs: {} })
    }
    for (const level of builder.levels) {
      const at = topic.levels[level.id]
      if (!at) continue
      const old = wasChoice(level.id)
      const choice: SettingChoice = {
        key: level.id,
        label: level.name,
        labelEs: old?.labelEs ?? '',
        says: at.says,
        saysEs: old?.saysEs ?? '',
        out: false,
        fills: { ...without(old?.fills, factKey), ...(factKey ? { [factKey]: (at.blank ?? '').trim() } : {}) },
        fillsEs: { ...(old?.fillsEs ?? {}) },
      }
      if (at.breach.length > 0) choice.breach = [...at.breach]
      if (at.site.length > 0) choice.site = [...at.site]
      if (old?.breachEs?.length) choice.breachEs = [...old.breachEs]
      if (old?.siteEs?.length) choice.siteEs = [...old.siteEs]
      choices.push(choice)
    }
    for (const c of was?.choices ?? []) {
      if (!choices.some((x) => x.key === c.key)) notes.push(`${topic.label} had the choice ${c.label.trim() || c.key}, which is not a level of the builder. It leaves the list.`)
    }
    return { key: topic.key, label: topic.label, labelEs: was?.labelEs ?? '', choices }
  }

  const fromBuilder = builder.topics.map(settingOf)
  const keptAsIs = (had?.settings ?? []).filter((s) => !builder.topics.some((t) => t.key === s.key))
  for (const s of keptAsIs) notes.push(`${s.label.trim() || s.key} is on the library's list, and the builder has no topic for it. It is kept as it is.`)
  const settings = [...fromBuilder, ...keptAsIs.map((s) => ({ ...s, choices: s.choices.map((c) => ({ ...c })) }))]

  const levels: PaperLevel[] = builder.levels.map((level) => {
    const was = had?.levels.find((l) => l.key === level.id)
    const picks: Record<string, string> = {}
    for (const s of fromBuilder) picks[s.key] = s.choices.some((c) => c.key === level.id) ? level.id : (s.choices[0]?.key ?? '')
    // A setting the builder has no topic for keeps the pick the level had, or starts on its loosest choice.
    for (const s of keptAsIs) picks[s.key] = s.choices.some((c) => c.key === was?.picks[s.key]) ? was!.picks[s.key]! : (s.choices[0]?.key ?? '')
    return { key: level.id, label: level.name, labelEs: was?.labelEs ?? '', alignedWith: level.alignedWith, alignedWithEs: was?.alignedWithEs ?? '', picks }
  })
  for (const l of had?.levels ?? []) {
    if (!builder.levels.some((x) => x.id === l.key)) notes.push(`The level ${l.label.trim() || l.key} is not a level of the builder. It leaves the list.`)
  }

  const def: SettingsDef = { settings, fields, levels }
  const notice = noteFrom({ title: builder.notice.title, lead: '', tick: builder.notice.tick, lines: builder.notice.lines }, had?.notice)
  if (notice) def.notice = notice
  const siteNote = noteFrom({ title: builder.site.title, lead: builder.site.lead, tick: '', lines: builder.site.lines }, had?.siteNote)
  if (siteNote) def.siteNote = siteNote
  return { def, notes }
}

/** True when two lists are kept as the same list, whatever order their keys were written in. */
export function sameSettingsList(a: SettingsDef | null, b: SettingsDef | null): boolean {
  if (!a || !b) return a === b
  return sameContents(settingsDefJson(a), settingsDefJson(b))
}

/** The library paper a builder feeds, as the card reads it. */
export interface FedPaper {
  id: string
  name: string
  /** One up on every publish of the paper, a new settings list among them. */
  revision: number
  settingsDef: SettingsDef | null
  /** How many clauses are written on it and not retired. A paper with none has no words to sign. */
  liveClauses: number
}

export type FeedPlan =
  /** Nothing is published, so there are no words to move. */
  | { kind: 'unpublished' }
  /** More than one paper names this builder. The press would not know which to write. */
  | { kind: 'two'; names: string[] }
  /** The list the builder makes cannot be saved. Each line is one thing to mend on the builder. */
  | { kind: 'problems'; problems: string[]; paper: FedPaper | null }
  /** No library paper is fed yet: the press makes one. */
  | { kind: 'make'; def: SettingsDef; notes: string[] }
  /** The paper's list differs from the published words: the press moves them. */
  | { kind: 'move'; def: SettingsDef; notes: string[]; paper: FedPaper }
  /** The paper already holds the published words. */
  | { kind: 'same'; paper: FedPaper }

/** What the press will do, from the published builder and the papers that name it. */
export function feedPlan(args: { published: PaperDef | null; papers: ReadonlyArray<FedPaper> }): FeedPlan {
  if (!args.published) return { kind: 'unpublished' }
  if (args.papers.length > 1) return { kind: 'two', names: args.papers.map((p) => p.name) }
  const paper = args.papers[0] ?? null
  const fed = settingsListFromBuilder(args.published, paper?.settingsDef ?? null)
  const problems = [...(args.published.levels.some((l) => l.id === FEED_OFF_KEY) ? [`A level cannot have the id ${FEED_OFF_KEY}. That is the slider's own Off.`] : []), ...settingsDefProblems(fed.def)]
  if (problems.length > 0) return { kind: 'problems', problems, paper }
  if (!paper) return { kind: 'make', def: fed.def, notes: fed.notes }
  if (sameSettingsList(paper.settingsDef, fed.def)) return { kind: 'same', paper }
  return { kind: 'move', def: fed.def, notes: fed.notes, paper }
}

export const FEED_WORDS = {
  title: 'On a job',
  lead: 'A job’s walk shows the words of one Contract library paper. The press below moves the published words onto that paper.',
  press: 'Use these words on jobs',
  pressBusy: 'Moving the words',
  packet: 'The packet the paper is kept in',
  pickPacket: 'Pick a packet',
  noPacket: 'The Contract library has no packet yet. Add one there first.',
  unpublished: 'Publish the builder first. Only published words go to a job.',
  two: (names: ReadonlyArray<string>): string => `${names.length} library papers name this builder: ${names.join(', ')}. Delete all but one in the Contract library.`,
  problems: 'The published words cannot be kept as a settings list yet.',
  make: (name: string): string => `The press makes a paper named ${name} in that packet, built from settings.`,
  /** The names of the three values the card draws for the paper that is fed. */
  paper: 'The paper it feeds',
  revision: 'That paper’s revision',
  clauses: 'Clauses written on it',
  same: 'A job’s walk shows the published words.',
  move: 'The published words differ from the paper’s. The press moves them.',
  /** Under the count, while it is none: where the paper's own words are typed. */
  noClause: 'The paper has no clause yet, so a job cannot require it. Type its words in Contracts and clauses.',
  door: 'Open Contracts and clauses',
  made: (name: string): string => `${name} is in the Contract library. A job can open its walk now.`,
  moved: (name: string): string => `The words moved to ${name}.`,
  failed: 'The words did not move.',
} as const

/** The address of a paper's card on Settings → Contracts and clauses. */
export function clausesDoor(paperId: string): string {
  return `/settings?tab=settings-clauses#settings-clause-paper-${paperId}`
}
