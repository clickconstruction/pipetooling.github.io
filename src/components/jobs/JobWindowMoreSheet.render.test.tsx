// @vitest-environment jsdom
/**
 * The job window's ⋯ sheet on a phone (finding 579): Tell the dev is one of its rows, above the ? card, and a press
 * on it closes the sheet and hands the row's key up, as every other row does.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { jobWindowSheetRows, type JobWindowSheetDoors } from '../../lib/jobs/jobWindowPhone'
import { JobWindowMoreSheet } from './JobWindowMoreSheet'
import { installDomShims } from '../../test/renderSmokeMocks'

vi.mock('../../lib/navClickViewer', () => ({ recordViewerNavClick: () => {} }))

beforeAll(installDomShims)
afterEach(() => cleanup())

const doors: JobWindowSheetDoors = { share: true, calendar: true, nextBlock: null, account: false, accountQuiet: null, money: false, paid: false, task: false, taskReady: true, change: false }

describe('JobWindowMoreSheet', () => {
  it('draws Tell the dev as a row a fingertip tall, and a press closes the sheet and names the row', () => {
    const onPress = vi.fn()
    const onClose = vi.fn()
    render(<JobWindowMoreSheet title="ZZ Test job" rows={jobWindowSheetRows(doors, { tellTheDev: true })} onPress={onPress} onClose={onClose} />)
    const rows = screen.getAllByRole('menuitem').map((r) => r.getAttribute('aria-label'))
    expect(rows).toEqual(['Share the job', 'Open the calendar', 'Tell the dev', 'What this window holds'])
    const tell = screen.getByRole('menuitem', { name: 'Tell the dev' })
    expect(parseFloat(tell.style.minHeight)).toBeGreaterThanOrEqual(44)
    expect(tell.textContent).toContain('about this window')
    fireEvent.click(tell)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onPress).toHaveBeenCalledWith('tell')
  })

  it('with Fix mode off the sheet has no such row', () => {
    render(<JobWindowMoreSheet title="ZZ Test job" rows={jobWindowSheetRows(doors)} onPress={() => {}} onClose={() => {}} />)
    expect(screen.queryByRole('menuitem', { name: 'Tell the dev' })).toBeNull()
  })
})
