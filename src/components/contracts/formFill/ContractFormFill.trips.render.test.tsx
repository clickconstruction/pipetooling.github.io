// @vitest-environment jsdom
/**
 * The vendor's form page, three small trips of the NDA road's walk (finding 528): **Change** moved the card and left
 * the cursor on the press; **Español** stood 29 px tall; and one line is drawn twice, in its box on the page and in
 * the card that asks it, so two boxes read the name *Your title*. The fourth, the hold's line, is the page's own
 * (`formFillState.test.ts` and `ContractAcceptSignatureForm.render.test.tsx`). Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { emptyFormSchema, type FormSchema, type FormValues } from '../../../lib/forms/formSchema'
import { placeKind } from '../../../lib/forms/formKinds'

const media = vi.hoisted(() => ({ narrow: true }))
vi.mock('../../../hooks/useMatchMedia', () => ({ useMatchMedia: () => media.narrow }))
// The page is pdf.js on a canvas, which jsdom cannot draw. The inputs over it and the cards under it are what is read.
vi.mock('../formStudio/PdfPageCanvas', () => ({ PdfPageCanvas: () => <div data-page /> }))

import { ContractFormFill } from './ContractFormFill'

function schema(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  s = placeKind(s, 'legal_name', 1, 'signer', { x: 60, y: 700 }).schema
  s = placeKind(s, 'title', 1, 'signer', { x: 60, y: 660 }).schema
  s = placeKind(s, 'email', 1, 'signer', { x: 60, y: 620 }).schema
  s = placeKind(s, 'signature', 1, 'signer', { x: 60, y: 300 }).schema
  return s
}

function Page() {
  const [values, setValues] = useState<FormValues>({ legal_name: 'Harbor Line Supply' })
  const [lang, setLang] = useState<'en' | 'es'>('en')
  return <ContractFormFill schema={schema()} templateUrl="/form.pdf" values={values} onValuesChange={setValues} lang={lang} onLangChange={setLang} errors={{}} todayLabel="Nov 30, 2026" signature={null} seeded={{}} />
}
const lens = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-lens]')!

describe('ContractFormFill · the vendor’s form page (finding 528)', () => {
  beforeEach(() => {
    media.narrow = true
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })))
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('on a phone, Change opens the card on that line and puts the cursor in its box', async () => {
    const { container } = render(<Page />)
    const change = await screen.findByRole('button', { name: 'Change: Your title' })
    change.focus()
    fireEvent.click(change)
    // The card is on the line, and the cursor is in its box: it was left on the press.
    await waitFor(() => expect(document.activeElement).toBe(within(lens(container)).getByLabelText('Your title')))
    expect(document.activeElement).not.toBe(change)
  })

  it('the language press stands a thumb tall', async () => {
    render(<Page />)
    const press = await screen.findByRole('button', { name: 'Español' })
    expect(press.style.minHeight).toBe('44px')
  })

  it('a line’s box on the page and its box in the card read two names', async () => {
    const { container } = render(<Page />)
    fireEvent.click(await screen.findByRole('button', { name: 'Change: Your title' }))
    // The page draws once the form's file is in.
    const onPage = await screen.findByLabelText('Your title, on the page')
    const inCard = within(lens(container)).getByLabelText('Your title')
    expect(onPage).not.toBe(inCard)
    // One box by the bare name: the card's.
    expect(screen.getAllByLabelText('Your title')).toEqual([inCard])
    // And in Spanish, by each box's own name there.
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(await screen.findByLabelText('Su cargo, en la página')).toBeTruthy()
    expect(screen.getAllByLabelText('Su cargo')).toHaveLength(1)
  })
})
