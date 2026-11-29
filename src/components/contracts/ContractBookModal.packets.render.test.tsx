// @vitest-environment jsdom
/**
 * The Contract library's Documents tab with no packet yet (punch list #439): a paper is kept in a packet, so there is
 * no **Add Contract** to press. The tab says why where the person meets it, and offers the press to the Packets tab.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { NO_PACKETS_WORDS } from '../../lib/contracts/contractLibraryWords'
import { ContractBookModal } from './ContractBookModal'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(() => cleanup())

describe('ContractBookModal with no packet', () => {
  it('says a paper is kept in a packet and offers the press to Packets', () => {
    const onOpenPackets = vi.fn()
    renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={[]} templateDocuments={[]} onSaved={() => {}} onOpenPackets={onOpenPackets} />)
    const line = screen.getByTestId('contract-book-no-packets')
    expect(line.textContent).toContain(NO_PACKETS_WORDS.main)
    expect(line.textContent).toContain(NO_PACKETS_WORDS.tail)
    expect(screen.queryByRole('button', { name: 'Add Contract' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open Packets' }))
    expect(onOpenPackets).toHaveBeenCalledTimes(1)
  })

  it('opened by itself, with no Packets tab beside it, keeps its plain line', () => {
    renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={[]} templateDocuments={[]} onSaved={() => {}} />)
    expect(screen.queryByTestId('contract-book-no-packets')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open Packets' })).toBeNull()
  })

  it('with a packet, Add Contract is there and the line is not', () => {
    renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={[{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 } as never]} templateDocuments={[]} onSaved={() => {}} onOpenPackets={() => {}} />)
    expect(screen.getByRole('button', { name: 'Add Contract' })).toBeTruthy()
    expect(screen.queryByTestId('contract-book-no-packets')).toBeNull()
  })
})
