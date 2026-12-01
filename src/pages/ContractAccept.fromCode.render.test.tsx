// @vitest-environment jsdom
/**
 * The signing page's name box matches the page a signing code opens (the owner's pick of 2026-12-01). Its label
 * stands on the left over the box, and one line under the label says what the box is for. A signer sent on by a
 * code's page sees the three steps with the third lit, and the name as they gave it under the label. The box is
 * never filled for them: the typed name is the signature's own act (finding 736). Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

const PAPER = {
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
const posts: Array<Record<string, unknown>> = []

beforeEach(() => {
  window.sessionStorage.clear()
  posts.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(PAPER), { status: 200 })
      posts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
      return new Response(JSON.stringify({ ok: true, documentId: 'pcd-9' }), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open(state?: unknown) {
  installDomShims()
  render(<ContractAccept />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <MemoryRouter initialEntries={[{ pathname: '/contract/accept', search: '?t=tok-9', state }]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          {children}
        </MemoryRouter>
      </ToastProvider>
    ),
  })
  await screen.findByText('Keep what we send you secret.')
}
const nameBox = () => screen.getByRole('textbox', { name: /Your full name/ }) as HTMLInputElement
const describedBy = (box: HTMLElement) => document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent ?? ''

describe('the signing page’s name box, for every signer', () => {
  it('has its label on the left over the box, and says under the label what the box is for', async () => {
    await open()
    const field = screen.getByTestId('signature-name-field')
    expect(field.style.textAlign).toBe('left')
    expect(within(field).getByText('Your full name', { exact: false }).tagName).toBe('LABEL')
    expect(nameBox().style.minHeight).toBe('44px')
    expect(nameBox().style.fontSize).toBe('1rem')
    expect(describedBy(nameBox())).toBe('This is the name the paper is signed with.')
    // A signer who came by a link sees no steps, and no name is said.
    expect(screen.queryByTestId('signer-steps')).toBeNull()
  })
})

describe('a signer sent on by a signing code’s page', () => {
  it('sees the third step lit and the name as they gave it, in a box that is still empty', async () => {
    await open(codeHandOver('Lena Park'))
    const steps = within(screen.getByTestId('signer-steps')).getAllByRole('listitem')
    expect(steps.map((li) => [li.textContent, li.getAttribute('aria-current')])).toEqual([
      ['1Your name', null],
      ['2Read', null],
      ['3Sign', 'step'],
    ])
    expect(describedBy(nameBox())).toBe('This is the name the paper is signed with. As you gave it: Lena Park')
    // Finding 736 stands: the name is theirs to type.
    expect(nameBox().value).toBe('')
  })

  it('signs as before: the typed name, the two ticks and Submit signature', async () => {
    await open(codeHandOver('Lena Park'))
    expect(screen.getByRole('button', { name: 'Type' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Draw' })).toBeTruthy()
    fireEvent.change(nameBox(), { target: { value: 'Lena M. Park' } })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    await screen.findByText('Thank you')
    expect(posts[0]).toMatchObject({ printedName: 'Lena M. Park' })
  })
})
