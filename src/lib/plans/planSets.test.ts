import { describe, expect, it } from 'vitest'
import {
  addSetPressWords,
  asBuiltLineWords,
  buildingFromLine,
  buildJobPlansView,
  compareSets,
  defaultAsBuiltName,
  defaultSetName,
  emptyNewSetDraft,
  isDrawingSet,
  jobShortLabel,
  newSetDraftProblem,
  otherPlansNotice,
  partNameForJob,
  type PlanPartRow,
  type PlanSetRow,
  currentSetFoldWords,
  setLineWords,
  shortDayWords,
} from './planSets'

import { SHEET_COUNT_PROBLEM, setRowDayWords, setRowLineWords, sheetCountOf, sheetCountWords } from './planSets'

function set(over: Partial<PlanSetRow> & { id: string }): PlanSetRow {
  return {
    part_id: 'p1',
    name: 'Issued set',
    kind: 'issued',
    source: 'gc',
    dated: null,
    came_at: '2026-10-01T12:00:00Z',
    memo: '',
    link: 'https://drive.google.com/drive/folders/abc',
    replaces_set_id: null,
    marks_up_set_id: null,
    job_id: null,
    file_name: null,
    file_size: null,
    file_count: null,
    checked_at: null,
    check_note: null, owed: false, ask_lane: null, ask_request_id: null,
    created_by: null,
    created_at: '2026-10-01T12:00:00Z',
    updated_at: '2026-10-01T12:00:00Z',
    ...over,
  }
}

const part: PlanPartRow = { id: 'p1', development_id: null, job_id: 'j1', name: 'Harlow Ranch gas test', position: 0, current_set_id: 's2', current_set_by: 'u1', current_set_at: '2026-10-20T15:00:00Z', created_by: 'u1', created_at: '2026-10-01T12:00:00Z', updated_at: '2026-10-20T15:00:00Z' }

describe('buildJobPlansView', () => {
  const issued = set({ id: 's1', dated: '2026-08-11' })
  const permit = set({ id: 's2', name: 'Permit set', kind: 'permit', dated: '2026-10-14', replaces_set_id: 's1', came_at: '2026-10-20T15:00:00Z' })
  const asBuilt = set({ id: 's3', name: 'As-built · JP9003 · 2026-11-01', kind: 'as_built', source: 'ours', marks_up_set_id: 's2', job_id: 'j1', came_at: '2026-11-01T18:00:00Z' })
  const other = set({ id: 'x1', part_id: 'p9' })

  it('finds the current set, the one it replaced, the older sets and our as-builts', () => {
    const v = buildJobPlansView(part, [issued, asBuilt, permit, other])
    expect(v.current?.id).toBe('s2')
    expect(v.replaced?.id).toBe('s1')
    expect(v.older.map((s) => s.id)).toEqual(['s1'])
    expect(v.asBuilts.map((s) => s.id)).toEqual(['s3'])
  })

  it('never reads a paper on the part as a set', () => {
    const spec = set({ id: 'p-spec', name: 'Spec book', kind: 'spec', source: 'supplier', marks_up_set_id: 's2' })
    const v = buildJobPlansView(part, [issued, permit, spec])
    expect(v.current?.id).toBe('s2')
    expect(v.older.map((s) => s.id)).toEqual(['s1'])
    expect(v.asBuilts).toEqual([])
    expect([isDrawingSet({ kind: 'as_built' }), isDrawingSet({ kind: 'addendum' }), isDrawingSet({ kind: 'spec' }), isDrawingSet({ kind: 'task_list' })]).toEqual([true, true, false, false])
  })

  it('reads as nothing with no part, and with no current set lists every plain set as older', () => {
    expect(buildJobPlansView(null, [issued])).toEqual({ part: null, current: null, replaced: null, older: [], asBuilts: [] })
    const v = buildJobPlansView({ ...part, current_set_id: null }, [issued, permit])
    expect(v.current).toBeNull()
    expect(v.older.map((s) => s.id)).toEqual(['s2', 's1'])
  })

  it('orders newest dated first, undated after, the latest to come first among equals', () => {
    const a = set({ id: 'a', dated: '2026-09-01' })
    const b = set({ id: 'b', dated: null, came_at: '2026-10-05T00:00:00Z' })
    const c = set({ id: 'c', dated: '2026-10-01' })
    const d = set({ id: 'd', dated: null, came_at: '2026-10-09T00:00:00Z' })
    expect([a, b, c, d].sort(compareSets).map((s) => s.id)).toEqual(['c', 'a', 'd', 'b'])
  })
})

