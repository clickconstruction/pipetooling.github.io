import type { UserRole } from '../hooks/useAuth'
import { displayReportTemplateName } from '../lib/reportTemplateDisplayName'
import {
  displayLabelForFieldKey,
  formatReportFieldValueForRead,
  REPORT_FIELD_LABEL_JOB_COMPLETION,
  REPORT_FIELD_LABEL_LEGACY_WHO,
} from '../lib/reportTemplateFieldDisplay'
import { isReportSignatureImageDataUrl } from '../lib/reportSignatureField'
import type { ReportForView } from '../lib/reportForViewFromJobLedgerRow'
import { stripLeadingRawJobIdPrefix } from '../lib/jobs/jobFormatting'
import { STICKY_MODAL_CLOSE_BUTTON_STYLE, stickyModalHeaderStyle, stickyModalPanelStyle } from '../lib/stickyModalHeaderStyle'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { ReportPhotosStrip } from './reports/ReportPhotosStrip'

/** A report as this window draws it. The type lives beside the kernel that builds one, so a kernel can name it without reading this file (punch list #434). */
export type { ReportForView }

export function ReportLocationMapsLink({
  lat,
  lng,
  iconSize = 16,
  stopPropagation,
}: {
  lat: number
  lng: number
  iconSize?: number
  /** When nested in clickable rows, prevent toggle bubbling */
  stopPropagation?: boolean
}) {
  const latN = Number(lat)
  const lngN = Number(lng)
  return (
    <a
      href={`https://www.google.com/maps?q=${latN},${lngN}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Open reported location in Google Maps"
      title={`${latN.toFixed(4)}, ${lngN.toFixed(4)}`}
      style={{ color: 'var(--text-link)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
      onClick={
        stopPropagation
          ? (e) => {
              e.stopPropagation()
            }
          : undefined
      }
      onKeyDown={
        stopPropagation
          ? (e) => {
              e.stopPropagation()
            }
          : undefined
      }
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={iconSize} height={iconSize} aria-hidden>
        <path d="M128 252.6C128 148.4 214 64 320 64C426 64 512 148.4 512 252.6C512 371.9 391.8 514.9 341.6 569.4C329.8 582.2 310.1 582.2 298.3 569.4C248.1 514.9 127.9 371.9 127.9 252.6zM320 320C355.3 320 384 291.3 384 256C384 220.7 355.3 192 320 192C284.7 192 256 220.7 256 256C256 291.3 284.7 320 320 320z" fill="currentColor" />
      </svg>
    </a>
  )
}

export function ReportDetailBody({
  report,
  fieldLayout = 'stacked',
  hideMeta = false,
}: {
  report: ReportForView
  /** `inline`: `Label - value` on one flow (full-screen Job Reports); `stacked`: label above value (default). */
  fieldLayout?: 'stacked' | 'inline'
  /** Hide the created-at/author meta line (the reports timeline renders its own, v2.1548). */
  hideMeta?: boolean
}) {
  const lat = report.reported_at_lat
  const lng = report.reported_at_lng
  const hasLoc = lat != null && lng != null

  return (
    <>
      {!hideMeta ? (
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1rem', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
          {new Date(report.created_at).toLocaleString()} · {report.created_by_name}
          {hasLoc && <ReportLocationMapsLink lat={Number(lat)} lng={Number(lng)} stopPropagation />}
        </div>
      ) : null}

      {report.field_values && Object.keys(report.field_values).length > 0 ? (
        <div style={{ fontSize: '0.875rem' }}>
          {(() => {
            const raw = report.field_values ?? {}
            const hasNewCompletionKey = Object.prototype.hasOwnProperty.call(
              raw,
              REPORT_FIELD_LABEL_JOB_COMPLETION,
            )
            return Object.entries(raw)
              .filter(([label]) => {
                if (label === REPORT_FIELD_LABEL_LEGACY_WHO && hasNewCompletionKey) return false
                return true
              })
              .map(([label, val]) => {
            // HCP-imported notes open with "<uuid> - " (the job's raw imported
            // name); strip the id for display (v2.1574).
            const s = stripLeadingRawJobIdPrefix(val == null ? '' : String(val).trim()).trim()
            if (!s) return null
            const displayLabel = displayLabelForFieldKey(label)
            if (isReportSignatureImageDataUrl(s)) {
              return (
                <div key={label} style={{ marginBottom: '0.75rem' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, display: 'block', marginBottom: '0.25rem' }}>
                    {displayLabel}
                  </span>
                  <img
                    src={s}
                    alt=""
                    style={{ maxWidth: '100%', height: 'auto', display: 'block', marginBottom: '0.25rem' }}
                  />
                  <div style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-600)' }}>{report.created_by_name}</div>
                </div>
              )
            }
            return (
              <div key={label} style={{ marginBottom: '0.75rem' }}>
                {fieldLayout === 'inline' ? (
                  <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{displayLabel}</span>
                    {' - '}
                    <span>{formatReportFieldValueForRead(label, s)}</span>
                  </div>
                ) : (
                  <>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 500, display: 'block', marginBottom: '0.25rem' }}>
                      {displayLabel}
                    </span>
                    <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {formatReportFieldValueForRead(label, s)}
                    </div>
                  </>
                )}
              </div>
            )
          })
          })()}
        </div>
      ) : (
        <p style={{ color: 'var(--text-faint)', fontSize: '0.875rem' }}>No content</p>
      )}
      {/* The report's photos (punch list #189, PR 5b): in Drive, or not in Drive yet with the reason. Nothing for a report without any. */}
      <ReportPhotosStrip reportId={report.id} />
    </>
  )
}

type Props = {
  open: boolean
  report: ReportForView | null
  onClose: () => void
  /** Passed to {@link displayReportTemplateName} for the modal title (legacy `Superintendent Report` → Status Report). */
  viewerRole?: UserRole | null
  /** Raise when the opener's own overlay sits above the default (e.g. JobReportsModal at 1100). */
  zIndex?: number
}

export default function ReportViewModal({ open, report, onClose, viewerRole, zIndex = 760 }: Props) {
  // Freeze the page behind the modal — dragging inside it used to scroll the
  // list underneath on a phone, and closing then landed somewhere else.
  useBodyScrollLock(open)

  if (!open) return null

  return (
    <div
      style={{
        position: 'fixed',
        padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex,
      }}
      onClick={(e) => {
        // The customer summary draws this inside its own backdrop: a click outside closes the
        // report only, not the summary behind it (v2.4352).
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {/* This panel is the scroller — the title bar sticks so the × stays reachable
          on a phone instead of scrolling away down a long report (v2.990 pattern). */}
      <div role="dialog" aria-modal="true"
        style={{
          background: 'var(--surface)',
          borderRadius: 8,
          maxHeight: 'min(90vh, 100%)',
          overflow: 'auto',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
          ...stickyModalPanelStyle(560),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', ...stickyModalHeaderStyle() }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
              {displayReportTemplateName(report?.template_name ?? 'Report', viewerRole)}
            </h2>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              {report?.job_display_name ?? 'Unknown job'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={STICKY_MODAL_CLOSE_BUTTON_STYLE}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {report && <ReportDetailBody report={report} />}
      </div>
    </div>
  )
}
