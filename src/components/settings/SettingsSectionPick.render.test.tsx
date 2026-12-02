// @vitest-environment jsdom
/**
 * The Settings rail's section pick under 900 px (the owner, 2026-12-02: the browser's own list looked wrong). One
 * press reads *Section* over the open section's name and opens the app's sheet with the rail's list. A row goes to
 * its section and closes the sheet. The cursor moves onto the open section's row and back to the press.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { SettingsSectionPick } from './SettingsSectionPick'
import { SETTINGS_SECTION_WORDS, getZonedSettingsGroups, settingsRailZones } from '../../lib/settingsGroups'

beforeEach(() => stubPhoneWidth(true))
afterEach(cleanup)

const groups = getZonedSettingsGroups('dev')
const first = groups[0]!
const other = groups.find((g) => g.zone !== first.zone)!

function draw(activeId = first.id) {
  const onSelect = vi.fn()
  const r = render(<SettingsSectionPick groups={groups} activeId={activeId} onSelect={onSelect} />)
  return { onSelect, ...r }
}
const press = () => screen.getByTestId('settings-section-pick')
const sheet = () => screen.queryByRole('dialog', { name: SETTINGS_SECTION_WORDS.sheet })

describe('SettingsSectionPick', () => {
  it('is one press that reads Section and the open section, with no browser list', () => {
    const { container } = draw()
    expect(press().textContent).toBe(`Section${first.label}▾`)
    expect(screen.getByRole('button', { name: `Section ${first.label}` })).toBe(press())
    expect(press().getAttribute('aria-haspopup')).toBe('dialog')
    expect(container.querySelector('select')).toBeNull()
    expect(sheet()).toBeNull()
  })

  it('opens a sheet with every section under its zone, the open one marked and holding the cursor', () => {
    draw(other.id)
    fireEvent.click(press())
    const window = sheet() as HTMLElement
    const zones = settingsRailZones(groups)
    expect(within(window).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(zones.map((z) => z.label))
    for (const z of zones) expect(within(within(window).getByRole('group', { name: z.label })).getAllByRole('button').map((b) => b.textContent)).toEqual(z.groups.map((g) => g.label))
    const marked = within(window).getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'true')
    expect(marked.map((b) => b.textContent)).toEqual([other.label])
    expect(marked[0]?.className).toContain('settingsRailItem--on')
    expect(document.activeElement).toBe(marked[0])
  })

  it('a row goes to its section and closes the sheet, and the cursor is back on the press', () => {
    const { onSelect } = draw()
    fireEvent.click(press())
    fireEvent.click(within(sheet() as HTMLElement).getByRole('button', { name: other.label }))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(other.id)
    expect(sheet()).toBeNull()
    expect(document.activeElement).toBe(press())
  })

  it('Escape and the × close the sheet and pick nothing', () => {
    const { onSelect } = draw()
    fireEvent.click(press())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(sheet()).toBeNull()
    expect(document.activeElement).toBe(press())
    fireEvent.click(press())
    fireEvent.click(within(sheet() as HTMLElement).getByRole('button', { name: 'Close' }))
    expect(sheet()).toBeNull()
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('the press follows the open section', () => {
    const { rerender } = draw()
    rerender(<SettingsSectionPick groups={groups} activeId={other.id} onSelect={() => {}} />)
    expect(press().textContent).toBe(`Section${other.label}▾`)
  })
})
