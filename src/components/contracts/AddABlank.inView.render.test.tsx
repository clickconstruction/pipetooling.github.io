// @vitest-environment jsdom
/**
 * The **Add a blank** list comes into view when it opens (finding 754). On a phone the press sits at the foot of the
 * screen and the list opened under the fold, so nothing seemed to happen and a second press shut it. The list asks
 * for the least scroll that shows it, once for each time it opens, and a screen with no such scroll still opens it.
 * Placeholder words only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AddABlank } from './AddABlank'
import { ADD_A_BLANK_IN_VIEW } from '../../lib/contracts/addABlank'

const proto = Element.prototype as { scrollIntoView?: unknown }
const before = proto.scrollIntoView

function draw() {
  render(
    <>
      <textarea id="the-box" aria-label="Library body" defaultValue="Placeholder words." />
      <AddABlank boxId="the-box" body="Placeholder words." onChange={() => {}} />
    </>,
  )
}
const press = () => screen.getByRole('button', { name: 'Add a blank' })
const list = () => screen.queryByRole('group', { name: 'Blanks to add' })

afterEach(() => {
  cleanup()
  proto.scrollIntoView = before
})

describe('Add a blank, the list in view', () => {
  it('brings the list into view when it opens, by the least scroll', () => {
    const seen: Array<{ el: unknown; how: unknown }> = []
    proto.scrollIntoView = vi.fn(function (this: Element, how: unknown) {
      seen.push({ el: this, how })
    })
    draw()
    expect(seen).toEqual([])
    fireEvent.click(press())
    expect(seen).toEqual([{ el: list(), how: ADD_A_BLANK_IN_VIEW }])
    expect(ADD_A_BLANK_IN_VIEW).toEqual({ block: 'nearest', inline: 'nearest' })
  })

  it('asks once for each time the list opens, and not when it shuts', () => {
    const scroll = vi.fn()
    proto.scrollIntoView = scroll
    draw()
    fireEvent.click(press())
    fireEvent.click(press())
    expect(list()).toBeNull()
    expect(scroll).toHaveBeenCalledTimes(1)
    fireEvent.click(press())
    expect(scroll).toHaveBeenCalledTimes(2)
  })

  it('opens the list all the same where the screen has no such scroll', () => {
    proto.scrollIntoView = undefined
    draw()
    fireEvent.click(press())
    expect(list()).not.toBeNull()
  })
})
