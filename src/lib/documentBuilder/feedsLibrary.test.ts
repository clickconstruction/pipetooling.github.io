import { describe, expect, it } from 'vitest'
import { flowDefFromBook, picksFromFlow } from '../contracts/jobPaperFlow'
import { parseSettingsDef, settingsDefJson, settingsDefProblems, type SettingsDef } from '../contracts/paperSettings'
import { plainWordsFailures } from '../plainWords'
import type { PaperDef } from './documentBuilder'
import { clausesDoor, FEED_OFF_KEY, FEED_WORDS, feedPlan, sameSettingsList, settingsListFromBuilder, type FedPaper } from './feedsLibrary'
import { SECRECY_PAPER_FIXTURE as BUILDER } from './secrecyPaper.fixture'

const ABOUT = { paperId: 'book-1', title: 'Sub NDA', job: 'J2391' }
const fed = (had: SettingsDef | null = null) => settingsListFromBuilder(BUILDER, had)
const paper = (over: Partial<FedPaper> = {}): FedPaper => ({ id: 'book-1', name: 'Sub NDA', revision: 1, settingsDef: fed().def, liveClauses: 0, ...over })

describe('the settings list a builder makes', () => {
  it('is a list the library can save, with nothing either side lacks on a first feed', () => {
    const { def, notes } = fed()
    expect(settingsDefProblems(def)).toEqual([])
    expect(notes).toEqual([])
    // What is written is what is read back: the list survives the database's own shape.
    expect(parseSettingsDef(settingsDefJson(def))).toEqual(parseSettingsDef(settingsDefJson(parseSettingsDef(settingsDefJson(def))!)))
  })

  it('makes a setting a topic and a level a level, under the builder’s own keys', () => {
    const { def } = fed()
    expect(def.settings.map((s) => s.key)).toEqual(BUILDER.topics.map((t) => t.key))
    expect(def.levels.map((l) => l.key)).toEqual(BUILDER.levels.map((l) => l.id))
    for (const level of def.levels) for (const s of def.settings) expect(level.picks[s.key]).toBe(level.key)
  })

  it('gives a topic that can be left out an Off choice first, and a topic in every paper none', () => {
    const { def } = fed()
    const photos = def.settings.find((s) => s.key === 'photos')!
    expect(photos.choices[0]).toMatchObject({ key: FEED_OFF_KEY, out: true })
    expect(photos.choices.slice(1).map((c) => c.key)).toEqual(['std', 'gov', 'mid', 'strict'])
    const term = def.settings.find((s) => s.key === 'term')!
    expect(term.choices.some((c) => c.out)).toBe(false)
  })

  it('makes a topic’s fact a blank that every level fills with its value', () => {
    const { def } = fed()
    expect(def.fields).toEqual([
      { key: 'term_value', label: 'Secrecy lasts', labelEs: '' },
      { key: 'files_value', label: 'Time to return files', labelEs: '' },
      { key: 'report_value', label: 'Time to report a leak', labelEs: '' },
    ])
    const term = def.settings.find((s) => s.key === 'term')!
    expect(term.choices.map((c) => c.fills.term_value)).toEqual(['3 years', '5 years', '7 years', '10 years'])
  })

  it('reads back, through the job’s own bridge, as the walk the builder drew', () => {
    const walk = flowDefFromBook(fed().def, ABOUT)
    expect(walk.levels).toEqual(BUILDER.levels.map((l) => ({ id: l.id, name: l.name, alignedWith: l.alignedWith })))
    expect(walk.notice.title).toBe(BUILDER.notice.title)
    expect(walk.notice.lines).toEqual(BUILDER.notice.lines)
    expect(walk.notice.tick).toBe(BUILDER.notice.tick)
    expect(walk.site.lead).toBe(BUILDER.site.lead)
    expect(walk.site.title).toBe(BUILDER.site.title)
    expect(walk.site.lines).toEqual(BUILDER.site.lines)
    expect(walk.topics.map((t) => t.key)).toEqual(BUILDER.topics.map((t) => t.key))
    for (const topic of BUILDER.topics) {
      const got = walk.topics.find((t) => t.key === topic.key)!
      expect(got.label).toBe(topic.label)
      expect(got.inEveryPaper).toBe(topic.inEveryPaper)
      expect(got.fact).toBe(topic.fact)
      if (!topic.inEveryPaper) expect(got.offSays).toBe(topic.offSays)
      for (const level of BUILDER.levels) {
        const want = topic.levels[level.id]!
        expect(got.levels[level.id]).toEqual({ says: want.says, breach: want.breach, site: want.site, ...(want.blank ? { blank: want.blank } : {}) })
      }
    }
  })

  it('turns what a person picked on the builder into a job’s picks, a level and Off alike', () => {
    const { def } = fed()
    const topics = Object.fromEntries(BUILDER.topics.map((t) => [t.key, 'gov']))
    expect(picksFromFlow(def, { off: false, basis: 'gov', topics })).toEqual(topics)
    expect(picksFromFlow(def, { off: false, basis: 'gov', topics: { ...topics, photos: FEED_OFF_KEY } })).toMatchObject({ photos: FEED_OFF_KEY, term: 'gov' })
  })

  it('keeps the Spanish, a blank typed for a job and a setting the builder has no topic for', () => {
    const first = fed().def
    const had: SettingsDef = {
      ...first,
      settings: [
        ...first.settings.map((s) => (s.key === 'photos' ? { ...s, labelEs: 'Fotos', choices: s.choices.map((c) => (c.key === 'gov' ? { ...c, saysEs: 'Dicho en español.', breachEs: ['Una línea.'] } : c)) } : s)),
        { key: 'badge', label: 'Badges', labelEs: '', choices: [{ key: 'none', label: 'None', labelEs: '', says: 'No badge.', saysEs: '', out: false, fills: {}, fillsEs: {} }, { key: 'worn', label: 'Worn', labelEs: '', says: 'A badge is worn.', saysEs: '', out: false, fills: {}, fillsEs: {} }] },
      ],
      fields: [...first.fields, { key: 'site_name', label: 'The site', labelEs: 'El sitio' }],
      levels: first.levels.map((l) => ({ ...l, labelEs: `${l.label} (es)`, picks: { ...l.picks, badge: l.key === 'strict' ? 'worn' : 'none' } })),
    }
    const { def, notes } = settingsListFromBuilder(BUILDER, had)
    expect(settingsDefProblems(def)).toEqual([])
    const photos = def.settings.find((s) => s.key === 'photos')!
    expect(photos.labelEs).toBe('Fotos')
    expect(photos.choices.find((c) => c.key === 'gov')).toMatchObject({ saysEs: 'Dicho en español.', breachEs: ['Una línea.'] })
    expect(def.fields.find((f) => f.key === 'site_name')).toEqual({ key: 'site_name', label: 'The site', labelEs: 'El sitio' })
    expect(def.settings[def.settings.length - 1]!.key).toBe('badge')
    expect(def.levels.find((l) => l.key === 'strict')!.picks.badge).toBe('worn')
    expect(def.levels.find((l) => l.key === 'std')!).toMatchObject({ labelEs: 'Standard (es)' })
    expect(notes).toEqual(["Badges is on the library's list, and the builder has no topic for it. It is kept as it is."])
    // A second feed of the same builder changes nothing.
    expect(sameSettingsList(settingsListFromBuilder(BUILDER, def).def, def)).toBe(true)
  })

  it('says what the list held that the builder no longer has', () => {
    const first = fed().def
    const had: SettingsDef = {
      ...first,
      settings: first.settings.map((s) => (s.key === 'devices' ? { ...s, choices: [...s.choices, { key: 'vault', label: 'Vault', labelEs: '', says: 'Kept in a vault.', saysEs: '', out: false, fills: {}, fillsEs: {} }] } : s)),
      levels: [...first.levels, { key: 'max', label: 'Maximum', labelEs: '', alignedWith: '', alignedWithEs: '', picks: Object.fromEntries(first.settings.map((s) => [s.key, 'strict'])) }],
    }
    const { def, notes } = settingsListFromBuilder(BUILDER, had)
    expect(def.levels.map((l) => l.key)).toEqual(['std', 'gov', 'mid', 'strict'])
    expect(def.settings.find((s) => s.key === 'devices')!.choices.some((c) => c.key === 'vault')).toBe(false)
    const devices = BUILDER.topics.find((t) => t.key === 'devices')!.label
    expect(notes).toEqual([`${devices} had the choice Vault, which is not a level of the builder. It leaves the list.`, 'The level Maximum is not a level of the builder. It leaves the list.'])
  })

  it('leaves a fact out, and says so, when a level has no value for it', () => {
    const builder: PaperDef = { ...BUILDER, topics: BUILDER.topics.map((t) => (t.key === 'term' ? { ...t, levels: { ...t.levels, gov: { ...t.levels.gov!, blank: '' } } } : t)) }
    const { def, notes } = settingsListFromBuilder(builder, null)
    expect(def.fields.some((f) => f.key === 'term_value')).toBe(false)
    expect(notes).toEqual([`${BUILDER.topics.find((t) => t.key === 'term')!.label} names a fact, and a level has no value for it. The fact is left out.`])
  })
})

