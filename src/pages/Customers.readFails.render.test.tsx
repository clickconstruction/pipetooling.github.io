// @vitest-environment jsdom
/**
 * Render smoke for finding 958: the Customers list's read fails on the sign-in lock. The page drew one red line in
 * place of the list, with nothing to press. It now draws the plain words on the retry panel, and Retry reads the
 * list again. Every name is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../test/renderSmokeMocks'

const db = vi.hoisted(() => ({ listReads: 0, listAnswers: [] as Array<{ data: unknown; error: unknown }> }))

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev', user: { id: 'u-zz', email: 'zz.test@example.com' }, profileName: 'ZZ Test Dev' })
})

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as Record<string, unknown>
  const baseFrom = stub.from as (...args: unknown[]) => unknown
  stub.from = (table: string, ...rest: unknown[]) => {
    const builder = baseFrom(table, ...rest) as Record<string, unknown>
    if (table !== 'customers') return builder
    // The page's list read is `.select(…).order('name')`.
    return new Proxy(builder, {
      get(target, prop, receiver) {
        if (prop === 'order') {
          return () => {
            db.listReads += 1
            return Promise.resolve(db.listAnswers.shift() ?? { data: [], error: null })
          }
        }
        const value = Reflect.get(target, prop, receiver)
        return typeof value === 'function' && prop !== 'then' ? (...args: unknown[]) => {
          const next = (value as (...a: unknown[]) => unknown).apply(target, args)
          return next === target ? receiver : next
        } : value
      },
    })
  }
  return { supabase: stub }
})

import Customers from './Customers'

const LOCK = { data: null, error: { message: 'AbortError: Lock was stolen by another request', details: '', hint: '', code: '' } }

describe('Customers · the list’s read fails on the sign-in lock (finding 958)', () => {
  it('draws the plain words and a Retry, never one red line alone, and Retry reads the list again', async () => {
    db.listReads = 0
    db.listAnswers = [LOCK, LOCK, LOCK, LOCK]
    renderWithProviders(<Customers />)
    expect(await screen.findByText('The app was busy renewing your sign-in, so this did not load. Try again.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('AbortError')
    db.listAnswers = []
    const before = db.listReads
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(db.listReads).toBeGreaterThan(before))
    await waitFor(() => expect(screen.queryByText('The app was busy renewing your sign-in, so this did not load. Try again.')).toBeNull())
  })
})
