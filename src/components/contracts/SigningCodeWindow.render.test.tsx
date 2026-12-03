// @vitest-environment jsdom
/**
 * The window that shows a signing code (punch list #458, step 6): the code on the screen with no pick before it, the
 * paper and the site as values on their own lines, the list that fills in by itself, and the presses that end the
 * code. Every name, company and address here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BookPaperRow } from '../../lib/jobs/jobPapers'
import type { PaperSite } from '../../lib/addresses/paperSite'
import type { CodePaperRow } from '../../lib/contracts/signingCodeWindow'

// The window reads every few seconds; the test reads every few milliseconds, on the same real timer.
vi.mock('../../lib/contracts/signingCodeWindow', async (actual) => ({ ...(await actual<typeof import('../../lib/contracts/signingCodeWindow')>()), SIGNING_CODE_READ_MS: 15 }))
vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))

import { SigningCodeWindow, type SigningCodeWindowIo } from './SigningCodeWindow'

const SITE: PaperSite = { kind: 'address', key: '118 old quarry trl sampleton tx', address: '118 Old Quarry Trl, Sampleton, TX' }
const book = (over: Partial<BookPaperRow> & { id: string; document_name: string }): BookPaperRow => ({ book_body_html: '<p>The words.</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: null, book_version_date: '2026-11-01', updated_at: '2026-11-01T00:00:00Z', tags: [], flow_kind: null, ...over }) as BookPaperRow
const SECRECY = book({ id: 'b-secrecy', document_name: 'Site secrecy agreement', tags: ['secrecy'] })
const NDA = book({ id: 'b-nda', document_name: 'Vendor NDA' })
const row = (over: Partial<CodePaperRow> & { id: string }): CodePaperRow => ({ status: 'sent', created_at: '2026-11-30T20:14:00Z', signer_name: 'Lena Park', signer_printed_name: null, signing_for: null, party_name: 'Lena Park', signer_last_viewed_at: null, signer_consented_at: null, signed_at: null, witnessed_at: null, ...over })

const world = {
  book: [SECRECY, NDA] as BookPaperRow[],
  siteAsksId: null as string | null,
  lastShownId: null as string | null,
  papers: [] as CodePaperRow[],
  code: { ends_at: '', ended_at: null as string | null, papers_made: 0 },
  made: [] as Array<{ bookDocumentId: string; site: PaperSite | null; body?: string | null; format?: string | null }>,
  ended: [] as Array<{ codeId: string; leaving: boolean }>,
  witnessed: [] as string[],
  /** What each witness press asked for: the papers named, or null for the whole list. */
  witnessedIds: [] as Array<string[] | null>,
  takenBack: [] as string[],
  failMake: null as string | null,
  failRead: false,
  /** The pick the function answers a new code with (the one on the code shown last), and each pick kept since. */
  startTell: null as { push: boolean; email: boolean } | null,
  told: [] as Array<{ codeId: string; tell: { push: boolean; email: boolean } }>,
  failTell: null as string | null,
  textsOn: false,
}

const io: SigningCodeWindowIo = {
  readFacts: async () => ({ book: world.book, siteAsksId: world.siteAsksId, lastShownId: world.lastShownId }),
  make: async (input) => {
    if (world.failMake) throw new Error(world.failMake)
    world.made.push(input)
    const n = world.made.length
    const name = world.book.find((b) => b.id === input.bookDocumentId)?.document_name ?? ''
    return { codeId: `code-${n}`, url: `https://app.example.com/contract/code?c=token${n}`, endsAt: world.code.ends_at, paperName: name, ...(world.startTell ? { tell: world.startTell } : {}) }
  },
  end: async (codeId, leaving = false) => {
    world.ended.push({ codeId, leaving })
  },
  witness: async (codeId, documentIds) => {
    world.witnessed.push(codeId)
    world.witnessedIds.push(documentIds ? [...documentIds] : null)
    // With ids, only those papers are marked; with none, every signed paper with no witness, as the function does.
    const marks = (p: CodePaperRow) => p.status === 'signed' && !p.witnessed_at && (!documentIds || documentIds.includes(p.id))
    const n = world.papers.filter(marks).length
    world.papers = world.papers.map((p) => (marks(p) ? { ...p, witnessed_at: '2026-11-30T20:30:00Z' } : p))
    return n
  },
  read: async () => {
    if (world.failRead) throw new Error('offline')
    return { code: { ...world.code }, papers: world.papers }
  },
  takeBack: async (documentId) => {
    world.takenBack.push(documentId)
    world.papers = world.papers.filter((p) => p.id !== documentId)
    return { kind: 'taken' }
  },
  tell: async (codeId, tell) => {
    if (world.failTell) throw new Error(world.failTell)
    world.told.push({ codeId, tell })
  },
  textsOn: async () => world.textsOn,
}

