// @vitest-environment jsdom
/**
 * The signer's page on a phone (punch list #453): an uploaded page has no words to show as text, so one press draws
 * the page at twice the size inside its frame, and the same press brings the whole page back. At a desk the page is
 * already read at its size, and the press is not drawn.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { emptyFormSchema, type FormSchema } from '../../../lib/forms/formSchema'
import { placeKind } from '../../../lib/forms/formKinds'
import { fitScale, largePageScale } from '../../../lib/forms/formFillState'

const media = vi.hoisted(() => ({ narrow: true }))
vi.mock('../../../hooks/useMatchMedia', () => ({ useMatchMedia: () => media.narrow }))
// The page is pdf.js on a canvas, which jsdom cannot draw: the stand-in says the scale it was asked to draw at.
vi.mock('../formStudio/PdfPageCanvas', () => ({ PdfPageCanvas: ({ scale }: { scale: number }) => <div data-page data-scale={scale.toFixed(3)} /> }))

import { ContractFormFill } from './ContractFormFill'

function schema(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  s = placeKind(s, 'legal_name', 1, 'signer', { x: 60, y: 700 }).schema
  s = placeKind(s, 'signature', 1, 'signer', { x: 60, y: 300 }).schema
  return s
}

function draw(lang: 'en' | 'es' = 'en') {
  return render(<ContractFormFill schema={schema()} templateUrl="/form.pdf" values={{}} onValuesChange={() => {}} lang={lang} onLangChange={() => {}} errors={{}} todayLabel="Nov 30, 2026" signature={null} />)
}
const drawnScale = (container: HTMLElement) => Number(container.querySelector('[data-page]')?.getAttribute('data-scale'))

describe('ContractFormFill · the page read larger', () => {
  beforeEach(() => {
    media.narrow = true
    // The page's file: any bytes will do, the canvas is a stand-in.
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })))
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('on a phone draws the page at twice its fitted size on one press, and back on the next', async () => {
    const { container } = draw()
    const press = await screen.findByRole('button', { name: 'Read the page larger' })
    expect(press.getAttribute('aria-pressed')).toBe('false')
    const fitted = drawnScale(container)
    expect(container.querySelector('[data-page-frame]')?.getAttribute('data-page-frame')).toBe('fit')
    fireEvent.click(press)
    expect(drawnScale(container)).toBeCloseTo(largePageScale(fitted), 3)
    expect(drawnScale(container)).toBeGreaterThan(fitted)
    const frame = container.querySelector<HTMLElement>('[data-page-frame]')
    expect(frame?.getAttribute('data-page-frame')).toBe('large')
    // The larger page pans inside its own frame, so the card that asks the box stays on the screen.
    expect(frame?.style.maxHeight).toBe('55vh')
    expect(screen.getByText('Drag to move across the page.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the whole page' }))
    expect(drawnScale(container)).toBeCloseTo(fitted, 3)
    expect(container.querySelector('[data-page-frame]')?.getAttribute('data-page-frame')).toBe('fit')
  })

  it('says the press in Spanish', async () => {
    draw('es')
    fireEvent.click(await screen.findByRole('button', { name: 'Ver la página más grande' }))
    expect(screen.getByRole('button', { name: 'Volver a la página completa' })).toBeTruthy()
  })

  it('at a desk the press is not drawn', async () => {
    media.narrow = false
    const { container } = draw()
    await screen.findByText('Check your answers')
    await vi.waitFor(() => expect(container.querySelector('[data-page]')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Read the page larger' })).toBeNull()
  })
})

describe('largePageScale', () => {
  it('doubles the fitted size, and stops where the fit itself stops', () => {
    expect(largePageScale(0.55)).toBeCloseTo(1.1)
    expect(largePageScale(0.9)).toBe(1.6)
    expect(largePageScale(1.6)).toBe(1.6)
    // A letter page fitted to a 375 px phone is read at about its size on paper.
    expect(largePageScale(fitScale(343, 612))).toBeGreaterThan(1)
  })
})
