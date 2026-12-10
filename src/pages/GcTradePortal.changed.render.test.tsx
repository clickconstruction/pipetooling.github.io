// @vitest-environment jsdom
/**
 * A change reaches the job's people, the trade's side (punch list #494, PR 5c): *Changed since you last opened* in the
 * trade's portal, drawn from `gc-trade-portal`'s `changeReceipts`. On the sample's job being built: a signed change
 * order and an answered RFI the company was told of, each with **We saw it**. The press posts `saw_change` with the
 * receipt, the page reads again, and the line is gone. The home's Needs you carries one line for the job. A slice from
 * an older function, with none, draws no block. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { gcTradePortalSample, gcTradePortalSampleSchedules, SAMPLE_TRADE_IDS as ID } from '../../supabase/functions/_shared/gcTradePortalSample'

vi.mock('../lib/publicFunctionStaffHeaders', () => ({ staffAwarePublicHeaders: async () => ({ apikey: 'anon', Authorization: 'Bearer anon' }) }))

import GcTradePortal from './GcTradePortal'

const TODAY = '2026-10-08'
const TOKEN = '0123456789abcdef0123456789abcdef'
const RC_ORDER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const RC_RFI = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const posts: Record<string, unknown>[] = []
let receipts: Record<string, unknown>[] | null = []

const told = () => [
  { id: RC_ORDER, project_id: ID.job, change_kind: 'change_order_signed', change_id: 'co-4', told_on: '2026-10-06', number: 4, text: 'Two outlets in exam room 4.', answer: '' },
  { id: RC_RFI, project_id: ID.job, change_kind: 'rfi_answered', change_id: 'rfi-7', told_on: '2026-10-07', number: 7, text: 'Does the soffit drop at grid C?', answer: 'Yes. It drops 8 inches.' },
]

beforeEach(() => {
  posts.length = 0
  receipts = told()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>
        posts.push(body)
        // The verb stamps the receipt, so the next read no longer carries it.
        receipts = (receipts ?? []).filter((r) => r.id !== body.receiptId)
        return { ok: true, json: async () => ({ ok: true }) }
      }
      return { ok: true, json: async () => ({ today: TODAY, slice: { ...gcTradePortalSample(TODAY), ...(receipts ? { changeReceipts: receipts } : {}) }, schedules: gcTradePortalSampleSchedules(TODAY) }) }
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

const open = () =>
  render(
    <MemoryRouter initialEntries={[`/t/${TOKEN}`]}>
      <Routes>
        <Route path="/t/:token" element={<GcTradePortal />} />
      </Routes>
    </MemoryRouter>,
  )

const openJob = async () => {
  open()
  fireEvent.click(await screen.findByRole('button', { name: /^Sample Dental Office/ }))
  return screen.findByRole('region', { name: 'Changed since you last opened' })
}

describe('Changed since you last opened, in the trade’s portal (punch list #494, PR 5c)', () => {
  it('lists each change it was told of, the newest tell first, in the words its email carried', async () => {
    const block = within(await openJob())
    const lines = [...document.querySelectorAll('[data-portal-changed]')].map((el) => el.getAttribute('data-portal-changed'))
    expect(lines).toEqual([RC_RFI, RC_ORDER])
    expect(block.getByText('RFI-007')).toBeTruthy()
    expect(block.getByText('The question: Does the soffit drop at grid C?')).toBeTruthy()
    expect(block.getByText('The answer: Yes. It drops 8 inches.')).toBeTruthy()
    expect(block.getByText('Change order 4')).toBeTruthy()
    expect(block.getByText('Two outlets in exam room 4.')).toBeTruthy()
    expect(block.getAllByRole('button', { name: 'We saw it' })).toHaveLength(2)
  })

  it('We saw it posts the receipt, reads again, and the line is gone', async () => {
    await openJob()
    const line = document.querySelector(`[data-portal-changed="${RC_ORDER}"]`) as HTMLElement
    fireEvent.click(within(line).getByRole('button', { name: 'We saw it' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ token: TOKEN, kind: 'saw_change', receiptId: RC_ORDER })
    await waitFor(() => expect(document.querySelector(`[data-portal-changed="${RC_ORDER}"]`)).toBeNull())
    expect(document.querySelector(`[data-portal-changed="${RC_RFI}"]`)).toBeTruthy()
  })

  it('thanks the company once the last one is pressed', async () => {
    receipts = told().slice(0, 1)
    const block = within(await openJob())
    fireEvent.click(block.getByRole('button', { name: 'We saw it' }))
    expect(await screen.findByText('Thank you. The office knows you saw it.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'We saw it' })).toBeNull()
  })

  it('carries one line for the job in Needs you, which opens the job at the block', async () => {
    open()
    const needs = within(await screen.findByRole('region', { name: /^Needs you/ }))
    fireEvent.click(needs.getByRole('button', { name: '2 changes on Sample Dental Office. Open each one and press We saw it.' }))
    expect(await screen.findByRole('region', { name: 'Changed since you last opened' })).toBeTruthy()
  })

  it('draws no block on a slice from an older function, or with nothing to see', async () => {
    receipts = null
    open()
    fireEvent.click(await screen.findByRole('button', { name: /^Sample Dental Office/ }))
    await screen.findByRole('region', { name: 'Your schedule on this job' })
    expect(screen.queryByRole('region', { name: 'Changed since you last opened' })).toBeNull()
  })
})