function open(over: Partial<Parameters<typeof SigningCodeWindow>[0]> = {}) {
  const onClose = vi.fn()
  const onChanged = vi.fn()
  const view = renderWithProviders(<SigningCodeWindow site={SITE} role="master_technician" userId="leader-1" onClose={onClose} onChanged={onChanged} io={io} {...over} />)
  return { onClose, onChanged, view }
}

const win = () => screen.getByRole('dialog', { name: 'Signing code' })
const shown = () => screen.findByRole('img', { name: /Signing code for / })

beforeEach(async () => {
  // The window of the test before ends its code a tick after it goes away: let that land before the slate is wiped.
  await new Promise((r) => setTimeout(r, 5))
  world.book = [SECRECY, NDA]
  world.siteAsksId = null
  world.lastShownId = null
  world.startTell = null
  world.told = []
  world.failTell = null
  world.textsOn = false
  world.papers = []
  world.code = { ends_at: new Date(Date.now() + 3600_000).toISOString(), ended_at: null, papers_made: 0 }
  world.made = []
  world.ended = []
  world.witnessed = []
  world.witnessedIds = []
  world.takenBack = []
  world.failMake = null
  world.failRead = false
})

describe('one press, then the code', () => {
  it('makes a code at once for the only secrecy paper and the job’s site, with no pick', async () => {
    open()
    expect(await shown()).toBeTruthy()
    // The paper's words go with the ask, so a blank with no value for this site is said before a code is made.
    expect(world.made).toEqual([{ bookDocumentId: 'b-secrecy', site: SITE, body: '<p>The words.</p>', format: 'html' }])
    const text = win().textContent ?? ''
    expect(text).toContain('Site secrecy agreement')
    expect(text).toContain('118 Old Quarry Trl, Sampleton, TX')
    // Tell me starts on a push and no email (step 7).
    expect(text).toContain('Here and by push')
    expect(text).not.toContain('by email')
    expect(text).toMatch(/The signer reads nothing about the site\. The code ends when you close this window, or at \d{1,2}:\d{2} [AP]M\./)
    // The window knows of a person once they type in, not when they scan, so it says typed in (finding 728).
    expect((await screen.findByTestId('signing-code-empty')).textContent).toBe('Nobody has typed in yet. Turn the screen to them.')
  })

  it('opens on the paper the site asks before the one shown last', async () => {
    world.siteAsksId = 'b-nda'
    world.lastShownId = 'b-secrecy'
    open()
    await shown()
    expect(world.made[0]?.bookDocumentId).toBe('b-nda')
  })

  it('makes one code under a development build’s double mount, and ends none', async () => {
    renderWithProviders(
      <StrictMode>
        <SigningCodeWindow site={SITE} role="master_technician" userId="leader-1" onClose={() => {}} io={io} />
      </StrictMode>,
    )
    await shown()
    await new Promise((r) => setTimeout(r, 30))
    expect(world.made).toHaveLength(1)
    expect(world.ended).toEqual([])
  })

  it('asks Which paper? once when it cannot tell, and makes the code on the pick', async () => {
    world.book = [book({ id: 'b-a', document_name: 'Mutual secrecy agreement', tags: ['secrecy'] }), SECRECY, NDA, book({ id: 'b-form', document_name: 'W-9', form_template_id: 'f', book_body_html: null }), book({ id: 'b-set', document_name: 'Sub NDA', book_body_html: null, settings_def: {} })]
    open()
    const pick = await screen.findByTestId('signing-code-pick')
    expect(world.made).toEqual([])
    // Any paper a send can send is offered, a form among them. One built from a job's settings is listed with its reason.
    expect(within(pick).getAllByRole('button').map((b) => b.textContent)).toEqual(['Mutual secrecy agreement', 'Site secrecy agreement', 'Vendor NDA', 'W-9'])
    expect(pick.textContent).toContain('Sub NDA: This paper is built from a job’s settings, so it is signed from the job. Pick another.')
    fireEvent.click(within(pick).getByRole('button', { name: 'Vendor NDA' }))
    await shown()
    expect(world.made[0]?.bookDocumentId).toBe('b-nda')
  })

  it('says so when the library holds no paper a code can carry', async () => {
    world.book = [book({ id: 'b-empty', document_name: 'Empty paper', book_body_html: ' ' })]
    open()
    const pick = await screen.findByTestId('signing-code-pick')
    expect(pick.textContent).toContain('The Contract library holds no paper a code can carry yet. Add a paper there first.')
  })

  it('says in the send’s own words when a blank has no value for this site, and makes no code', async () => {
    world.failMake = 'This paper has a blank with no value yet. Set the code name on the site’s panel.'
    open()
    const failed = await screen.findByTestId('signing-code-failed')
    expect(failed.textContent).toContain('Set the code name on the site’s panel.')
    expect(world.made).toEqual([])
    expect(screen.queryByRole('img', { name: /Signing code for / })).toBeNull()
  })

  it('says why a code could not be made, and tries again', async () => {
    world.failMake = 'A training account cannot send a paper for signature.'
    open()
    const failed = await screen.findByTestId('signing-code-failed')
    expect(failed.textContent).toContain('A training account cannot send a paper for signature.')
    world.failMake = null
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }))
    await shown()
    expect(world.made).toHaveLength(1)
  })
})

