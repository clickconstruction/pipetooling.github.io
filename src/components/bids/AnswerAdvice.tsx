import { useId, useState, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ChevronDown, CircleCheck, Sparkles, RotateCcw } from 'lucide-react'
import type { Advice, Suggestion } from '../../lib/bids/answerAdvice'
import './AnswerAdvice.css'

const meaning = {
  High: 'The cited evidence supports this approach. Verify the inclusions before relying on it.',
  Medium: 'This is a working assumption. Confirm the remaining scope or detail before final pricing.',
  Low: 'The evidence is incomplete or conflicts. Confirm the open issue before committing.',
}
type Control = { value: string; onChange: (v: string, option?: Suggestion) => void; disabled?: boolean }
export function AnswerAdvice({ advice, control }: { advice: Advice; control?: Control }) {
  const [open, toggle] = useState(false)
  const [before, remember] = useState<string>()
  const details = useId(),
    why = useId()
  const pick = advice.options.find((x) => x.label === advice.recommended)
  if (!pick) return null
  const heading =
    advice.by === 'Comparison'
      ? 'Comparison suggests'
      : advice.by === 'Review guide'
        ? 'Review guide suggests'
        : advice.by + ' recommends'
  return (
    <div className="answer-advice">
      <div className="aa-heading">
        <strong>
          <Sparkles size={14} aria-hidden /> {heading} <span>{pick.label}</span>
        </strong>
        <button
          type="button"
          className="aa-confidence"
          data-level={advice.confidence}
          onClick={() => toggle(!open)}
          aria-controls={details}
          aria-expanded={open}
        >
          {advice.confidence} confidence <ChevronDown size={14} aria-hidden />
        </button>
      </div>
      <div id={why} className="aa-why">
        {advice.why}
      </div>
      <div className="aa-more" id={details} hidden={!open}>
        <b>Confidence in the estimating approach</b>
        <div>
          {meaning[advice.confidence]}{' '}
          {advice.by === 'Review guide' || advice.by === 'Comparison'
            ? 'This rating comes from review rules applied to the saved information.'
            : 'This rating came with the estimator’s own reading.'}
        </div>
        <b>Suggested wording</b>
        <div>{pick.text}</div>
      </div>
      {control && (
        <>
          <div className="aa-choices" role="group" aria-label="Suggested answers">
            {advice.options.map((o) => {
              const active = control.value === o.text
              const best = o === pick
              return (
                <button
                  type="button"
                  key={o.label}
                  aria-pressed={active}
                  disabled={control.disabled}
                  aria-describedby={best ? why : undefined}
                  className={best ? 'aa-preferred' : undefined}
                  onClick={() => {
                    if (active) return
                    if (control.value.trim() && !advice.options.some((x) => x.text === control.value))
                      remember(control.value)
                    control.onChange(o.text, o)
                  }}
                >
                  {active ? (
                    <CircleCheck size={16} aria-hidden />
                  ) : best ? (
                    <Sparkles size={15} aria-hidden />
                  ) : (
                    <span className="aa-ring" aria-hidden />
                  )}
                  {o.label}
                </button>
              )
            })}
          </div>
          {before !== undefined && (
            <button
              type="button"
              disabled={control.disabled}
              className="aa-restore"
              onClick={() => {
                control.onChange(before)
                remember(undefined)
              }}
            >
              <RotateCcw size={14} />
              Restore my wording
            </button>
          )}
        </>
      )}
    </div>
  )
}
export function AnswerField({ control, label }: { control: Control; label: string }) {
  const el = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const field = el.current
    if (!field) return
    function resize() {
      if (!field) return
      field.style.height = 'auto'
      if (field.value)
        field.style.height = field.scrollHeight + field.offsetHeight - field.clientHeight + 'px'
    }
    resize()
    const frame = window.requestAnimationFrame?.(resize)
    window.addEventListener('resize', resize)
    return () => {
      if (frame != null) window.cancelAnimationFrame?.(frame)
      window.removeEventListener('resize', resize)
    }
  }, [control.value])
  return (
    <label className="aa-field">
      {label}
      <textarea
        rows={1}
        ref={el}
        maxLength={2000}
        disabled={control.disabled}
        value={control.value}
        placeholder="Or write your own answer…"
        onChange={(e) => control.onChange(e.target.value)}
      />
    </label>
  )
}

export type StepProps = {
  question: string
  advice: Advice
  control: Control
  evidence?: ReactNode
  count?: number
  unit?: string
  rate?: number | null
}
const steps = ['Question', 'Your answer', 'Counts', 'Pricing', 'RFIs']
export function ReviewSteps({ question, advice, control, evidence, count, unit = 'ea', rate }: StepProps) {
  const [step, visit] = useState(0)
  const [reviewed, review] = useState(false)
  const current = advice.options.find((o) => o.text === control.value)
  const qty = current?.qty ?? count
  const required = !reviewed ? 0 : !control.value.trim() ? 1 : null
  return (
    <div className="aa-steps">
      <div className="aa-nav" role="group" aria-label="Review steps">
        {steps.map((name, i) => (
          <button key={name} type="button" aria-pressed={i === step} onClick={() => visit(i)}>
            {i + 1} · {name}
          </button>
        ))}
      </div>
      {step === 0 && (
        <>
          <strong>{question}</strong>
          {evidence}
        </>
      )}
      {step < 2 ? (
        <>
          <AnswerAdvice advice={advice} control={control} />
          <AnswerField label="Your private answer" control={control} />
        </>
      ) : (
        <>
          <b>{steps[step]}</b>
          <div>{control.value || 'Choose an answer or type your own in step 2.'}</div>
          {step === 2 && (
            <>
              <div>
                {current?.qty != null
                  ? 'Proposed quantity · ' + current.qty + ' ' + unit
                  : count != null
                    ? 'Saved quantity · ' + count + ' ' + unit
                    : 'Check the cited count or scope. No quantity inferred from wording.'}
              </div>
              {evidence}
            </>
          )}
          {step === 3 && (
            <div>
              {current?.pricing || 'Verify the material, labor and any substitute rate separately.'}
              {qty != null && rate != null && Number.isFinite(rate) && rate > 0 && (
                <div>
                  Preview · {qty} × {rate.toLocaleString('en-US', { style: 'currency', currency: 'USD' })} ={' '}
                  {(qty * rate).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
                </div>
              )}
            </div>
          )}
          {step === 4 && (
            <div>
              Check for a reply or call first. Keep unresolved design questions in the RFI draft. Your private
              answer stays separate.
            </div>
          )}
        </>
      )}
      <div className="aa-nav">
        {required === 0 && step === 0 ? (
          <button
            type="button"
            onClick={() => {
              review(true)
              visit(1)
            }}
          >
            Reviewed · Go to answer
          </button>
        ) : required != null && required !== step ? (
          <button type="button" onClick={() => visit(required)}>
            Next required · {steps[required]}
          </button>
        ) : step < 4 ? (
          <button type="button" onClick={() => visit(step + 1)}>
            Preview {steps[step + 1]}
          </button>
        ) : null}
        <small>Preview only. Review your worksheet before making changes.</small>
      </div>
    </div>
  )
}
