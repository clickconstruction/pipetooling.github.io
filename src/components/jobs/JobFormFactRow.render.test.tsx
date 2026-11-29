// @vitest-environment jsdom
/**
 * A row of the job form's Edit tab counts its editor being opened (v2.8704, punch list #190): one press row
 * under the row's name, by the row's body or its pencil alike. Closing writes none, and a read-only row has
 * no press at all.
 */
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const opened = vi.fn()
vi.mock('../../lib/navClickViewer', () => ({ recordJobEditRowOpened: (label: string) => opened(label) }))

import { JobFormFactRow } from './JobFormFactRow'

function Row({ label }: { label: string }) {
  const [open, setOpen] = useState(false)
  return (
    <JobFormFactRow label={label} value="ZZ Test Hand" expanded={open} onToggle={() => setOpen((v) => !v)}>
      <button type="button">ZZ Test Hand</button>
    </JobFormFactRow>
  )
}

afterEach(() => {
  cleanup()
  opened.mockClear()
})

describe('JobFormFactRow: the press count', () => {
  it('counts the pencil opening the editor once, and not its closing', () => {
    render(<Row label="Team" />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit Team' }))
    expect(opened.mock.calls).toEqual([['Team']])
    expect(screen.getByRole('region', { name: 'Team editor' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close Team editor' }))
    expect(opened).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('region', { name: 'Team editor' })).toBeNull()
  })

  it('counts a press on the row’s body the same way, once', () => {
    const view = render(<Row label="Account man" />)
    fireEvent.click(view.container.querySelector('[data-fact-row="Account man"]')!)
    expect(opened.mock.calls).toEqual([['Account man']])
  })

  it('counts nothing for a press inside the open editor', () => {
    render(<Row label="Team" />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit Team' }))
    fireEvent.click(screen.getByRole('button', { name: 'ZZ Test Hand' }))
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('a read-only row has no pencil and counts nothing', () => {
    const view = render(<JobFormFactRow label="Contract" value="Signed" />)
    expect(screen.queryByRole('button')).toBeNull()
    fireEvent.click(view.container.querySelector('[data-fact-row="Contract"]')!)
    expect(opened).not.toHaveBeenCalled()
  })
})

/**
 * A value is held to one line and cut with an ellipsis. A value that carries its own press is not: at 380 px the
 * clamp cut the Pay calendar door's reach to the 23 px of its words, and hid the door behind a payer's name of 25
 * letters (finding 430, seen again on a phone). `valueWraps` lets such a value run onto more lines, whole.
 */
describe('JobFormFactRow: a value that wraps', () => {
  const valueBox = (view: ReturnType<typeof render>, label: string) =>
    view.container.querySelector(`[data-fact-row="${label}"] [data-testid="door"]`)!.parentElement as HTMLElement

  it('holds a plain value to one line, cut with an ellipsis', () => {
    const view = render(<JobFormFactRow label="Customer" value={<span data-testid="door">ZZ Test Builders</span>} />)
    expect(valueBox(view, 'Customer').style.overflow).toBe('hidden')
    expect(valueBox(view, 'Customer').style.whiteSpace).toBe('nowrap')
    expect(valueBox(view, 'Customer').style.textOverflow).toBe('ellipsis')
  })

  it('cuts nothing of a value that wraps, and breaks a word too long for its line', () => {
    const view = render(<JobFormFactRow label="Pay calendar" valueWraps value={<button type="button" data-testid="door">Set a pay calendar…</button>} />)
    const box = valueBox(view, 'Pay calendar')
    expect(box.style.overflow).toBe('')
    expect(box.style.whiteSpace).toBe('')
    expect(box.style.textOverflow).toBe('')
    expect(box.style.overflowWrap).toBe('anywhere')
    expect(parseFloat(box.style.minWidth)).toBe(0)
  })
})