describe('the words', () => {
  it('writes a set’s line from its kind, source and date', () => {
    expect(setLineWords(set({ id: 's', kind: 'permit', source: 'gc', dated: '2026-10-14' }))).toBe('Permit set · the GC · dated Oct 14, 2026')
    expect(setLineWords(set({ id: 's', kind: 'assembled', source: 'ours', dated: null, came_at: '2026-10-30T12:00:00Z' }))).toMatch(/^Assembled set · ours · came Oct 30$/)
    expect(setLineWords(set({ id: 's', source: 'architect' }))).toContain('the architect')
    // The crew's Plans fold (punch list #355): the kind and the day it came, short enough to share the fold's line.
    expect(currentSetFoldWords(set({ id: 's', kind: 'permit', came_at: '2026-10-20T12:00:00Z' }))).toBe('Permit set · came Oct 20')
    expect(currentSetFoldWords(null)).toBe('none yet')
  })

  it('writes the line under Building from, and nothing with no current set', () => {
    const v = buildJobPlansView(part, [set({ id: 's1' }), set({ id: 's2', name: 'Permit set', replaces_set_id: 's1' })])
    expect(buildingFromLine(v, 'Taunya')).toBe('replaced Issued set on Oct 20 · set by Taunya')
    expect(buildingFromLine(v, null)).toBe('replaced Issued set on Oct 20')
    expect(buildingFromLine({ part, current: v.current, replaced: null }, null)).toBeNull()
    expect(buildingFromLine({ part: null, current: null, replaced: null }, 'Taunya')).toBeNull()
  })

  it('writes an as-built’s line with who made it and what it marks up', () => {
    const sets = [set({ id: 's2', name: 'Permit set' })]
    expect(asBuiltLineWords(set({ id: 'a', came_at: '2026-11-01T18:00:00Z', marks_up_set_id: 's2' }), 'Malachi', sets)).toBe('Nov 1 · Malachi · marks up Permit set')
    expect(asBuiltLineWords(set({ id: 'a', came_at: '2026-11-01T18:00:00Z', marks_up_set_id: null }), null, sets)).toBe('Nov 1')
  })

  it('says when another part of the site carries a set, naming the parts, and nothing when none does', () => {
    const parts = [
      { id: 'p1', name: 'Bunker', hasSet: true },
      { id: 'p2', name: 'Lodge', hasSet: true },
      { id: 'p3', name: 'ATV building', hasSet: false },
    ]
    expect(otherPlansNotice({ developmentName: 'Quail Ridge', myPartId: 'p1', parts })).toBe('Quail Ridge has plans on another part of the site: Lodge. A set on another part may touch this job.')
    expect(otherPlansNotice({ developmentName: 'Quail Ridge', myPartId: null, parts })).toBe('Quail Ridge has plans on 2 other parts of the site: Bunker and Lodge. A set on another part may touch this job.')
    expect(otherPlansNotice({ developmentName: null, myPartId: 'p1', parts: [{ id: 'p2', name: 'Lodge', hasSet: true }, { id: 'p3', name: 'Pool house', hasSet: true }, { id: 'p4', name: 'Barn', hasSet: true }] })).toBe(
      'This site has plans on 3 other parts of the site: Lodge, Pool house and Barn. A set on another part may touch this job.',
    )
    expect(otherPlansNotice({ developmentName: 'Quail Ridge', myPartId: 'p1', parts: [parts[0]!, parts[2]!] })).toBeNull()
  })

  it('names the press by whether a set is current', () => {
    expect(addSetPressWords(null)).toEqual({ makeCurrent: 'Add the set', keep: null })
    expect(addSetPressWords({ name: 'Issued set' })).toEqual({ makeCurrent: 'Add the set and build from it', keep: 'Add it, keep Issued set current' })
  })

  it('reads a day from a stamp or a civil date', () => {
    expect(shortDayWords('2026-10-20')).toBe('Oct 20')
    expect(shortDayWords(null)).toBe('')
    expect(shortDayWords('not a day')).toBe('')
  })

  it("leads an older-sets row with the date on the sheets, else the day it came, and keeps the date out of its line", () => {
    const dated = set({ id: 's', kind: 'revised', source: 'architect', dated: '2026-08-11', came_at: '2026-08-28T12:00:00Z' })
    expect(setRowDayWords(dated)).toBe('Aug 11, 2026')
    expect(setRowLineWords(dated)).toBe('Revised set · the architect')
    const undated = set({ id: 's', kind: 'assembled', source: 'ours', dated: null, came_at: '2026-10-30T12:00:00Z' })
    expect(setRowDayWords(undated)).toBe('came Oct 30, 2026')
    expect(setRowLineWords(undated)).toBe('Assembled set · ours')
    expect(setRowDayWords(set({ id: 's', dated: 'not a day', came_at: 'nor this' }))).toBe('')
    expect(setRowDayWords(set({ id: 's', dated: null, came_at: '2025-12-30' }))).toBe('came Dec 30, 2025')
  })
})

