// @vitest-environment jsdom
import { it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { RobotRfi } from './RobotRfi'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

it('saves only after review and keeps the robot sheet open on Escape', async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const outside = vi.fn()
  const use = vi.fn()
  const base = { revision: 'a', user: 'u', bid: { id: 'b' }, label: 'Test', row: null }
  const saved = { ...base, row: { id: 'r', rfi_number: 1, status: 'draft', question: 'Edited question?' } }
  rpc.mockResolvedValue({ data: saved, error: null }).mockResolvedValueOnce({ data: base, error: null })
  renderWithProviders(
    <div onKeyDown={outside}>
      <RobotRfi kind="astra" source="e" bidId="b" question="Include Alternate A in Room 103 on P1?" onUse={use} />
    </div>,
  )
  fireEvent.click(await screen.findByText('Draft an RFI'))
  const field = screen.getByLabelText('Question for the GC')
  fireEvent.change(field, { target: { value: 'Edited question?' } })
  fireEvent.keyDown(field, { key: 'Escape' })
  expect(outside).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Cancel'))
  expect(rpc).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Keep editing'))
  fireEvent.click(screen.getByText('Save draft'))
  await waitFor(() => expect(screen.getByText('Open RFI-1')).toBeTruthy())
  expect(rpc).toHaveBeenCalledWith(
    'robot_question_rfi',
    expect.objectContaining({
      p_source: 'e',
      p_bid: 'b',
      p_draft: expect.objectContaining({ revision: 'a', question: 'Edited question?' }),
    }),
  )
  expect(use).not.toHaveBeenCalled()
})
