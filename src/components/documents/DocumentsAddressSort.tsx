/**
 * A Documents list sorted by address (punch list #456, step 8): the press that turns the sort on, the line over the
 * sorted list, and the band that names each address. The rules are `lib/addresses/byAddress.ts`, the state
 * `hooks/useAddressSort.ts`. A list mounts the three and keeps drawing its own rows.
 */
import type { CSSProperties } from 'react'
import { BY_ADDRESS_WORDS, addressBandWords, type AddressGroup } from '../../lib/addresses/byAddress'
import type { BatchNoun } from '../../lib/batchWords'
import { pageSubTabStyle } from '../../lib/pageTabStyle'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

const label: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)' }
const band: CSSProperties = { textAlign: 'left', padding: '0.5rem 0.75rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', fontWeight: 400, fontSize: '0.875rem', color: 'var(--text-strong)', overflowWrap: 'anywhere' }

/** **Sort**: Newest first, or By address. Two presses, the one in force pressed. */
export function AddressSortControl({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const phone = useNarrowViewport640()
  const press = (active: boolean): CSSProperties => ({ ...pageSubTabStyle(active), ...(phone ? { minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box' } : null) })
  return (
    <div role="group" aria-label={BY_ADDRESS_WORDS.sort} data-testid="documents-address-sort" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
      <span style={label}>{BY_ADDRESS_WORDS.sort}</span>
      <button type="button" aria-pressed={!on} style={press(!on)} onClick={() => onChange(false)}>
        {BY_ADDRESS_WORDS.newest}
      </button>
      <button type="button" aria-pressed={on} style={press(on)} onClick={() => onChange(true)}>
        {BY_ADDRESS_WORDS.byAddress}
      </button>
    </div>
  )
}

/**
 * The line over a sorted list: how many addresses, what is last, and whether the list was cut. Nothing while the sort
 * is off. When the addresses on file did not read, the reason stands here instead, and the list is as it came.
 */
export function AddressSortSentence({ text, failure }: { text: string; failure?: string | null }) {
  if (failure) {
    return (
      <p role="alert" data-testid="documents-address-sort-failed" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-red-700)' }}>
        {failure}
      </p>
    )
  }
  if (!text) return null
  return (
    <p data-testid="documents-address-sort-line" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
      <ValueSentence text={text} />
    </p>
  )
}

/** A table's band: the address its rows are at with how many, or **No address** with why its rows are last. */
export function AddressBandRow<T>({ group, noun, colSpan }: { group: AddressGroup<T>; noun: BatchNoun; colSpan: number }) {
  const words = addressBandWords(group, noun)
  return (
    <tr data-testid="documents-address-band">
      <th colSpan={colSpan} scope="colgroup" style={band}>
        <ValueSentence text={words.title} />{' '}
        <span style={{ marginLeft: '0.35rem', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
          <ValueSentence text={words.note} />
        </span>
      </th>
    </tr>
  )
}
