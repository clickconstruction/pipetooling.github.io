import { oneSheetPdf } from './questionSheetPdf'
import type { Area } from './questionFocus'
import { verifiedQuestionPlan, type QuestionKey } from './verifiedQuestionPlan'

// Open synchronously on the user gesture. The tab receives a port, never a
// reusable plan link. It remains usable when the question closes.
export function openCountSheet(
  key: QuestionKey,
  bytes: ArrayBuffer,
  page: number,
  sheet: string,
  area?: Area,
) {
  const tab = window.open('/robot-review-sheet.html', '_blank')
  if (!tab) return false
  const connect = async (event: MessageEvent) => {
    const port = event.ports[0]
    if (
      event.source !== tab ||
      event.origin !== location.origin ||
      event.data !== 'review:sheet-tab' ||
      !port
    )
      return
    cleanup()
    try {
      if (
        !(await verifiedQuestionPlan(key, new AbortController().signal, bytes))
      )
        throw new Error('Plan changed')
      const full = await oneSheetPdf(bytes, page)
      const detail = area ? await oneSheetPdf(full, 1, area) : undefined
      port.postMessage(
        { sheet, full, detail },
        detail ? [full, detail] : [full],
      )
    } catch {
      port.postMessage(null)
    } finally {
      port.close()
    }
  }
  const cleanup = () => {
    window.removeEventListener('message', connect)
    window.clearTimeout(timer)
  }
  const timer = window.setTimeout(cleanup, 35000)
  window.addEventListener('message', connect)
  return true
}
