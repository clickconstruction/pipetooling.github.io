import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { pickablePapers, type BookPaperRow } from './jobPapers'
import { JOB_PICK_WORDS, jobPaperPick, jobPickFacts } from './jobPaperPick'

const BUILT = '11111111-1111-4111-8111-111111111111'

/** Made-up entries with placeholder words. No real paper and no real name. */
const row = (id: string, name: string, over: Partial<BookPaperRow> = {}): BookPaperRow => ({ id, document_name: name, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', audience: 'staff', ...over }) as BookPaperRow

const LIBRARY: BookPaperRow[] = [
  row(BUILT, 'Sample secrecy paper', { settings_def: { fields: [] }, revision: 4, read_revision: 4, packet: 'Site papers', book_body_html: null }),
  row('kept-1', 'Sample secrecy paper, Elevated', { tags: ['secrecy', `kept-from:${BUILT}`, 'kept-revision:4', 'kept-level:Elevated'], packet: 'Site papers' }),
  row('kept-2', 'Sample secrecy paper, Strict', { tags: ['secrecy', `kept-from:${BUILT}`, 'kept-revision:3', 'kept-level:Strict'], packet: 'Site papers' }),
  row('hand', 'Site secrecy paper, by hand', { tags: ['secrecy', 'larkspur'], packet: 'Staff papers' }),
  row('o-1', 'Alpha rules', { packet: 'Sub papers' }),
  row('o-2', 'Bravo rules', { packet: 'Sub papers' }),
  row('o-3', 'Charlie rules', { packet: 'Sub papers' }),
  row('o-4', 'Delta rules', { packet: 'Sub papers' }),
  row('o-5', 'Echo rules', { packet: 'Sub papers' }),
  row('o-6', 'Foxtrot rules', { packet: 'Staff papers' }),
  row('f-1', 'Sample tax form', { form_template_id: 'ft-1', book_body_html: null, packet: 'Sub papers' }),
  row('f-2', 'Sample GC form', { form_template_id: 'ft-2', book_body_html: null }),
]
const pickable = pickablePapers(LIBRARY, [])

describe('a long list', () => {
  const pick = jobPaperPick({ pickable, book: LIBRARY })

  it('gets the find box and heads, the secrecy agreements first', () => {
    expect(pick.findBox).toBe(true)
    expect(pick.heads).toBe(true)
    expect(pick.groups.map((g) => `${g.title} ${g.total}`)).toEqual(['Secrecy agreements 3', 'Built from settings 1', 'Other papers 6', 'Forms 2'])
  })

  it('shows four of the other papers and folds the forms, each behind a press that says its count', () => {
    const other = pick.groups.find((g) => g.key === 'other')!
    expect(other.rows.map((r) => r.paper.paperName)).toEqual(['Alpha rules', 'Bravo rules', 'Charlie rules', 'Delta rules'])
    expect(other.more).toBe('Show 2 more')
    const forms = pick.groups.find((g) => g.key === 'forms')!
    expect(forms.rows).toEqual([])
    expect(forms.more).toBe('Show 2 forms')
  })

  it('opens a group whose press was used', () => {
    const opened = jobPaperPick({ pickable, book: LIBRARY, opened: ['other', 'forms'] })
    expect(opened.groups.find((g) => g.key === 'other')!.rows).toHaveLength(6)
    expect(opened.groups.find((g) => g.key === 'forms')!.more).toBeNull()
  })

  it('never leaves one paper alone behind a press', () => {
    const five = pickable.filter((p) => p.paperName !== 'Foxtrot rules')
    const other = jobPaperPick({ pickable: five, book: LIBRARY }).groups.find((g) => g.key === 'other')!
    expect(other.rows).toHaveLength(5)
    expect(other.more).toBeNull()
  })
})

describe('the find box', () => {
  const find = (typed: string) => jobPaperPick({ pickable, book: LIBRARY, typed })
  const names = (typed: string) => find(typed).groups.flatMap((g) => g.rows.map((r) => r.paper.paperName))

  it('finds by the name, every word of it, without case', () => {
    expect(names('RULES alpha')).toEqual(['Alpha rules'])
  })

  it('finds by the packet, and folds nothing while words are typed', () => {
    expect(names('sub papers')).toEqual(['Alpha rules', 'Bravo rules', 'Charlie rules', 'Delta rules', 'Echo rules', 'Sample tax form'])
    expect(find('sub papers').groups.every((g) => g.more == null)).toBe(true)
  })

  it('finds by a tag the office typed, by the tick, and by a kept paper’s level', () => {
    expect(names('larkspur')).toEqual(['Site secrecy paper, by hand'])
    expect(names('secrecy agreement')).toEqual(['Sample secrecy paper, Elevated', 'Sample secrecy paper, Strict', 'Site secrecy paper, by hand'])
    expect(names('strict')).toEqual(['Sample secrecy paper, Strict'])
  })

  it('does not find by the line a kept paper wrote about itself', () => {
    expect(names(BUILT)).toEqual([])
    expect(names('kept-level')).toEqual([])
  })

  it('counts what it keeps', () => {
    expect([find('rules').kept, find('rules').total]).toEqual([6, 12])
    expect(find('zzzz').groups).toEqual([])
  })
})

describe('the line of facts', () => {
  const facts = (name: string) => jobPickFacts(pickable.find((p) => p.paperName === name)!, LIBRARY.find((d) => d.document_name === name), LIBRARY)

  it('says the packet and what a kept paper was made from, a read in green and no word of a read not given (punch list #457)', () => {
    expect(facts('Sample secrecy paper, Elevated')).toEqual({ facts: 'Site papers · Made from Sample secrecy paper, revision 4, at Elevated. Read by an attorney.', tone: 'read' })
    // Ticked Secrecy agreement and not read: the line ends on where the words came from, with no colour.
    expect(facts('Sample secrecy paper, Strict')).toEqual({ facts: 'Site papers · Made from Sample secrecy paper, revision 3, at Strict.', tone: null })
  })

  it('still says Not yet read by an attorney on a kept paper that is not ticked Secrecy agreement', () => {
    const unticked = LIBRARY.map((d) => (d.id === 'kept-2' ? ({ ...d, tags: (d.tags ?? []).filter((t) => t !== 'secrecy') } as BookPaperRow) : d))
    const p = pickable.find((x) => x.paperName === 'Sample secrecy paper, Strict')!
    expect(jobPickFacts(p, unticked.find((d) => d.id === 'kept-2'), unticked)).toEqual({ facts: 'Site papers · Made from Sample secrecy paper, revision 3, at Strict. Not yet read by an attorney.', tone: 'unread' })
  })

  it('says a built paper’s revision and nothing of an attorney, read or not (punch list #456)', () => {
    expect(facts('Sample secrecy paper')).toEqual({ facts: 'Site papers · Built from settings. Pick it to set this job’s settings. Revision 4.', tone: null })
    const unread = { ...LIBRARY.find((d) => d.document_name === 'Sample secrecy paper')!, read_revision: null }
    expect(jobPickFacts(pickable.find((p) => p.paperName === 'Sample secrecy paper')!, unread, LIBRARY)).toEqual({ facts: 'Site papers · Built from settings. Pick it to set this job’s settings. Revision 4.', tone: null })
  })

  it('keeps the old words where no packet is known', () => {
    expect(facts('Sample GC form').facts).toBe('A form from the Contract library')
    expect(facts('Sample tax form').facts).toBe('Sub papers · A form')
    expect(facts('Alpha rules').facts).toBe('Sub papers')
    expect(jobPickFacts(pickable.find((p) => p.paperName === 'Alpha rules')!, undefined, LIBRARY).facts).toBe('From the Contract library')
  })
})

describe('a short list', () => {
  it('stays one list by name: no box, no heads, nothing folded, nothing found away', () => {
    const few = pickable.filter((p) => ['Alpha rules', 'Sample tax form', 'Site secrecy paper, by hand'].includes(p.paperName))
    const pick = jobPaperPick({ pickable: few, book: LIBRARY, typed: 'alpha' })
    expect([pick.findBox, pick.heads]).toEqual([false, false])
    expect(pick.groups).toHaveLength(1)
    expect(pick.groups[0]!.rows.map((r) => r.paper.paperName)).toEqual(['Alpha rules', 'Sample tax form', 'Site secrecy paper, by hand'])
    expect(pick.groups[0]!.more).toBeNull()
    expect(jobPaperPick({ pickable: [], book: LIBRARY }).groups).toEqual([])
  })
})

it('speaks plain words', () => {
  expect(plainWordsFailures(JOB_PICK_WORDS.find)).toEqual([])
  expect(plainWordsFailures(JOB_PICK_WORDS.formsHint)).toEqual([])
})
