// @vitest-environment jsdom
/**
 * The page a signing code opens (punch list #458, step 5). Whoever scans a Leader's code lands here with no login:
 * the page says who shows the code and what they ask, takes a name and a company, and goes on to the signing page,
 * which asks where the signed copy goes (punch list #471, step 3). Only a function older than the page still asks an
 * email or a mobile here. A code that does not work says it has ended, offers the office's
 * number when the answer gives it, and nothing else. Every name and number here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))

import SigningCodePage from './SigningCodePage'
import { isUpdatePillHeldForSigning } from '../lib/updatePillSigningHold'
import { nextPersonPath } from '../lib/contracts/codeNextPerson'
import { installDomShims } from '../test/renderSmokeMocks'
import { SIGNING_DEVICE_KEY } from '../lib/contracts/signingDevice'

const TOKEN = 'a'.repeat(64)
const LINK = 'b'.repeat(64)
/** The id this device keeps: made up, and kept before each test so every post names the same one. */
const DEVICE = 'd'.repeat(32)
const FACTS: Record<string, unknown> = { company: 'Sample Plumbing', shown_by: 'Morgan Hale', document_name: 'Site secrecy agreement', document_name_es: 'Acuerdo de confidencialidad' }

type Reply = { status: number; json: Record<string, unknown> }
/** What a function older than the page answers a name alone with: it still asks an email or a mobile here. */
const ASKS_HERE: Reply = { status: 400, json: { code: 'bad_entry', box: 'reach', error: 'Type an email address or a mobile number.' } }
let readReply: Reply | Error
let openReply: Reply | Error
const reads: string[] = []
const posts: Record<string, unknown>[] = []

function Landed() {
  const { pathname, search } = useLocation()
  return <p data-testid="landed">{`${pathname}${search}`}</p>
}

