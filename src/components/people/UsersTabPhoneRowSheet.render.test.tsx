// @vitest-environment jsdom
/**
 * Render smokes for UsersTabPhoneRowSheet (punch list #522): what a phone's row on People → Users holds behind
 * its ⋯. Each thing a desk's row draws beside the name is here as a press a thumb tall.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import type { RowNeeds } from '../../lib/people/rowNeeds'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { UsersTabPhoneRowSheet } from './UsersTabPhoneRowSheet'

const NEEDS: RowNeeds = {
  hoursWaiting: 4,
  hoursTotal: 31.5,
  hoursLine: '4 sessions (31.5 h) waiting for approval',
  needs: [
    { key: 'push', subject: 'account', tone: 'fact', count: 0, short: 'no push', long: 'Push is off on their phone.', verb: 'Open push', door: 'push' },
    { key: 'paperwork', subject: 'paperwork', tone: 'red', count: 1, short: '1 expired', long: '1 document expired.', verb: 'Renew', door: 'paperwork' },
  ],
  needCount: 1,
  attention: 'red',
  reasons: ['1 document expired.'],
}

function renderSheet(over: Partial<ComponentProps<typeof UsersTabPhoneRowSheet>> = {}) {
  const props: ComponentProps<typeof UsersTabPhoneRowSheet> = {
    name: 'Bram Okafor',
    email: 'bram@example.com',
    phone: '512-555-0142',
    rowNeeds: NEEDS,
    openHours: vi.fn(),
    openDesk: vi.fn(),
    activeProjects: [{ id: 'p1', name: 'Oak Ridge Rough-in' }],
    actions: [
      { key: 'desk', label: 'Open desk', onClick: vi.fn() },
      { key: 'imitate', label: 'Imitate', title: 'Sign in as them on this page, in one press.', onClick: vi.fn() },
      { key: 'archive', label: 'Archive', danger: true, onClick: vi.fn() },
    ],
    createdBy: 'Malachi',
    onClose: vi.fn(),
    ...over,
  }
  renderWithProviders(<UsersTabPhoneRowSheet {...props} />)
  return { props, sheet: within(screen.getByRole('dialog', { name: 'More for Bram Okafor' })) }
}

describe('UsersTabPhoneRowSheet', () => {
  it('calls and emails in one press each', () => {
    const { sheet } = renderSheet()
    expect(sheet.getByRole('link', { name: /Call/ }).getAttribute('href')).toBe('tel:+15125550142')
    expect(sheet.getByRole('link', { name: /Email/ }).getAttribute('href')).toBe('mailto:bram@example.com')
  })

  it('lists the hours and each need, counted before facts, each with the press that clears it', () => {
    const { props, sheet } = renderSheet()
    const needs = within(sheet.getByRole('region', { name: 'What needs you for Bram Okafor' }))
    const lines = Array.from(document.querySelectorAll('[data-users-row-sheet-need]')).map((l) => l.textContent)
    expect(lines).toEqual(['Hours — 4 sessions (31.5 h) waiting for approvalApprove ›', 'Paperwork — 1 document expired.Renew ›', 'Account — Push is off on their phone.Open push ›'])
    fireEvent.click(needs.getByRole('button', { name: 'Approve ›' }))
    expect(props.onClose).toHaveBeenCalledTimes(1)
    expect(props.openHours).toHaveBeenCalledTimes(1)
    fireEvent.click(needs.getByRole('button', { name: 'Renew ›' }))
    expect(props.openDesk).toHaveBeenCalledWith('paperwork')
  })

  it("without the queue the hours line opens the desk's Hours, and without a desk a need is words alone", () => {
    const first = renderSheet({ openHours: undefined })
    fireEvent.click(first.sheet.getByRole('button', { name: 'Open hours ›' }))
    expect(first.props.openDesk).toHaveBeenCalledWith('hours')
  })
  it('a viewer with no desk reads each need and has no press on it', () => {
    const { sheet } = renderSheet({ openHours: undefined, openDesk: undefined })
    const needs = within(sheet.getByRole('region', { name: 'What needs you for Bram Okafor' }))
    expect(needs.getByText(/1 document expired\./)).toBeTruthy()
    expect(needs.queryAllByRole('button')).toHaveLength(0)
  })

  it('links each active project', () => {
    const { props, sheet } = renderSheet()
    const link = sheet.getByRole('link', { name: /Oak Ridge Rough-in/ })
    expect(link.getAttribute('href')).toBe('/workflows/p1')
    fireEvent.click(link)
    expect(props.onClose).toHaveBeenCalled()
  })

  it("holds the row's menu with Imitate, says what a hover says at a desk, and closes before it acts", () => {
    const { props, sheet } = renderSheet()
    const menu = within(sheet.getByRole('menu', { name: 'Actions for Bram Okafor' }))
    expect(menu.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Open desk', 'ImitateSign in as them on this page, in one press.', 'Archive'])
    fireEvent.click(menu.getByRole('menuitem', { name: /Imitate/ }))
    expect(props.onClose).toHaveBeenCalledTimes(1)
    expect(props.actions[1]!.onClick).toHaveBeenCalledTimes(1)
    expect(sheet.getByText('Created by Malachi')).toBeTruthy()
  })

  it('every press is a thumb tall', () => {
    const { sheet } = renderSheet()
    const presses = [...sheet.getAllByRole('link'), ...sheet.getAllByRole('menuitem'), sheet.getByRole('button', { name: 'Approve ›' }), sheet.getByRole('button', { name: 'Renew ›' })]
    expect(presses.length).toBe(8)
    for (const p of presses) expect(p.style.minHeight, p.textContent ?? '').toBe('44px')
  })

  it('leaves out what the person does not have, and says so when nothing is left', () => {
    const { sheet } = renderSheet({ email: null, phone: null, rowNeeds: undefined, activeProjects: [], actions: [], createdBy: null })
    expect(sheet.queryByRole('link')).toBeNull()
    expect(sheet.queryByRole('region')).toBeNull()
    expect(sheet.queryByRole('menu')).toBeNull()
    expect(sheet.getByText('Nothing waiting on Bram Okafor.')).toBeTruthy()
  })
})
