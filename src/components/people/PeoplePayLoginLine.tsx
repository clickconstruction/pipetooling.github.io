/**
 * People → Pay on a login with no pay access: one quiet line that names the login and says who Payroll opens for
 * (punch list #524, way 1). The words and the rule for when it draws are `payLoginLine`'s; a login with pay
 * access, and any login before its role is read, draws nothing.
 */
import { payLoginLine, type PayLoginLineInput } from '../../lib/people/payLoginLine'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

export function PeoplePayLoginLine(props: PayLoginLineInput) {
  const line = payLoginLine(props)
  if (!line) return null
  return (
    <p data-testid="people-pay-login-line" style={{ margin: '0.5rem 0 0.75rem 0', fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-muted)' }}>
      <ValueSentence text={line} />
    </p>
  )
}
