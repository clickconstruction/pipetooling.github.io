import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { payLoginLine, type PayLoginLineInput } from './payLoginLine'

const base: PayLoginLineInput = { roleRead: true, inPayGroup: true, canAccessPay: false, name: 'Rosa Sample', email: 'rosa@lens.example.com', role: 'assistant' }

describe('payLoginLine', () => {
  it('names the login and its role, and says who Payroll opens for', () => {
    const line = payLoginLine(base)
    expect(line && plainSentence(line)).toBe(
      'Signed in as Rosa Sample, Assistant. Payroll is not on this login. It opens for a dev, the controller and a pay-approved leader.',
    )
  })

  it('marks the name and the role as values, so the screen draws them apart', () => {
    const values = sentenceParts(payLoginLine(base) ?? '').filter((p) => typeof p !== 'string')
    expect(values).toEqual([
      { kind: 'who', text: 'Rosa Sample' },
      { kind: 'role', text: 'Assistant' },
    ])
  })

  it('says nothing to a login with pay access', () => {
    expect(payLoginLine({ ...base, canAccessPay: true, role: 'dev' })).toBeNull()
    expect(payLoginLine({ ...base, canAccessPay: true, role: 'controller' })).toBeNull()
  })

  it('says nothing before the role is read, when every pay flag is still false', () => {
    expect(payLoginLine({ ...base, roleRead: false })).toBeNull()
    expect(payLoginLine({ ...base, role: null })).toBeNull()
  })

  it('says nothing outside Pay', () => {
    expect(payLoginLine({ ...base, inPayGroup: false })).toBeNull()
  })

  it('calls a leader who is not pay approved a Leader', () => {
    const line = payLoginLine({ ...base, name: 'Max Sample', role: 'master_technician' })
    expect(line && plainSentence(line)).toContain('Signed in as Max Sample, Leader.')
  })

  it('falls back to the address, then to the role alone', () => {
    expect(plainSentence(payLoginLine({ ...base, name: '  ' }) ?? '')).toContain('Signed in as rosa@lens.example.com, Assistant.')
    expect(plainSentence(payLoginLine({ ...base, name: null, email: null }) ?? '')).toBe(
      'This login is Assistant. Payroll is not on this login. It opens for a dev, the controller and a pay-approved leader.',
    )
  })

  it('keeps every sentence to 20 words', () => {
    const plain = plainSentence(payLoginLine({ ...base, name: 'A Person With A Long Name Indeed' }) ?? '')
    for (const s of plain.split(/(?<=\.)\s+/)) expect(s.split(/\s+/).length).toBeLessThanOrEqual(20)
  })
})
