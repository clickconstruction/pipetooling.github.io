/**
 * **Who signs it**, under the Contract library's **Secrecy agreement** tick (punch list #457, call 11): one choice of
 * three for a ticked entry. Everyone on the team once is the base agreement, our own people at a site is the read-in,
 * and an outside company at a site is the vendor's paper. A site's panel and a send read the choice to offer each
 * paper where it belongs. The words and the tag are `lib/contracts/secrecyTag.ts`.
 *
 * Drawn by the form only while the tick is on. With no choice yet a line says what the app does until one is made.
 */
import { SECRECY_SIGNERS, SECRECY_SIGNER_WORDS as W, type SecrecySigner } from '../../lib/contracts/secrecyTag'

type Props = {
  /** The form it sits in, for ids that stay apart: `add` or `edit`. */
  form: string
  value: SecrecySigner | null
  onChange: (signer: SecrecySigner) => void
  disabled?: boolean
}

export function SecrecySignerChoice({ form, value, onChange, disabled = false }: Props) {
  const name = `contract-book-${form}-secrecy-signer`
  return (
    <fieldset data-secrecy-signer={value ?? ''} disabled={disabled} style={{ margin: '0.25rem 0 0', padding: '0 0 0 1.75rem', border: 'none', display: 'grid', gap: 2, minWidth: 0 }}>
      <legend style={{ padding: 0, fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-strong)' }}>{W.legend}</legend>
      {SECRECY_SIGNERS.map((signer) => (
        <label key={signer} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, minHeight: 44, padding: '4px 0', cursor: disabled ? 'default' : 'pointer' }}>
          <input type="radio" name={name} value={signer} checked={value === signer} onChange={() => onChange(signer)} aria-describedby={`${name}-${signer}-says`} style={{ marginTop: 3 }} />
          <span>
            <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{W.labels[signer]}</span>
            <span id={`${name}-${signer}-says`} style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              {W.says[signer]}
            </span>
          </span>
        </label>
      ))}
      {value == null ? (
        <p role="note" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
          {W.notChosen}
        </p>
      ) : null}
    </fieldset>
  )
}
