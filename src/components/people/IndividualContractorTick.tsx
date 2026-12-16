import { INDIVIDUAL_CONTRACTOR_WORDS } from '../../lib/people/individualContractor'

/** **Individual contractor**, the tick on a sub's People file, in the roster's **Edit person** window (punch list #457, call A). */
export function IndividualContractorTick({ checked, onChange, disabled }: { checked: boolean; onChange: (ticked: boolean) => void; disabled?: boolean }) {
  return (
    <div data-individual-contractor-tick>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.875rem', cursor: 'pointer', minHeight: 44 }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={INDIVIDUAL_CONTRACTOR_WORDS.label} aria-describedby="p-individual-contractor-hint" style={{ marginTop: '0.2rem' }} />
        <span>
          <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{INDIVIDUAL_CONTRACTOR_WORDS.label}</span>
          <span id="p-individual-contractor-hint" style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            {INDIVIDUAL_CONTRACTOR_WORDS.hint}
          </span>
        </span>
      </label>
    </div>
  )
}
