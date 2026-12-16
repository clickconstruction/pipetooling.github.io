import type { CSSProperties } from 'react'
import { renderContractBodyToSafeHtml } from '../../lib/renderContractBodyToSafeHtml'
import { ruleBlanksInHtml } from '../../../supabase/functions/_shared/paperRuledBlanks'

type ContractBodyDisplayProps = {
  format: string | null | undefined
  bodyHtml: string | null | undefined
  /** Extra style for scroll container (modal views). */
  scrollStyles?: CSSProperties
  /**
   * Draw a blank nobody filled, a name in square brackets like `[Company legal name]`, as a ruled line (v2.9281).
   * For a window where a signer reads the paper, or the office reads it as the signer does. The office's own windows
   * on the library leave it off and keep the name.
   */
  ruleBlanks?: boolean
}

export function ContractBodyDisplay({ format, bodyHtml, scrollStyles, ruleBlanks = false }: ContractBodyDisplayProps) {
  const drawn = renderContractBodyToSafeHtml(bodyHtml, format)
  const safe = ruleBlanks ? ruleBlanksInHtml(drawn) : drawn
  if (!safe.trim()) return null

  return (
    <div
      style={{ fontSize: '0.875rem', lineHeight: 1.5, ...scrollStyles }}
      // eslint-disable-next-line react/no-danger -- output of renderContractBodyToSafeHtml (escaped plain text / allowlist-sanitized html)
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  )
}