function mount(search = `?c=${TOKEN}`, path = '/contract/code') {
  return render(
    <MemoryRouter initialEntries={[`${path}${search}`]}>
      <Routes>
        <Route path="/contract/code" element={<SigningCodePage />} />
        <Route path="/g/s/:token" element={<SigningCodePage />} />
        <Route path="/g/s" element={<SigningCodePage />} />
        <Route path="/contract/accept" element={<Landed />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Open the mobile's side of the one box, or the email's. */
const pick = (way: 'Email' | 'Mobile instead') => fireEvent.click(screen.getByRole('radio', { name: way }))
/** Type in a box by its label. A box behind its line or its side of the switch is opened first, as a person would. */
const type = (label: string, value: string) => {
  if (!screen.queryByLabelText(label, { exact: false })) {
    if (/company/i.test(label)) fireEvent.click(screen.getByTestId('signing-code-company-add'))
    else if (/mobile/i.test(label)) pick('Mobile instead')
    else if (/email/i.test(label)) pick('Email')
  }
  fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
}

beforeEach(() => {
  installDomShims()
  window.sessionStorage.clear()
  window.localStorage.setItem(SIGNING_DEVICE_KEY, DEVICE)
  reads.length = 0
  posts.length = 0
  readReply = { status: 200, json: FACTS }
  openReply = { status: 200, json: { ok: true, accept_url: `http://localhost:3000/contract/accept?t=${LINK}` } }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const post = init?.method === 'POST'
      if (post) posts.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
      else reads.push(String(url))
      const reply = post ? openReply : readReply
      if (reply instanceof Error) throw reply
      return { ok: reply.status >= 200 && reply.status < 300, status: reply.status, json: async () => reply.json } as Response
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a code that works', () => {
  it('says who shows the code and what they ask, and names no site', async () => {
    mount()
    expect(await screen.findByRole('heading', { name: 'Site secrecy agreement' })).toBeTruthy()
    // The head: the company's mark and name, and who asked. True of a code on a screen and of a printed one.
    expect(screen.getByTestId('signing-code-company').textContent).toBe(FACTS.company)
    expect(screen.getByTestId('signing-code-company').querySelector('img')?.getAttribute('src')).toBe('/favicon.svg')
    expect(screen.getByTestId('signing-code-asked').textContent).toBe('Morgan asked you to sign')
    // The paper's card: its name, and no minutes, since this page holds no words of the paper to count.
    expect(screen.getByTestId('signing-code-paper').textContent).toBe('Site secrecy agreementNo account needed.')
    // Three steps, the first one lit.
    const steps = within(screen.getByTestId('signer-steps')).getAllByRole('listitem')
    expect(steps.map((li) => [li.textContent, li.getAttribute('aria-current')])).toEqual([
      ['1Your name', 'step'],
      ['2Read', null],
      ['3Sign', null],
    ])
    // No email and no mobile is asked here: the signing page asks where the copy goes, after the paper is read.
    expect(screen.queryByText('Where should your signed copy go?')).toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.queryByTestId('signing-code-lock')).toBeNull()
    // The company is behind a quiet line until it is asked for.
    expect(screen.getByRole('button', { name: 'Signing for a company? Add it' })).toBeTruthy()
    expect(reads).toHaveLength(1)
    expect(reads[0]).toContain(`/functions/v1/signing-code-open?token=${TOKEN}`)
    expect(document.body.textContent ?? '').not.toMatch(/site at|address/i)
    expect(screen.queryByTestId('signing-code-in-person')).toBeNull()
    expect(screen.getAllByRole('textbox').map((box) => box.getAttribute('autocomplete'))).toEqual(['name'])
    fireEvent.click(screen.getByRole('button', { name: 'Signing for a company? Add it' }))
    expect(screen.getAllByRole('textbox').map((box) => box.getAttribute('autocomplete'))).toEqual(['name', 'organization'])
  })

  it('reads in Spanish at one press, the paper’s name with it', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByRole('heading', { name: 'Acuerdo de confidencialidad' })).toBeTruthy()
    expect(screen.getByTestId('signing-code-asked').textContent).toBe('Morgan le pidió firmar')
    expect(within(screen.getByTestId('signer-steps')).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1Su nombre', '2Leer', '3Firmar'])
    expect(screen.getByRole('button', { name: 'Leer el documento' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('button', { name: 'Read the paper' })).toBeTruthy()
  })

  it('says the page’s language to the browser, and puts it back on leaving (finding 829)', async () => {
    document.documentElement.lang = 'en'
    const { unmount } = mount()
    await screen.findByTestId('signing-code-form')
    expect(document.documentElement.lang).toBe('en')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(document.documentElement.lang).toBe('es')
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(document.documentElement.lang).toBe('en')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    unmount()
    expect(document.documentElement.lang).toBe('en')
  })

  it('holds the app’s new-version pill while the paper’s facts show, and lets go on leaving (finding 836)', async () => {
    expect(isUpdatePillHeldForSigning()).toBe(false)
    const { unmount } = mount()
    await screen.findByTestId('signing-code-form')
    expect(isUpdatePillHeldForSigning()).toBe(true)
    unmount()
    expect(isUpdatePillHeldForSigning()).toBe(false)
  })

  it('sends who they are and goes on to the signing page', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    type('Your company', 'Tallgrass Supply')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect((await screen.findByTestId('landed')).textContent).toBe(`/contract/accept?t=${LINK}`)
    // A name, a company and the id this device keeps. No email and no mobile: the signing page asks.
    expect(posts).toEqual([{ token: TOKEN, name: 'Lena Park', company: 'Tallgrass Supply', device: DEVICE, public_origin: window.location.origin }])
    // A paper that prints no title asks for none.
    expect(screen.queryByLabelText('Your title', { exact: false })).toBeNull()
  })

  it('opens at the short address a code is drawn with, and sends the token from its path (punch list #471, step 2)', async () => {
    mount('', '/g/s/0123456789abcde')
    await screen.findByTestId('signing-code-form')
    expect(reads).toHaveLength(1)
    expect(reads[0]).toContain('signing-code-open?token=0123456789abcde')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect((await screen.findByTestId('landed')).textContent).toBe(`/contract/accept?t=${LINK}`)
    expect(posts[0]).toMatchObject({ token: '0123456789abcde', name: 'Lena Park' })
  })

  it('the short address cut off reads no code, as the old address with no token does', async () => {
    const cut = mount('', '/g/s')
    await waitFor(() => expect(cut.container.textContent).not.toBe(''))
    const words = cut.container.textContent
    cleanup()
    const bare = mount('')
    await waitFor(() => expect(bare.container.textContent).toBe(words))
    expect(reads).toEqual([])
  })

  it('says the code is full as the page opens, and keeps the name box for someone mid-paper (punch list #458)', async () => {
    readReply = { status: 200, json: { ...FACTS, full: true } }
    mount()
    await screen.findByTestId('signing-code-form')
    expect(screen.getByTestId('signing-code-full').textContent).toBe('This code has made every paper it can. Ask Morgan Hale for a new one. Type your name the same way to get back to your paper.')
    expect(screen.getByLabelText('Your full name')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Read the paper' })).toBeTruthy()
  })

  it('draws no full line on a code with room', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    expect(screen.queryByTestId('signing-code-full')).toBeNull()
  })

  it('asks for a title when the paper prints one, and sends it', async () => {
    readReply = { status: 200, json: { ...FACTS, asks_title: true } }
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(screen.getByText('Type your title. The paper prints it.')).toBeTruthy()
    expect(posts).toEqual([])
    type('Your title', 'Branch manager')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('landed')
    expect(posts[0]).toMatchObject({ name: 'Lena Park', title: 'Branch manager' })
  })

  it('shows the title box when the function asks for one the page did not know of', async () => {
    openReply = { status: 400, json: { code: 'bad_entry', box: 'title' } }
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(await screen.findByText('Type your title. The paper prints it.')).toBeTruthy()
    expect(screen.getByLabelText('Your title', { exact: false })).toBeTruthy()
  })

  it('marks a name that reads wrong and makes no call', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(screen.getByText('Type your full name.')).toBeTruthy()
    type('Your full name', '7')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(screen.getByText('Type your full name.')).toBeTruthy()
    expect(posts).toEqual([])
  })

  it('makes an id for a device that keeps none, and keeps it for the next page', async () => {
    window.localStorage.removeItem(SIGNING_DEVICE_KEY)
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('landed')
    expect(posts[0]?.device).toMatch(/^[0-9a-f]{32}$/)
    expect(window.localStorage.getItem(SIGNING_DEVICE_KEY)).toBe(posts[0]?.device)
  })

  it('keeps a mark on a box while another box is typed in', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    const name = screen.getByRole('textbox', { name: 'Your full name' })
    await waitFor(() => expect(name.getAttribute('aria-invalid')).toBe('true'))
    type('Your company', 'Tallgrass Supply')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    type('Your full name', 'L')
    expect(name.getAttribute('aria-invalid')).toBe('false')
  })

  it('sends once more by itself when the first send got no answer, and goes on to the paper (finding 735)', async () => {
    const good = openReply
    openReply = new TypeError('Failed to fetch')
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    // The first send is refused before any answer; the connection is back for the second.
    await waitFor(() => expect(posts).toHaveLength(1))
    openReply = good
    expect((await screen.findByTestId('landed', undefined, { timeout: 3000 })).textContent).toBe(`/contract/accept?t=${LINK}`)
    expect(posts).toHaveLength(2)
    expect(posts[1]).toEqual(posts[0])
    expect(screen.queryByTestId('signing-code-send-failed')).toBeNull()
  })

  it('marks the box the function names', async () => {
    openReply = { status: 400, json: { code: 'bad_entry', box: 'name', error: 'x' } }
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(await screen.findByText('Type your full name.')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Your full name' }).getAttribute('aria-invalid')).toBe('true')
  })

  it('says so when they already signed, when the code is full, and when the paper cannot be signed now', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ code: 'already_signed' }, 'You already signed this paper. Nothing more is needed from you.'],
      // The page names who made the code, so the full line names them too (finding 1016).
      [{ code: 'full' }, 'This code has made every paper it can. Ask Morgan Hale for a new one.'],
      [{ code: 'paper_not_ready' }, 'This paper cannot be signed right now. Tell the person who showed you the code.'],
    ]
    for (const [json, words] of cases) {
      openReply = { status: 409, json }
      mount()
      await screen.findByTestId('signing-code-form')
      type('Your full name', 'Lena Park')
        fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
      expect((await screen.findByTestId('signing-code-note')).textContent).toBe(words)
      cleanup()
    }
  })

  it('lands on ended when the code ended while they typed', async () => {
    openReply = { status: 410, json: { code: 'ended' } }
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(await screen.findByTestId('signing-code-ended')).toBeTruthy()
    expect(screen.queryByTestId('signing-code-form')).toBeNull()
  })

  it('says the send failed in the public pages’ own voice, and keeps what was typed', async () => {
    openReply = new TypeError('Failed to fetch')
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(await screen.findByTestId('signing-code-send-failed')).toBeTruthy()
    expect((screen.getByLabelText('Your full name', { exact: false }) as HTMLInputElement).value).toBe('Lena Park')
    await waitFor(() => expect((screen.getByTestId('signing-code-go') as HTMLButtonElement).disabled).toBe(false))
  })
})

