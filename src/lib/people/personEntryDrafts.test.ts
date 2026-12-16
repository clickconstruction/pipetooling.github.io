/**
 * The entry composer's draft stays with the person it was started on (punch list #315, the audit). Made-up people.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { entryDraftHoldsWork, parkEntryDraft, parkedEntryDraftWords, takeEntryDraft, type EntryDraft, type ParkedEntryDrafts } from './personEntryDrafts'

type D = EntryDraft<string, string[], string>
const FRESH: D = { open: false, date: '2026-11-29', source: 'conversation', content: '', files: [], mark: [], targets: [] }
const draft = (over: Partial<D> = {}): D => ({ ...FRESH, open: true, ...over })
const NONE: ParkedEntryDrafts<string, string[], string> = new Map()

describe('the entry composer’s draft, kept with its person', () => {
  it('a draft holds work when it has typed words, a file or a pick, and an open empty composer holds none', () => {
    expect(entryDraftHoldsWork(draft())).toBe(false)
    expect(entryDraftHoldsWork(draft({ content: '   ' }))).toBe(false)
    expect(entryDraftHoldsWork(draft({ content: 'Late on the 3rd.' }))).toBe(true)
    expect(entryDraftHoldsWork(draft({ files: ['scan.pdf'] }))).toBe(true)
    expect(entryDraftHoldsWork(draft({ targets: ['e1'] }))).toBe(true)
  })

  it('typed words are set aside under their person, and the next person’s file opens on a fresh composer', () => {
    const kept = parkEntryDraft(NONE, 'p-pat', 'Pat Doe', draft({ content: 'Late on the 3rd.', date: '2026-11-03', source: 'review', mark: ['t1'] }))
    const other = takeEntryDraft(kept, 'p-sam', FRESH)
    expect(other.draft).toBe(FRESH)
    // Pat's words are still kept while Sam's file is open.
    expect(other.kept.get('p-pat')?.content).toBe('Late on the 3rd.')
  })

  it('the person’s file hands the draft back whole, and it is no longer kept', () => {
    const kept = parkEntryDraft(NONE, 'p-pat', 'Pat Doe', draft({ content: 'Late on the 3rd.', date: '2026-11-03', source: 'review', files: ['scan.pdf'], mark: ['t1'], targets: ['e1'] }))
    const back = takeEntryDraft(kept, 'p-pat', FRESH)
    expect(back.draft).toEqual({ open: true, date: '2026-11-03', source: 'review', content: 'Late on the 3rd.', files: ['scan.pdf'], mark: ['t1'], targets: ['e1'] })
    expect(back.kept.size).toBe(0)
    // The map handed in is never changed.
    expect(kept.size).toBe(1)
  })

  it('a composer left empty is not kept, and it takes an older draft of that person with it', () => {
    expect(parkEntryDraft(NONE, 'p-pat', 'Pat Doe', draft()).size).toBe(0)
    const kept = parkEntryDraft(NONE, 'p-pat', 'Pat Doe', draft({ content: 'Late.' }))
    expect(parkEntryDraft(kept, 'p-pat', 'Pat Doe', draft()).size).toBe(0)
  })

  it('a file says when a draft waits on another person’s file, by name, and says nothing of its own', () => {
    const one = parkEntryDraft(NONE, 'p-pat', 'Pat Doe', draft({ content: 'Late.' }))
    expect(parkedEntryDraftWords(NONE, 'p-sam')).toBeNull()
    expect(plainSentence(parkedEntryDraftWords(one, 'p-sam') ?? '')).toBe('An entry you started on Pat Doe’s file is kept there.')
    // The name is a value, drawn apart from the words.
    expect(sentenceParts(parkedEntryDraftWords(one, 'p-sam') ?? '').filter((p) => typeof p !== 'string')).toEqual([{ kind: 'person', text: 'Pat Doe' }])
    expect(parkedEntryDraftWords(one, 'p-pat')).toBeNull()
    const two = parkEntryDraft(one, 'p-lee', 'Lee Roe', draft({ files: ['scan.pdf'] }))
    expect(plainSentence(parkedEntryDraftWords(two, 'p-sam') ?? '')).toBe('Entries you started on 2 other files are kept there.')
    expect(parkedEntryDraftWords(parkEntryDraft(NONE, 'p-x', ' ', draft({ content: 'x' })), 'p-sam')).toBe('An entry you started on another file is kept there.')
  })
})