describe('a new set', () => {
  it('needs a name, a link that starts with https when given, and a day that reads as one', () => {
    const d = emptyNewSetDraft('addendum')
    expect(d.source).toBe('gc')
    expect(emptyNewSetDraft('as_built').source).toBe('ours')
    expect(newSetDraftProblem(d)).toBe('Give the set a name.')
    expect(newSetDraftProblem({ ...d, name: 'Addendum 1', link: 'drive.google.com/x' })).toMatch(/^Paste the set’s link/)
    expect(newSetDraftProblem({ ...d, name: 'Addendum 1', dated: '10/14/2026' })).toMatch(/reads as a day/)
    expect(newSetDraftProblem({ ...d, name: 'Addendum 1' })).toBeNull()
    expect(newSetDraftProblem({ ...d, name: 'Addendum 1', link: 'https://drive.google.com/x', dated: '2026-10-14' })).toBeNull()
  })

  it('starts a numbered kind at the next number and a plain kind at its label', () => {
    const existing = [set({ id: '1', name: 'Addendum 1' }), set({ id: '2', name: 'Issued set' })]
    expect(defaultSetName('addendum', existing)).toBe('Addendum 2')
    expect(defaultSetName('bulletin', existing)).toBe('Bulletin 1')
    expect(defaultSetName('permit', existing)).toBe('Permit set')
    expect(defaultSetName('issued', existing)).toBe('Issued set 2')
    expect(defaultAsBuiltName('JP9003', '2026-11-01')).toBe('As-built · JP9003 · 2026-11-01')
  })

  it('labels the job by its number, else its name, and names its own part after it', () => {
    expect(jobShortLabel({ click_number: '9003', job_name: 'Harlow Ranch gas test' })).toBe('JP9003')
    expect(jobShortLabel({ click_number: '', hcp_number: 'HCP-9', job_name: 'x' })).toBe('HCP-9')
    expect(jobShortLabel({ job_name: 'Harlow Ranch gas test' })).toBe('Harlow Ranch gas test')
    expect(jobShortLabel({})).toBe('this job')
    expect(partNameForJob({ job_name: '  Harlow Ranch gas test ', click_number: '9003' })).toBe('Harlow Ranch gas test')
    expect(partNameForJob({ job_name: '', click_number: '9003' })).toBe('JP9003')
  })
})

describe('a set’s sheet count (punch list #367)', () => {
  it('reads a typed count as a whole number, with or without a comma, and nothing else', () => {
    expect(sheetCountOf('64')).toBe(64)
    expect(sheetCountOf(' 1,204 ')).toBe(1204)
    expect(sheetCountOf('0')).toBe(0)
    expect(sheetCountOf('')).toBeNull()
    expect(sheetCountOf(undefined)).toBeNull()
    expect(sheetCountOf('sixty')).toBeNull()
    expect(sheetCountOf('6.5')).toBeNull()
    expect(sheetCountOf('-3')).toBeNull()
    expect(sheetCountOf('100001')).toBeNull()
  })
  it('says a count in words, and nothing when nobody counted', () => {
    expect(sheetCountWords(64)).toBe('64 sheets')
    expect(sheetCountWords(1)).toBe('1 sheet')
    expect(sheetCountWords(1204)).toBe('1,204 sheets')
    expect(sheetCountWords(null)).toBe('')
  })
  it('lets a new set save with no count and names what is wrong with one that is not a number', () => {
    const draft = { ...emptyNewSetDraft('issued'), name: 'Issued set' }
    expect(newSetDraftProblem(draft)).toBeNull()
    expect(newSetDraftProblem({ ...draft, sheets: '64' })).toBeNull()
    expect(newSetDraftProblem({ ...draft, sheets: 'lots' })).toBe(SHEET_COUNT_PROBLEM)
  })
})
