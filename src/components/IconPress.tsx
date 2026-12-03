/**
 * A press drawn as an icon (v2.9294): the icon alone at a desk, with the press's name under it on hover and on
 * keyboard focus, and the icon over its word where `stacked` asks (a phone, where nothing hovers). The name is
 * never left to the native `title`, which a keyboard never shows and a pointer waits a second for.
 *
 * - `label` is the press's name: the hover label, and what a screen reader says unless `aria-label` says more
 *   (a row's press names its row).
 * - `hint` is a sentence that says more than the name: what the press does, or why it is dead. It stands under
 *   the name in the hover label, and a screen reader reads it as the press's description.
 * - `stacked` draws the icon over `word` (the name, unless a shorter word is given), in a press at least 48 px
 *   tall that fills its column. The hover label is then drawn only when it says more than the word.
 * - `filled` is a fill deep enough for white (`#7c3aed`, `#2563eb`), for the one press a window is open for.
 *   Dead, a filled press wears `deadPress.ts`'s pair.
 * - `tipSide` is where the hover label hangs: under the press's middle, or from its start or end edge when
 *   the press stands at the edge of a window that would clip it.
 * - `size` is the press's box: a row's 32 by 30 px, or `bar` (v2.9296), 38 px wide and as tall as the bar of
 *   presses it stands on, 36 px at the least, beside a find box and a press in words.
 *
 * Everything else a `<button>` takes passes through (`onClick`, `disabled`, `id`, `aria-*`, `data-*`). The
 * looks are the `.iconPress` rules in `src/index.css`.
 */
import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'

export type IconPressTipSide = 'center' | 'start' | 'end'
export type IconPressSize = 'row' | 'bar'

export type IconPressProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'type' | 'title'> & {
  icon: ReactNode
  label: string
  hint?: string
  stacked?: boolean
  word?: string
  filled?: string
  tipSide?: IconPressTipSide
  size?: IconPressSize
}

const WORDS_ON_FILL = '#ffffff'

export function IconPress({
  icon,
  label,
  hint,
  stacked = false,
  word,
  filled,
  tipSide = 'center',
  size = 'row',
  className,
  style,
  disabled,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  ...rest
}: IconPressProps) {
  const hintId = useId()
  const shownWord = word ?? label
  const hasTip = !stacked || Boolean(hint) || shownWord !== label
  const describes = [describedBy, hint ? hintId : null].filter(Boolean).join(' ')
  const fill = filled
    ? { background: disabled ? DEAD_PRESS_FILL : filled, color: disabled ? DEAD_PRESS_TEXT : WORDS_ON_FILL, borderColor: 'transparent' }
    : undefined
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled}
      className={className ? `iconPress ${className}` : 'iconPress'}
      aria-label={ariaLabel ?? label}
      aria-describedby={describes || undefined}
      data-stacked={stacked ? '' : undefined}
      data-filled={filled ? '' : undefined}
      data-tip-side={tipSide}
      data-size={size === 'row' ? undefined : size}
      style={fill || style ? { ...fill, ...style } : undefined}
    >
      {icon}
      {stacked ? <span className="iconPressWord">{shownWord}</span> : null}
      {hasTip ? (
        <span className="iconPressTip">
          {label}
          {hint ? (
            <span id={hintId} className="iconPressTipHint">
              {hint}
            </span>
          ) : null}
        </span>
      ) : null}
    </button>
  )
}
