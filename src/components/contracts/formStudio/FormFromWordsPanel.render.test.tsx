// @vitest-environment jsdom
/**
 * New form from a paper's words (punch list #452): the panel lists the Contract library's papers of words, starts the
 * form with the paper's name, holds its press until our name is typed, and makes a form whose boxes are the ones ticked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { FormSchema } from '../../../lib/forms/formSchema'

const io = vi.hoisted(() => ({
  papers: [] as Array<{ id: string; name: string; body: string; format: string | null }>,
  made: [] as Array<{ name: string; revisionLabel: string; docType: string; schema: FormSchema; pdf: ArrayBuffer }>,
  fail: null as null | string,
}))
vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../../lib/forms/paperToFormIo', () => ({ listWordedPapers: async () => io.papers }))
vi.mock('../../../lib/forms/formTemplateRepo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../lib/forms/formTemplateRepo')>()
  return {
    ...real,
    createFormTemplate: async (input: (typeof io.made)[number]) => {
      if (io.fail) throw new Error(io.fail)
      io.made.push(input)
      return { id: 'f-new', name: input.name, revision_label: input.revisionLabel, schema: input.schema, status: 'draft', doc_type: input.docType }
    },
  }
})

import { FormFromWordsPanel } from './FormFromWordsPanel'
import { renderWithProviders } from '../../../test/renderSmokeMocks'

/** Every name is made up, and the clauses are placeholder words. */
const PAPER = { id: 'p1', name: 'Site secrecy agreement (sample)', body: '1. What is kept secret. Placeholder words.\n\n2. How long it lasts. Placeholder words.', format: 'markdown' }

describe('FormFromWordsPanel', () => {
  beforeEach(() => {
    io.papers = [PAPER, { id: 'p2', name: 'A link only', body: '   ', format: 'markdown' }]
    io.made = []
    io.fail = null
    localStorage.clear()
  })
  afterEach(cleanup)

  it('starts the form with the paper’s name and holds the press until our name is typed', async () => {
    renderWithProviders(<FormFromWordsPanel onCreated={() => {}} />)
    await screen.findByRole('option', { name: 'Site secrecy agreement (sample)' })
    const press = screen.getByRole('button', { name: 'Make the form and open it' }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'p1' } })
    expect((screen.getByLabelText('Form name') as HTMLInputElement).value).toBe('Site secrecy agreement (sample)')
    expect(screen.getByText('2 paragraphs will be drawn. The paper in the library is not changed.')).toBeTruthy()
    expect(screen.getByText('Type our name as the paper should say it.')).toBeTruthy()
    expect(press.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Our name on the paper'), { target: { value: 'Tall Pine Plumbing (sample)' } })
    expect(press.disabled).toBe(false)
  })

  it('makes a form with the boxes that were ticked and hands it up to open', async () => {
    const onCreated = vi.fn()
    renderWithProviders(<FormFromWordsPanel onCreated={onCreated} />)
    await screen.findByRole('option', { name: 'Site secrecy agreement (sample)' })
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Our name on the paper'), { target: { value: 'Tall Pine Plumbing (sample)' } })
    fireEvent.click(screen.getByLabelText('Mailing address'))
    fireEvent.click(screen.getByLabelText('Email'))
    fireEvent.click(screen.getByRole('button', { name: 'Make the form and open it' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(io.made).toHaveLength(1)
    expect(io.made[0]!.name).toBe('Site secrecy agreement (sample)')
    expect(io.made[0]!.revisionLabel).toBe('From the words of Site secrecy agreement (sample)')
    expect(io.made[0]!.docType).toBe('agreement')
    expect(io.made[0]!.schema.boxes.map((b) => b.key)).toEqual(['legal_name', 'signer_name', 'title', 'email', 'signature', 'date_signed'])
    expect(io.made[0]!.pdf.byteLength).toBeGreaterThan(500)
    // Our name is remembered for the next form.
    expect(localStorage.getItem('pt.formStudio.paperCompany')).toBe('Tall Pine Plumbing (sample)')
  })

  it('a paper with no words is refused in words, and a form that is not made says why', async () => {
    renderWithProviders(<FormFromWordsPanel onCreated={() => {}} />)
    await screen.findByRole('option', { name: 'A link only' })
    fireEvent.change(screen.getByLabelText('Our name on the paper'), { target: { value: 'Tall Pine Plumbing (sample)' } })
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'p2' } })
    expect(screen.getByText('This paper has no words of its own.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Make the form and open it' }) as HTMLButtonElement).disabled).toBe(true)
    io.fail = 'Could not store the PDF: not allowed'
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'p1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Make the form and open it' }))
    expect(await screen.findByText('Could not store the PDF: not allowed')).toBeTruthy()
  })
})
