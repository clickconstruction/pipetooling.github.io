// @vitest-environment jsdom
/**
 * Render smoke for the miles card (punch list #500): the week asked, the box and its two presses, a refusal in the
 * page's words, the answer once kept, Change while the week is open, and no press once the stub is made.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, waitFor } from '@testing-library/react'
import { SubPortalMilesCard, type SubPortalMilesAnswer, type SubPortalMilesResult } from './SubPortalMilesCard'
import { subPortalT } from '../../lib/subPortal/subPortalI18n'
import type { MilesCard } from '../../lib/pay/mileReports'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

const t = (key: Parameters<typeof subPortalT>[1], vars?: Record<string, string>) => subPortalT('en', key, vars)
const tEs = (key: Parameters<typeof subPortalT>[1], vars?: Record<string, string>) => subPortalT('es', key, vars)
const ASKED: MilesCard = { weekStart: '2026-11-29', weekEnd: '2026-12-05', reported: null, open: true }
const q = <E extends HTMLElement>(sel: string) => document.querySelector<E>(sel)

describe('SubPortalMilesCard', () => {
  it('asks for the week, names the press by the miles typed, and keeps the answer', async () => {
    const onAnswer = vi.fn(async (a: SubPortalMilesAnswer): Promise<SubPortalMilesResult> => ({ ok: true, miles: { ...ASKED, reported: { miles: a.action === 'report_miles' ? a.miles : 0, day: '2026-12-06' } } }))
    renderWithProviders(<SubPortalMilesCard miles={ASKED} lang="en" t={t} onAnswer={onAnswer} />)
    await settle()
    expect(q('[data-miles-card]')?.textContent).toContain('Nov 29, 2026 to Dec 5, 2026')
    expect(q('[data-miles-report]')?.textContent).toBe('Report miles')
    fireEvent.change(q<HTMLInputElement>('[data-miles-box]')!, { target: { value: '212' } })
    expect(q('[data-miles-report]')?.textContent).toBe('Report 212 miles')
    fireEvent.click(q('[data-miles-report]')!)
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({ action: 'report_miles', week_start: '2026-11-29', miles: 212 }))
    await waitFor(() => expect(q('[data-miles-kept]')?.textContent).toBe('You reported 212 miles on Dec 6, 2026.'))
    expect(q('[data-miles-box]')).toBeNull()
    expect(q('[data-miles-change]')?.textContent).toBe('Change')
  })

  it('refuses what is not whole miles in the page’s words, and sends nothing', async () => {
    const onAnswer = vi.fn(async (): Promise<SubPortalMilesResult> => ({ ok: true, miles: null }))
    renderWithProviders(<SubPortalMilesCard miles={ASKED} lang="es" t={tEs} onAnswer={onAnswer} />)
    await settle()
    fireEvent.change(q<HTMLInputElement>('[data-miles-box]')!, { target: { value: '21.5' } })
    fireEvent.click(q('[data-miles-report]')!)
    expect(q('[data-miles-refusal]')?.textContent).toBe('Escriba las millas como un número entero, como 212.')
    fireEvent.change(q<HTMLInputElement>('[data-miles-box]')!, { target: { value: '0' } })
    fireEvent.click(q('[data-miles-report]')!)
    expect(q('[data-miles-refusal]')?.textContent).toBe('Para una semana sin millas, oprima Sin millas esta semana.')
    expect(onAnswer).not.toHaveBeenCalled()
  })

  it('No miles this week is an answer too', async () => {
    const onAnswer = vi.fn(async (): Promise<SubPortalMilesResult> => ({ ok: true, miles: { ...ASKED, reported: { miles: 0, day: '2026-12-07' } } }))
    renderWithProviders(<SubPortalMilesCard miles={ASKED} lang="en" t={t} onAnswer={onAnswer} />)
    await settle()
    fireEvent.click(q('[data-miles-none]')!)
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({ action: 'no_miles', week_start: '2026-11-29' }))
    await waitFor(() => expect(q('[data-miles-kept]')?.textContent).toBe('You said no miles for that week, on Dec 7, 2026.'))
  })

  it('an answer can be changed while the week is open, and not once its stub is made', async () => {
    const kept: MilesCard = { ...ASKED, reported: { miles: 212, day: '2026-12-06' } }
    const onAnswer = vi.fn(async (): Promise<SubPortalMilesResult> => ({ ok: true, miles: kept }))
    const { unmount } = renderWithProviders(<SubPortalMilesCard miles={kept} lang="en" t={t} onAnswer={onAnswer} />)
    await settle()
    expect(q('[data-miles-box]')).toBeNull()
    fireEvent.click(q('[data-miles-change]')!)
    expect(q('[data-miles-box]')).not.toBeNull()
    unmount()
    renderWithProviders(<SubPortalMilesCard miles={{ ...kept, open: false }} lang="en" t={t} onAnswer={onAnswer} />)
    await settle()
    expect(q('[data-miles-change]')).toBeNull()
    expect(q('[data-miles-box]')).toBeNull()
    expect(q('[data-miles-card]')?.textContent).toContain('can no longer be changed')
  })

  it('the office looking at the page reads why nothing was sent', async () => {
    const onAnswer = vi.fn(async (): Promise<SubPortalMilesResult> => ({ ok: false, failure: 'refused', refusal: 'officeLooking' }))
    renderWithProviders(<SubPortalMilesCard miles={ASKED} lang="en" t={t} onAnswer={onAnswer} />)
    await settle()
    fireEvent.click(q('[data-miles-none]')!)
    await waitFor(() => expect(q('[data-miles-refusal]')?.textContent).toContain('Only the contractor can report miles'))
  })

  it('a stub made while the card was open shuts the card', async () => {
    const onAnswer = vi.fn(async (): Promise<SubPortalMilesResult> => ({ ok: false, failure: 'refused', refusal: 'changed' }))
    renderWithProviders(<SubPortalMilesCard miles={ASKED} lang="en" t={t} onAnswer={onAnswer} />)
    await settle()
    fireEvent.click(q('[data-miles-none]')!)
    await waitFor(() => expect(q('[data-miles-box]')).toBeNull())
    expect(q('[data-miles-card]')?.textContent).toContain('can no longer be changed')
  })
})
