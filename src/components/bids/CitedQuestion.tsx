import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { citedPage, sheetParts } from '../../lib/bids/citedSheet'
import {
  verifiedQuestionPlan,
  type QuestionKey,
} from '../../lib/bids/verifiedQuestionPlan'
import { readTitles, oneSheetPdf } from '../../lib/bids/questionSheetPdf'
import './CitedQuestion.css'

type Props = QuestionKey & {
  bytes?: ArrayBuffer
  prose?: (text: string) => ReactNode
}

function words(
  question: string,
  select: (sheet: string) => void,
  active?: string,
  prose?: Props['prose'],
) {
  return sheetParts(question).map(({ text, sheet }, i) =>
    sheet ? (
      <button
        key={i}
        type="button"
        className="ap-reference rq-cite"
        aria-haspopup={active ? undefined : 'dialog'}
        aria-current={active === sheet ? 'page' : undefined}
        title={'Open ' + sheet + ' in Count Tooling'}
        onClick={(event) => {
          event.stopPropagation()
          select(sheet)
        }}
      >
        {text}
      </button>
    ) : (
      <Fragment key={i}>{prose?.(text) ?? text}</Fragment>
    ),
  )
}

export function CitedQuestion(props: Props) {
  const [sheet, select] = useState<string>()
  return (
    <span className="rq-words">
      {words(props.question, select, undefined, props.prose)}
      {sheet && (
        <SheetDialog
          key={JSON.stringify([props.bid, props.kind, props.question])}
          {...props}
          initial={sheet}
          close={() => select(undefined)}
        />
      )}
    </span>
  )
}

function SheetDialog({
  bid,
  question,
  kind,
  bytes,
  initial,
  close,
}: Props & { initial: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [sheet, select] = useState(initial)
  const [file, setFile] = useState<{
    bytes: ArrayBuffer
    printed: (string | null)[]
  }>()
  const [error, fail] = useState('')
  useEffect(() => {
    const el = dialog.current!
    const previous = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
    }
  }, [])
  // Freeze the bytes present at click time. A thumbnail finishing in the
  // background must not restart an open drawing or change its source.
  const atClick = useRef(bytes)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      const checked = await verifiedQuestionPlan(
        { bid, kind, question },
        signal,
        atClick.current,
      )
      if (signal.aborted) return
      if (!checked) {
        fail(
          'This question or plan has changed. Refresh Robot Review before opening the drawing.',
        )
        return
      }
      const printed = await readTitles(checked.bytes, signal)
      if (!signal.aborted) setFile({ bytes: checked.bytes, printed })
    }
    void load().catch(() => {
      if (!signal.aborted)
        fail('Couldn’t check this plan. Check plan access and try again.')
    })
    return () => controller.abort()
  }, [bid, question, kind])
  const page = file && citedPage(sheet, file.printed)
  return createPortal(
    <dialog
      ref={dialog}
      className="rq-count"
      aria-label={'Count Tooling · ' + sheet}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="rq-count-heading">
        <strong>{sheet}</strong>
        <span>Count Tooling · View only{page && <> · PDF page {page}</>}</span>
        <button type="button" aria-label="Close Count Tooling" onClick={close}>
          <X size={19} />
        </button>
      </div>
      {!file ? (
        <p role="status">
          {error || 'Checking the sheet number against the plans…'}
        </p>
      ) : !page ? (
        <p role="status">
          Couldn’t verify a single drawing for <strong>{sheet}</strong>. Close
          this view and use the plan preview to compare pages.
        </p>
      ) : (
        <CountFrame key={sheet} bytes={file.bytes} sheet={sheet} page={page} />
      )}
      <div className="rq-words">{words(question, select, sheet)}</div>
    </dialog>,
    document.body,
  )
}

const origin = 'https://counttooling.com'
function CountFrame({
  bytes,
  sheet,
  page,
}: {
  bytes: ArrayBuffer
  sheet: string
  page: number
}) {
  const [status, setStatus] = useState<'opening' | 'opened' | 'failed'>(
    'opening',
  )
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    const el = frame.current!
    let current: MessagePort | undefined
    let alive = true
    const timer = window.setTimeout(() => {
      current?.close()
      current = undefined
      el.removeEventListener('load', connect)
      setStatus('failed')
    }, 35000)
    const connect = () => {
      current?.close()
      const { port1, port2 } = new MessageChannel()
      current = port1
      let sent = false
      const finish = (ok: boolean) => {
        window.clearTimeout(timer)
        port1.close()
        setStatus(ok ? 'opened' : 'failed')
      }
      port1.onmessage = async ({ data }) => {
        if (!alive || current !== port1) return
        if (data === 'ready' && !sent) {
          sent = true
          try {
            const pdf = await oneSheetPdf(bytes, page)
            if (alive && current === port1)
              port1.postMessage({ sheet, pdf }, [pdf])
          } catch {
            if (alive && current === port1) finish(false)
          }
        } else finish(sent && data === 'opened')
      }
      el.contentWindow?.postMessage('clicktooling:review-sheet:1', origin, [
        port2,
      ])
    }
    el.addEventListener('load', connect)
    el.src = origin + '/app/?reviewSheet=1'
    return () => {
      alive = false
      current?.close()
      el.removeEventListener('load', connect)
      window.clearTimeout(timer)
    }
  }, [bytes, sheet, page])
  return (
    <>
      {status !== 'opened' && (
        <p role="status">
          {status === 'failed'
            ? 'Count Tooling could not open this sheet. Close this view and try the plan preview.'
            : 'Opening ' + sheet + ' in Count Tooling…'}
        </p>
      )}
      <iframe
        ref={frame}
        sandbox="allow-scripts allow-same-origin"
        referrerPolicy="no-referrer"
        title={'Count Tooling sheet ' + sheet}
        aria-hidden={status !== 'opened'}
      />
    </>
  )
}
