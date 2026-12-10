// @vitest-environment jsdom
/**
 * Settings → Jobs, bills and liens → Clock in away from the job (punch list #504, PR 3): the block reads the
 * distance, saves a number of miles in range to the hundredth, and keeps what was typed when a save is refused.
 * The io is the block's own seam.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import OffLotMilesSettingsBlock, { type OffLotMilesIo } from './OffLotMilesSettingsBlock'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(cleanup)

const makeIo = (over: Partial<OffLotMilesIo> = {}): OffLotMilesIo => ({ read: vi.fn(async () => 0.25), save: vi.fn(async () => undefined), ...over })
const input = () => screen.getByTestId('off-lot-miles-input') as HTMLInputElement
const save = () => screen.getByTestId('off-lot-miles-save') as HTMLButtonElement

describe('OffLotMilesSettingsBlock', () => {
  it('shows the distance it read, with Save dead until the number changes', async () => {
    renderWithProviders(<OffLotMilesSettingsBlock io={makeIo()} />)
    await waitFor(() => expect(input().value).toBe('0.25'))
    expect(screen.getByLabelText('Miles from the job')).toBe(input())
    expect(save().disabled).toBe(true)
    expect(screen.getByText(/Pick 0\.1 to 5\./)).toBeTruthy()
  })

  it('saves a number of miles in range, and Save goes dead again on the saved number', async () => {
    const io = makeIo()
    renderWithProviders(<OffLotMilesSettingsBlock io={io} />)
    await waitFor(() => expect(input().value).toBe('0.25'))
    fireEvent.change(input(), { target: { value: '0.5' } })
    expect(save().disabled).toBe(false)
    fireEvent.click(save())
    await waitFor(() => expect(io.save).toHaveBeenCalledWith(0.5))
    await waitFor(() => expect(save().disabled).toBe(true))
    expect(input().value).toBe('0.5')
  })

  it('takes nothing out of range or finer than a hundredth', async () => {
    const io = makeIo()
    renderWithProviders(<OffLotMilesSettingsBlock io={io} />)
    await waitFor(() => expect(input().value).toBe('0.25'))
    for (const typed of ['0.05', '5.01', '0.255', '']) {
      fireEvent.change(input(), { target: { value: typed } })
      expect(save().disabled, typed).toBe(true)
    }
    expect(io.save).not.toHaveBeenCalled()
  })

  it('keeps the number typed when the save is refused, with Save live to try again', async () => {
    const io = makeIo({ save: vi.fn(async () => Promise.reject({ code: '42501', message: 'new row violates row-level security policy for table "app_settings"' })) })
    renderWithProviders(<OffLotMilesSettingsBlock io={io} />)
    await waitFor(() => expect(input().value).toBe('0.25'))
    fireEvent.change(input(), { target: { value: '1' } })
    fireEvent.click(save())
    await waitFor(() => expect(io.save).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(save().disabled).toBe(false))
    expect(input().value).toBe('1')
  })
})
