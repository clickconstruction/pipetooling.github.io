/**
 * A chip's menu, under the strip of a paper's blanks. For a blank nobody fills: **Fill it from…**, **Rename** and
 * **Take it out**. For a blank the app fills: **Change what fills it…** and **Take it out**. A fill is picked from
 * the list **Add a blank** offers, and **Take it out** asks first and says how many places the blank stands in.
 * **Rename** is drawn in the strip, where the chip turns into its own field (`PaperBlankChips`).
 *
 * It holds no state and changes no words: what each act writes is `paperBlankEdits.ts`, and `AddABlank` keeps which
 * chip is open and how.
 */
import { forwardRef, type CSSProperties } from 'react'
import ConfirmDialog from '../ConfirmDialog'
import { ADD_A_BLANK_WORDS } from '../../lib/contracts/addABlank'
import type { BlankChip } from '../../lib/contracts/paperBlankChips'
import { BLANK_EDIT_WORDS } from '../../lib/contracts/paperBlankEdits'
import type { PlainBlank } from '../../lib/contracts/plainPaperBlanks'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { BlankPickList } from './BlankPickList'

/** What a chip's menu is showing: its presses, the list a fill is picked from, or the ask before a blank is taken out. */
export type BlankMenuMode = 'menu' | 'fill' | 'takeOut'

const press: CSSProperties = {
  minHeight: 36,
  padding: '0.3rem 0.7rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  fontFamily: 'inherit',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  cursor: 'pointer',
}

export const BlankChipMenu = forwardRef<
  HTMLDivElement,
  {
    id: string
    chip: BlankChip
    mode: BlankMenuMode
    onMode: (mode: BlankMenuMode) => void
    /** The chip turns into its own field in the strip. */
    onRename: () => void
    onFill: (blank: PlainBlank) => void
    onTakeOut: () => void
    onClose: () => void
  }
>(function BlankChipMenu({ id, chip, mode, onMode, onRename, onFill, onTakeOut, onClose }, ref) {
  const listId = `${id}-fill`
  return (
    <div
      ref={ref}
      id={id}
      role="group"
      aria-label={BLANK_EDIT_WORDS.menu(chip.label)}
      data-testid="contract-book-blank-menu"
      data-blank-menu={chip.id}
      style={{ marginTop: '0.4rem', border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem 0.6rem', background: 'var(--bg-subtle)' }}
    >
      <p style={{ margin: '0 0 0.45rem', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
        <WorkedOutValue>{chip.label}</WorkedOutValue> {chip.says}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
        <button type="button" data-blank-act="fill" aria-expanded={mode === 'fill'} aria-controls={listId} onClick={() => onMode(mode === 'fill' ? 'menu' : 'fill')} style={press}>
          {chip.kind === 'ruled' ? BLANK_EDIT_WORDS.fillFrom : BLANK_EDIT_WORDS.changeFill}
        </button>
        {chip.kind === 'ruled' ? (
          <button type="button" data-blank-act="rename" onClick={onRename} style={press}>
            {BLANK_EDIT_WORDS.rename}
          </button>
        ) : null}
        <button type="button" data-blank-act="take-out" onClick={() => onMode('takeOut')} style={press}>
          {BLANK_EDIT_WORDS.takeOut}
        </button>
        <button type="button" data-blank-act="close" onClick={onClose} style={{ ...press, border: '1px solid transparent', background: 'transparent', color: 'var(--text-muted)' }}>
          {BLANK_EDIT_WORDS.close}
        </button>
      </div>
      {mode === 'fill' ? (
        <BlankPickList id={listId} name={ADD_A_BLANK_WORDS.list} lead={BLANK_EDIT_WORDS.fillLead(chip.label, chip.places)} skipKey={chip.kind === 'app' ? chip.blank.key : undefined} onPick={onFill} />
      ) : null}
      {mode === 'takeOut' ? (
        <ConfirmDialog
          title={BLANK_EDIT_WORDS.takeOutTitle(chip.label)}
          body={BLANK_EDIT_WORDS.takeOutBody(chip.places)}
          confirmLabel={BLANK_EDIT_WORDS.takeOut}
          onConfirm={onTakeOut}
          onCancel={() => onMode('menu')}
        />
      ) : null}
    </div>
  )
})

export default BlankChipMenu
