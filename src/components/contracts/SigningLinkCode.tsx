import { QRCodeSVG } from 'qrcode.react'
import { PAY_QR_INK, PAY_QR_PAPER, PAY_QR_QUIET_MODULES } from '../../lib/billing/payQr'

/**
 * A signing link drawn as a code to scan (punch list #458, step 1). The same address the link carries, so a camera
 * opens the paper's signing page with nothing typed. Level M: the address is about 110 characters, which is 41
 * modules at this level, coarse enough to read off a phone held at arm's length. No mark sits in the middle: the
 * code is read once and thrown away, so nothing is spent on a logo.
 *
 * The code is paper: black on white whatever the theme, so a camera reads it.
 */
export const SIGNING_CODE_SIZE = 216

export function SigningLinkCode({ url, size = SIGNING_CODE_SIZE, label }: { url: string; size?: number; label: string }) {
  return (
    <div data-theme="light" data-testid="signing-link-code" style={{ background: 'var(--surface)', padding: 12, borderRadius: 10, border: '1px solid var(--border)', lineHeight: 0, justifySelf: 'center', alignSelf: 'center' }}>
      <QRCodeSVG value={url} size={size} level="M" bgColor={PAY_QR_PAPER} fgColor={PAY_QR_INK} marginSize={PAY_QR_QUIET_MODULES} role="img" aria-label={label} />
    </div>
  )
}