describe('the paper, changed in place', () => {
  it('ends the code that shows and makes one for the new paper', async () => {
    open()
    await shown()
    fireEvent.click(screen.getByRole('button', { name: /Site secrecy agreement/ }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'b-nda' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(await screen.findByRole('img', { name: 'Signing code for Vendor NDA' })).toBeTruthy()
    expect(world.made.map((m) => m.bookDocumentId)).toEqual(['b-secrecy', 'b-nda'])
    expect(world.ended).toEqual([{ codeId: 'code-1', leaving: false }])
  })
})

describe('Tell me, changed in place (step 7)', () => {
  const tellPress = () => screen.getByRole('button', { name: /how you are told when someone signs/ })

  it('opens on the pick of the code this person showed last', async () => {
    world.startTell = { push: true, email: true }
    open()
    await shown()
    expect(tellPress().textContent).toContain('Here, by push and by email')
  })

  it('keeps a new pick on the code, and the line reads it', async () => {
    open()
    await shown()
    fireEvent.click(tellPress())
    const list = screen.getByRole('combobox')
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual(['Here and by push', 'Here, by push and by email', 'Here and by email', 'Here only', 'By text. The company’s texts are off.'])
    // A text is drawn grey: it cannot be picked.
    expect((within(list).getByRole('option', { name: /By text/ }) as HTMLOptionElement).disabled).toBe(true)
    expect(screen.getByText('With no device for a push, you get the email instead.')).toBeTruthy()
    fireEvent.change(list, { target: { value: 'email' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(world.told).toEqual([{ codeId: 'code-1', tell: { push: false, email: true } }]))
    await waitFor(() => expect(tellPress().textContent).toContain('Here and by email'))
    // The code that shows is the same one: a pick ends nothing and makes nothing.
    expect(world.made).toHaveLength(1)
    expect(world.ended).toEqual([])
  })

  it('a pick the function refuses stays as it was, with the reason under the field', async () => {
    world.failTell = 'Only the person who showed the code can change how they are told.'
    open()
    await shown()
    fireEvent.click(tellPress())
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'here' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(await screen.findByText('Only the person who showed the code can change how they are told.')).toBeTruthy()
    expect(world.told).toEqual([])
  })

  it('with the company’s texts on, the text pick is still grey and says it is not built', async () => {
    world.textsOn = true
    open()
    await shown()
    await new Promise((r) => setTimeout(r, 5))
    fireEvent.click(tellPress())
    const text = within(screen.getByRole('combobox')).getByRole('option', { name: 'By text. Not built yet.' }) as HTMLOptionElement
    expect(text.disabled).toBe(true)
  })
})

describe('the list under the code', () => {
  it('fills in by itself: started, reading, signed', async () => {
    const { onChanged } = open()
    await shown()
    world.papers = [row({ id: 'p1', signer_name: 'Omar Reyes', signing_for: 'Reyes Drywall', party_name: 'Reyes Drywall' })]
    await waitFor(() => expect(screen.getAllByTestId('signing-code-line')).toHaveLength(1))
    expect(screen.getByTestId('signing-code-line').getAttribute('data-state')).toBe('started')
    expect(screen.getByTestId('signing-code-line').textContent).toContain('Omar Reyes')
    expect(screen.getByTestId('signing-code-line').textContent).toContain('Reyes Drywall')

    world.papers = [{ ...world.papers[0]!, signer_last_viewed_at: '2026-11-30T20:19:00Z' }]
    await waitFor(() => expect(screen.getByTestId('signing-code-line').getAttribute('data-state')).toBe('reading'))
    expect(screen.getByTestId('signing-code-counts').textContent).toBe('1 reading.')
    expect(onChanged).not.toHaveBeenCalled()

    world.papers = [{ ...world.papers[0]!, status: 'signed', signer_printed_name: 'Omar Reyes', signer_consented_at: '2026-11-30T20:21:00Z' }]
    await waitFor(() => expect(screen.getByTestId('signing-code-line').getAttribute('data-state')).toBe('signed'))
    expect(screen.getByTestId('signing-code-counts').textContent).toBe('1 signed.')
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
  })

  it('keeps a line’s name when the paper is signed, and adds the signature’s name when it differs (finding 743)', async () => {
    world.papers = [row({ id: 'p1', signer_name: 'Omar Reyes', party_name: 'Omar Reyes', signer_last_viewed_at: '2026-11-30T20:19:00Z' })]
    open()
    await shown()
    const line = await screen.findByTestId('signing-code-line')
    expect(within(line).getByText('Omar Reyes')).toBeTruthy()
    expect(screen.queryByTestId('signing-code-signed-as')).toBeNull()
    // He signs as O. J. Reyes: the line is still his by the name he typed in, and says how he signed.
    world.papers = [{ ...world.papers[0]!, status: 'signed', signer_printed_name: 'O. J. Reyes', signer_consented_at: '2026-11-30T20:21:00Z' }]
    await waitFor(() => expect(screen.getByTestId('signing-code-line').getAttribute('data-state')).toBe('signed'))
    expect(within(screen.getByTestId('signing-code-line')).getByText('Omar Reyes').tagName).toBe('B')
    expect(screen.getByTestId('signing-code-signed-as').textContent).toBe('signed as O. J. Reyes')
    // The press names the person by the line's own name.
    expect(screen.getByRole('button', { name: 'I saw Omar Reyes sign' })).toBeTruthy()
  })

  it('keeps who saw them sign, at one press that names its count', async () => {
    world.papers = [row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }), row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' })]
    open()
    await shown()
    fireEvent.click(await screen.findByRole('button', { name: 'I saw these 2 sign' }))
    expect((await screen.findByTestId('signing-code-said')).textContent).toBe('Kept. You saw 2 people sign.')
    expect(world.witnessed).toEqual(['code-1'])
    await waitFor(() => expect(screen.queryByTestId('signing-code-witness')).toBeNull())
    expect(screen.getAllByTestId('signing-code-line')[0]!.textContent).toContain('Signed, seen')
  })

  it('names the one person the press marks when another line is already seen (finding 720)', async () => {
    world.papers = [
      row({ id: 'p1', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:16:00Z', witnessed_at: '2026-11-30T20:16:30Z' }),
      row({ id: 'p2', status: 'signed', signer_name: 'Omar Reyes', party_name: 'Omar Reyes', signer_consented_at: '2026-11-30T20:17:00Z' }),
    ]
    open()
    await shown()
    const press = await screen.findByRole('button', { name: 'I saw Omar Reyes sign' })
    expect(Number.parseFloat(press.style.minHeight)).toBeGreaterThanOrEqual(44)
    expect(screen.queryByTestId('signing-code-witness-hint')).toBeNull()
    fireEvent.click(press)
    expect((await screen.findByTestId('signing-code-said')).textContent).toBe('Kept. You saw 1 person sign.')
    await waitFor(() => expect(screen.queryByTestId('signing-code-witness')).toBeNull())
  })

  it('gives each signed line its own press, which marks that one person and nobody else (finding 734)', async () => {
    world.papers = [
      row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }),
      row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' }),
      row({ id: 'p3', signer_name: 'Omar Reyes', party_name: 'Omar Reyes', signer_last_viewed_at: '2026-11-30T20:19:00Z' }),
    ]
    open()
    await shown()
    // Two signed lines wait: each has its own press, and the reading line has none. The press's own words carry the
    // person's name, with no second name for a screen reader beside them (finding 785).
    const own = await screen.findAllByTestId('signing-code-witness-line')
    expect(own.map((b) => [b.textContent, b.getAttribute('aria-label')])).toEqual([
      ['I saw Dana Whitfield sign', null],
      ['I saw Lena Park sign', null],
    ])
    for (const b of own) expect(Number.parseFloat(b.style.minHeight)).toBeGreaterThanOrEqual(44)
    // The press for the whole list is still under them, for a Leader who saw everyone.
    expect(screen.getByRole('button', { name: 'I saw these 2 sign' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'I saw Dana Whitfield sign' }))
    expect((await screen.findByTestId('signing-code-said')).textContent).toBe('Kept. You saw 1 person sign.')
    // The function was asked for that one paper, and the other signed line still waits.
    expect(world.witnessedIds).toEqual([['p2']])
    await waitFor(() => expect(screen.getAllByTestId('signing-code-witness-line')).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'I saw Lena Park sign' })).toBeTruthy()
    // One line waits now: its own press is the same act, so the press for the whole list is gone.
    expect(screen.queryByTestId('signing-code-witness')).toBeNull()
  })

  it('drops Kept. You saw 1 person sign. once the next person signs (finding 744)', async () => {
    world.papers = [row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }), row({ id: 'p3', signer_name: 'Omar Reyes', party_name: 'Omar Reyes', signer_last_viewed_at: '2026-11-30T20:19:00Z' })]
    open()
    await shown()
    fireEvent.click(await screen.findByRole('button', { name: 'I saw Lena Park sign' }))
    expect((await screen.findByTestId('signing-code-said')).textContent).toBe('Kept. You saw 1 person sign.')
    await waitFor(() => expect(screen.queryByTestId('signing-code-witness-line')).toBeNull())
    // The note stands while the list only reads again, with nobody new to mark.
    expect(screen.getByTestId('signing-code-said').textContent).toBe('Kept. You saw 1 person sign.')
    // Omar signs: his line has its own press, and the note about Lena no longer stands under it.
    world.papers = world.papers.map((p) => (p.id === 'p3' ? { ...p, status: 'signed', signer_printed_name: 'Omar Reyes', signer_consented_at: '2026-11-30T20:21:00Z' } : p))
    expect(await screen.findByRole('button', { name: 'I saw Omar Reyes sign' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByTestId('signing-code-said')).toBeNull())
  })

  it('keeps the cursor in the window after a line’s press, on the note and never on the next person’s press (finding 786)', async () => {
    world.papers = [
      row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }),
      row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' }),
    ]
    open()
    await shown()
    const press = await screen.findByRole('button', { name: 'I saw Dana Whitfield sign' })
    press.focus()
    expect(document.activeElement).toBe(press)
    fireEvent.click(press)
    // The pressed press leaves the list. The cursor is on the note that says what was kept.
    await waitFor(() => expect(screen.getAllByTestId('signing-code-witness-line')).toHaveLength(1))
    const said = screen.getByTestId('signing-code-said')
    await waitFor(() => expect(document.activeElement).toBe(said))
    expect(said.textContent).toBe('Kept. You saw 1 person sign.')
    expect(screen.getByTestId('signing-code-window').contains(document.activeElement)).toBe(true)
    // A stray Enter must not say the Leader saw the next person: the cursor is on no press.
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'I saw Lena Park sign' }))
    expect(world.witnessedIds).toEqual([['p2']])
  })

  it('keeps the cursor in the window after the press for the whole list', async () => {
    world.papers = [
      row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }),
      row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' }),
    ]
    open()
    await shown()
    const press = await screen.findByRole('button', { name: 'I saw these 2 sign' })
    press.focus()
    fireEvent.click(press)
    await waitFor(() => expect(screen.queryByTestId('signing-code-witness')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('signing-code-said')))
  })

  it('moves the cursor to the window’s own box when the note it stood on is dropped', async () => {
    world.papers = [row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }), row({ id: 'p3', signer_name: 'Omar Reyes', party_name: 'Omar Reyes', signer_last_viewed_at: '2026-11-30T20:19:00Z' })]
    open()
    await shown()
    const press = await screen.findByRole('button', { name: 'I saw Lena Park sign' })
    press.focus()
    fireEvent.click(press)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('signing-code-said')))
    // Omar signs, so the note about Lena goes (finding 744), and the cursor with it must stay in the window.
    world.papers = world.papers.map((p) => (p.id === 'p3' ? { ...p, status: 'signed', signer_printed_name: 'Omar Reyes', signer_consented_at: '2026-11-30T20:21:00Z' } : p))
    await waitFor(() => expect(screen.queryByTestId('signing-code-said')).toBeNull())
    expect(document.activeElement).toBe(screen.getByTestId('signing-code-window'))
  })

  it('leaves a cursor that is still inside the window where it is', async () => {
    world.papers = [
      row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }),
      row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' }),
    ]
    open()
    await shown()
    const close = screen.getByRole('button', { name: /close/i })
    fireEvent.click(await screen.findByRole('button', { name: 'I saw Dana Whitfield sign' }))
    close.focus()
    await waitFor(() => expect(screen.getAllByTestId('signing-code-witness-line')).toHaveLength(1))
    await screen.findByTestId('signing-code-said')
    expect(document.activeElement).toBe(close)
  })

  it('still marks the whole list at the one press under it, asking for no papers by name', async () => {
    world.papers = [row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }), row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' })]
    open()
    await shown()
    fireEvent.click(await screen.findByRole('button', { name: 'I saw these 2 sign' }))
    expect((await screen.findByTestId('signing-code-said')).textContent).toBe('Kept. You saw 2 people sign.')
    expect(world.witnessedIds).toEqual([null])
    await waitFor(() => expect(screen.queryAllByTestId('signing-code-witness-line')).toHaveLength(0))
  })

  it('says which lines the press marks when it is for several and the list holds others', async () => {
    world.papers = [
      row({ id: 'p1', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' }),
      row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', party_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' }),
      row({ id: 'p3', signer_name: 'Omar Reyes', party_name: 'Omar Reyes', signer_last_viewed_at: '2026-11-30T20:19:00Z' }),
    ]
    open()
    await shown()
    expect(await screen.findByRole('button', { name: 'I saw these 2 sign' })).toBeTruthy()
    expect(screen.getByTestId('signing-code-witness-hint').textContent).toBe('It marks the 2 lines that read Signed.')
  })

  it('offers Take it back on an unsigned line to a dev, after a confirm, and never on a signed one', async () => {
    world.papers = [row({ id: 'p1', signer_name: 'Omar Reyes', party_name: 'Omar Reyes' }), row({ id: 'p2', status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z' })]
    const { onChanged } = open({ role: 'dev' })
    await shown()
    await waitFor(() => expect(screen.getAllByTestId('signing-code-line')).toHaveLength(2))
    expect(screen.getAllByRole('button', { name: 'Take it back' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Take it back' }))
    expect(await screen.findByText(/This deletes the copy of Site secrecy agreement that Omar Reyes started\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take back the paper' }))
    await waitFor(() => expect(world.takenBack).toEqual(['p1']))
    await waitFor(() => expect(screen.getAllByTestId('signing-code-line')).toHaveLength(1))
    expect(onChanged).toHaveBeenCalled()
  })

  it('tells a Leader who can take a paper back, and draws no press for it', async () => {
    world.papers = [row({ id: 'p1' })]
    open({ role: 'master_technician' })
    await shown()
    await waitFor(() => expect(screen.getAllByTestId('signing-code-line')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Take it back' })).toBeNull()
    expect(win().textContent).toContain('A dev or the controller can take an unsigned paper back.')
  })

  it('says the list is not reading when a read fails, and the code still shows', async () => {
    world.failRead = true
    open()
    await shown()
    await waitFor(() => expect(win().textContent).toContain('The list is not reading right now. The code still works.'))
  })
})

describe('a code lives only while its window shows', () => {
  it('ends when the window closes, by the × and by Escape', async () => {
    const first = open()
    await shown()
    fireEvent.click(screen.getByRole('button', { name: 'Close the signing code' }))
    expect(first.onClose).toHaveBeenCalledTimes(1)
    expect(world.ended).toEqual([{ codeId: 'code-1', leaving: false }])
    first.view.unmount()

    const second = open()
    await shown()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(second.onClose).toHaveBeenCalledTimes(1)
    expect(world.ended).toHaveLength(2)
  })

  it('does not close on a press outside it', async () => {
    const { onClose } = open()
    await shown()
    fireEvent.click(win().parentElement!)
    expect(onClose).not.toHaveBeenCalled()
    expect(world.ended).toEqual([])
  })

  it('ends at End the code, keeps the list, and offers a new code', async () => {
    world.papers = [row({ id: 'p1', signer_last_viewed_at: '2026-11-30T20:19:00Z' })]
    open()
    await shown()
    fireEvent.click(screen.getByTestId('signing-code-end'))
    const ended = await screen.findByTestId('signing-code-ended')
    expect(ended.textContent).toContain('This code has ended.')
    expect(ended.textContent).toContain('Everyone who typed in keeps their own signing link.')
    expect(world.ended).toEqual([{ codeId: 'code-1', leaving: false }])
    expect(screen.queryByRole('img', { name: /Signing code for / })).toBeNull()
    await waitFor(() => expect(screen.getAllByTestId('signing-code-line')).toHaveLength(1))
    fireEvent.click(within(ended).getByRole('button', { name: 'Show a new code' }))
    await shown()
    expect(world.made).toHaveLength(2)
    expect(world.ended).toHaveLength(1)
  })

  it('keeps the cursor in the window after End the code, on the note and on no press (finding 838)', async () => {
    open()
    await shown()
    const press = screen.getByTestId('signing-code-end')
    press.focus()
    expect(document.activeElement).toBe(press)
    fireEvent.click(press)
    const ended = await screen.findByTestId('signing-code-ended')
    await waitFor(() => expect(document.activeElement).toBe(ended))
    expect(screen.getByTestId('signing-code-window').contains(document.activeElement)).toBe(true)
    // Never a press: Show a new code would make a code at a stray Enter.
    expect(document.activeElement).not.toBe(within(ended).getByRole('button', { name: 'Show a new code' }))
    expect(world.made).toHaveLength(1)
  })

  it('moves the cursor to the note when the code ends by itself under it, and leaves one still in the window', async () => {
    open()
    await shown()
    screen.getByTestId('signing-code-end').focus()
    world.code = { ...world.code, ended_at: new Date().toISOString() }
    const ended = await screen.findByTestId('signing-code-ended')
    await waitFor(() => expect(document.activeElement).toBe(ended))
    const close = screen.getByRole('button', { name: 'Close' })
    close.focus()
    fireEvent.click(within(ended).getByRole('button', { name: 'Show a new code' }))
    await shown()
    world.code = { ...world.code, ended_at: new Date().toISOString() }
    await screen.findByTestId('signing-code-ended')
    expect(screen.getByTestId('signing-code-window').contains(document.activeElement)).toBe(true)
  })

  it('ends when the tab goes away, sent so it outlives the page', async () => {
    open()
    await shown()
    window.dispatchEvent(new Event('pagehide'))
    expect(world.ended).toEqual([{ codeId: 'code-1', leaving: true }])
  })

  it('ends when the page it sits on goes away', async () => {
    const { view } = open()
    await shown()
    view.unmount()
    await waitFor(() => expect(world.ended).toEqual([{ codeId: 'code-1', leaving: false }]))
  })

  it('says it has ended when the row says so, and ends it no second time', async () => {
    open()
    await shown()
    world.code = { ...world.code, ended_at: new Date().toISOString() }
    expect(await screen.findByTestId('signing-code-ended')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(world.ended).toEqual([])
  })
})

describe('no signal on their phone', () => {
  it('opens the same page on this device, marked as in person, in a tab of its own', async () => {
    open()
    await shown()
    const link = screen.getByTestId('signing-code-in-person') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('https://app.example.com/contract/code?c=token1&inperson=1')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.textContent).toMatch(/^Sign on this (phone|computer)$/)
  })
})

describe('a thumb', () => {
  it('finds every press 44 px tall or more', async () => {
    world.papers = [row({ id: 'p1' }), row({ id: 'p2', status: 'signed', signer_name: 'Dana Whitfield', signer_consented_at: '2026-11-30T20:17:00Z' })]
    open({ role: 'dev' })
    await shown()
    await waitFor(() => expect(screen.getAllByTestId('signing-code-line')).toHaveLength(2))
    const presses = [...within(win()).getAllByRole('button'), screen.getByTestId('signing-code-in-person')]
    for (const el of presses) {
      // A value changed in place takes its height from the app's own class, held by the values-in-place tests.
      if (el.className.includes('vip')) continue
      expect(Number.parseFloat((el as HTMLElement).style.minHeight || '0'), el.textContent ?? '').toBeGreaterThanOrEqual(44)
    }
  })
})
