// @vitest-environment jsdom
/**
 * The sign page's turn-back when the paper changed (finding 714). The signing answers `paper_changed` when the page
 * showed other words or other values than the paper reads now. The page said *Reload to read the new version* and
 * offered no press, so a signer on a phone had to find the browser's own reload. Now a press named **Reload** stands
 * under the sentence: it reads the paper again in place, and the signer agrees again to the words now shown. Every
 * name here is made up and the words are placeholders.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', async () => {
  const m = await import('../test/renderSmokeMocks')
  return m.useAuthModuleMock({ user: null, role: null })
})

import { ToastProvider } from '../contexts/ToastContext'
import ContractAccept from './ContractAccept'
import { installDomShims } from '../test/renderSmokeMocks'
import { CLAUSE_SIGN_WORDS } from '../lib/contracts/clauseSign'
import { PHONE_PRESS_MIN_HEIGHT } from '../lib/phonePress'

const seal = (codeName: string) => `[["code_name","${codeName}"],["signer_name","Lena Park"]]`
const paper = (codeName: string) => ({
  id: 'pcd-9',
  person_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: 'Branch manager',
  signing_for: 'Tallgrass Supply Co.',
  audience: 'outside',
  document_name: 'ZZ Test vendor paper',
  signing_body_html: `<p>Placeholder words about ${codeName}.</p>`,
  signing_body_format: 'html',
  canonical_document_url: null,
  form: null,
  clause_paper: null,
  blank_seal: seal(codeName),
})
const CHANGED = { status: 409, json: { code: 'paper_changed', error: 'The paper changed since you opened it.' } }
const SIGNED = { status: 200, json: { ok: true, documentId: 'pcd-9' } }

let loaded: Record<string, unknown> = paper('Sample Site A')
/** What the load answers; a status other than 200 is a refusal, `null` is a lost connection. */
let loadStatus: number | null = 200
let loads = 0
const posts: Record<string, unknown>[] = []
let acceptReply: { status: number; json: Record<string, unknown> } = SIGNED

beforeEach(() => {
  loaded = paper('Sample Site A')
  loadStatus = 200
  loads = 0
  posts.length = 0
  acceptReply = SIGNED
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('get-contract-for-signer')) {
        loads += 1
        if (loadStatus === null) throw new TypeError('Failed to fetch')
        return new Response(JSON.stringify(loadStatus === 200 ? loaded : {}), { status: loadStatus })
      }
      posts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
      return new Response(JSON.stringify(acceptReply.json), { status: acceptReply.status })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open() {
  installDomShims()
  return render(<ContractAccept />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <MemoryRouter initialEntries={['/contract/accept?t=tok-9']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          {children}
        </MemoryRouter>
      </ToastProvider>
    ),
  })
}

function sign(name: string) {
  fireEvent.change(screen.getByPlaceholderText(/full legal name|nombre legal completo/), { target: { value: name } })
  for (const box of screen.getAllByRole('checkbox')) if (!(box as HTMLInputElement).checked) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
}

/** Opens the page, signs, and is turned back because the site's code name changed meanwhile. */
async function turnedBack() {
  acceptReply = CHANGED
  open()
  await screen.findByText('Placeholder words about Sample Site A.')
  sign('Lena Park')
  await screen.findByText(CLAUSE_SIGN_WORDS.en.changed)
}

describe('the sign page when the paper changed since it was opened', () => {
  it('offers no Reload press before the signing says the paper changed', async () => {
    open()
    await screen.findByText('Placeholder words about Sample Site A.')
    expect(screen.queryByRole('button', { name: CLAUSE_SIGN_WORDS.en.reload })).toBeNull()
  })

  it('offers a press named Reload under the sentence, as tall as a fingertip', async () => {
    await turnedBack()
    const press = screen.getByRole('button', { name: 'Reload' })
    expect(CLAUSE_SIGN_WORDS.en.changed).toContain(`${CLAUSE_SIGN_WORDS.en.reload} to read`)
    expect(press.style.minHeight).toBe(`${PHONE_PRESS_MIN_HEIGHT}px`)
  })

  it('reads the paper again in place, and the signature then carries what the page now shows', async () => {
    await turnedBack()
    loaded = paper('Sample Site B')
    acceptReply = SIGNED
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(await screen.findByText('Placeholder words about Sample Site B.')).toBeTruthy()
    expect(loads).toBe(2)
    // The sentence and the press are gone, and nothing is agreed to yet: the signer agrees to the words now shown.
    expect(screen.queryByText(CLAUSE_SIGN_WORDS.en.changed)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
    for (const box of screen.getAllByRole('checkbox')) expect((box as HTMLInputElement).checked).toBe(false)
    // The name they typed is kept.
    expect((screen.getByPlaceholderText(/full legal name/) as HTMLInputElement).value).toBe('Lena Park')
    sign('Lena Park')
    await waitFor(() => expect(posts).toHaveLength(2))
    expect(posts[0]).toMatchObject({ blankSeal: seal('Sample Site A') })
    expect(posts[1]).toMatchObject({ blankSeal: seal('Sample Site B') })
    expect(await screen.findByText('Thank you')).toBeTruthy()
  })

  it('takes the press away once another answer replaces the sentence', async () => {
    await turnedBack()
    acceptReply = { status: 404, json: { error: 'Not found' } }
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    await waitFor(() => expect(posts).toHaveLength(2))
    await waitFor(() => expect(screen.queryByText(CLAUSE_SIGN_WORDS.en.changed)).toBeNull())
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
  })

  it('shows the load’s own failure with Try again when the reload gets no answer, never the old words', async () => {
    await turnedBack()
    loadStatus = null
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(document.body.textContent).not.toContain('Placeholder words about Sample Site A.')
    loadStatus = 200
    loaded = paper('Sample Site B')
    fireEvent.click(again)
    expect(await screen.findByText('Placeholder words about Sample Site B.')).toBeTruthy()
  })

  it('names the press in Spanish on a paper read in Spanish', () => {
    expect(CLAUSE_SIGN_WORDS.es.reload).toBe('Volver a cargar')
    expect(CLAUSE_SIGN_WORDS.es.changed.toLowerCase()).toContain('vuelva a cargar')
  })
})
