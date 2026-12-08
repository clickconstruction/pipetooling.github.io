import { useCallback, useState } from 'react'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import { postSendEstimate } from '../../lib/estimates/sendEstimateIo'
import type { ContractChangeOrderLine } from '../../lib/changeOrders/contractChangeOrders'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * A row's **Remind** press, for a place that draws the change orders list outside Bids (punch list #491): the
 * Development page's card. It asks first, then emails the same letter and the same link to sign again, as the
 * Bids tab's own press does. `busyKey` is the row whose reminder is going out, so it cannot be pressed twice.
 */
export function useRemindChangeOrder(): { busyKey: string | null; remind: (line: ContractChangeOrderLine) => Promise<void> } {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const remind = useCallback(
    async (line: ContractChangeOrderLine) => {
      if (!line.row || busyKey) return
      const to = line.row.customer_email?.trim() || 'the customer'
      const yes = await confirmDialog({
        title: `Remind ${to}?`,
        message: `This emails change order ${line.number} to ${to} again. They get the same letter and the same link to sign.`,
        confirmLabel: 'Send the reminder',
      })
      if (!yes) return
      setBusyKey(line.key)
      try {
        const post = await postSendEstimate({ estimateId: line.row.id, mode: 'remail' })
        if (post.kind === 'no-session') {
          showToast('The reminder did not go: you are not signed in.', 'error')
        } else if (post.kind !== 'reply' || !post.httpOk || !post.json.ok) {
          showToast(`The reminder did not go. ${post.kind === 'reply' ? post.json.error || '' : ''}`.trim(), 'error')
        } else if (post.json.emailed) {
          showToast(`Reminder sent to ${post.json.sent_to?.trim() || to}, same link.`, 'success')
        } else {
          showToast(`The reminder did not go. ${post.json.warning || post.json.email_error || ''}`.trim(), 'error')
        }
      } catch (e) {
        showToast(formatErrorMessage(e, 'The reminder did not go'), 'error')
      } finally {
        setBusyKey(null)
      }
    },
    [busyKey, confirmDialog, showToast],
  )

  return { busyKey, remind }
}
