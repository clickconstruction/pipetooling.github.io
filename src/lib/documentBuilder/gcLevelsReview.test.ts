/**
 * The review of a GC's levels (punch list #456, step 4), its kernel: a GC's picks on the builder's topics and levels,
 * matched by key onto a job's settings list, with every gap said. Every word in the two papers is a made-up
 * placeholder.
 */
import { describe, expect, it } from 'vitest'
import { picksFromFlow } from '../contracts/jobPaperFlow'
import { parseSettingsDef, type SettingsDef } from '../contracts/paperSettings'
import { plainWordsFailures } from '../plainWords'
import { PAPER_OFF, type PaperDef, type PaperSettings } from './documentBuilder'
import { GC_LEVELS_WORDS, gcLevelRows, gcLevelsChanged, gcLevelsChangedWords, keepProblem, keptPicks, matchGcLevels } from './gcLevelsReview'
import { SECRECY_PAPER_FIXTURE } from './secrecyPaper.fixture'

/** The builder a GC walked: three levels, and four topics, one of them in every paper. */
const BUILDER: PaperDef = {
  ...SECRECY_PAPER_FIXTURE,
  levels: [
    { id: 'std', name: 'Standard', alignedWith: 'Aligned with a placeholder place' },
    { id: 'gov', name: 'Elevated', alignedWith: 'Aligned with another placeholder place' },
    { id: 'lab', name: 'Lab grade', alignedWith: 'Aligned with a third placeholder place' },
  ],
  topics: [
    { key: 'photos', label: 'Photos and video', section: 'Photos', inEveryPaper: false, offSays: 'No photo rule.', levels: {} },
    { key: 'term', label: 'How long secrecy lasts', section: 'Term', inEveryPaper: true, levels: {} },
    { key: 'talk', label: 'Talking about the job', section: 'Talk', inEveryPaper: false, offSays: 'No talk rule.', levels: {} },
    { key: 'drones', label: 'Drones', section: 'Drones', inEveryPaper: false, offSays: 'No drone rule.', levels: {} },
  ],
}

/** The job's list: it shares `std` and `gov`, has no `lab`, has no topic for drones, and asks a topic the builder lacks. */
const BOOK: SettingsDef = parseSettingsDef({
  settings: [
    { key: 'photos', label: 'Photos and video', choices: [
      { key: 'off', label: 'Off', says: 'No photo rule.', out: true },
      { key: 'ask', label: 'Ask first', says: 'Ask before a photo.' },
      { key: 'none', label: 'None', says: 'No photos at all.' },
    ] },
    { key: 'term', label: 'How long secrecy lasts', choices: [
      { key: 'short', label: 'One year', says: 'One year.' },
      { key: 'long', label: 'Three years', says: 'Three years.' },
    ] },
    { key: 'talk', label: 'Talking about the job', choices: [
      { key: 'crew', label: 'Crew only', says: 'Talk to the crew only.' },
      { key: 'nobody', label: 'Nobody', says: 'Talk to nobody.' },
    ] },
    { key: 'badges', label: 'Badges at the gate', choices: [
      { key: 'no', label: 'No badge', says: 'No badge.', out: true },
      { key: 'yes', label: 'A badge', says: 'A badge at the gate.' },
    ] },
  ],
  fields: [],
  levels: [
    { key: 'std', label: 'Standard', alignedWith: 'Aligned with a placeholder place', picks: { photos: 'ask', term: 'short', talk: 'crew', badges: 'no' } },
    { key: 'gov', label: 'Elevated', alignedWith: 'Aligned with another placeholder place', picks: { photos: 'none', term: 'long', talk: 'nobody', badges: 'yes' } },
  ],
})!

const picks = (over: Partial<PaperSettings> = {}): PaperSettings => ({ off: false, basis: 'gov', topics: { photos: 'gov', term: 'gov', talk: 'std', drones: 'gov' }, ...over })

