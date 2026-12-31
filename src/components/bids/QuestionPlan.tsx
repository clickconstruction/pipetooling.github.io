import { useEffect, useRef, useState } from 'react'
import { FileSearch, Maximize2, ChevronLeft, ChevronRight } from 'lucide-react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import { verifiedQuestionPlan } from '../../lib/bids/verifiedQuestionPlan'
import { drawingAreas, type Drawing } from '../../lib/bids/questionFocus'
import { QuestionEvidence } from './QuestionEvidence'
import type { SheetPage } from '../../lib/bids/citedSheet'
import { CitedQuestion } from './CitedQuestion'
import { printedSheet, citedPage } from '../../lib/bids/citedSheet'
import type { ReactNode } from 'react'
import { getPdfLoadingTask } from '../../lib/pdfjsDocument'
import type { PageLabel } from '../../lib/bids/astraSource'
import {
  initialSheet,
  sheetChoices,
  questionFocus,
  questionHints,
} from '../../lib/bids/questionPlan'
import { planLabels } from '../../lib/bids/planLabels'
import { AstraSheetPreview } from './AstraSheetPreview'
import './AstraSource.css'
import './QuestionPlan.css'

type Props = {
  bid: string
  question: string
  kind: 'open' | 'answer'
  auto?: boolean
  lead?: (text: ReactNode) => ReactNode
  prose?: (text: string) => ReactNode
}
type Plan = {
  doc: PDFDocumentProxy
  digest: string
  bytes: ArrayBuffer
  initial: number | null
  choices: ReturnType<typeof sheetChoices>
  kind: Props['kind']
  linkCaption: boolean
  index: { printed: (string | null)[]; pages: SheetPage[] }
  drawings: Drawing[]
}

// Remount before paint when switching bids, answers or questions. Keep the
// verified file inside this preview, never in a shared cache or the list.
export function QuestionPlan(props: Props) {
  return (
    <Source
      key={JSON.stringify([props.bid, props.kind, props.question])}
      {...props}
    />
  )
}

