// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { ContractAcceptSignatureForm } from './ContractAcceptSignatureForm'
import { esignConsentText } from '../../lib/esignConsent'
import { ToastProvider } from '../../contexts/ToastContext'

vi.mock('signature_pad', () => ({ default: class { off() {} clear() {} isEmpty() { return true } toDataURL() { return '' } } }))

/** The last of a list: the tests' library has no `at`. */
const lastOf = <T,>(list: readonly T[]): T | undefined => list[list.length - 1]

function Harness({ lang, onSubmit }: { lang: 'en' | 'es'; onSubmit: (p: unknown) => void }) {
  const [name, setName] = useState('')
  const [agreed, setAgreed] = useState(false)
  return (
    <ContractAcceptSignatureForm
      printedName={name}
      agreed={agreed}
      onPrintedNameChange={setName}
      onAgreedChange={setAgreed}
      formError={null}
      submitting={false}
      onSubmit={onSubmit}
      consent={esignConsentText({ audience: 'sub', lang, documentNoun: lang === 'es' ? 'esta orden de trabajo' : 'this work order' })}
    />
  )
}

describe('ContractAcceptSignatureForm with the e-sign consent (v2.3118)', () => {
  it('renders the line with the toggle at its end, opens the two paragraphs, and orders the consent box before the agree box', () => {
    render(<Harness lang="en" onSubmit={() => undefined} />)
    expect(screen.getByText(/Your typed or drawn signature has the same legal effect as one in ink/)).toBeTruthy()
    const how = screen.getByRole('button', { name: /How electronic signing works/ })
    expect(how.getAttribute('aria-expanded')).toBe('false')
    const p1 = screen.getByText(/You're signing this work order electronically\. Under the federal ESIGN Act \(15 U\.S\.C\. § 7001\)/)
    expect(p1.closest('[hidden]')).not.toBeNull()
    fireEvent.click(how)
    expect(how.getAttribute('aria-expanded')).toBe('true')
    expect(p1.closest('[hidden]')).toBeNull()
    expect(screen.getByText(/You don't have to sign this way/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Full disclosure/ }).getAttribute('href')).toBe('/estimate/terms#electronic-signatures')
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(2)
    expect(boxes[0]?.closest('label')?.textContent).toBe('I agree to sign electronically.')
    expect(boxes[1]?.closest('label')?.textContent).toBe('I have read and agree to this contract.')
  })

  it('runs the link on in its sentence, where it wraps with the words, and opens under the paragraph (finding 1049)', () => {
    render(<Harness lang="en" onSubmit={() => undefined} />)
    const how = screen.getByRole('button', { name: /How electronic signing works/ })
    const para = screen.getByText(/Your typed or drawn signature has the same legal effect as one in ink/)
    // In the sentence's own paragraph, after its last word, and no box on the line: a button is one, and where it
    // did not fit after the last sentence the whole of it began a line of its own.
    expect(how.parentElement).toBe(para)
    expect(para.lastElementChild).toBe(how)
    expect(how.tagName).toBe('SPAN')
    expect(how.style.whiteSpace).toBe('')
    expect(how.style.display).toBe('')
    // It keeps its look as a link, and a keyboard reaches it and presses it.
    expect(how.style.textDecoration).toBe('underline')
    expect(how.getAttribute('tabindex')).toBe('0')
    const panel = document.getElementById(how.getAttribute('aria-controls') ?? '')
    expect(panel?.previousElementSibling).toBe(para)
    fireEvent.keyDown(how, { key: 'Enter' })
    expect(how.getAttribute('aria-expanded')).toBe('true')
    expect(panel?.hidden).toBe(false)
    fireEvent.keyDown(how, { key: ' ' })
    expect(how.getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(how, { key: 'a' })
    expect(how.getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps the typed signature at the left and gives its date a line of its own at the right, when asked (finding 1047)', () => {
    const { unmount } = render(<Harness lang="en" onSubmit={() => undefined} />)
    // A form that does not ask draws the date as before, beside the name where the two fit.
    const beside = document.querySelector('[data-signature-date]') as HTMLElement
    expect(beside.getAttribute('data-signature-date')).toBe('beside')
    expect(beside.style.flex).not.toBe('0 0 100%')
    unmount()
    render(<ContractAcceptSignatureForm printedName="Pat Sample" agreed={false} onPrintedNameChange={() => undefined} onAgreedChange={() => undefined} formError={null} submitting={false} onSubmit={() => undefined} dateOnOwnLine />)
    const date = document.querySelector('[data-signature-date]') as HTMLElement
    expect(date.getAttribute('data-signature-date')).toBe('own-line')
    // As wide as the block, so it never stands beside the name, with its words ending at the right edge.
    expect(date.style.flex).toBe('0 0 100%')
    expect(date.style.textAlign).toBe('right')
    const name = date.previousElementSibling as HTMLElement
    expect(name.textContent).toBe('Pat Sample')
    expect(name.style.textAlign).toBe('')
  })

  it('refuses to submit until the consent box is ticked, then sends the consent payload', () => {
    const onSubmit = vi.fn()
    render(<Harness lang="en" onSubmit={onSubmit} />)
    fireEvent.change(screen.getByPlaceholderText('Your full legal name'), { target: { value: 'Behar Krasniqi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    expect(screen.getByText('Please tick "I agree to sign electronically" to continue.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
    const boxes = screen.getAllByRole('checkbox')
    fireEvent.click(boxes[0]!)
    fireEvent.click(boxes[1]!)
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const payload = onSubmit.mock.calls[0]?.[0] as { mode: string; printedName: string; consent: { version: number; lang: string; audience: string; clauseText: string } }
    expect(payload.mode).toBe('type')
    expect(payload.printedName).toBe('Behar Krasniqi')
    expect(payload.consent.version).toBe(2)
    expect(payload.consent.lang).toBe('en')
    expect(payload.consent.audience).toBe('sub')
    expect(payload.consent.clauseText).toContain('I agree to sign electronically.')
  })

  it('says what is missing in Spanish, and brings a signer to an empty pad when Draw is chosen (finding 1050)', () => {
    const brought = vi.fn()
    Element.prototype.scrollIntoView = brought
    const onSubmit = vi.fn()
    const { unmount } = render(
      <ToastProvider>
        <Harness lang="es" onSubmit={onSubmit} />
      </ToastProvider>,
    )
    // The press keeps the words the page hands it, English here; the toast follows the form's language.
    const press = screen.getByRole('button', { name: 'Submit signature' })
    fireEvent.click(press)
    expect(screen.getByText('Falta: su nombre completo y marcar las dos casillas.')).toBeTruthy()
    const name = screen.getAllByRole('textbox')[0] as HTMLInputElement
    expect(document.activeElement).toBe(name)
    expect(lastOf(brought.mock.contexts)).toBe(name)
    // The name and the first box given: the second box is the one named, and it takes the cursor.
    fireEvent.change(name, { target: { value: 'Pat Sample' } })
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[]
    fireEvent.click(boxes[0] as HTMLInputElement)
    fireEvent.click(press)
    expect(screen.getByText('Falta: marcar que está de acuerdo.')).toBeTruthy()
    expect(document.activeElement).toBe(boxes[1])
    expect(onSubmit).not.toHaveBeenCalled()
    unmount()

    // Draw chosen and nothing drawn: the pad is the one thing missing, and the pad takes the cursor.
    render(
      <ToastProvider>
        <Harness lang="en" onSubmit={onSubmit} />
      </ToastProvider>,
    )
    fireEvent.change(screen.getAllByRole('textbox')[0] as HTMLInputElement, { target: { value: 'Pat Sample' } })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    expect(screen.getByText('Still needed: your drawn signature.')).toBeTruthy()
    const pad = document.querySelector('canvas') as HTMLCanvasElement
    expect(lastOf(brought.mock.contexts)).toBe(pad)
    expect(document.activeElement).toBe(pad)
    expect(screen.getByText('Please sign in the box.').getAttribute('role')).toBe('alert')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('outside a toast provider the press still holds, says its line and moves the cursor', () => {
    const onSubmit = vi.fn()
    render(<Harness lang="en" onSubmit={onSubmit} />)
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    expect(screen.getByText('Please enter your full name.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getAllByRole('textbox')[0])
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('renders the Spanish surface end to end', () => {
    render(<Harness lang="es" onSubmit={() => undefined} />)
    expect(screen.getByText(/Su firma escrita o dibujada tiene la misma validez legal que una en tinta/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Cómo funciona la firma electrónica/ }))
    expect(screen.getByText(/Está firmando esta orden de trabajo electrónicamente/)).toBeTruthy()
    expect(screen.getAllByRole('checkbox')[0]?.closest('label')?.textContent).toBe('Acepto firmar electrónicamente.')
    fireEvent.change(screen.getByPlaceholderText('Su nombre legal completo'), { target: { value: 'Behar' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    expect(screen.getByText('Marque "Acepto firmar electrónicamente" para continuar.')).toBeTruthy()
  })
})

describe('ContractAcceptSignatureForm · a hold is announced (finding 528)', () => {
  it('the line that holds the signing is an alert, with the words it was handed', () => {
    render(
      <ContractAcceptSignatureForm
        printedName="Lena Park"
        agreed
        onPrintedNameChange={() => undefined}
        onAgreedChange={() => undefined}
        formError="Please complete these first: Your title."
        submitting={false}
        onSubmit={() => undefined}
      />,
    )
    expect(screen.getByRole('alert').textContent).toBe('Please complete these first: Your title.')
  })

  it('with nothing held there is no alert', () => {
    render(<Harness lang="en" onSubmit={() => undefined} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

