// @vitest-environment jsdom
/**
 * The signer's page for a form whose boxes are about the signer (punch list #452): a mailing address is a block of six
 * lines at any width, a phone and an email are asked as what they are, a value the office filled in ahead says so,
 * and **Check your answers** lists what goes onto the form with a Change beside each line.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
  s = placeKind(s, 'address', 1, 'signer', { x: 60, y: 660 }).schema
  s = placeKind(s, 'phone', 1, 'signer', { x: 60, y: 620 }).schema
  s = placeKind(s, 'email', 1, 'signer', { x: 60, y: 580 }).schema
  s = placeKind(s, 'signature', 1, 'signer', { x: 60, y: 300 }).schema
  return s
}

const SEEDED: FormValues = { legal_name: 'Harbor Line Supply', phone: '(512) 555-0100' }

function Page({ errors = {} }: { errors?: Record<string, string> }) {
  const [values, setValues] = useState<FormValues>(SEEDED)
  const [lang, setLang] = useState<'en' | 'es'>('en')
  return (
    <>
      <ContractFormFill schema={schema()} templateUrl="/form.pdf" values={values} onValuesChange={setValues} lang={lang} onLangChange={setLang} errors={errors} todayLabel="Nov 30, 2026" signature={null} seeded={SEEDED} />
      <output data-values>{JSON.stringify(values)}</output>
    </>
  )
}

function values(container: HTMLElement): FormValues {
  return JSON.parse(container.querySelector('[data-values]')!.textContent ?? '{}') as FormValues
}

function lens(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('[data-lens]')
  if (!el) throw new Error('no lens card is drawn')
  return el
}

function part(container: HTMLElement, name: string): HTMLInputElement {
  const el = container.querySelector<HTMLInputElement>(`[data-address-part="${name}"]`)
  if (!el) throw new Error(`no ${name} line`)
  return el
}

describe('ContractFormFill · the signer’s own details', () => {
  beforeEach(() => {
    media.narrow = true
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })))
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('on a phone, a value we filled in says so until it is changed', async () => {
    const { container } = render(<Page />)
    await screen.findByText('1 of 4 · required')
    expect(within(lens(container)).getByText('Legal name of the company')).toBeTruthy()
    expect(container.querySelector('[data-filled-ahead]')?.textContent).toBe('We filled this in. Change it if it is wrong.')
    fireEvent.change(within(lens(container)).getByLabelText('Legal name of the company'), { target: { value: 'Harbor Line Supply Company, LLC' } })
    expect(container.querySelector('[data-filled-ahead]')).toBeNull()
  })

  it('at a desk, Check your answers says which lines came filled in, until one is changed (finding 996)', async () => {
    media.narrow = false
    const { container } = render(<Page />)
    await screen.findByText('Check your answers')
    // No card is drawn at a desk for a plain line: the list is where the signer is told.
    expect(container.querySelector('[data-filled-ahead]')).toBeNull()
    const said = () => Array.from(container.querySelectorAll('[data-review-filled-ahead]')).map((el) => el.closest('[data-review-row]')?.getAttribute('data-review-row'))
    expect(said()).toEqual(['legal_name', 'phone'])
    expect(container.querySelector('[data-review-row="legal_name"] [data-review-filled-ahead]')?.textContent).toBe('We filled this in. Change it if it is wrong.')
    fireEvent.change(container.querySelector<HTMLInputElement>('[data-fill-key="legal_name"]')!, { target: { value: 'Harbor Line Supply Company, LLC' } })
    expect(said()).toEqual(['phone'])
  })

  it('on a phone, the address is one step of six lines kept as one line', async () => {
    const { container } = render(<Page />)
    await screen.findByText('1 of 4 · required')
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect(screen.getByText('2 of 4 · required')).toBeTruthy()
    expect(within(lens(container)).getByRole('group', { name: 'Mailing address' })).toBeTruthy()
    expect(part(container, 'country').value).toBe('United States')
    expect(part(container, 'street').autocomplete).toBe('address-line1')
    fireEvent.change(part(container, 'street'), { target: { value: '410 Quarry Road' } })
    fireEvent.change(part(container, 'suite'), { target: { value: 'Suite 2' } })
    fireEvent.change(part(container, 'city'), { target: { value: 'Cedar Bend' } })
    fireEvent.change(part(container, 'state'), { target: { value: 'TX' } })
    fireEvent.change(part(container, 'zip'), { target: { value: '70012' } })
    expect(values(container).address).toBe('410 Quarry Road, Suite 2, Cedar Bend, TX 70012')
    // The box on the page shows the line and takes no typing of its own.
    const onPage = container.querySelector<HTMLInputElement>('[data-fill-key="address"]')!
    expect(onPage.value).toBe('410 Quarry Road, Suite 2, Cedar Bend, TX 70012')
    expect(onPage.readOnly).toBe(true)
  })

  it('on a phone, a line that may stay empty reads Skip, a phone is set out on leaving it, and the last press goes to the check', async () => {
    const { container } = render(<Page />)
    await screen.findByText('1 of 4 · required')
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect(screen.getByText('3 of 4 · optional')).toBeTruthy()
    const phone = within(lens(container)).getByLabelText('Phone') as HTMLInputElement
    expect(phone.type).toBe('tel')
    fireEvent.change(phone, { target: { value: '' } })
    expect(screen.getByRole('button', { name: /Skip/ })).toBeTruthy()
    fireEvent.change(within(lens(container)).getByLabelText('Phone'), { target: { value: '5125550142' } })
    fireEvent.blur(within(lens(container)).getByLabelText('Phone'))
    expect(values(container).phone).toBe('(512) 555-0142')
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect((within(lens(container)).getByLabelText('Email') as HTMLInputElement).type).toBe('email')
    const last = screen.getByRole('button', { name: /Check my answers/ })
    fireEvent.click(last)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('Check your answers lists what was answered and what is still needed, and Change opens the line', async () => {
    const { container } = render(<Page />)
    await screen.findByText('1 of 4 · required')
    const review = container.querySelector<HTMLElement>('[data-review]')!
    expect(within(review).getByText('Check your answers')).toBeTruthy()
    expect(container.querySelector('[data-still-needed]')?.textContent).toBe('2 still needed')
    expect([...review.querySelectorAll('[data-review-row]')].map((r) => r.getAttribute('data-review-row'))).toEqual(['legal_name', 'address', 'phone', 'email'])
    expect(within(review.querySelector<HTMLElement>('[data-review-row="address"]')!).getByText('Still needed')).toBeTruthy()
    fireEvent.click(within(review).getByRole('button', { name: 'Change: Email' }))
    expect(screen.getByText('4 of 4 · required')).toBeTruthy()
    expect(within(lens(container)).getByLabelText('Email')).toBeTruthy()
  })

  it('at a desk, a press on the address box opens its block under the page, and Done puts it away', async () => {
    media.narrow = false
    const { container } = render(<Page />)
    await screen.findByLabelText('Mailing address, on the page')
    expect(container.querySelector('[data-lens]')).toBeNull()
    fireEvent.focus(container.querySelector<HTMLInputElement>('[data-fill-key="address"]')!)
    expect(within(lens(container)).getByRole('group', { name: 'Mailing address' })).toBeTruthy()
    fireEvent.change(part(container, 'street'), { target: { value: '410 Quarry Road' } })
    expect(values(container).address).toBe('410 Quarry Road')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(container.querySelector('[data-lens]')).toBeNull()
    // Any other box is typed straight onto the page, as before.
    fireEvent.focus(container.querySelector<HTMLInputElement>('[data-fill-key="email"]')!)
    expect(container.querySelector('[data-lens]')).toBeNull()
  })

  it('a form drawn from a paper’s words shows them as text: open on a phone, one press away at a desk', async () => {
    const worded = { ...schema(), words: { title: 'Secrecy agreement (sample)', company: 'Tall Pine Plumbing (sample)', paragraphs: ['1. What is kept secret. Placeholder words.', '2. How long it lasts. Placeholder words.'] } } as FormSchema
    function Worded() {
      const [values, setValues] = useState<FormValues>({})
      return <ContractFormFill schema={worded} templateUrl="/form.pdf" values={values} onValuesChange={setValues} lang="en" onLangChange={() => {}} errors={{}} todayLabel="Nov 30, 2026" signature={null} />
    }
    const phone = render(<Worded />)
    await screen.findByText('1 of 4 · required')
    expect(screen.getByText('1. What is kept secret. Placeholder words.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Hide the words' }))
    expect(screen.queryByText('1. What is kept secret. Placeholder words.')).toBeNull()
    phone.unmount()
    media.narrow = false
    render(<Worded />)
    await screen.findByLabelText('Mailing address, on the page')
    expect(screen.queryByText('2. How long it lasts. Placeholder words.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Read the words' }))
    expect(screen.getByText('2. How long it lasts. Placeholder words.')).toBeTruthy()
    // A form that is somebody's PDF has no such card.
    cleanup()
    render(<Page />)
    await screen.findByLabelText('Mailing address, on the page')
    expect(document.querySelector('[data-paper-words]')).toBeNull()
  })

  it('a mark on a line shows on its step, in the language picked', async () => {
    const { container } = render(<Page errors={{ legal_name: 'Legal name of the company is required' }} />)
    await screen.findByText('1 of 4 · required')
    expect(within(lens(container)).getByText('Legal name of the company is required')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByText('Revise sus respuestas')).toBeTruthy()
    expect(container.querySelector('[data-filled-ahead]')?.textContent).toBe('Lo llenamos nosotros. Cámbielo si está mal.')
  })
})
