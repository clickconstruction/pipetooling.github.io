/**
 * The drawings on the presses of the Agreements header at a desk (v2.9296): one press, one drawing, in the line
 * the Contract library's row is drawn in (`LibraryRowIcons.tsx`). Each is silent to a screen reader, since the
 * press says its own name.
 *
 * The pin means *one site's papers*, on this tab. The house means *everything filed at one address*, across the
 * whole Documents page. They are near in meaning, so each press carries a sentence under its name.
 */
import { Drawing, type IconProps } from './LibraryRowIcons'

/** **Show a signing code**: the corners of a code to scan. */
export function SigningCodeIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2" />
    </Drawing>
  )
}

/** **Contract library**: a book. */
export function ContractLibraryIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z" />
      <path d="M5 17a3 3 0 0 1 3-3h11" />
    </Drawing>
  )
}

/** **Upload a document**: an arrow up out of a tray. */
export function UploadDocumentIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M12 16V5" />
      <path d="M8 9l4-4 4 4" />
      <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
    </Drawing>
  )
}

/** **Find by site…**: a pin. */
export function FindBySiteIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </Drawing>
  )
}

/** **Find by address…**: a house. */
export function FindByAddressIcon({ size }: IconProps) {
  return (
    <Drawing size={size}>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 10v10h12V10" />
      <path d="M10 20v-5h4v5" />
    </Drawing>
  )
}
