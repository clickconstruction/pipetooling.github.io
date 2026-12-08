// @vitest-environment jsdom
/**
 * *Where should your signed copy go?*, asked at the signing (punch list #471, step 3). A signing code's page takes a
 * name and nothing else, so the paper it makes holds no email and no mobile. The signing page asks after the paper is
 * read, for that paper alone, and sends the answer with the signature. Every name and address is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', async () => {
  const m = await import('../test/renderSmokeMocks')
  const out = m.useAuthModuleMock({ user: null, role: null })
  return { ...out, useOptionalAuth: () => out.useAuth() }
})

import { ToastProvider } from '../contexts/ToastContext'
import ContractAccept from './ContractAccept'
import { codeHandOver } from '../lib/contracts/signingCodePage'
import { installDomShims } from '../test/renderSmokeMocks'

const PAPER: Record<string, unknown> = {
  id: 'pcd-9',
  person_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: null,
  signing_for: null,
  audience: 'outside',
  document_name: 'Vendor NDA',
  signing_body_html: '<p>Keep what we send you secret.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  form: null,
  clause_paper: null,
}
let paper: Record<string, unknown>
let signReply: { status: number; json: Record<string, unknown> }
const posts: Array<Record<string, unknown>> = []

beforeEach(() => {
  window.sessionStorage.clear()
  posts.length = 0
  paper = { ...PAPER, asks_reach: true }
  signReply = { status: 200, json: { ok: true, documentId: 'pcd-9', signedCopy: 'sent' } }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(paper), { status: 200 })
      posts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
      return new Response(JSON.stringify(signReply.json), { status: signReply.status })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The last of a list: the tests' library has no `at`. */
const lastOf = <T,>(list: readonly T[]): T | undefined => list[list.length - 1]

async function open(search = '?t=tok-9') {
  installDomShims()
  render(<ContractAccept />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <MemoryRouter initialEntries={[{ pathname: '/contract/accept', search, state: codeHandOver('Lena Park') }]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          {children}
        </MemoryRouter>
      </ToastProvider>
    ),
  })
  await screen.findByText('Keep what we send you secret.')
}
/** Type the name, tick both boxes and press the signing. */
const sign = () => {
  fireEvent.change(screen.getByRole('textbox', { name: /Your full name/ }), { target: { value: 'Lena Park' } })
  for (const box of screen.getAllByRole('checkbox')) if (!(box as HTMLInputElement).checked) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
}

