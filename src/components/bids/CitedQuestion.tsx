import {questionBody} from '../../lib/bids/answerAdvice'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, X } from 'lucide-react'
import { citedPage, sheetParts } from '../../lib/bids/citedSheet'
import {
  verifiedQuestionPlan,
  type QuestionKey,
} from '../../lib/bids/verifiedQuestionPlan'
import { readTitles, oneSheetPdf } from '../../lib/bids/questionSheetPdf'
import {
  decisionText,
  drawingAreas,
  type Drawing,
} from '../../lib/bids/questionFocus'
import { QuestionEvidence } from './QuestionEvidence'
import { openCountSheet } from '../../lib/bids/openCountSheet'
import { Clarification } from './Clarification'
import './CitedQuestion.css'

type Props = QuestionKey & {
  bytes?: ArrayBuffer
  index?: Awaited<ReturnType<typeof readTitles>>
  prose?: (text: string) => ReactNode
}

function emphasis(text: string, prose?: Props['prose']) {
  return text
    .split(
      /(\b(?:include|exclude|retain|provide|carry|replace|reuse|expand|allow|add|omit|install|price|separately|by others|as drawn|per keynote|all (?:\d+|[a-z]+))\b)/gi,
    )
    .map((piece, i) =>
      i % 2 ? (
        <span className="rq-action" key={i}>
          {piece}
        </span>
      ) : (
        <Fragment key={i}>{piece && (prose?.(piece) ?? piece)}</Fragment>
      ),
    )
}

function words(
  textValue: string,
  select: (sheet: string) => void,
  active?: string,
  prose?: Props['prose'],
) {
  const { ask, context } = decisionText(questionBody(textValue))
  const parts = (text: string, decision: boolean) =>
    sheetParts(text).map(({ text, sheet }, i) =>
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
        <Fragment key={i}>
          {decision ? emphasis(text, prose) : (prose?.(text) ?? text)}
        </Fragment>
      ),
    )
  return (
    <>
      <span className="rq-ask">{parts(ask, true)}</span>
      {context && <span className="rq-why">{parts(context, false)}</span>}
    </>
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
  index,
  initial,
  close,
}: Props & { initial: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [sheet, select] = useState(initial)
  const [file, setFile] = useState<{
    bytes: ArrayBuffer
    digest: string
    printed: (string | null)[]
    drawings: Drawing[]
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
  const atClick = useRef({ bytes, index })
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      const checked = await verifiedQuestionPlan(
        { bid, kind, question },
        signal,
        atClick.current.bytes,
        true,
      )
      if (signal.aborted) return
      if (!checked) {
        fail(
          'This question or plan has changed. Refresh Robot Review before opening the drawing.',
        )
        return
      }
      const { printed, pages } =
        atClick.current.index ?? (await readTitles(checked.bytes, signal))
      if (!signal.aborted)
        setFile({
          bytes: checked.bytes,
          digest: checked.digest,
          printed,
          drawings: drawingAreas(question, printed, pages, checked.focus),
        })
    }
    void load().catch(() => {
      if (!signal.aborted)
        fail('Couldn’t check this plan. Check plan access and try again.')
    })
    return () => controller.abort()
  }, [bid, question, kind])
  const page = file && citedPage(sheet, file.printed)
  const drawing = file?.drawings.find((d) => d.page === page)
  const [full, setFull] = useState(false)
  const [area, selectArea] = useState(0)
  const [blocked, warn] = useState(false)
  function switchSheet(next: string) {
    if (sheet !== next) {
      select(next)
      selectArea(0)
      setFull(false)
    }
  }
  const detail = !!drawing?.areas.length && !full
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
      <div className="rq-split">
        <div className="rq-words">
          {words(question, switchSheet, sheet)}
          <div className="rq-launch">
            {page && file && (
              <button
                type="button"
                className="rq-switch"
                onClick={() => {
                  warn(
                    !openCountSheet(
                      { bid, kind, question },
                      file.bytes,
                      page,
                      sheet,
                      detail ? drawing?.areas[area] : undefined,
                    ),
                  )
                }}
              >
                <ExternalLink aria-hidden="true" size={16} />
                Take me to this in Count Tooling
              </button>
            )}
            {blocked && (
              <small role="alert">
                Allow pop-ups for ClickTooling and try again.
              </small>
            )}
            {drawing && drawing.areas.length > 0 && (
              <button
                type="button"
                className="rq-switch"
                onClick={() => {
                  selectArea(0)
                  setFull(!full)
                }}
              >
                {full ? 'Back to close-ups' : 'View full sheet here'}
              </button>
            )}
          </div>
          {file && kind === 'open' && (
            <Clarification
              bid={bid}
              question={question}
              digest={file.digest}
              sheet={sheet}
            />
          )}
        </div>
        <div>
          {!file ? (
            <p role="status">
              {error ||
                'Opening ' +
                  sheet +
                  '… Checking the question and matching the sheet number to the current plan.'}
            </p>
          ) : !page ? (
            <p role="status">
              Couldn’t verify a single drawing for <strong>{sheet}</strong>.
              Close this view and use the plan preview to compare pages.
            </p>
          ) : (
            <>
              {detail && drawing && (
                <QuestionEvidence
                  key={'detail' + sheet}
                  drawing={drawing}
                  onArea={selectArea}
                  bytes={file.bytes}
                />
              )}
              {!drawing?.areas.length && (
                <small>Exact location unconfirmed. Check the full sheet.</small>
              )}
              <CountFrame
                key={sheet}
                bytes={file.bytes}
                sheet={sheet}
                page={page}
                preview={detail}
              />
            </>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  )
}

const origin = 'https://counttooling.com'
function CountFrame({
  bytes,
  sheet,
  page,
  preview,
}: {
  bytes: ArrayBuffer
  sheet: string
  page: number
  preview: boolean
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
        aria-hidden={preview || status !== 'opened'}
        tabIndex={preview || status !== 'opened' ? -1 : 0}
      />
    </>
  )
}
