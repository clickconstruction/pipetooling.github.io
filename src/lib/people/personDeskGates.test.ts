import { describe, expect, it } from 'vitest'
import { canArchiveAccount, canEditAccount, canOpenPersonDesk, canOpenPersonQuickSheet, canSetClockCarry, canSetSupervision, canSetTrainingMode, type PersonDeskViewer } from './personDeskGates'

function viewer(p: Partial<PersonDeskViewer>): PersonDeskViewer {
  return { role: 'assistant', isDev: false, canAccessPay: false, canAccessHours: true, canAccessVehicles: true, canAccessLicenses: true, canAccessContracts: true, readOnly: false, ...p }
}

describe('personDeskGates (v2.2713 widenings)', () => {
  it('opens for the office set only', () => {
    expect(canOpenPersonDesk('controller')).toBe(true)
    expect(canOpenPersonDesk('master_technician')).toBe(true)
    expect(canOpenPersonDesk('helpers')).toBe(false)
    expect(canOpenPersonDesk(null)).toBe(false)
  })

  it('the `/` quick sheet is the Desk gate minus Task Mode (journey-map Tier-2 #41)', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      expect(canOpenPersonQuickSheet(role, false), `${role} off`).toBe(true)
      expect(canOpenPersonQuickSheet(role, true), `${role} in Task Mode`).toBe(false)
    }
    for (const role of ['helpers', 'subcontractor', 'estimator', 'primary', 'superintendent', null]) {
      expect(canOpenPersonQuickSheet(role, false), `${role}`).toBe(false)
    }
  })

  it('archive / restore and training mode: dev, controller, pay-approved master — never a plain assistant or an unapproved master', () => {
    expect(canArchiveAccount(viewer({ role: 'dev', isDev: true }))).toBe(true)
    expect(canArchiveAccount(viewer({ role: 'controller', canAccessPay: true }))).toBe(true)
    expect(canArchiveAccount(viewer({ role: 'master_technician', canAccessPay: true }))).toBe(true)
    expect(canArchiveAccount(viewer({ role: 'master_technician', canAccessPay: false }))).toBe(false)
    expect(canArchiveAccount(viewer({ role: 'assistant' }))).toBe(false)
    expect(canSetTrainingMode(viewer({ role: 'controller', canAccessPay: true }))).toBe(true)
    expect(canSetTrainingMode(viewer({ role: 'assistant' }))).toBe(false)
  })

  it('a viewer in training mode edits nothing, and role changes stay dev-only', () => {
    expect(canArchiveAccount(viewer({ role: 'dev', isDev: true, readOnly: true }))).toBe(false)
    expect(canSetTrainingMode(viewer({ role: 'controller', readOnly: true }))).toBe(false)
    expect(canEditAccount(viewer({ role: 'controller', canAccessPay: true }))).toBe(false)
    expect(canEditAccount(viewer({ role: 'dev', isDev: true }))).toBe(true)
  })

  it("supervision is the office's call as the database guard says: dev, master or assistant", () => {
    expect(canSetSupervision(viewer({ role: 'dev', isDev: true }))).toBe(true)
    expect(canSetSupervision(viewer({ role: 'master_technician' }))).toBe(true)
    expect(canSetSupervision(viewer({ role: 'assistant' }))).toBe(true)
    expect(canSetSupervision(viewer({ role: 'controller', canAccessPay: true }))).toBe(false)
    expect(canSetSupervision(viewer({ role: 'assistant', readOnly: true }))).toBe(false)
  })

  it('the clock carrying past midnight is the office set, never on their own account but a dev', () => {
    expect(canSetClockCarry(viewer({ role: 'assistant' }), false)).toBe(true)
    expect(canSetClockCarry(viewer({ role: 'master_technician' }), false)).toBe(true)
    expect(canSetClockCarry(viewer({ role: 'controller' }), false)).toBe(true)
    expect(canSetClockCarry(viewer({ role: 'dev', isDev: true }), false)).toBe(true)
    expect(canSetClockCarry(viewer({ role: 'assistant' }), true)).toBe(false)
    expect(canSetClockCarry(viewer({ role: 'master_technician' }), true)).toBe(false)
    expect(canSetClockCarry(viewer({ role: 'dev', isDev: true }), true)).toBe(true)
    expect(canSetClockCarry(viewer({ role: 'estimator' }), false)).toBe(false)
    expect(canSetClockCarry(viewer({ role: 'assistant', readOnly: true }), false)).toBe(false)
  })
})