describe('a function older than the page, which still asks an email or a mobile here', () => {
  /** Type a name and press: the older function refuses a name alone, and the page shows the one box. */
  const asked = async () => {
    openReply = ASKS_HERE
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('signer-reach-box')
  }

  it('shows the one question with nothing marked wrong, since the person did nothing wrong', async () => {
    await asked()
    expect(screen.getByText('Where should your signed copy go?')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Email' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Mobile instead' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByTestId('signing-code-lock').textContent).toBe('Used only to send your copy and to show who signed. Nobody texts or calls you.')
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('aria-invalid')).toBe('false')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(posts).toHaveLength(1)
  })

  it('sends the email with the name, and goes on to the signing page', async () => {
    await asked()
    openReply = { status: 200, json: { ok: true, accept_url: `http://localhost:3000/contract/accept?t=${LINK}` } }
    type('Your email', 'lena@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect((await screen.findByTestId('landed')).textContent).toBe(`/contract/accept?t=${LINK}`)
    expect(posts[1]).toEqual({ token: TOKEN, name: 'Lena Park', company: '', email: 'lena@example.com', mobile: '', device: DEVICE, public_origin: window.location.origin })
  })

  it('takes a mobile in the email’s place', async () => {
    await asked()
    openReply = { status: 200, json: { ok: true, accept_url: `http://localhost:3000/contract/accept?t=${LINK}` } }
    type('Your mobile number', '(512) 555-0142')
    expect(screen.getByText('A mobile gets no copy. Ask for one after you sign.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('landed')
    expect(posts[1]).toMatchObject({ name: 'Lena Park', email: '', mobile: '(512) 555-0142' })
  })

  it('marks a box that reads wrong and makes no call', async () => {
    await asked()
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(screen.getByText('Type an email address or a mobile number.')).toBeTruthy()
    type('Your email', 'lena@example')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(screen.getByText('That email address does not look right.')).toBeTruthy()
    expect(posts).toHaveLength(1)
  })

  it('marks the box the function names', async () => {
    await asked()
    openReply = { status: 400, json: { code: 'bad_entry', box: 'mobile', error: 'x' } }
    type('Your mobile number', '5125550142')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect(await screen.findByText('That mobile number does not look right. Type all ten digits.')).toBeTruthy()
  })

  it('takes the red mark off a box as soon as it is typed in, and off both of the pair when either is (finding 737)', async () => {
    await asked()
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    // Neither an email nor a mobile: the one box is marked and the line shows.
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('aria-invalid')).toBe('true'))
    expect(screen.getByRole('alert')).toBeTruthy()
    // The other side of the switch wears the same mark: the pair is marked, whichever of the two is showing.
    pick('Mobile instead')
    expect(screen.getByRole('textbox', { name: 'Your mobile number' }).getAttribute('aria-invalid')).toBe('true')
    type('Your mobile number', '5')
    // No press was needed: the mark and its line are gone, from this side and from the other.
    expect(screen.getByRole('textbox', { name: 'Your mobile number' }).getAttribute('aria-invalid')).toBe('false')
    expect(screen.queryByRole('alert')).toBeNull()
    pick('Email')
    expect(screen.getByRole('textbox', { name: 'Your email' }).getAttribute('aria-invalid')).toBe('false')
    expect(posts).toHaveLength(1)
  })

  it('reads in Spanish too', async () => {
    await asked()
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByRole('textbox', { name: 'Su correo electrónico' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Mejor celular' }))
    expect(screen.getByRole('textbox', { name: 'Su número de celular' })).toBeTruthy()
  })
})

describe('our own phone, handed over', () => {
  it('says whose device it is and carries the mark on to the signing page', async () => {
    mount(`?c=${TOKEN}&inperson=1`)
    expect((await screen.findByTestId('signing-code-in-person')).textContent).toBe('You are on Morgan Hale’s device. Sign here, then hand it back.')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    expect((await screen.findByTestId('landed')).textContent).toBe(`/contract/accept?t=${LINK}&inperson=1`)
    // The signing page it hands on to can offer the next person this code's page again (finding 726).
    expect(nextPersonPath(LINK)).toBe(`/contract/code?c=${TOKEN}&inperson=1`)
  })

  it('keeps no way back for a page opened on the signer’s own phone', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('landed')
    expect(nextPersonPath(LINK)).toBeNull()
  })

  it('offers nothing the browser remembers, so the next person starts clean', async () => {
    mount(`?c=${TOKEN}&inperson=1`)
    await screen.findByTestId('signing-code-form')
    fireEvent.click(screen.getByTestId('signing-code-company-add'))
    expect(screen.getAllByRole('textbox').map((box) => box.getAttribute('autocomplete'))).toEqual(['off', 'off'])
    expect(screen.getAllByRole('textbox').map((box) => (box as HTMLInputElement).value)).toEqual(['', ''])
  })

  it('offers nothing the browser remembers in the box an older function asks for, either', async () => {
    openReply = ASKS_HERE
    mount(`?c=${TOKEN}&inperson=1`)
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('signer-reach-box')
    for (const way of ['Email', 'Mobile instead'] as const) {
      pick(way)
      expect(screen.getAllByRole('textbox').map((box) => box.getAttribute('autocomplete'))).toEqual(['off', 'off'])
    }
  })
})

describe('a code that does not work', () => {
  it('says it has ended, and names no paper and nobody', async () => {
    readReply = { status: 410, json: { code: 'ended', error: 'This code has ended.' } }
    mount()
    const ended = await screen.findByTestId('signing-code-ended')
    expect(ended.textContent).toBe('This code has ended.Ask the person who showed it for a new one.')
    expect(screen.queryByTestId('signing-code-form')).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(/Morgan|secrecy/i)
  })

  it('offers Call the office when the answer gives the number, and still names no paper and nobody (punch list #471, step 4)', async () => {
    readReply = { status: 410, json: { code: 'ended', error: 'This code has ended.', phone: '(555) 010-0199' } }
    mount()
    const ended = await screen.findByTestId('signing-code-ended')
    // The ended words are the same words, and the press sits under them.
    expect(ended.textContent).toBe('This code has ended.Ask the person who showed it for a new one.')
    const call = screen.getByRole('link', { name: 'Call the office' })
    expect(call.getAttribute('href')).toMatch(/^tel:\+?[0-9]+$/)
    expect(call.getAttribute('href')).toContain('5550100199')
    expect(ended.contains(call)).toBe(false)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(/Morgan|secrecy/i)
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByRole('link', { name: 'Llamar a la oficina' })).toBeTruthy()
  })

  it('draws no press when the answer gives no number: a function older than the page', async () => {
    readReply = { status: 410, json: { code: 'ended' } }
    mount()
    await screen.findByTestId('signing-code-ended')
    expect(screen.queryByRole('link', { name: 'Call the office' })).toBeNull()
  })

  it('offers the call when the code ended while they typed, too', async () => {
    openReply = { status: 410, json: { code: 'ended', phone: '(555) 010-0199' } }
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('signing-code-ended')
    expect(screen.getByRole('link', { name: 'Call the office' })).toBeTruthy()
  })

  it('says the same with no token in the address, and asks the function nothing', async () => {
    mount('')
    expect(await screen.findByTestId('signing-code-ended')).toBeTruthy()
    expect(reads).toEqual([])
  })

  it('says it in Spanish too', async () => {
    readReply = { status: 410, json: { code: 'ended' } }
    mount()
    await screen.findByTestId('signing-code-ended')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByTestId('signing-code-ended').textContent).toBe('Este código ya terminó.Pida uno nuevo a la persona que se lo mostró.')
  })

  it('offers Try again when the read itself fails, and reads again', async () => {
    readReply = new TypeError('Failed to fetch')
    mount()
    expect(await screen.findByTestId('signing-code-failed')).toBeTruthy()
    readReply = { status: 200, json: FACTS }
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('signing-code-form')).toBeTruthy()
    expect(reads).toHaveLength(2)
  })

  it('says a paper cannot be signed now when the function says so', async () => {
    readReply = { status: 409, json: { code: 'paper_not_ready' } }
    mount()
    expect((await screen.findByTestId('signing-code-note')).textContent).toBe('This paper cannot be signed right now. Tell the person who showed you the code.')
  })
})

