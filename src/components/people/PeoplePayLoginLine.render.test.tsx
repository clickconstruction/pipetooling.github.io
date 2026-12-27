// @vitest-environment jsdom
/**
 * People → Pay names the login when Payroll is not on it (punch list #524, way 1): the line is drawn for a login
 * with Hours alone, with the name and the role bold, and never for a login with pay access.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PeoplePayLoginLine } from './PeoplePayLoginLine'

const assistant = { roleRead: true, inPayGroup: true, canAccessPay: false, name: 'Rosa Sample', email: 'rosa@lens.example.com', role: 'assistant' as const }

describe('PeoplePayLoginLine', () => {
  it('names the login, its role and who Payroll opens for', () => {
    render(<PeoplePayLoginLine {...assistant} />)
    const line = screen.getByTestId('people-pay-login-line')
    expect(line.textContent).toBe('Signed in as Rosa Sample, Assistant. Payroll is not on this login. It opens for a dev, the controller and a pay-approved leader.')
  })

  it('draws the name and the role apart from the words', () => {
    render(<PeoplePayLoginLine {...assistant} />)
    const bold = [...screen.getByTestId('people-pay-login-line').querySelectorAll('strong, b, [data-value]')].map((el) => el.textContent)
    expect(bold).toEqual(expect.arrayContaining(['Rosa Sample', 'Assistant']))
  })

  it('draws nothing for a login with pay access, outside Pay, or before the role is read', () => {
    const { rerender } = render(<PeoplePayLoginLine {...assistant} canAccessPay role="dev" />)
    expect(screen.queryByTestId('people-pay-login-line')).toBeNull()
    rerender(<PeoplePayLoginLine {...assistant} inPayGroup={false} />)
    expect(screen.queryByTestId('people-pay-login-line')).toBeNull()
    rerender(<PeoplePayLoginLine {...assistant} roleRead={false} />)
    expect(screen.queryByTestId('people-pay-login-line')).toBeNull()
  })
})
