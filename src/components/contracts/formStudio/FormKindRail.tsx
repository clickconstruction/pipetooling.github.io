import type { CSSProperties } from 'react'
import type { FormParty } from '../../../lib/forms/formSchema'
import { OWNER_COLOR } from '../../../lib/forms/formDetails'
import { FIELD_KIND_GROUPS, type FieldKindId } from '../../../lib/forms/formKinds'

/**
 * The Form Studio's left rail (punch list #452): who the next field is for, and the kinds of field by group. A press
 * on a kind arms it, and the next press on the page places it there. The editor owns the state; this draws it.
 */

const cap: CSSProperties = { fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', margin: 0 }
const rowBtn: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  width: '100%',
  textAlign: 'left',
  padding: '0.35rem 0.55rem',
  minHeight: 34,
  fontSize: '0.8125rem',
  fontFamily: 'inherit',
  border: '1px solid var(--border)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  cursor: 'pointer',
}

export function FormKindRail({
  party,
  armed,
  onParty,
  onArm,
}: {
  party: FormParty
  armed: FieldKindId | null
  onParty: (party: FormParty) => void
  onArm: (id: FieldKindId | null) => void
}) {
  const tone = OWNER_COLOR[party === 'office' ? 'office' : 'signer']
  return (
    <nav aria-label="Kinds of field" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'grid', gap: '0.3rem' }}>
        <p style={cap}>Placing for</p>
        {(
          [
            { v: 'signer', l: 'The signer' },
            { v: 'office', l: 'Us, after they sign' },
          ] as Array<{ v: FormParty; l: string }>
        ).map((o) => {
          const on = party === o.v
          return (
            <button key={o.v} type="button" aria-pressed={on} onClick={() => onParty(o.v)} style={{ ...rowBtn, borderColor: on ? 'var(--text-strong)' : 'var(--border)', boxShadow: on ? 'inset 0 0 0 1px var(--text-strong)' : 'none' }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: OWNER_COLOR[o.v === 'office' ? 'office' : 'signer'], flex: 'none' }} />
              {o.l}
            </button>
          )
        })}
      </div>
      {FIELD_KIND_GROUPS.map((g) => (
        <div key={g.title} style={{ display: 'grid', gap: '0.3rem' }}>
          <p style={cap}>{g.title}</p>
          {g.kinds.map((k) => {
            const on = armed === k.id
            return (
              <button
                key={k.id}
                type="button"
                aria-pressed={on}
                data-kind={k.id}
                onClick={() => onArm(on ? null : k.id)}
                style={{ ...rowBtn, borderColor: on ? tone : 'var(--border)', boxShadow: on ? `inset 0 0 0 1px ${tone}` : 'none' }}
              >
                <span aria-hidden="true" style={{ width: 20, textAlign: 'center', color: 'var(--text-muted)', fontWeight: 700, fontSize: k.glyph.length > 1 ? '0.6875rem' : '0.875rem', flex: 'none' }}>
                  {k.glyph}
                </span>
                <span style={{ minWidth: 0 }}>{k.label}</span>
                {k.note ? <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '0.6875rem', whiteSpace: 'nowrap' }}>{k.note}</span> : null}
              </button>
            )
          })}
          {g.hint ? <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{g.hint}</p> : null}
        </div>
      ))}
    </nav>
  )
}
