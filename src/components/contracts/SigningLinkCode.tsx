import { QRCodeSVG } from 'qrcode.react'
import { brandMarkPath, PAY_QR_INK, PAY_QR_PAPER, PAY_QR_QUIET_MODULES } from '../../lib/billing/payQr'
import { signingLinkCodeDraw } from '../../lib/contracts/signingLinkCode'

/**
 * A signing link drawn as a code to scan (punch list #458, step 1). The same address the link carries, so a camera
 * opens the paper's signing page with nothing typed.
 *
 * Two drawings, picked by the address alone (`signingLinkCode.ts`):
 *
 *   - **A signing code**, the one everyone at the table scans, carries the short address since v2.9162 (punch list
 *     #471, step 2). It is 29 squares a side at the highest level, with the company's mark in the middle. The mark
 *     tells whoever is asked to scan it whose code it is, and the level lets the code lose the squares under it.
 *   - **One person's signing link**, and a signing code made before v2.9162, is about 106 characters: 45 and 41
 *     squares at level M, with no mark. A mark there would want the highest level and 57 squares, too fine for
 *     arm's length.
 *
 * The code is paper: black on white whatever the theme, so a camera reads it.
 */
export const SIGNING_CODE_SIZE = 216

export function SigningLinkCode({ url, size = SIGNING_CODE_SIZE, label }: { url: string; size?: number; label: string }) {
  const draw = signingLinkCodeDraw(url, size)
  return (
    <div data-theme="light" data-testid="signing-link-code" data-code-level={draw.level} style={{ background: 'var(--surface)', padding: 12, borderRadius: 10, border: '1px solid var(--border)', lineHeight: 0, justifySelf: 'center', alignSelf: 'center' }}>
      <QRCodeSVG
        value={url}
        size={size}
        level={draw.level}
        bgColor={PAY_QR_PAPER}
        fgColor={PAY_QR_INK}
        marginSize={PAY_QR_QUIET_MODULES}
        role="img"
        aria-label={label}
        {...(draw.markPx ? { imageSettings: { src: brandMarkPath(), width: draw.markPx, height: draw.markPx, excavate: true } } : {})}
      />
    </div>
  )
}