function Source({ bid, question, kind, auto, lead, prose }: Props) {
  const [attempt, start] = useState(auto ? 1 : 0)
  const [plan, setPlan] = useState<Plan>()
  const [error, fail] = useState('')
  const [selected, select] = useState<number>()
  const [browse, compare] = useState(false)
  const linked = !!lead
  useEffect(() => {
    if (!attempt) return
    const controller = new AbortController()
    const { signal } = controller
    let task: PDFDocumentLoadingTask | undefined
    async function load() {
      const checked = await verifiedQuestionPlan(
        { bid, question, kind },
        signal,
        undefined,
        linked,
      )
      if (signal.aborted) return
      if (!checked) {
        fail(
          'Couldn’t match this question to the current plans. Refresh Robot Review before using this sheet.',
        )
        return
      }
      const { bytes, digest } = checked
      task = await getPdfLoadingTask(bytes)
      if (signal.aborted) {
        void task.destroy()
        return
      }
      const doc = await task.promise
      if (!doc.numPages || doc.numPages > 16) throw new Error('pages')
      const hints = questionHints(question)
      const labels: PageLabel[][] = []
      const printed: (string | null)[] = []
      const pages: SheetPage[] = []
      const search =
        linked ||
        (doc.numPages > 1 &&
          hints.pages.length !== 1 &&
          !!(hints.sheets.length || hints.targets.length))
      for (let n = 1; n <= doc.numPages; n++) {
        if (signal.aborted) return
        if (!search) {
          labels.push([])
          continue
        }
        const sheet = await doc.getPage(n)
        const words = await planLabels(sheet)
        labels.push(words)
        const { width, height } = sheet.getViewport({ scale: 1 })
        pages.push({ labels: words, width, height })
        if (linked) printed.push(printedSheet({ labels: words, width, height }))
      }
      const exact = hints.sheets.flatMap((key) => {
        const page = citedPage(key, printed)
        return page ? [{ page, sheet: key, score: 5 }] : []
      })
      const other = sheetChoices(hints, labels).filter(
        (item) => !exact.some((hit) => hit.page === item.page),
      )
      if (!signal.aborted)
        setPlan({
          kind,
          linkCaption: linked,
          index: { printed, pages },
          drawings: linked
            ? drawingAreas(question, printed, pages, checked.focus)
            : [],
          doc,
          digest,
          bytes,
          initial:
            hints.sheets.length === 1 && exact.length
              ? exact[0]!.page
              : initialSheet(hints, labels),
          choices: [...exact, ...other],
        })
    }
    void load().catch(() => {
      if (!signal.aborted)
        fail('Couldn’t open the drawing. Check plan access or try again.')
    })
    return () => {
      controller.abort()
      void task?.destroy()
    }
  }, [attempt, bid, kind, question, linked])
  const page = selected ?? plan?.initial
  const drawing =
    plan?.drawings.find((d) => d.page === selected) ??
    plan?.drawings.find((d) => d.areas.length) ??
    plan?.drawings[0]
  const focused = plan && drawing && !browse
  return (
    <>
      {lead?.(
        <CitedQuestion
          bid={bid}
          question={question}
          kind={kind}
          bytes={plan?.bytes}
          index={plan?.index}
          prose={prose}
        />,
      )}
      <figure className={linked ? 'rq-plan rq-linked' : 'rq-plan'}>
        {drawing && (
          <div className="rq-tools">
            {plan?.drawings.map((d) => (
              <button
                type="button"
                key={d.page}
                aria-pressed={!browse && d === drawing}
                onClick={() => {
                  select(d.page)
                  compare(false)
                }}
              >
                {d.sheet}
              </button>
            ))}
            <button type="button" onClick={() => compare(!browse)}>
              {browse ? 'Back to evidence' : 'Compare pages'}
            </button>
          </div>
        )}
        {!attempt ? (
          <button type="button" onClick={() => start(1)}>
            <FileSearch size={16} /> Show plan
          </button>
        ) : error ? (
          <small role="status">
            {error}{' '}
            <button
              type="button"
              onClick={() => {
                fail('')
                start((n) => n + 1)
              }}
            >
              Try again
            </button>
          </small>
        ) : !plan ? (
          <small role="status">Checking the question against the plans…</small>
        ) : focused ? (
          <>
            {!drawing.areas.length && (
              <small>Exact location unconfirmed. Check the full sheet.</small>
            )}
            <QuestionEvidence
              key={drawing.page}
              doc={plan.doc}
              bytes={plan.bytes}
              drawing={drawing}
            />
          </>
        ) : plan.initial === null && plan.doc.numPages > 1 ? (
          <SheetChoices plan={plan} bid={bid} question={question} />
        ) : (
          <>
            {plan.doc.numPages > 1 && (
              <label>
                <span>PDF page</span>
                <select
                  aria-label="PDF page for this question"
                  value={page ?? ''}
                  onChange={(e) => select(Number(e.target.value))}
                >
                  {!page && (
                    <option value="" disabled>
                      Select
                    </option>
                  )}
                  {Array.from({ length: plan.doc.numPages }, (_, i) => (
                    <option value={i + 1} key={i}>
                      {i + 1} of {plan.doc.numPages}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {page ? (
              <Thumbnail
                key={page}
                plan={plan}
                bid={bid}
                question={question}
                page={page}
              />
            ) : (
              plan.doc.numPages === 1 && (
                <button type="button" onClick={() => select(1)}>
                  Cited page unavailable · Check page 1
                </button>
              )
            )}
          </>
        )}
      </figure>
    </>
  )
}

function SheetChoices({
  plan,
  bid,
  question,
}: {
  plan: Plan
  bid: string
  question: string
}) {
  const [offset, turn] = useState(0)
  const count = plan.choices.length
  const pair = plan.choices.slice(offset, offset + 2)
  return (
    <>
      <div className="rq-pages">
        <span>
          {plan.choices[0]?.score
            ? 'Possible matches first'
            : 'Choose a drawing'}
        </span>
        {count > 2 && (
          <>
            <button
              type="button"
              disabled={offset === 0}
              aria-label="Previous sheets"
              onClick={() => turn(offset - 2)}
            >
              <ChevronLeft size={16} />
            </button>
            <span aria-live="polite">
              {offset + 1}
              {pair.length === 2 && '–' + (offset + 2)} of {count}
            </span>
            <button
              type="button"
              disabled={offset + 2 >= count}
              aria-label="Next sheets"
              onClick={() => turn(offset + 2)}
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>
      <div className="rq-pair">
        {pair.map(({ page, sheet }) => (
          <div key={page}>
            <Thumbnail
              bid={bid}
              plan={plan}
              question={question}
              page={page}
              choice={{ sheet }}
            />
          </div>
        ))}
      </div>
      <small>Open a drawing to check the location.</small>
    </>
  )
}

function Thumbnail({
  plan,
  bid,
  question,
  page,
  choice,
}: {
  choice?: { sheet?: string }
  plan: Plan
  bid: string
  question: string
  page: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [expanded, open] = useState(false)
  const [error, fail] = useState(false)
  const [ready, show] = useState<{ focus: ReturnType<typeof questionFocus> }>()
  useEffect(() => {
    let cancelled = false
    async function draw() {
      const sheet = await plan.doc.getPage(page)
      const { width, height } = sheet.getViewport({ scale: 1 })
      const labels = await planLabels(sheet)
      const focus = questionFocus(
        labels,
        questionHints(question).targets,
        width,
        height,
      )
      const el = canvas.current
      if (!el || cancelled) return
      const ctx = el.getContext('2d')
      if (!ctx) throw new Error('canvas')
      const { x, y, w, h } = focus ?? { x: 0, y: 0, w: width, h: height }
      const scale = Math.min(1000 / w, 540 / h, 6)
      el.width = Math.ceil(w * scale)
      el.height = Math.ceil(h * scale)
      await sheet.render({
        canvas: el,
        canvasContext: ctx,
        viewport: sheet.getViewport({
          scale,
          offsetX: -x * scale,
          offsetY: -y * scale,
        }),
      }).promise
      if (!cancelled) show({ focus })
    }
    void draw().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
    }
  }, [plan, page, question])
  const f = ready?.focus
  const title = f?.target.label ?? choice?.sheet ?? 'Full sheet'
  return (
    <>
      {!ready && !error && (
        <small role="status">Opening PDF page {page}…</small>
      )}
      <button
        type="button"
        className="rq-image"
        aria-label={
          choice ? 'Open sheet · PDF page ' + page + ' · ' + title : undefined
        }
        aria-haspopup="dialog"
        hidden={!ready && !error}
        onClick={() => open(true)}
      >
        {error ? (
          'Open PDF page ' + page
        ) : (
          <>
            <span className="rq-sheet">
              <canvas ref={canvas} aria-hidden="true" />
              {f && (
                <span
                  className="rq-mark"
                  style={{
                    left: (100 * (f.hit.x - f.x)) / f.w + '%',
                    top: (100 * (f.hit.y - f.y)) / f.h + '%',
                    width: (100 * f.hit.width) / f.w + '%',
                    height: (100 * f.hit.height) / f.h + '%',
                  }}
                />
              )}
            </span>
            <span className="rq-caption">
              <span>
                {choice
                  ? 'PDF ' + page
                  : plan.doc.numPages === 1
                    ? 'PDF 1 · '
                    : ''}
                {choice ? (f || choice.sheet ? ' · ' + title : '') : title}
              </span>
              <span>
                <Maximize2 size={14} />
                {!choice && 'Open sheet'}
              </span>
            </span>
          </>
        )}
      </button>
      {!choice && !f && ready && questionHints(question).targets.length > 0 && (
        <small>Couldn’t isolate one label. Check the full sheet.</small>
      )}
      {expanded && (
        <AstraSheetPreview
          bid={bid}
          digest={plan.digest}
          verifiedPlan={plan.bytes}
          citationKind={plan.linkCaption ? plan.kind : undefined}
          line={{
            page,
            name: f?.target.label ?? 'Question on the plans',
            source: question,
          }}
          target={f?.target ?? null}
          question={question}
          close={() => open(false)}
        />
      )}
    </>
  )
}