describe('what the press will do', () => {
  it('waits on a publish', () => {
    expect(feedPlan({ published: null, papers: [] })).toEqual({ kind: 'unpublished' })
  })

  it('makes a paper when no library paper is fed yet', () => {
    const plan = feedPlan({ published: BUILDER, papers: [] })
    expect(plan.kind).toBe('make')
    if (plan.kind === 'make') expect(plan.def.settings).toHaveLength(BUILDER.topics.length)
  })

  it('moves the words when the paper’s list differs, and a paper with no list yet takes one', () => {
    const changed: PaperDef = { ...BUILDER, levels: BUILDER.levels.map((l) => (l.id === 'gov' ? { ...l, name: 'Raised' } : l)) }
    expect(feedPlan({ published: changed, papers: [paper()] }).kind).toBe('move')
    // A first press that made the paper and then lost its second write leaves a paper with no list: the next press mends it.
    expect(feedPlan({ published: BUILDER, papers: [paper({ settingsDef: null })] }).kind).toBe('move')
  })

  it('has nothing to move when the paper holds the published words', () => {
    expect(feedPlan({ published: BUILDER, papers: [paper()] })).toEqual({ kind: 'same', paper: paper() })
  })

  it('stops, in words, on two papers, on a level named off and on a list the library would refuse', () => {
    expect(feedPlan({ published: BUILDER, papers: [paper(), paper({ id: 'book-2', name: 'Sub NDA, a copy' })] })).toEqual({ kind: 'two', names: ['Sub NDA', 'Sub NDA, a copy'] })
    const offLevel: PaperDef = { ...BUILDER, levels: BUILDER.levels.map((l) => (l.id === 'std' ? { ...l, id: FEED_OFF_KEY } : l)), topics: BUILDER.topics.map((t) => ({ ...t, levels: Object.fromEntries(Object.entries(t.levels).map(([k, v]) => [k === 'std' ? FEED_OFF_KEY : k, v])) })) }
    const off = feedPlan({ published: offLevel, papers: [] })
    expect(off.kind).toBe('problems')
    if (off.kind === 'problems') expect(off.problems[0]).toBe("A level cannot have the id off. That is the slider's own Off.")
    const long: PaperDef = { ...BUILDER, levels: BUILDER.levels.map((l) => (l.id === 'std' ? { ...l, alignedWith: 'x'.repeat(401) } : l)) }
    const tooLong = feedPlan({ published: long, papers: [] })
    expect(tooLong.kind).toBe('problems')
    if (tooLong.kind === 'problems') expect(tooLong.problems).toEqual(['A name or a line holds at most 400 characters.'])
  })
})

describe('the words of the card', () => {
  it('read plainly', () => {
    const lines = [FEED_WORDS.lead, FEED_WORDS.unpublished, FEED_WORDS.noPacket, FEED_WORDS.problems, FEED_WORDS.make('Sub NDA'), FEED_WORDS.same, FEED_WORDS.move, FEED_WORDS.noClause, FEED_WORDS.made('Sub NDA'), FEED_WORDS.moved('Sub NDA'), FEED_WORDS.failed]
    for (const line of lines) expect(plainWordsFailures(line)).toEqual([])
  })

  it('names where a paper’s own words are typed, and opens that paper there', () => {
    expect(FEED_WORDS.noClause).toContain('Contracts and clauses')
    expect(clausesDoor('abc')).toBe('/settings?tab=settings-clauses#settings-clause-paper-abc')
  })
})
