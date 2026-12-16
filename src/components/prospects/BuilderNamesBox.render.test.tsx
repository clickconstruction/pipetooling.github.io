// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { foldBuilderRows, namesBook, rowOfKey, type BuilderNameAnswerRow } from '../../lib/research/builderNames'
import type { FiledName } from '../../lib/research/builderProfile'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import { renderWithProviders } from '../../test/renderSmokeMocks'

/**
 * A company's profile, the box Filed under with the press that folds a name in (punch list #465, step 6):
 * the names a person folded in with who and when, **Take back** on each, the names offered as likely, the
 * search of the list, and what each press writes. Every name here is made up.
 */
const namesIo = vi.hoisted(() => ({ loadBuilderNameAnswers: vi.fn(), recordBuilderNameAnswers: vi.fn() }))
vi.mock('../../lib/research/builderNamesIo', () => namesIo)

import { BuilderNamesBox } from './BuilderNamesBox'

const row = (key: string, name: string, over: Partial<BuilderRow> = {}): BuilderRow => ({
  key,
  name,
  sample_contact: name,
  kind: null,
  mark: null,
  mark_reason: null,
  mark_by_name: null,
  mark_at: null,
  permits: 1,
  open: 0,
  last_permit_on: '2026-12-01',
  plumber: null,
  plumber_jobs: 0,
  bids: 0,
  won: 0,
  last_bid_on: null,
  ...over,
})
const ROWS = [
  row('brooklinebuild', 'Brookline Build', { permits: 6, open: 2 }),
  row('brooklinebuildtexas', 'Brookline Build Texas', { permits: 4, open: 1 }),
  row('brooklinebuilders', 'Brookline Builders', { permits: 2 }),
  row('harborfitouts', 'Harbor Fitouts', { permits: 9, open: 3 }),
]
const said = (builder_key: string, other_key: string, answer: BuilderNameAnswerRow['answer'], at = '2026-12-07T18:00:00Z'): BuilderNameAnswerRow => ({
  id: `${builder_key}-${other_key}-${at}`,
  builder_key,
  other_key,
  answer,
  name: ROWS.find((r) => r.key === builder_key)?.name ?? builder_key,
  other_name: ROWS.find((r) => r.key === other_key)?.name ?? other_key,
  answered_by: 'u2',
  answered_at: at,
})
const SPELLINGS: FiledName[] = [
  { name: 'Brookline Build', permits: 5, own: true },
  { name: 'Brookline Build LLC', permits: 1, own: false },
]

function draw(answers: BuilderNameAnswerRow[] = [], opts: { ready?: boolean; spellings?: FiledName[]; isMobile?: boolean } = {}) {
  const book = namesBook(answers)
  const rows = foldBuilderRows(ROWS, book)
  const reload = vi.fn()
  const onChanged = vi.fn()
  renderWithProviders(
    <BuilderNamesBox
      row={rowOfKey(rows, 'brooklinebuild') as BuilderRow}
      rows={rows}
      spellings={opts.spellings ?? SPELLINGS}
      names={{ book, ready: opts.ready ?? true, reload }}
      people={new Map([['u2', 'Dana Whitlock']])}
      todayYmd="2026-12-08"
      isMobile={opts.isMobile ?? false}
      onChanged={onChanged}
    />,
  )
  return { reload, onChanged }
}

const box = () => screen.getByRole('region', { name: 'Filed under' })
/** The confirm window's own press. */
const confirm = async (label: string) => fireEvent.click(await within(await screen.findByRole('alertdialog')).findByRole('button', { name: label }))

beforeEach(() => {
  namesIo.loadBuilderNameAnswers.mockReset().mockResolvedValue([])
  namesIo.recordBuilderNameAnswers.mockReset().mockResolvedValue(undefined)
})
afterEach(() => cleanup())

