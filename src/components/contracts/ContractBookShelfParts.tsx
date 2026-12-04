import type { CSSProperties } from 'react'
import { TEMPLATE_WORDS, startFormWords, startedWords, type ShelfFilter } from '../../lib/contracts/templateShelf'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * The pieces of the Contract library's template shelf (punch list #459, step 6): the tick in a paper's facts, the
 * **Start from** row above a new paper's empty page, the presses that pick which half of the list shows, each half's
 * heading, and what a template's row says and offers.
 */

/** **Keep it on the template shelf**, in the paper's facts. `form` names which form it stands in. */
export function TemplateTick({ form, checked, onChange, disabled }: { form: 'add' | 'edit'; checked: boolean; onChange: (ticked: boolean) => void; disabled?: boolean }) {
  const hintId = `contract-book-${form}-template-hint`
  return (
    <div data-template-tick={form}>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.875rem', cursor: 'pointer' }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-label={TEMPLATE_WORDS.tick} aria-describedby={hintId} style={{ marginTop: '0.2rem' }} />
        <span>
          <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{TEMPLATE_WORDS.tick}</span>
          <span id={hintId} style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            {TEMPLATE_WORDS.hint}
          </span>
        </span>
      </label>
    </div>
  )
}

/** A paper the **Start from** row offers, by the name its option reads. */
export type StartFromChoice = { id: string; label: string }

/**
 * **Start from**, above a new paper's empty page: a blank page, a template off the shelf, or a copy of any paper.
 * One pick, so a blank page is no press at all and a template is two. The form takes it away at the first typed word.
 */
export function StartFromRow({ templates, papers, onPick, disabled }: { templates: ReadonlyArray<StartFromChoice>; papers: ReadonlyArray<StartFromChoice>; onPick: (paperId: string) => void; disabled?: boolean }) {
  return (
    <div data-testid="contract-book-start-from">
      <label htmlFor="contract-book-start-from" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
        {TEMPLATE_WORDS.startFrom}
      </label>
      <select
        id="contract-book-start-from"
        value=""
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value)
        }}
        disabled={disabled}
        aria-describedby="contract-book-start-from-hint"
        style={{ width: '100%', minHeight: 44, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box', fontSize: '0.875rem', background: 'var(--surface)', color: 'inherit' }}
      >
        <option value="">{TEMPLATE_WORDS.blankPage}</option>
        {templates.length > 0 ? (
          <optgroup label={TEMPLATE_WORDS.fromTemplate}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </optgroup>
        ) : null}
        {papers.length > 0 ? (
          <optgroup label={TEMPLATE_WORDS.fromPaper}>
            {papers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
      <p id="contract-book-start-from-hint" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.25rem 0 0', lineHeight: 1.45 }}>
        {templates.length > 0 ? TEMPLATE_WORDS.startFromHint : TEMPLATE_WORDS.emptyShelf}
      </p>
    </div>
  )
}

/** The heading and the one line of a form opened by **Start a paper from this**, with what the new paper left behind. */
export function StartFormLead({ templateName, leftBehind }: { templateName: string; leftBehind: ReadonlyArray<string> }) {
  const words = startFormWords(templateName)
  return (
    <div data-testid="contract-book-start-lead" style={{ marginBottom: '0.65rem' }}>
      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{words.title}</div>
      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>{words.lead}</p>
      {leftBehind.map((line) => (
        <p key={line} style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {line}
        </p>
      ))}
    </div>
  )
}

/** **All**, **Templates**, **Papers in use**: which half of the list shows. Drawn once the shelf holds a paper. */
export function ShelfFilterPresses({ value, onChange, counts, phone }: { value: ShelfFilter; onChange: (next: ShelfFilter) => void; counts: { templates: number; inUse: number }; phone: boolean }) {
  const press = (active: boolean): CSSProperties => ({
    minHeight: phone ? 44 : 32,
    padding: phone ? '0.5rem 0.75rem' : '0.25rem 0.65rem',
    fontSize: '0.8125rem',
    fontWeight: 600,
    fontFamily: 'inherit',
    border: '1px solid var(--border-strong)',
    borderRadius: 6,
    background: active ? 'var(--bg-blue-tint)' : 'var(--surface)',
    color: active ? 'var(--text-blue-700)' : 'var(--text-700)',
    cursor: 'pointer',
    ...(phone ? { flex: '1 1 0' } : {}),
  })
  const one = (filter: ShelfFilter, label: string, count: number) => (
    <button type="button" aria-pressed={value === filter} data-shelf-filter={filter} onClick={() => onChange(filter)} style={press(value === filter)}>
      {label} <WorkedOutValue>{String(count)}</WorkedOutValue>
    </button>
  )
  return (
    <div role="group" aria-label={TEMPLATE_WORDS.filterName} data-testid="contract-book-shelf-filter" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: '0.75rem' }}>
      {one('all', TEMPLATE_WORDS.all, counts.templates + counts.inUse)}
      {one('templates', TEMPLATE_WORDS.templates, counts.templates)}
      {one('inUse', TEMPLATE_WORDS.inUse, counts.inUse)}
    </div>
  )
}

/** The heading over one half of the list, as a row of the list itself. */
export function ShelfHeading({ half }: { half: 'templates' | 'inUse' }) {
  return (
    <li data-shelf-heading={half} style={{ listStyle: 'none' }}>
      <h3 style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.02em' }}>{half === 'templates' ? TEMPLATE_WORDS.templates : TEMPLATE_WORDS.inUse}</h3>
    </li>
  )
}

const chipStyle: CSSProperties = { fontSize: '0.7rem', padding: '0.15rem 0.4rem', borderRadius: 4, backgroundColor: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontWeight: 600 }

/** A template's row: its chip, and how many papers it started. */
export function TemplateRowNote({ started }: { started: number }) {
  const words = startedWords(started)
  return (
    <>
      <span data-template-chip style={chipStyle}>
        {TEMPLATE_WORDS.chip}
      </span>
      <span data-template-started style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        {words.count == null ? (
          words.lead
        ) : (
          <>
            {words.lead} <WorkedOutValue>{String(words.count)}</WorkedOutValue> {words.tail}
          </>
        )}
      </span>
    </>
  )
}

/** **Start a paper from this**, where a paper's row has **Send to…**. `label` names the template for a screen reader. */
export function StartFromThisPress({ label, onClick, phone, disabled, paperId }: { label: string; onClick: () => void; phone: boolean; disabled?: boolean; paperId: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={TEMPLATE_WORDS.startHint}
      data-start-from-this={paperId}
      // The cursor comes back here when the started form is cancelled, as it does to **Make a copy**.
      data-make-a-copy-press={paperId}
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: phone ? '0.5rem 0.75rem' : '0.25rem 0.55rem',
        fontSize: phone ? '0.9375rem' : '0.8125rem',
        fontWeight: 600,
        fontFamily: 'inherit',
        border: '1px solid var(--border-strong)',
        borderRadius: 6,
        background: 'var(--surface)',
        color: 'var(--text-strong)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        ...(phone ? { display: 'block', width: '100%', minHeight: 44 } : { minHeight: 30 }),
      }}
    >
      {TEMPLATE_WORDS.start}
    </button>
  )
}