describe('matchGcLevels', () => {
  it('lands a pick on the choice its level picks, as the job walk does', () => {
    const match = matchGcLevels(BUILDER, picks(), BOOK)
    expect(match.basis).toBe('gov')
    expect(match.basisNote).toBe('')
    expect(match.gcBasisSays).toBe('Elevated')
    expect(match.start).toEqual({ photos: 'none', term: 'long', talk: 'crew', badges: 'yes' })
    // The same picks, read by the job walk's own rule over the topics the two sides share.
    const walk = picksFromFlow(BOOK, { off: false, basis: 'gov', topics: { photos: 'gov', term: 'gov', talk: 'std' } })
    expect(walk).toEqual(match.start)
  })

  it('lists the paper’s topics in its order, then a topic the paper does not have', () => {
    const match = matchGcLevels(BUILDER, picks(), BOOK)
    expect(match.lines.map((l) => [l.key, l.gap, l.gcSays])).toEqual([
      ['photos', 'none', 'Elevated'],
      ['term', 'none', 'Elevated'],
      ['talk', 'none', 'Standard'],
      ['badges', 'not-asked', 'Not asked'],
      ['drones', 'not-on-paper', 'Elevated'],
    ])
    const drones = match.lines.find((l) => l.key === 'drones')!
    expect(drones.onPaper).toBe(false)
    expect(drones.note).toBe("This job's paper has no such topic. It sets nothing.")
    expect(match.lines.find((l) => l.key === 'badges')!.note).toBe("The GC was not asked this. It starts on the paper's level.")
  })

  it('puts Off on the choice that leaves the topic out', () => {
    const match = matchGcLevels(BUILDER, picks({ topics: { photos: PAPER_OFF, term: 'gov', talk: 'std' } }), BOOK)
    expect(match.start.photos).toBe('off')
    expect(match.lines[0]).toMatchObject({ gcSays: 'Off', gcChoice: 'off', gap: 'none' })
  })

  it('leaves a topic unset when the paper has no such level, and says which', () => {
    const match = matchGcLevels(BUILDER, picks({ topics: { photos: 'lab', term: 'gov', talk: 'std' } }), BOOK)
    expect(match.start.photos).toBeUndefined()
    expect(match.lines[0]).toMatchObject({ gcSays: 'Lab grade', gcChoice: null, gap: 'no-level', note: 'This paper has no level called Lab grade. Pick one.' })
  })

  it('leaves a topic unset when Off is asked of a topic no paper can leave out', () => {
    const match = matchGcLevels(BUILDER, picks({ topics: { photos: 'gov', term: 'gov', talk: PAPER_OFF } }), BOOK)
    expect(match.start.talk).toBeUndefined()
    expect(match.lines[2]).toMatchObject({ gcSays: 'Off', gap: 'no-off', note: 'This paper cannot leave this topic out. Pick a level.' })
  })

  it('says when a level sets nothing on a topic', () => {
    const book: SettingsDef = { ...BOOK, levels: BOOK.levels.map((l) => (l.key === 'gov' ? { ...l, picks: { ...l.picks, term: 'gone' } } : l)) }
    const match = matchGcLevels(BUILDER, picks(), book)
    expect(match.lines[1]).toMatchObject({ gap: 'no-level', note: 'Elevated sets nothing on this topic. Pick one.' })
  })

  it('opens on the level most topics sit on when the paper lacks their basis, and says so', () => {
    const match = matchGcLevels(BUILDER, picks({ basis: 'lab', topics: { photos: 'std', term: 'gov', talk: 'std' } }), BOOK)
    expect(match.basis).toBe('std')
    expect(match.basisNote).toBe('This paper has no level called Lab grade. The review opens on Standard.')
    // A topic they were not asked starts on that level.
    expect(match.start.badges).toBe('no')
  })

  it('still says a topic of an older revision that neither side has now', () => {
    const match = matchGcLevels(BUILDER, picks({ topics: { photos: 'gov', term: 'gov', talk: 'std', old_topic: 'std' } }), BOOK)
    const old = match.lines.find((l) => l.key === 'old_topic')!
    expect(old).toMatchObject({ label: 'old_topic', gcSays: 'Standard', onPaper: false, gap: 'not-on-paper' })
  })

  it('names a level the builder no longer has by the paper’s name for it', () => {
    const builder: PaperDef = { ...BUILDER, levels: BUILDER.levels.filter((l) => l.id !== 'gov') }
    expect(matchGcLevels(builder, picks(), BOOK).lines[0]!.gcSays).toBe('Elevated')
  })

  it('reads a paper with no levels as every topic unset, never as a guess', () => {
    const match = matchGcLevels(BUILDER, picks(), { ...BOOK, levels: [] })
    expect(match.basis).toBeNull()
    expect(match.start).toEqual({})
    expect(match.basisNote).toBe('This paper has no level called Elevated.')
  })

  it('carries the whole paper off', () => {
    expect(matchGcLevels(BUILDER, picks({ off: true }), BOOK).off).toBe(true)
  })
})

