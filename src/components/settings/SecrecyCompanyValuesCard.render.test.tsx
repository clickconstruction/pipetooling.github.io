// @vitest-environment jsdom
/**
 * Settings → Company → The company on our secrecy papers (punch list #457, step 2), against a fake: the card folds to
 * what is set, opens to two values the owner changes where they sit, keeps one and leaves the other, refuses a value
 * too long before any write, shows the office's other roles the values with no press, and says why a read or a save
 * failed. Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { CompanyPaperValueKey, CompanyPaperValues } from '../../lib/contracts/companyPaperValues'
import type { CompanyPaperValuesIo } from '../../lib/contracts/companyPaperValuesIo'
import { SecrecyCompanyValuesCard } from './SecrecyCompanyValuesCard'

afterEach(cleanup)

const SET: CompanyPaperValues = { legalName: 'ZZ Test Plumbing, LLC', outsidePaperGoesTo: 'The office manager' }
const NONE: CompanyPaperValues = { legalName: '', outsidePaperGoesTo: '' }

function draw(start: CompanyPaperValues, role = 'master_technician', over: Partial<CompanyPaperValuesIo> = {}) {
  let held = start
  const io: CompanyPaperValuesIo = {
    read: vi.fn(async () => held),
    save: vi.fn(async (key: CompanyPaperValueKey, value: string) => {
      held = { ...held, [key]: value.replace(/\s+/g, ' ').trim() }
      return held
    }),
    ...over,
  }
  renderWithProviders(<SecrecyCompanyValuesCard role={role} io={io} />)
  return io
}
const open = () => fireEvent.click(screen.getByRole('button', { name: /The company on our secrecy papers/ }))
const card = () => document.getElementById('settings-company-secrecy-company-values') as HTMLElement

describe('SecrecyCompanyValuesCard', () => {
  it('folds to its name and what is set, or that nothing is', async () => {
    draw(SET)
    expect(await screen.findByText('ZZ Test Plumbing, LLC · The office manager')).toBeTruthy()
    expect(card().getAttribute('data-open')).toBe('no')
    expect(document.querySelector('[data-secrecy-company-values]')).toBeNull()
    cleanup()
    draw(NONE)
    expect(await screen.findByText('neither is set yet')).toBeTruthy()
  })

  it('opens to the two values as presses for the owner, each named for what it sets when empty', async () => {
    draw(NONE)
    await screen.findByText('neither is set yet')
    open()
    expect(screen.getByText('Our company’s legal name')).toBeTruthy()
    expect(screen.getByText('An outside secrecy paper goes to')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Set the legal name/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Set a name or a title/ })).toBeTruthy()
    expect(screen.queryByText('The owner or a dev sets these.')).toBeNull()
  })

  it('keeps a change of one value and leaves the other as it was', async () => {
    const io = draw(SET, 'dev')
    await screen.findByText('ZZ Test Plumbing, LLC · The office manager')
    open()
    fireEvent.click(screen.getByRole('button', { name: /The office manager/ }))
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: '  ZZ Test   Pat ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(io.save).toHaveBeenCalledTimes(1))
    const [key, value] = vi.mocked(io.save).mock.calls[0] ?? []
    expect(key).toBe('outsidePaperGoesTo')
    expect(String(value).replace(/\s+/g, ' ').trim()).toBe('ZZ Test Pat')
    expect(await screen.findByRole('button', { name: /ZZ Test Pat/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /ZZ Test Plumbing, LLC/ })).toBeTruthy()
  })

  it('refuses a value too long before anything is written, in words', async () => {
    const io = draw(SET)
    await screen.findByText('ZZ Test Plumbing, LLC · The office manager')
    open()
    fireEvent.click(screen.getByRole('button', { name: /ZZ Test Plumbing, LLC/ }))
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: 'x'.repeat(161) } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(await screen.findByText('Our company’s legal name holds 160 characters at most.')).toBeTruthy()
    expect(io.save).not.toHaveBeenCalled()
  })

  it('shows a save the database refused, with its reason, and keeps the value as it was', async () => {
    const io = draw(SET, 'master_technician', { save: vi.fn(async () => Promise.reject({ code: '42501', message: 'new row violates row-level security policy for table "app_settings"' })) })
    await screen.findByText('ZZ Test Plumbing, LLC · The office manager')
    open()
    fireEvent.click(screen.getByRole('button', { name: /The office manager/ }))
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: 'ZZ Test Pat' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(io.save).toHaveBeenCalled())
    await waitFor(() => expect(card().querySelector('[role="alert"]')).toBeTruthy())
    expect(screen.queryByRole('button', { name: /ZZ Test Pat/ })).toBeNull()
  })

  it('shows an assistant and the controller what is set, with no press, and who sets it', async () => {
    for (const role of ['assistant', 'controller']) {
      draw({ ...SET, outsidePaperGoesTo: '' }, role)
      await screen.findByText(/ZZ Test Plumbing, LLC · /)
      open()
      const body = document.querySelector('[data-secrecy-company-values]') as HTMLElement
      expect(body.textContent).toContain('ZZ Test Plumbing, LLC')
      expect(body.textContent).toContain('Not set')
      expect(body.querySelector('button')).toBeNull()
      expect(screen.getByText('The owner or a dev sets these.')).toBeTruthy()
      cleanup()
    }
  })

  it('says a read that failed, with Try again that reads once more', async () => {
    const read = vi.fn<CompanyPaperValuesIo['read']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(SET)
    draw(SET, 'dev', { read })
    open()
    expect(await screen.findByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: /ZZ Test Plumbing, LLC/ })).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(2)
  })
})
