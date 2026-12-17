// @vitest-environment jsdom
/** Render smoke for Employment on a phone (punch list #516): the list, then one person, with a way back. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import PeopleEmploymentTab from './PeopleEmploymentTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const USERS = [
  { id: 'u1', name: 'Ann Sample', role: 'helpers', email: null },
  { id: 'u2', name: 'Ben Sample', role: 'helpers', email: null },
]
const tab = () =>
  renderWithProviders(
    <PeopleEmploymentTab
      users={USERS}
      authUserId="u9"
      payConfig={{}}
      payConfigById={{}}
      payConfigDraft={{}}
      payConfigOfficeWageDraft={{}}
      payConfigSaving={false}
      salaryTemplateByPersonName={{}}
      onUpsertPayConfig={() => {}}
      onHourlyWageChange={() => {}}
      onOfficeHourlyWageChange={() => {}}
      onViewPayReport={() => {}}
    />,
  )
const list = () => document.querySelector('[data-employment-list]')
const person = () => document.querySelector('[data-employment-person]')

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  stubPhoneWidth(false)
})

describe('Employment', () => {
  it('on a phone, a person takes the list’s place and All people brings it back', async () => {
    stubPhoneWidth(true)
    tab()
    fireEvent.click(await screen.findByRole('button', { name: /Ann Sample/ }))
    await settle()
    expect(list()).toBeNull()
    expect(screen.getByRole('heading', { name: 'Ann Sample' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Salaried' }).style.height).toBe('44px')
    fireEvent.click(screen.getByRole('button', { name: '‹ All people' }))
    await settle()
    expect(person()).toBeNull()
    expect(screen.getByRole('button', { name: /Ben Sample/ })).toBeTruthy()
  })

  it('at a desk the list and the person stand side by side', async () => {
    stubPhoneWidth(false)
    tab()
    fireEvent.click(await screen.findByRole('button', { name: /Ann Sample/ }))
    await settle()
    expect(list()).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'Ann Sample' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '‹ All people' })).toBeNull()
    expect(screen.getByRole('switch', { name: 'Salaried' }).style.height).toBe('20px')
  })
})