describe('the review’s rows and count', () => {
  const match = matchGcLevels(BUILDER, picks(), BOOK)

  it('draws the two columns, with nothing changed at the start', () => {
    const rows = gcLevelRows(BOOK, match, match.start)
    expect(rows.map((r) => [r.label, r.gcSays, r.onPaperSays, r.changed])).toEqual([
      ['Photos and video', 'Elevated', 'None', false],
      ['How long secrecy lasts', 'Elevated', 'Three years', false],
      ['Talking about the job', 'Standard', 'Crew only', false],
      ['Badges at the gate', 'Not asked', 'A badge', false],
      ['Drones', 'Elevated', 'Not on this paper', false],
    ])
    expect(gcLevelsChanged(BOOK, match, match.start)).toBe(0)
    expect(gcLevelsChangedWords(0)).toEqual({ label: "Changed from the GC's picks", value: 'None' })
  })

  it('marks a level the office moved, and counts it', () => {
    const moved = { ...match.start, talk: 'nobody' }
    expect(gcLevelRows(BOOK, match, moved)[2]).toMatchObject({ onPaperSays: 'Nobody', changed: true })
    expect(gcLevelsChanged(BOOK, match, moved)).toBe(1)
    expect(gcLevelsChangedWords(1).value).toBe('1 topic')
    expect(gcLevelsChangedWords(2).value).toBe('2 topics')
  })

  it('never counts a topic the GC was not asked', () => {
    expect(gcLevelsChanged(BOOK, match, { ...match.start, badges: 'no' })).toBe(0)
  })

  it('counts a topic the office placed where the GC’s pick could not land, and drops its note', () => {
    const lab = matchGcLevels(BUILDER, picks({ topics: { photos: 'lab', term: 'gov', talk: 'std' } }), BOOK)
    expect(gcLevelRows(BOOK, lab, lab.start)[0]).toMatchObject({ onPaperSays: 'Not picked yet', onPaperChoice: null, changed: false, note: 'This paper has no level called Lab grade. Pick one.' })
    const placed = { ...lab.start, photos: 'none' }
    expect(gcLevelRows(BOOK, lab, placed)[0]).toMatchObject({ onPaperSays: 'None', changed: true, note: '' })
    expect(gcLevelsChanged(BOOK, lab, placed)).toBe(1)
  })
})

describe('keepProblem', () => {
  it('lets whole picks be kept', () => {
    const match = matchGcLevels(BUILDER, picks(), BOOK)
    expect(keepProblem(BOOK, match, match.start)).toBeNull()
  })

  it('holds the keep until every topic of the paper is placed', () => {
    const match = matchGcLevels(BUILDER, picks({ topics: { photos: 'lab', term: 'gov', talk: 'std' } }), BOOK)
    expect(keepProblem(BOOK, match, match.start)).toBe('Pick a level for Photos and video first.')
    expect(keepProblem(BOOK, match, { ...match.start, photos: 'ask' })).toBeNull()
  })

  it('holds the keep on a choice the list does not have', () => {
    const match = matchGcLevels(BUILDER, picks(), BOOK)
    expect(keepProblem(BOOK, match, { ...match.start, term: 'forever' })).toBe('Pick a level for How long secrecy lasts first.')
  })

  it('has nothing to keep when the GC switched the paper off', () => {
    const match = matchGcLevels(BUILDER, picks({ off: true }), BOOK)
    expect(keepProblem(BOOK, match, match.start)).toBe(GC_LEVELS_WORDS.off)
  })
})

describe('keptPicks', () => {
  it('keeps one choice for each setting on the list and nothing else', () => {
    expect(keptPicks(BOOK, { photos: 'none', term: 'long', talk: 'crew', badges: 'yes', drones: 'gov', extra: 'x' })).toEqual({ photos: 'none', term: 'long', talk: 'crew', badges: 'yes' })
  })
})

describe('the words', () => {
  it('are plain', () => {
    const match = matchGcLevels(BUILDER, picks({ basis: 'lab', topics: { photos: 'lab', term: 'gov', talk: PAPER_OFF, drones: 'gov', old_topic: 'std' } }), BOOK)
    const said = [GC_LEVELS_WORDS.off, GC_LEVELS_WORDS.noPaper, GC_LEVELS_WORDS.foot, match.basisNote, ...match.lines.map((l) => l.note).filter(Boolean)]
    for (const words of said) expect(plainWordsFailures(words), words).toEqual([])
  })
})
