import { SECRECY_WHO, SECRECY_WHO_WORDS, parseSecrecyWho, type SecrecyWho } from '../../lib/contracts/secrecyTag'

/**
 * **Who signs it**, the choice beside the **Secrecy agreement** tick in the Contract library's Add and Edit forms
 * (punch list #457, call 11). One pick of three, or *Not said yet*. `form` names which form it stands in.
 */
export function SecrecyWhoPick({ form, value, onChange, disabled }: { form: 'add' | 'edit'; value: SecrecyWho | null; onChange: (who: SecrecyWho | null) => void; disabled?: boolean }) {
  const id = `contract-book-${form}-secrecy-who`
  return (
    <div data-secrecy-who={form} style={{ marginTop: '0.5rem', marginLeft: '1.5rem' }}>
      <label htmlFor={id} style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
        {SECRECY_WHO_WORDS.label}
      </label>
      <select
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange(parseSecrecyWho(e.target.value))}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        style={{ width: '100%', minHeight: 44, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box', fontSize: '0.875rem', background: 'var(--surface)', color: 'inherit' }}
      >
        <option value="">{SECRECY_WHO_WORDS.unsaid}</option>
        {SECRECY_WHO.map((who) => (
          <option key={who} value={who}>
            {SECRECY_WHO_WORDS.options[who]}
          </option>
        ))}
      </select>
      <span id={`${id}-hint`} style={{ display: 'block', marginTop: '0.25rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
        {SECRECY_WHO_WORDS.hint}
      </span>
    </div>
  )
}