describe('Filed under, before the names are read', () => {
  it('lists the spellings alone, with no press', () => {
    draw([], { ready: false })
    expect(box().textContent).toBe('Filed under2 spellings on their permits are folded into this page.Each count is of the permits this page reads, 6 in all.Brookline Build · this page’s nameon 5 permitsBrookline Build LLCon 1 permitA spelling that is missing here has a page of its own. Search Builders for it.')
    expect(screen.queryByRole('button', { name: 'Fold in another name' })).toBeNull()
  })

  it('says the list’s own count when the page reads fewer permits than Builders counts (finding 1032)', () => {
    // The page read three permits under two spellings. The row on Builders counts six.
    draw([], { ready: false, spellings: [{ name: 'Brookline Build', permits: 2, own: true }, { name: 'Brookline Build LLC', permits: 1, own: false }] })
    const counts = box().querySelector('[data-profile-filed-counts]') as HTMLElement
    expect(counts.textContent).toBe('Each count is of the permits this page reads, 3 in all. Builders counts 6 for them, and the others are not read here.')
    // The two counts are drawn apart from the words.
    expect([...counts.querySelectorAll('[data-value="worked-out"]')].map((v) => v.textContent)).toEqual(['3', '6'])
  })

  it('draws nothing for one spelling and no name folded in', () => {
    draw([], { ready: false, spellings: [SPELLINGS[0] as FiledName] })
    expect(screen.queryByRole('region', { name: 'Filed under' })).toBeNull()
  })
})

