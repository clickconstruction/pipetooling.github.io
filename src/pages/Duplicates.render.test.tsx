// @vitest-environment jsdom
import { it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../test/renderSmokeMocks'
import { callDistinct } from '../lib/materials/mergeParts'
import Duplicates from './Duplicates'

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const stub = makeSupabaseStub()
  const role = { select: () => role, eq: () => role, single: async () => ({ data: { role: 'estimator' } }) }
  return { supabase: { ...stub, from: (name: string) => name === 'users' ? role : stub.from() } }
})
vi.mock('../lib/materials/partsCatalog', () => ({
  loadWholePartsCatalog: async () => ['a', 'b', 'c'].map(id => ({ id, name: 'Brass tee', service_type_id: 'plumbing' })),
  loadWholePartPricesCatalog: async () => [],
}))
vi.mock('../lib/materials/mergeParts', async (original) => ({
  ...await original<typeof import('../lib/materials/mergeParts')>(),
  loadDistinctPairs: async () => new Set<string>(),
  callDistinct: vi.fn(async () => ({ error: null })),
}))

it('leaves a group alone on cancel and marks every pair only after explicit confirmation', async () => {
  renderWithProviders(<Duplicates />)
  const open = await screen.findByRole('button', { name: 'Not the same part' })
  fireEvent.click(open)
  expect(screen.getByText('Mark all 3 parts as different?')).toBeTruthy()
  const cancel = screen.getByRole('button', { name: 'Cancel' })
  expect(document.activeElement).toBe(cancel)
  fireEvent.click(cancel)
  expect(callDistinct).not.toHaveBeenCalled()
  fireEvent.click(open)
  fireEvent.click(screen.getByRole('button', { name: 'Mark all 3 different' }))
  await waitFor(() => expect(callDistinct).toHaveBeenCalledWith(expect.anything(), ['a', 'b', 'c']))
  expect(callDistinct).toHaveBeenCalledTimes(1)
})
