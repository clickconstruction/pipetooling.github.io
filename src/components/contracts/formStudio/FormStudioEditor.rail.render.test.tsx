// @vitest-environment jsdom
/**
 * The Form Studio's rail (punch list #452): a pressed kind is armed, the next press places it for the party picked,
 * a box says whose it is, and the settings read what the box is about.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import type { FormTemplateRow } from '../../../lib/forms/formTemplateRepo'
import { emptyFormSchema } from '../../../lib/forms/formSchema'

vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The page itself is pdf.js on a canvas, which jsdom cannot draw. The boxes over it are what this test reads.
vi.mock('./PdfPageCanvas', () => ({ PdfPageCanvas: () => <div data-page /> }))

import { FormStudioEditor } from './FormStudioEditor'
import { renderWithProviders } from '../../../test/renderSmokeMocks'

const ROW: FormTemplateRow = {
  id: 'f-1',
  name: 'Vendor secrecy form',
  revision_label: '',
  pdf_storage_path: 'f-1.pdf',
  pdf_sha256: null,
  page_count: 1,
  schema: emptyFormSchema([{ width: 612, height: 792 }]),
  status: 'draft',
  doc_type: 'agreement',
  superseded_by_id: null,
  created_by: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  published_at: null,
}

function draw() {
  return renderWithProviders(<FormStudioEditor row={ROW} pdf={new ArrayBuffer(8)} packets={[]} bookEntries={[]} onBack={() => {}} onSaved={() => {}} onPdfReplaced={() => {}} />)
}

function count(container: HTMLElement, who: 'signer' | 'ours'): string {
  return container.querySelector(`[data-owner-count="${who}"]`)?.textContent ?? ''
}

/** A kind's press on the rail, by its id: several kinds share a word with a label elsewhere on the screen. */
function kind(container: HTMLElement, id: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[data-kind="${id}"]`)
  if (!el) throw new Error(`no kind ${id} on the rail`)
  return el
}

describe('FormStudioEditor · the rail of kinds', () => {
  afterEach(() => {
    cleanup()
    sessionStorage.clear()
  })

  it('draws every group, with the signer picked and nothing armed', () => {
    const { container } = draw()
    const rail = screen.getByRole('navigation', { name: 'Kinds of field' })
    for (const title of ['Placing for', 'Signing', 'About the signer', 'Anything else', 'In one press']) expect(within(rail).getByText(title)).toBeTruthy()
    expect(within(rail).getByRole('button', { name: 'The signer' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('status')).toBeNull()
    expect(count(container, 'signer')).toBe('0 for the signer')
    expect(count(container, 'ours')).toBe('0 ours')
  })

  it('a pressed kind is armed, and the next press places it as the signer’s with its settings read', () => {
    const { container } = draw()
    fireEvent.click(screen.getByRole('button', { name: /Mailing address/ }))
    expect(screen.getByRole('status').textContent).toContain('Mailing address is ready. Press a spot on the page.')
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    expect(screen.queryByRole('status')).toBeNull()
    const box = container.querySelector('[data-box-key="address"]')
    expect(box?.getAttribute('data-box-owner')).toBe('signer')
    expect(box?.textContent).toBe('Mailing address *')
    expect(count(container, 'signer')).toBe('1 for the signer')
    expect((screen.getByLabelText('What the box is about') as HTMLSelectElement).value).toBe('address')
    expect((screen.getByLabelText('Whose the box is') as HTMLSelectElement).value).toBe('signer')
    const ahead = screen.getByLabelText('Fill in ahead') as HTMLSelectElement
    expect(ahead.value).toBe('known')
    expect(ahead.disabled).toBe(false)
    fireEvent.change(ahead, { target: { value: 'none' } })
    expect((screen.getByLabelText('Fill in ahead') as HTMLSelectElement).value).toBe('none')
  })

  it('a number is kept hidden from the day it is placed, and a plain box can be told what it is about', () => {
    const { container } = draw()
    fireEvent.click(kind(container, 'number'))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    expect((screen.getByRole('checkbox', { name: /sensitive/ }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Fill in ahead') as HTMLSelectElement).disabled).toBe(true)
    expect(screen.getByText('This one is never filled in ahead.')).toBeTruthy()
    fireEvent.click(kind(container, 'text'))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    const about = screen.getByLabelText('What the box is about') as HTMLSelectElement
    expect(about.value).toBe('')
    fireEvent.change(about, { target: { value: 'title' } })
    expect((screen.getByLabelText('What the box is about') as HTMLSelectElement).value).toBe('title')
  })

  it('a kind placed for us is the office’s, and the signer’s block places four boxes', () => {
    const { container } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Us, after they sign' }))
    fireEvent.click(kind(container, 'signature'))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    expect(container.querySelector('[data-box-key="signature"]')?.getAttribute('data-box-owner')).toBe('office')
    expect(count(container, 'ours')).toBe('1 ours')
    fireEvent.click(screen.getByRole('button', { name: 'The signer' }))
    fireEvent.click(screen.getByRole('button', { name: /Signer’s block/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    expect(container.querySelectorAll('[data-box-owner="signer"]')).toHaveLength(4)
    expect(count(container, 'signer')).toBe('4 for the signer')
  })

  it('a second press on an armed kind, or Cancel, puts it down', () => {
    draw()
    const kind = screen.getByRole('button', { name: /Legal name/ })
    fireEvent.click(kind)
    expect(kind.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(kind)
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(kind)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(kind.getAttribute('aria-pressed')).toBe('false')
  })
})
