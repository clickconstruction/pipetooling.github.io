// @vitest-environment jsdom
/**
 * **Build a paper from settings** (punch list #451), over a fake of its reads and its one write: the walk is the
 * builder's own, for a site; before the press a person reads the level and whether an attorney read that revision;
 * a paper already kept at the level is offered first; **Keep these words as a paper** writes the builder's words as
 * plain words and hands the new paper back. Made-up names, placeholder clauses.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeptPaperIo } from '../../lib/contracts/keptPaperIo'
import { DEMO_BUILT_ID, demoBuilt, demoBuiltRow, demoKeptRow } from '../../test/fixtures/keptPaperDemo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { KeptPaperBuilderWindow } from './KeptPaperBuilderWindow'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})

function fakeIo(over: Partial<KeptPaperIo> = {}): KeptPaperIo {
  return {
    readBuilt: vi.fn(async () => demoBuilt()),
    readPackets: vi.fn(async () => [{ id: 'pk1', name: 'ZZ Test papers' }, { id: 'pk2', name: 'Job papers (test only)' }]),
    keep: vi.fn(async () => 'kept-new'),
    ...over,
  }
}
const pressNext = () => fireEvent.click(screen.getByRole('button', { name: /^Next/ }))
/** From the basis, with the first level picked, to the review. */
function walkToReview() {
  pressNext() // the site
  pressNext() // photos
  pressNext() // the term
  pressNext() // the review
}
const keepPress = () => screen.getByRole('button', { name: 'Keep these words as a paper' }) as HTMLButtonElement
/** Type a blank of the site's in its own field, and keep it with Enter, as a person does. */
function typeBlank(label: string, value: string) {
  const box = screen.getByLabelText(label)
  fireEvent.change(box, { target: { value } })
  fireEvent.keyDown(box, { key: 'Enter' })
}

afterEach(() => cleanup())

