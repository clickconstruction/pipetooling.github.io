import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { supabase } from '../../lib/supabase'
import { restoreRejectedClockSessions } from '../../lib/restoreRejectedClockSessions'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import type { ClockSessionRow } from '../../types/clockSessions'
import { deleteSessionConfirm, sessionPressName } from '../../lib/clock/clockSessionConfirm'
import { ClockSessionsSection } from './ClockSessionsSection'
import type { EmptyStateWords } from '../EmptyState'

/** Empty is the good state: nothing was turned down. */
const REJECTED_EMPTY: EmptyStateWords = { main: 'Nothing was rejected.' }

const btnSm = {
  padding: '0.2rem 0.5rem',
  fontSize: '0.8125rem',
  borderRadius: 4,
  cursor: 'pointer' as const,
}

type Props = {
  sessions: ClockSessionRow[]
  title?: string
  headerCountLabel?: string
  headerCount?: number
  /** What the empty list says; the rejected list's own good state when the caller has nothing better. */
  empty?: EmptyStateWords
  onDeleted: () => void
  onError?: (message: string) => void
  /** When both set, section open state is controlled (e.g. People deep link). */
  open?: boolean
  onToggle?: () => void
  /** Open the same edit modal as Pending sessions (People Hours). */
  onEdit?: (session: ClockSessionRow) => void
  /** Dev and pay-approved masters only; matches RLS on clock_sessions DELETE. */
  canDeleteRejectedSessions?: boolean
}

export function RejectedClockSessionsSection({
  sessions,
  title = 'Rejected Sessions',
  headerCountLabel,
  headerCount,
  empty,
  onDeleted,
  onError,
  open,
  onToggle,
  onEdit,
  canDeleteRejectedSessions = false,
}: Props) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()

  return (
    <ClockSessionsSection
      title={title}
      sessions={sessions}
      headerCountLabel={headerCountLabel}
      headerCount={headerCount}
      empty={empty ?? REJECTED_EMPTY}
      collapsedByDefault={open === undefined && onToggle === undefined}
      open={open}
      onToggle={onToggle}
      showActionsColumn
      renderActions={(s) => (
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            aria-label={sessionPressName('Return to pending', s)}
            onClick={async () => {
              if (
                !(await confirmDialog({
                  message: 'Return this session to Pending? You can edit and approve it there.',
                  confirmLabel: 'Return',
                }))
              )
                return
              try {
                const rows = await restoreRejectedClockSessions([s.id])
                const row = rows[0]
                if (row?.error_message) {
                  onError?.(row.error_message)
                  return
                }
                showToast?.(`Returned ${row?.restored_count ?? 0} session(s) to Pending`, 'success')
                onDeleted()
              } catch (e) {
                const msg = formatErrorMessage(e, 'Failed to restore session')
                onError?.(msg)
              }
            }}
            style={{
              ...btnSm,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
              color: 'var(--text-700)',
            }}
          >
            Return to pending
          </button>
          {onEdit && (
            <button
              type="button"
              aria-label={sessionPressName('Edit', s)}
              onClick={() => onEdit(s)}
              style={{
                ...btnSm,
                border: '1px solid var(--border-strong)',
                background: 'var(--surface)',
                color: 'var(--text-700)',
              }}
            >
              Edit
            </button>
          )}
          {canDeleteRejectedSessions ? (
            <button
              type="button"
              aria-label={sessionPressName('Delete', s)}
              onClick={async () => {
                if (!(await confirmDialog(deleteSessionConfirm(s)))) return
                try {
                  await withSupabaseRetry(
                    async () => supabase.from('clock_sessions').delete().eq('id', s.id),
                    'delete rejected clock session',
                  )
                  showToast?.('Session deleted', 'success')
                  onDeleted()
                } catch (e) {
                  const msg = formatErrorMessage(e, 'Failed to delete session')
                  onError?.(msg)
                }
              }}
              style={{
                ...btnSm,
                border: '1px solid #dc2626',
                background: 'var(--bg-red-tint)',
                color: 'var(--text-red-600)',
              }}
            >
              Delete
            </button>
          ) : null}
        </div>
      )}
    />
  )
}
