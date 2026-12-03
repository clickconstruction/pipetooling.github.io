// @vitest-environment jsdom
/**
 * The Contract library's Preview, the page that prints (v2.9281). A blank nobody fills, a name in square brackets, is
 * drawn as a line to write on, so the page prints as a paper to fill in by hand. **Download** keeps the name, since
 * that file is for editing. Every word is a placeholder.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ContractBookPreview from './ContractBookPreview'
import { writeContractPreviewEntry } from '../lib/contractBookPreviewHandoff'
import { buildContractRichTextDocument } from '../lib/contractRichTextDocument'

// The page makes its Download a file in the browser, and jsdom has no such thing.
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:zz-test') as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const ENTRY = { document_name: 'ZZ Test secrecy paper', book_body_html: 'Company: [Company legal name]\nSection 4. [Reserved]', book_body_format: 'plain' }

function open(entry: typeof ENTRY) {
  const key = writeContractPreviewEntry(entry)
  return render(
    <MemoryRouter initialEntries={[`/contract/book-preview?k=${encodeURIComponent(key ?? '')}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ContractBookPreview />
    </MemoryRouter>,
  )
}

describe('ContractBookPreview · a blank nobody fills', () => {
  it('prints it as a line to write on, and leaves the paper’s own brackets', () => {
    open(ENTRY)
    expect(screen.getByRole('heading', { name: 'ZZ Test secrecy paper' })).toBeTruthy()
    const body = document.querySelector('.cbp-body')?.textContent ?? ''
    expect(body).toContain('Company: __________________')
    expect(body).not.toContain('[Company legal name]')
    expect(body).toContain('Section 4. [Reserved]')
  })

  it('Download keeps the name, since that file is for editing', () => {
    expect(buildContractRichTextDocument(ENTRY).content).toContain('[Company legal name]')
  })
})