describe('KeptPaperBuilderWindow', () => {
  it('walks the builder for the site, says the level and that no attorney has read it, and keeps the words as a plain paper', async () => {
    const io = fakeIo()
    const onKept = vi.fn()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={onKept} io={io} />)
    expect(await screen.findByRole('dialog', { name: 'Build a paper from settings' })).toBeTruthy()
    // One built paper is the paper: no pick is asked. The walk is the site's.
    expect(await screen.findByText('Pick the level this site’s paper should express.')).toBeTruthy()
    expect(io.readBuilt).toHaveBeenCalledWith(DEMO_BUILT_ID)
    walkToReview()
    const review = screen.getByTestId('kept-paper-review')
    // This list has no notice, so no box was ticked and the review does not say one was.
    expect(screen.getByRole('dialog').textContent).not.toContain('You ticked the disclaimer')
    // The blank no choice fills holds the press, and its note goes to the blank.
    expect(keepPress().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Type The protected party first.' }))
    expect(document.activeElement).toBe(screen.getByLabelText('The protected party'))
    // Fill in and read: the paper is drawn before the blank is typed, and says what is still to type, where it goes.
    const words = within(review).getByTestId('kept-paper-words')
    expect(within(review).getByText('The paper as they will read it')).toBeTruthy()
    expect(words.querySelector('[data-read-empty="party"]')?.textContent).toBe('Type The protected party')
    // A value the level filled is worked out, in bold, and is no press.
    expect(Array.from(words.querySelectorAll('[data-value="worked-out"]')).map((b) => b.textContent)).toContain('one year')
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    // The typed value now sits in the words as a value to press, and in the site's own line.
    expect(words.querySelector('[data-read-empty]')).toBeNull()
    expect(within(words).getByRole('button', { name: /Ridgeway Sample Holdings/ }).getAttribute('data-value')).toBe('changeable')
    // Before the press: where the words come from and the level. The paper kept here is ticked Secrecy agreement, so
    // the line says nothing of a read not given (punch list #457, call 8).
    const line = within(review).getByTestId('kept-paper-line')
    expect(line.textContent).toBe('Made from ZZ Test built paper, revision 3, at Standard.')
    expect(line.getAttribute('data-read')).toBe('unread')
    // The review's own fine print agrees with it: the words are still placeholders.
    expect(screen.getByTestId('builder-review-fine').textContent).toBe('Placeholder words, for an attorney to set.')
    // An unread paper is not refused.
    expect(keepPress().disabled).toBe(false)
    expect(screen.getByText('Nobody is asked to sign until secrecy is turned on.')).toBeTruthy()
    // The words to be kept can be read first.
    expect(within(review).getByTestId('kept-paper-words').textContent).toContain('Placeholder: secrecy lasts one year, for Ridgeway Sample Holdings.')
    expect(within(review).getByTestId('kept-paper-words').textContent).toContain('Placeholder: ask before a photo.')
    // The name it starts with can be typed over, and the packet picked.
    const name = screen.getByLabelText('Name in the library') as HTMLInputElement
    expect(name.value).toMatch(/^ZZ Test built paper, Standard, kept /)
    fireEvent.change(name, { target: { value: 'ZZ Test site secrecy paper' } })
    fireEvent.change(screen.getByLabelText('Packet'), { target: { value: 'pk2' } })
    fireEvent.click(keepPress())
    await waitFor(() => expect(io.keep).toHaveBeenCalledTimes(1))
    expect(io.keep).toHaveBeenCalledWith('pk2', {
      document_name: 'ZZ Test site secrecy paper',
      book_body_html: ['<h2>ZZ Test built paper</h2>', '<p><strong>1.</strong> Placeholder: secrecy lasts one year, for Ridgeway Sample Holdings.</p>', '<p><strong>2.</strong> Placeholder: ask before a photo.</p>'].join('\n'),
      book_body_format: 'html',
      audience: 'staff',
      tags: ['secrecy', `kept-from:${DEMO_BUILT_ID}`, 'kept-revision:3', 'kept-level:Standard'],
    })
    await waitFor(() => expect(onKept).toHaveBeenCalledWith('kept-new'))
    expect(await screen.findByText('ZZ Test site secrecy paper is kept in the Contract library.')).toBeTruthy()
  })

  it('a value is changed where it sits in the paper, and the words that are kept follow it', async () => {
    const io = fakeIo()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={() => {}} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    const words = screen.getByTestId('kept-paper-words')
    // Press the value in the words: it turns into its own field, right there. Escape leaves it as it was.
    fireEvent.click(within(words).getByRole('button', { name: /Ridgeway Sample Holdings/ }))
    const box = within(words).getByLabelText('The protected party') as HTMLInputElement
    expect(box.value).toBe('Ridgeway Sample Holdings')
    fireEvent.change(box, { target: { value: 'Larkspur Sample Owner LLC' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(words.textContent).toContain('for Larkspur Sample Owner LLC.'))
    expect(words.textContent).not.toContain('Ridgeway Sample Holdings')
    fireEvent.click(keepPress())
    await waitFor(() => expect(io.keep).toHaveBeenCalledTimes(1))
    expect(vi.mocked(io.keep).mock.calls[0]![1].book_body_html).toContain('secrecy lasts one year, for Larkspur Sample Owner LLC.')
  })

  it('the final pass: a clause’s words are changed in place, marked, said on the line, and kept as written', async () => {
    const io = fakeIo({ readBuilt: vi.fn(async () => demoBuilt({ readRevision: 3 })) })
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow(3)]} onClose={() => {}} onKept={() => {}} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    // The walk's last step is named for what it is.
    expect(screen.getByRole('dialog').textContent).toContain('Fill in and read')
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    const line = () => screen.getByTestId('kept-paper-line')
    expect(line().textContent).toBe('Made from ZZ Test built paper, revision 3, at Standard. Read by an attorney.')
    const words = screen.getByTestId('kept-paper-words')
    fireEvent.click(within(words).getByRole('button', { name: 'Change the words, clause 2' }))
    const box = within(words).getByLabelText('The words of clause 2') as HTMLTextAreaElement
    expect(box.value).toBe('Placeholder: ask before a photo.')
    // Escape leaves the words as they were, and the window stays.
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(within(words).queryByLabelText('The words of clause 2')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Build a paper from settings' })).toBeTruthy()
    expect(words.querySelector('[data-read-changed]')).toBeNull()
    // Changed and kept: the clause is marked, and the line says a clause was changed and that no attorney read it.
    fireEvent.click(within(words).getByRole('button', { name: 'Change the words, clause 2' }))
    fireEvent.change(within(words).getByLabelText('The words of clause 2'), { target: { value: 'Placeholder: ask the office before a photo.' } })
    fireEvent.click(within(words).getByRole('button', { name: 'Keep' }))
    expect(words.querySelector('[data-read-changed="true"]')?.textContent).toContain('Placeholder: ask the office before a photo.')
    expect(within(words).getByText('Changed by hand')).toBeTruthy()
    expect(line().textContent).toBe('Made from ZZ Test built paper, revision 3, at Standard. 1 clause was changed by hand.')
    expect(line().getAttribute('data-read')).toBe('unread')
    // Nothing is held for it.
    expect(keepPress().disabled).toBe(false)
    fireEvent.click(keepPress())
    await waitFor(() => expect(io.keep).toHaveBeenCalledTimes(1))
    const kept = vi.mocked(io.keep).mock.calls[0]![1]
    expect(kept.book_body_html).toContain('<p><strong>2.</strong> Placeholder: ask the office before a photo.</p>')
    expect(kept.tags).toContain('kept-changed:1')
  })

  it('Put the built words back takes the change off, and the paper reads as read again', async () => {
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow(3)]} onClose={() => {}} onKept={() => {}} io={fakeIo({ readBuilt: vi.fn(async () => demoBuilt({ readRevision: 3 })) })} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    const words = screen.getByTestId('kept-paper-words')
    fireEvent.click(within(words).getByRole('button', { name: 'Change the words, clause 2' }))
    fireEvent.change(within(words).getByLabelText('The words of clause 2'), { target: { value: 'Placeholder: changed.' } })
    fireEvent.click(within(words).getByRole('button', { name: 'Keep' }))
    expect(screen.getByTestId('kept-paper-line').textContent).toContain('1 clause was changed by hand.')
    fireEvent.click(within(words).getByRole('button', { name: 'Put the built words back, clause 2' }))
    expect(words.querySelector('[data-read-changed]')).toBeNull()
    expect(screen.getByTestId('kept-paper-line').textContent).toBe('Made from ZZ Test built paper, revision 3, at Standard. Read by an attorney.')
    expect(words.textContent).toContain('Placeholder: ask before a photo.')
  })

  it('part 3: one tick, and the keep also makes the form an outside company fills in, in the same packet', async () => {
    const makeForm = vi.fn(async () => ({ bookEntryId: 'form-entry' }))
    const io = fakeIo({ makeForm })
    const onKept = vi.fn()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={onKept} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    // The tick starts off, and the press is the plain keep.
    const tick = screen.getByLabelText('Make its form too') as HTMLInputElement
    expect(tick.checked).toBe(false)
    expect(keepPress().disabled).toBe(false)
    fireEvent.click(tick)
    // Ticked, the press says what it now does, and is held until our name is typed.
    const ready = () => screen.getByRole('button', { name: 'Keep it, ready to send' }) as HTMLButtonElement
    expect(ready().disabled).toBe(true)
    expect(screen.getByText('Type our name as the paper should say it.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Our name on the paper'), { target: { value: 'Tall Pine Plumbing (sample)' } })
    expect(ready().disabled).toBe(false)
    fireEvent.click(ready())
    await waitFor(() => expect(makeForm).toHaveBeenCalledTimes(1))
    // The paper is written first, then its form, made from the very words read on the screen.
    expect(io.keep).toHaveBeenCalledTimes(1)
    const kept = vi.mocked(io.keep).mock.calls[0]!
    expect(makeForm).toHaveBeenCalledWith({
      packetId: kept[0],
      formName: `${kept[1].document_name} (form)`,
      title: 'ZZ Test built paper',
      paragraphs: ['1. Placeholder: secrecy lasts one year, for Ridgeway Sample Holdings.', '2. Placeholder: ask before a photo.'],
      company: 'Tall Pine Plumbing (sample)',
      tags: ['secrecy', `kept-from:${DEMO_BUILT_ID}`, 'kept-revision:3', 'kept-level:Standard'],
    })
    expect(await screen.findByText(`${kept[1].document_name} is kept in the Contract library. Its form, ${kept[1].document_name} (form), is ready to send.`)).toBeTruthy()
    expect(onKept).toHaveBeenCalledWith('kept-new')
  })

  it('a form that fails never takes the paper back: the paper is kept, and the reason is said', async () => {
    const io = fakeIo({ makeForm: vi.fn(async () => Promise.reject(new Error('new row violates row-level security policy'))) })
    const onKept = vi.fn()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={onKept} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    fireEvent.click(screen.getByLabelText('Make its form too'))
    fireEvent.change(screen.getByLabelText('Our name on the paper'), { target: { value: 'Tall Pine Plumbing (sample)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep it, ready to send' }))
    expect(await screen.findByText(/is kept\. Its form was not made: new row violates row-level security policy\. A dev or the controller can make it from the Contract library’s Forms tab\./)).toBeTruthy()
    expect(io.keep).toHaveBeenCalledTimes(1)
    expect(onKept).toHaveBeenCalledWith('kept-new')
  })

  it('a caller with no way to make a form draws no tick', async () => {
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={() => {}} io={fakeIo()} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    expect(screen.queryByTestId('kept-paper-form')).toBeNull()
    expect(keepPress().disabled).toBe(false)
  })

  it('a revision an attorney read says so, in green words', async () => {
    const io = fakeIo({ readBuilt: vi.fn(async () => demoBuilt({ readRevision: 3 })) })
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow(3)]} onClose={() => {}} onKept={() => {}} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    const line = screen.getByTestId('kept-paper-line')
    expect(line.textContent).toBe('Made from ZZ Test built paper, revision 3, at Standard. Read by an attorney.')
    expect(line.getAttribute('data-read')).toBe('read')
    // The review no longer calls words an attorney read placeholders, right above the line that says they were read.
    expect(screen.queryByTestId('builder-review-fine')).toBeNull()
    expect(screen.getByRole('dialog').textContent).not.toContain('for an attorney to set')
  })

  it('offers a paper already kept at this level first, the one an attorney read on top, and Use this one hands it back', async () => {
    const io = fakeIo({ readBuilt: vi.fn(async () => demoBuilt({ readRevision: 2 })) })
    const onKept = vi.fn()
    const book = [demoBuiltRow(2), demoKeptRow('k-new', 'Kept from revision 3', 'Standard', 3), demoKeptRow('k-read', 'Kept from revision 2', 'Standard', 2), demoKeptRow('k-strict', 'Kept at Strict', 'Strict', 2)]
    renderWithProviders(<KeptPaperBuilderWindow book={book} onClose={() => {}} onKept={onKept} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    const already = screen.getByTestId('kept-paper-already')
    expect(within(already).getByText('A paper is already kept at this level.')).toBeTruthy()
    const names = Array.from(already.querySelectorAll('b')).map((b) => b.textContent)
    expect(names).toEqual(['Kept from revision 2', 'Kept from revision 3'])
    expect(within(already).getByText('Made from ZZ Test built paper, revision 2, at Standard. Read by an attorney.')).toBeTruthy()
    expect(within(already).queryByText('Kept at Strict')).toBeNull()
    fireEvent.click(within(already).getByRole('button', { name: 'Use this one: Kept from revision 2' }))
    expect(onKept).toHaveBeenCalledWith('k-read')
    expect(io.keep).not.toHaveBeenCalled()
  })

  it('with no packet in the library the press is held and says where one is made', async () => {
    const io = fakeIo({ readPackets: vi.fn(async () => []) })
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={() => {}} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    expect(keepPress().disabled).toBe(true)
    expect(screen.getByText('No packet is made yet. Make one in the Contract library first.')).toBeTruthy()
  })

  it('a keep that fails says why and leaves the walk as it was', async () => {
    const io = fakeIo({ keep: vi.fn(async () => Promise.reject(new Error('new row violates row-level security policy'))) })
    const onKept = vi.fn()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={onKept} io={io} />)
    await screen.findByText('Pick the level this site’s paper should express.')
    walkToReview()
    typeBlank('The protected party', 'Ridgeway Sample Holdings')
    fireEvent.click(keepPress())
    expect((await screen.findByRole('alert')).textContent).toContain('row-level security')
    expect(onKept).not.toHaveBeenCalled()
    expect(keepPress().disabled).toBe(false)
  })

  it('with two built papers it asks which, and with none it says where a paper’s settings are made', async () => {
    const io = fakeIo()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow(), { ...demoBuiltRow(), id: 'b2', document_name: 'A second built paper' }]} onClose={() => {}} onKept={() => {}} io={io} />)
    expect(await screen.findByText('Which paper is it built from?')).toBeTruthy()
    expect(io.readBuilt).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'ZZ Test built paper' }))
    expect(await screen.findByText('Pick the level this site’s paper should express.')).toBeTruthy()
    cleanup()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoKeptRow('k1', 'Kept at Strict', 'Strict', 3)]} onClose={() => {}} onKept={() => {}} io={fakeIo()} />)
    expect(await screen.findByText('No paper in the Contract library is built from settings yet.')).toBeTruthy()
    // What one takes, the door to where it is made, in a new tab so the panel stays, and the road that works today.
    expect(screen.getByText('A controller or a dev builds one in Settings. It needs a paper in the library, its clauses and its settings list.')).toBeTruthy()
    expect(screen.getByText('That takes the agreement’s own wording.')).toBeTruthy()
    const door = screen.getByRole('link', { name: 'Open Contracts and clauses' })
    expect(door.getAttribute('href')).toBe('/settings?tab=settings-clauses')
    expect(door.getAttribute('target')).toBe('_blank')
    expect(screen.getByText('To turn secrecy on today, write the paper by hand. Close this window and press Open the Contract library.')).toBeTruthy()
  })

  it('a read that fails draws the retry panel, and a paper that is no longer built says so', async () => {
    const io = fakeIo({ readBuilt: vi.fn(async () => Promise.reject(new Error('permission denied for table contract_clauses'))) })
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={() => {}} io={io} />)
    expect(await screen.findByText(/permission denied for table contract_clauses/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Keep these words as a paper' })).toBeNull()
    cleanup()
    renderWithProviders(<KeptPaperBuilderWindow book={[demoBuiltRow()]} onClose={() => {}} onKept={() => {}} io={fakeIo({ readBuilt: vi.fn(async () => null) })} />)
    expect(await screen.findByText('This paper is no longer built from settings in the Contract library.')).toBeTruthy()
  })
})