describe('a screen reader', () => {
  /** What a box is described by: the words its `aria-describedby` points at, in order. */
  const describedBy = (box: HTMLElement): string[] =>
    (box.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent ?? `(no element ${id})`)

  it('hears each box by its own name, with no hint and no refusal in it (finding 721)', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    // The name is exact: a label that wrapped its box and its hint read as one long name.
    fireEvent.click(screen.getByTestId('signing-code-company-add'))
    const labelled = () => screen.getAllByRole('textbox').map((box) => (box.id ? document.querySelector(`label[for="${box.id}"]`)?.textContent : null))
    expect(labelled()).toEqual(['Your full name', 'Your company'])
    for (const name of ['Your full name', 'Your company']) expect(screen.getByRole('textbox', { name })).toBeTruthy()
    expect(describedBy(screen.getByRole('textbox', { name: 'Your full name' }))).toEqual([])
    expect(describedBy(screen.getByRole('textbox', { name: 'Your company' }))).toEqual(['Leave the company empty if you sign for yourself.'])
  })

  it('hears the box an older function asks for by its own name, described by the line with the lock', async () => {
    openReply = ASKS_HERE
    mount()
    await screen.findByTestId('signing-code-form')
    type('Your full name', 'Lena Park')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await screen.findByTestId('signer-reach-box')
    // The one box is described by the line with the lock, and a mobile by what a mobile gets too.
    const lock = 'Used only to send your copy and to show who signed. Nobody texts or calls you.'
    expect(describedBy(screen.getByRole('textbox', { name: 'Your email' }))).toEqual([lock])
    pick('Mobile instead')
    expect(describedBy(screen.getByRole('textbox', { name: 'Your mobile number' }))).toEqual(['A mobile gets no copy. Ask for one after you sign.', lock])
    // The switch is a pair of choices named by the question.
    expect(screen.getByRole('radiogroup', { name: 'Where should your signed copy go?' })).toBeTruthy()
    // Neither typed: the one box is described by the refusal first, on either side of the switch.
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    await waitFor(() => expect(describedBy(screen.getByRole('textbox', { name: 'Your mobile number' }))).toHaveLength(3))
    const refusal = screen.getByRole('alert').textContent
    expect(describedBy(screen.getByRole('textbox', { name: 'Your mobile number' }))[0]).toBe(refusal)
    pick('Email')
    expect(describedBy(screen.getByRole('textbox', { name: 'Your email' }))[0]).toBe(refusal)
  })

  it('hears a refusal as what the box is described by, and the name stays the name', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    fireEvent.click(screen.getByRole('button', { name: 'Read the paper' }))
    const name = await screen.findByRole('textbox', { name: 'Your full name' })
    await waitFor(() => expect(describedBy(name)).toHaveLength(1))
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(describedBy(name)[0]).toBe(screen.getByRole('alert').textContent)
    // Typed in, the refusal goes and the name is described by nothing again.
    type('Your full name', 'Lena Park')
    expect(describedBy(name)).toEqual([])
    expect(name.getAttribute('aria-invalid')).toBe('false')
  })

  it('hears the names in Spanish once the page reads in Spanish', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    fireEvent.click(screen.getByRole('button', { name: '¿Firma por una empresa? Agréguela' }))
    for (const name of ['Su nombre completo', 'Su empresa']) expect(screen.getByRole('textbox', { name })).toBeTruthy()
  })
})

describe('a thumb', () => {
  it('finds every press and box 44 px tall or more', async () => {
    mount()
    await screen.findByTestId('signing-code-form')
    const tall = (el: HTMLElement) => Number.parseFloat(el.style.minHeight || '0')
    expect(tall(screen.getByTestId('signing-code-lang'))).toBeGreaterThanOrEqual(44)
    expect(tall(screen.getByTestId('signing-code-go'))).toBeGreaterThanOrEqual(44)
    for (const input of screen.getAllByRole('textbox')) expect(tall(input as HTMLElement), (input as HTMLInputElement).autocomplete).toBeGreaterThanOrEqual(44)
  })
})
