import { describe, expect, it } from 'vitest'
import { ledgerTickPhoneWords } from './subLedgerPhone'

describe('ledgerTickPhoneWords', () => {
  it('an unticked payment is asked for by name, with nothing under it', () => {
    expect(ledgerTickPhoneWords({ checkedDay: '', checkedBy: '', sending: false })).toEqual({ main: 'Checked against the bank', note: '' })
  })

  it('an unticked line of a sending says the tick takes the whole sending', () => {
    expect(ledgerTickPhoneWords({ checkedDay: '', checkedBy: '', sending: true })).toEqual({ main: 'Checked against the bank', note: 'Every line of the same sending is ticked with it.' })
  })

  it('a ticked payment says the day and who ticked it', () => {
    expect(ledgerTickPhoneWords({ checkedDay: 'Nov 20, 2025', checkedBy: 'Dana Reyes', sending: true })).toEqual({ main: 'Checked against the bank Nov 20, 2025 by Dana Reyes', note: '' })
  })

  it('a ticked payment with no name on it says the day alone', () => {
    expect(ledgerTickPhoneWords({ checkedDay: 'Nov 20, 2025', checkedBy: '', sending: false }).main).toBe('Checked against the bank Nov 20, 2025')
  })
})
