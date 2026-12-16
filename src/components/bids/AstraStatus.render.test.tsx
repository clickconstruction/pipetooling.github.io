// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { astraLine, type AstraFleet, type AstraRow } from '../../lib/bids/astraFleet'
import { pipelineEntry } from '../../lib/bids/bidPipeline'
import { RunLink } from './BidRobotPipeline'
import { RobotLineView } from './RobotLineView'
import { AstraWorkload } from './AstraWorkload'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)
const row: AstraRow = {
  id: 'sample', state: 'review', mine: true, position: null, step: null, answered: true, queuedAt: null, updated: null,
  pickupAt: '2026-12-14T13:12:00Z', completedAt: '2026-12-14T13:13:13Z',
}
const fleet: AstraFleet = { checker: 'enabled', checkedAt: null, asOf: '2026-12-14T13:15:00Z',
  busy: false, queued: 0, blocked: 0, review: 1, recovery: 0, rows: [row] }
const line = astraLine(fleet, row)
it('keeps the bid line short, actionable and readable without colour', () => {
  const open = vi.fn()
  const { container } = render(<RobotLineView line={line} onOpen={open} thumb />)
  expect(container.textContent).toMatch(/^Astra · Review draft\s*1m 13s$/)
  expect(container.querySelectorAll('[data-part]')).toHaveLength(5)
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Counts: Done, and waiting on your check')
  fireEvent.click(screen.getByRole('button'))
  expect(open).toHaveBeenCalledOnce()
})
it('places elapsed time beside the five bars even when the old worker did not stamp pickup', () => {
  const summary = astraLine(fleet, { ...row, requestedAt: '2026-12-14T08:34:35Z',
    pickupAt: null, completedAt: null, legacyDraftAt: '2026-12-14T08:36:20Z' })
  const { container } = render(<RobotLineView line={summary} onOpen={vi.fn()} />)
  const meter = container.querySelector('[data-robot-meter]')
  expect(meter?.textContent).toBe('1m 45s elapsed')
  expect(meter?.querySelectorAll('[data-part]')).toHaveLength(5)
})
it('opens a single dialog from any part of the progress control', () => {
  const open = vi.fn()
  const { container } = render(<RobotLineView line={line} onOpen={open} />)
  const button = screen.getByRole('button')
  expect(button.getAttribute('aria-haspopup')).toBe('dialog')
  for (const part of container.querySelectorAll('[data-part]')) {
    expect(part.closest('button')).toBe(button)
    fireEvent.click(part)
  }
  expect(open).toHaveBeenCalledTimes(5)
  fireEvent.click(screen.getByRole('img'))
  expect(open).toHaveBeenCalledTimes(6)
})

it('keeps the board link and renders only one bar when the team board splits it out', () => {
  const open = vi.fn()
  const item = pipelineEntry(row.id, row, null, line, 0)!
  const { container, rerender } = render(<RunLink item={item} summary={line} open={open} />)
  expect(container.textContent).toContain('1m 13s')
  expect(container.textContent).not.toContain('A robot started')
  expect(container.querySelectorAll('[data-part]')).toHaveLength(5)
  fireEvent.click(screen.getByRole('button'))
  expect(open).toHaveBeenCalledOnce()
  rerender(<RunLink item={item} summary={line} open={open} separateBar />)
  expect(container.querySelector('[data-robot-bar]')).toBeNull()
})
it('uses the same five stages and duration on the workload board', () => {
  const { container } = render(<AstraWorkload fleet={fleet} bids={new Map()} names={new Map()}
    ops={false} refresh={vi.fn()} open={vi.fn()} />)
  expect(container.querySelectorAll('[data-part]')).toHaveLength(5)
  expect(container.textContent).toContain('1m 13s')
  expect(container.textContent).not.toContain('Approval ends')
})
