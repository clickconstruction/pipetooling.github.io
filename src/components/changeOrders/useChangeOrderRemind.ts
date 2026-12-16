import { useCallback, useState } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { postSendEstimate } from '../../lib/estimates/sendEstimateIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { ContractChangeOrderLine } from '../../lib/changeOrders/contractChangeOrders'

/**
 * **Remind** on a sent change order, for any place that draws the list (punch list #491): a confirm that
 * names who gets it, then the stored letter mailed again with the same link to sign. The same words and the
 * same send as the press on Bids → Change Order. `busyKey` is the row being sent, so it cannot be pressed twice.
 */
export function useChangeOrderRemind(): { busyKey: string | null; remind: (line: ContractChangeOrderLine) => Promise<void> } {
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
