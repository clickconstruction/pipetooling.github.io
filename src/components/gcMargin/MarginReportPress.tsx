/**
 * The press that opens a company's margin report (punch list #485, the card's call 1): on the company's own page,
 * and on a GC's row wherever GCs are listed. It draws nothing for a role that cannot open the page, so a place
 * that lists GCs can put it on every row without asking who is looking.
 */
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { canOpenMarginReport } from '../../lib/gcMargin/marginReportAccess'
import { marginReportPath } from '../../lib/gcMargin/gcMarginRows'

const press: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  height: 30,
  padding: '0 0.8rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 5,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontSize: '0.78rem',
  fontWeight: 600,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
}

export function MarginReportPress({ companyId, role, style }: { companyId: string | null | undefined; role: string | null | undefined; style?: CSSProperties }) {
  if (!companyId || !canOpenMarginReport(role)) return null
  return (
    <Link to={marginReportPath(companyId)} title="What we made on this company’s work, ready to print" style={{ ...press, ...style }} data-testid="margin-report-press">
      Margin report
    </Link>
  )
}