describe('Filed under, the press', () => {
  it('draws for one spelling too, so a name the page missed can be folded in', () => {
    draw([], { spellings: [SPELLINGS[0] as FiledName] })
    expect(box().textContent).toBe('Filed underA name that is missing here has a page of its own. Fold it in to count its permits here.Fold in another name')
  })

  it('offers the names that look like this one, with their counts and why, and no other', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    const offers = [...box().querySelectorAll('[data-fold-offer]')].map((e) => e.getAttribute('data-fold-offer'))
    expect(offers).toContain('brooklinebuildtexas')
    expect(offers).not.toContain('harborfitouts')
    const texas = box().querySelector('[data-fold-offer="brooklinebuildtexas"]') as HTMLElement
    expect(texas.textContent).toContain('Brookline Build Texas · 4 permits, 1 open · One name begins the other')
    expect(within(texas).getByRole('button', { name: 'Same company' })).toBeTruthy()
    expect(within(texas).getByRole('button', { name: 'Not them' })).toBeTruthy()
  })

  it('folds a name in after the confirm window, as one row in the page’s name, and reads the names again', async () => {
    const { reload, onChanged } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    fireEvent.click(within(box().querySelector('[data-fold-offer="brooklinebuildtexas"]') as HTMLElement).getByRole('button', { name: 'Same company' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('Is Brookline Build Texas the same company?')
    expect(dialog.textContent).toContain('Brookline Build Texas has 4 permits, 1 open. They will count under Brookline Build, on this page and on the Builders list. You can take it back.')
    expect(namesIo.recordBuilderNameAnswers).not.toHaveBeenCalled()
    await confirm('Fold in Brookline Build Texas')
    await waitFor(() => expect(namesIo.recordBuilderNameAnswers).toHaveBeenCalledWith([{ builderKey: 'brooklinebuild', otherKey: 'brooklinebuildtexas', answer: 'same', name: 'Brookline Build', otherName: 'Brookline Build Texas' }]))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Brookline Build Texas is folded in. Its permits count here now.')).toBeTruthy()
  })

  it('writes nothing when the confirm window is left', async () => {
    const { reload } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    fireEvent.click(within(box().querySelector('[data-fold-offer="brooklinebuildtexas"]') as HTMLElement).getByRole('button', { name: 'Same company' }))
    await confirm('Cancel')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(namesIo.recordBuilderNameAnswers).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps a name apart on Not them with no window, and never offers it again', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    fireEvent.click(within(box().querySelector('[data-fold-offer="brooklinebuildtexas"]') as HTMLElement).getByRole('button', { name: 'Not them' }))
    await waitFor(() => expect(namesIo.recordBuilderNameAnswers).toHaveBeenCalledWith([{ builderKey: 'brooklinebuild', otherKey: 'brooklinebuildtexas', answer: 'not_same', name: 'Brookline Build', otherName: 'Brookline Build Texas' }]))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    cleanup()
    draw([said('brooklinebuild', 'brooklinebuildtexas', 'not_same')])
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    expect(box().querySelector('[data-fold-offer="brooklinebuildtexas"]')).toBeNull()
  })

  it('finds any other name on the list by a search, and says when none matches', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a name on permits' }), { target: { value: 'harb' } })
    const harbor = box().querySelector('[data-fold-offer="harborfitouts"]') as HTMLElement
    expect(harbor.textContent).toContain('Harbor Fitouts · 9 permits, 3 open')
    // A name found by a search was never offered, so there is nothing to refuse.
    expect(within(harbor).queryByRole('button', { name: 'Not them' })).toBeNull()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a name on permits' }), { target: { value: 'zzz' } })
    expect(within(box()).getByText('No name on this list matches. Try fewer letters.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('says why a save failed and keeps the page as it was', async () => {
    namesIo.recordBuilderNameAnswers.mockRejectedValue(new Error('Could not save the answer on the name: the network is down'))
    const { reload } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    fireEvent.click(within(box().querySelector('[data-fold-offer="brooklinebuildtexas"]') as HTMLElement).getByRole('button', { name: 'Not them' }))
    expect(await screen.findByText('Could not save the answer on the name: the network is down')).toBeTruthy()
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('Filed under, a name a person folded in', () => {
  const TIED = [said('brooklinebuild', 'brooklinebuildtexas', 'same')]

  it('lists it with its count, who folded it in and when, and Take back', () => {
    draw(TIED)
    const name = box().querySelector('[data-profile-folded-name="brooklinebuildtexas"]') as HTMLElement
    expect(name.textContent).toBe('Brookline Build Texas · 4 permits, 1 open · Folded in by Dana Whitlock, Dec 7.Take back')
    expect(within(box()).getByText('Folded in on a person’s word')).toBeTruthy()
  })

  it('takes it back after the confirm window, on the pair the tie stands on', async () => {
    const { reload } = draw(TIED)
    fireEvent.click(screen.getByRole('button', { name: 'Take back Brookline Build Texas' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('Brookline Build Texas will stand apart from Brookline Build again, with a page of its own.')
    await confirm('Take Brookline Build Texas back')
    await waitFor(() => expect(namesIo.recordBuilderNameAnswers).toHaveBeenCalledWith([{ builderKey: 'brooklinebuild', otherKey: 'brooklinebuildtexas', answer: 'taken_back', name: 'Brookline Build', otherName: 'Brookline Build Texas' }]))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Brookline Build Texas stands apart again.')).toBeTruthy()
  })

  it('says which other name leaves with it, and undoes every tie of the name', async () => {
    draw([...TIED, said('brooklinebuildtexas', 'brooklinebuilders', 'same', '2026-12-07T19:00:00Z')])
    fireEvent.click(screen.getByRole('button', { name: 'Take back Brookline Build Texas' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('Brookline Builders was tied through it and leaves too.')
    await confirm('Take Brookline Build Texas back')
    await waitFor(() => expect(namesIo.recordBuilderNameAnswers).toHaveBeenCalledTimes(1))
    const written = namesIo.recordBuilderNameAnswers.mock.calls[0]?.[0] as Array<{ builderKey: string; otherKey: string; answer: string }>
    expect(written.map((w) => `${w.builderKey}>${w.otherKey}:${w.answer}`).sort()).toEqual(['brooklinebuild>brooklinebuildtexas:taken_back', 'brooklinebuilders>brooklinebuildtexas:taken_back'])
  })

  it('never offers a name already folded in', () => {
    draw(TIED)
    fireEvent.click(screen.getByRole('button', { name: 'Fold in another name' }))
    expect(box().querySelector('[data-fold-offer="brooklinebuildtexas"]')).toBeNull()
  })

  it('gives every press a finger’s height on a phone', () => {
    draw(TIED, { isMobile: true })
    expect((screen.getByRole('button', { name: 'Take back Brookline Build Texas' }) as HTMLElement).style.minHeight).toBe('44px')
    expect((screen.getByRole('button', { name: 'Fold in another name' }) as HTMLElement).style.minHeight).toBe('44px')
  })
})