describe('a paper off a signing code that holds no email and no mobile', () => {
  it('asks where the signed copy goes, under the paper and the name, with the line beside the lock', async () => {
    await open()
    const box = screen.getByTestId('signer-reach-box')
    expect(screen.getByRole('radiogroup', { name: 'Where should your signed copy go?' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Email' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('autocomplete')).toBe('email')
    expect(screen.getByTestId('signing-code-lock').textContent).toBe('Used only to send your copy and to show who signed. Nobody texts or calls you.')
    // After the paper's words and the name box, before the press that signs.
    const after = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(after(screen.getByText('Keep what we send you secret.'), box)).toBe(true)
    expect(after(screen.getByRole('textbox', { name: /Your full name/ }), box)).toBe(true)
    expect(after(box, screen.getByRole('button', { name: 'Submit signature' }))).toBe(true)
  })

  it('centres the question and its two presses, and keeps the box\'s label at the left (finding 1048)', async () => {
    await open()
    const ask = screen.getByTestId('signer-reach-ask')
    expect(ask.style.justifyContent).toBe('center')
    const question = screen.getByText('Where should your signed copy go?')
    // The question takes the whole line, centred, so the two presses stand under it, centred too.
    expect([question.style.flex, question.style.textAlign]).toEqual(['0 0 100%', 'center'])
    const presses = screen.getByRole('radiogroup', { name: 'Where should your signed copy go?' })
    expect(presses.parentElement).toBe(ask)
    expect([presses.style.justifyContent, presses.style.flexWrap]).toEqual(['center', 'wrap'])
    // The box's own label stays at the left over its box, as Your full name does.
    expect(screen.getByTestId('signer-reach-box').style.textAlign).toBe('left')
    const label = screen.getByText('Your email')
    expect(label.tagName).toBe('LABEL')
    expect(ask.contains(label)).toBe(false)
  })

  it('draws the typed signature\'s date on a line of its own at the right (finding 1047)', async () => {
    await open()
    const date = document.querySelector('[data-signature-date]') as HTMLElement
    expect(date.getAttribute('data-signature-date')).toBe('own-line')
    expect([date.style.flex, date.style.textAlign]).toEqual(['0 0 100%', 'right'])
  })

  it('holds the signing until one of the two is typed, and marks the box', async () => {
    await open()
    sign()
    expect(await screen.findByText('Type an email address or a mobile number.')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(screen.getByRole('textbox', { name: 'Your email' }), { target: { value: 'lena@example' } })
    // Typing in the box takes its mark off at once.
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('aria-invalid')).toBe('false')
    sign()
    expect(await screen.findByText('That email address does not look right.')).toBeTruthy()
    expect(posts).toEqual([])
  })

  it('says in a toast everything Submit signature still needs, and brings the page to the first of them (finding 1050)', async () => {
    await open()
    const brought = vi.fn()
    Element.prototype.scrollIntoView = brought
    const press = screen.getByRole('button', { name: 'Submit signature' })
    // Nothing given: the name, where the copy goes and both boxes, in the page's order, in one toast that is read out.
    fireEvent.click(press)
    const all = await screen.findByText('Still needed: your full name, where your copy goes and a tick in both boxes.')
    expect(all.closest('[role="alert"], [role="alertdialog"]')).not.toBeNull()
    const name = screen.getByRole('textbox', { name: /Your full name/ })
    expect(lastOf(brought.mock.contexts)).toBe(name)
    expect(document.activeElement).toBe(name)
    // Each thing's own red line stays: the line over the press for the name, and the copy's own box.
    expect(screen.getByText('Please enter your full name.').getAttribute('role')).toBe('alert')
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('aria-invalid')).toBe('true')
    expect(posts).toEqual([])

    // The name typed and both boxes ticked: only the copy is missing, and its box takes the cursor.
    sign()
    expect(await screen.findByText('Still needed: where your copy goes.')).toBeTruthy()
    const email = screen.getByRole('textbox', { name: 'Your email' })
    expect(lastOf(brought.mock.contexts)).toBe(email)
    expect(document.activeElement).toBe(email)
    expect(screen.getByText('Type an email address or a mobile number.')).toBeTruthy()
    expect(posts).toEqual([])

    // One box unticked: the toast names it and the box itself takes the cursor.
    fireEvent.change(email, { target: { value: 'lena@example.com' } })
    const agree = lastOf(screen.getAllByRole('checkbox')) as HTMLInputElement
    fireEvent.click(agree)
    fireEvent.click(press)
    expect(await screen.findByText('Still needed: a tick that you agree.')).toBeTruthy()
    expect(lastOf(brought.mock.contexts)).toBe(agree)
    expect(document.activeElement).toBe(agree)
    expect(posts).toEqual([])

    // Nothing missing: the press signs as before, and no new toast is said.
    const said = brought.mock.calls.length
    fireEvent.click(agree)
    fireEvent.click(press)
    await screen.findByText('Thank you')
    expect(posts).toHaveLength(1)
    expect(brought.mock.calls.length).toBe(said)
  })

  it('sends the email with the signature, and says a copy was emailed', async () => {
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your email' }), { target: { value: ' lena@example.com ' } })
    sign()
    await screen.findByText('Thank you')
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ token: 'tok-9', printedName: 'Lena Park', signerEmail: 'lena@example.com' })
    expect(posts[0]).not.toHaveProperty('signerMobile')
    expect(document.body.textContent).toContain('We emailed you a signed copy.')
  })

  it('opens the Thank you card with the card\'s own padding over the heading and none added (finding 1051)', async () => {
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your email' }), { target: { value: 'lena@example.com' } })
    sign()
    const heading = await screen.findByText('Thank you')
    const card = screen.getByTestId('customer-thank-you')
    expect(card.contains(heading)).toBe(true)
    // The white card around it keeps 1.5rem over its first line, as the signing page's card does. This adds none.
    expect(card.style.paddingTop).toBe('0px')
    expect([card.style.paddingLeft, card.style.paddingBottom]).toEqual(['2rem', '2rem'])
    // Nothing is drawn over the heading inside the card.
    expect(card.firstElementChild?.firstElementChild).toBe(heading)
    expect(card.parentElement?.firstElementChild).toBe(card)
  })

  it('takes a mobile in the email’s place, says a mobile gets no copy, and sends the mobile alone', async () => {
    signReply = { status: 200, json: { ok: true, documentId: 'pcd-9', signedCopy: 'not_sent' } }
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your email' }), { target: { value: 'kept, never sent' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Mobile instead' }))
    expect(screen.getByText('A mobile gets no copy. Ask for one after you sign.')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your mobile number' }), { target: { value: '(512) 555-0142' } })
    sign()
    await screen.findByText('Thank you')
    expect(posts[0]).toMatchObject({ signerMobile: '(512) 555-0142' })
    expect(posts[0]).not.toHaveProperty('signerEmail')
  })

  it('marks the box the function names, turned to its side of the switch', async () => {
    signReply = { status: 400, json: { code: 'bad_reach', box: 'mobile', error: 'That mobile number does not look right. Type all ten digits.' } }
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your email' }), { target: { value: 'lena@example.com' } })
    sign()
    expect(await screen.findByText('That mobile number does not look right. Type all ten digits.')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Mobile instead' }).getAttribute('aria-checked')).toBe('true')
    await waitFor(() => expect((screen.getByRole('button', { name: 'Submit signature' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('on our own device, handed over, the box takes nothing the browser remembers', async () => {
    await open('?t=tok-9&inperson=1')
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('autocomplete')).toBe('off')
  })
})

describe('every other paper', () => {
  it('is asked nothing: a paper that came by a link, or one that already holds an address', async () => {
    for (const asks of [false, undefined]) {
      paper = { ...PAPER, ...(asks === undefined ? {} : { asks_reach: asks }) }
      await open()
      expect(screen.queryByTestId('signer-reach-box')).toBeNull()
      sign()
      await screen.findByText('Thank you')
      expect(posts[0]).not.toHaveProperty('signerEmail')
      expect(posts[0]).not.toHaveProperty('signerMobile')
      cleanup()
      posts.length = 0
    }
  })
})
