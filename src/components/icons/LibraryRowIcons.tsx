/**
 * The drawings on a paper's presses in the Contract library (v2.9294): one press, one drawing. Each is a line
 * drawing in the words' own colour, sized by the press that holds it (`IconPress`), and silent to a screen
 * reader, since the press says its own name.
 *
 * The eye here means *show the words under the row*. `EyeIcon` is another eye, the one that means *on the
 * portal*, and it stays on its own surfaces.
 */
import type { ReactNode } from 'react'

export type IconProps = { size?: number }

/** The line every drawing here is made of. The Agreements header's drawings share it (`AgreementsHeaderIcons.tsx`). */
export function Drawing({ size = 17, children }: IconProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

/** **Load into form**: an arrow down into a tray. */
export function LoadIntoFormIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M12 3v11" />
      <path d="M8 10l4 4 4-4" />
      <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </Drawing>
  )
}

/** **Preview**: an arrow out of a box, since the preview opens in a new tab. */
export function PreviewInNewTabIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Drawing>
  )
}

/** **View**: an eye, since the words open under the row. */
export function ViewWordsIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </Drawing>
  )
}

/** **Edit**: a pencil. */
export function EditPencilIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13 7l4 4" />
    </Drawing>
  )
}

/** **Make a copy**: one sheet over another. */
export function MakeACopyIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a1 1 0 0 1 1-1h10" />
    </Drawing>
  )
}

/** **History**: a clock turning back. */
export function PaperHistoryIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
      <path d="M3 4v5h5" />
      <path d="M12 7.5V12l3 2" />
    </Drawing>
  )
}
