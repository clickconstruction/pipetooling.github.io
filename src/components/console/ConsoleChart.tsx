import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { CHAIN_END, ROBOT_STATE_WORDS, type ConsoleBandKey, type ConsoleDoor, type ConsoleSideKey, type RobotState } from '../../lib/console/consoleChain'
import { countSaid, handOffWords, oldestWords } from '../../lib/console/consoleLoad'
import { HIDE_ALL_WORDS, HIDE_STEPS_WORDS, SHOW_ALL_WORDS, SHOW_STEPS_WORDS, type ConsoleBandView, type ConsoleStepView, type PeopleSideView } from '../../lib/console/consoleView'

/**
 * The Console's chart (punch list #463, step 3): the chain as one flowchart, a column for robots and a column
 * for people, drawn from `consoleView`. Every word and number comes from the kernels under `lib/console`. This
 * file draws and reads nothing.
 *
 * The drawing is the card's mock-up. Where the app's rules and the drawing differ the app's win: the theme's
 * tokens for the neutrals, so the chart reads in the dark theme, and the app's own link for a press.
 */

/** Each side's colour is a mark, so it stays literal in both themes. Words in a side's colour take the theme's token. */
const EDGE: Record<ConsoleSideKey, string> = { robots: '#6d28d9', people: '#b45309' }
const SIDE_WORD: Record<ConsoleSideKey, string> = { robots: 'var(--text-violet-700)', people: 'var(--text-amber-700)' }
const SIDE_ROAD = '#0f766e'
const NARROWEST = '#b91c1c'

const STATE_CHIP: Record<RobotState, CSSProperties> = {
  on_time: { background: 'var(--bg-green-100)', color: 'var(--text-green-800)' },
  running: { background: 'var(--bg-violet-100)', color: 'var(--text-violet-800)' },
  in_line: { background: 'var(--bg-muted)', color: 'var(--text-600)' },
  stopped: { background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' },
  waiting_on_person: { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' },
}

const cellBase: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 10px', margin: '4px 0', position: 'relative', zIndex: 1, minWidth: 0, fontSize: '0.8125rem' }
const quietCell: CSSProperties = { ...cellBase, background: 'transparent', border: '1px dashed var(--border)', color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }
const second: CSSProperties = { fontSize: '0.72rem', color: 'var(--text-600)', marginTop: 1 }
const colHead: CSSProperties = { fontSize: '0.625rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '2px 0 6px', position: 'relative', zIndex: 1 }
const quietPress: CSSProperties = { fontFamily: 'inherit', fontSize: '0.72rem', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 6, padding: '3px 10px', cursor: 'pointer' }

function pressStyle(phone: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text-link)',
    borderRadius: 6,
    padding: phone ? '0 10px' : '1px 8px',
    minHeight: phone ? 44 : undefined,
    fontSize: '0.72rem',
    fontWeight: 600,
    textDecoration: 'none',
    whiteSpace: phone ? 'normal' : 'nowrap',
  }
}

function Press({ door, phone, stepKey }: { door: ConsoleDoor; phone: boolean; stepKey: string }) {
  return (
    <Link to={door.to} style={pressStyle(phone)} data-testid={`console-press-${stepKey}`}>
      {door.label} ›
    </Link>
  )
}

function StateChip({ state }: { state: RobotState | null }) {
  if (!state) return null
  return <span style={{ ...STATE_CHIP[state], display: 'inline-block', borderRadius: 4, padding: '0 6px', fontSize: '0.625rem', fontWeight: 700, lineHeight: '16px', whiteSpace: 'nowrap' }}>{ROBOT_STATE_WORDS[state]}</span>
}

/** One side of one step. A robot's side has its coloured edge on the right and a person's on the left, so both face the line down the middle. */
function Side({ side, load, stepKey, phone, todayYmd }: { side: ConsoleSideKey; load: PeopleSideView; stepKey: string; phone: boolean; todayYmd: string }) {
  const testId = `console-${side}-${stepKey}`
  const edge: CSSProperties = side === 'robots' ? { borderRight: `3px solid ${EDGE.robots}` } : { borderLeft: `3px solid ${EDGE.people}` }
  const toTheLine: CSSProperties = side === 'robots' && !phone ? { justifyContent: 'flex-end', textAlign: 'right' } : {}

  if (load.kind === 'none' || load.kind === 'closed' || load.kind === 'fact') {
    return (
      <div style={{ ...quietCell, ...toTheLine }} data-testid={testId} data-kind={load.kind}>
        {load.words}
      </div>
    )
  }
  if (load.kind === 'note') {
    return (
      <div style={{ ...cellBase, ...edge, background: 'var(--bg-violet-tint)', border: '1px solid var(--bg-violet-200)', borderRight: `3px solid ${EDGE.robots}` }} data-testid={testId} data-kind="note">
        <div style={{ fontSize: '0.72rem', color: 'var(--text-base)' }}>{load.words}</div>
        {load.state ? (
          <div style={{ marginTop: 5 }}>
            <StateChip state={load.state} />
          </div>
        ) : null}
      </div>
    )
  }
  if (load.kind === 'no_count' || load.kind === 'not_wired' || load.kind === 'unread' || load.kind === 'clear') {
    return (
      <div style={{ ...quietCell, ...toTheLine }} data-testid={testId} data-kind={load.kind}>
        <span>{load.words}</span>
        {load.kind === 'clear' ? <StateChip state={load.state} /> : null}
        {load.door ? <Press door={load.door} phone={phone} stepKey={stepKey} /> : null}
      </div>
    )
  }

  // Every other kind has returned above. The line is what is left.
  if (load.kind !== 'line') return null

  const oldest = oldestWords(load.oldestYmd, todayYmd)
  const under = [oldest, load.more].filter((w): w is string => !!w).join(' ')
  const handOff = side === 'robots' ? handOffWords(load.handOff) : null
  return (
    <div style={{ ...cellBase, ...edge }} data-testid={testId} data-kind="line">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
        <span style={{ fontSize: phone ? '1.06rem' : '1.25rem', lineHeight: 1.1 }} data-testid={`${testId}-count`}>
          <WorkedOutValue>{countSaid(load.count)}</WorkedOutValue>
        </span>
        <span style={{ fontWeight: 600, minWidth: 0 }}>{load.unit}</span>
      </div>
      {under && !phone ? (
        <div style={second}>
          <ValueSentence text={under} />
        </div>
      ) : null}
      {handOff ? (
        <div style={{ fontSize: '0.72rem', color: 'var(--text-amber-800)', marginTop: 3 }}>
          <ValueSentence text={handOff} /> →
        </div>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5, flexWrap: 'wrap' }}>
        <StateChip state={load.state} />
        {phone ? null : (
          <span aria-hidden style={{ flex: 1, minWidth: 40, height: 5, borderRadius: 3, background: 'var(--bg-muted)', overflow: 'hidden' }}>
            <i style={{ display: 'block', height: '100%', borderRadius: 3, width: `${Math.round(load.share * 100)}%`, background: EDGE[side] }} />
          </span>
        )}
        {load.door ? <Press door={load.door} phone={phone} stepKey={stepKey} /> : null}
      </div>
    </div>
  )
}

/** A step's name on the line down the middle, with its ratio under it. On a phone it is a heading over the step's two sides. */
function StepName({ step, sideRoad, phone }: { step: ConsoleStepView; sideRoad: boolean; phone: boolean }) {
  const pill: CSSProperties = phone
    ? { borderLeft: `3px ${sideRoad ? 'dashed' : 'solid'} ${sideRoad ? SIDE_ROAD : 'var(--border)'}`, padding: '2px 8px', fontWeight: 700, fontSize: '0.8125rem' }
    : { background: 'var(--surface)', border: `2px ${sideRoad ? 'dashed' : 'solid'} ${sideRoad ? SIDE_ROAD : 'var(--border)'}`, borderRadius: 999, padding: '4px 12px', fontWeight: 700, fontSize: '0.75rem', textAlign: 'center', lineHeight: 1.2 }
  return (
    <div
      style={
        phone
          ? { gridColumn: '1 / -1', display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6, position: 'relative', zIndex: 1 }
          : { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, position: 'relative', zIndex: 1 }
      }
      id={`waiting-step-${step.key}`} tabIndex={-1} data-testid={`console-step-${step.key}`}
    >
      <h3 style={{ ...pill, margin: 0 }}>{step.name}</h3>
      {step.ratio ? (
        <span style={{ fontSize: '0.66rem', color: 'var(--text-600)', background: phone ? 'transparent' : 'var(--bg-subtle)', padding: '0 4px', whiteSpace: 'nowrap' }} data-testid={`console-ratio-${step.key}`}>
          ↓ {step.ratio}
        </span>
      ) : null}
    </div>
  )
}

function bandStyle(band: ConsoleBandView, phone: boolean): CSSProperties {
  const base: CSSProperties = {
    gridColumn: '1 / -1',
    display: 'flex',
    alignItems: 'baseline',
    gap: 8,
    flexWrap: 'wrap',
    width: '100%',
    textAlign: 'left',
    fontFamily: 'inherit',
    fontSize: '0.72rem',
    cursor: 'pointer',
    borderRadius: 7,
    padding: '5px 10px',
    margin: '10px 0 6px',
    position: 'relative',
    zIndex: 1,
    // A band's bar is a press: a thumb's height on a phone.
    minHeight: phone ? 44 : 34,
  }
  if (band.kind === 'side') return { ...base, background: 'var(--surface)', color: 'var(--text-teal-700)', border: `2px dashed ${SIDE_ROAD}` }
  // A dark bar in the light theme and a light one in the dark: the page's own ink under the page's own surface.
  if (band.lit) return { ...base, background: NARROWEST, color: '#ffffff', border: 0 }
  return { ...base, background: band.kind === 'before' ? 'var(--text-600)' : 'var(--text-base)', color: 'var(--surface)', border: 0 }
}

function Band({ band, folded, phone, onToggle }: { band: ConsoleBandView; folded: boolean; phone: boolean; onToggle: (key: ConsoleBandKey) => void }) {
  const chip: CSSProperties = { fontSize: '0.69rem', borderRadius: 4, padding: '0 6px', whiteSpace: 'nowrap' }
  return (
    <button type="button" style={bandStyle(band, phone)} aria-expanded={!folded} onClick={() => onToggle(band.key)} data-testid={`console-band-${band.key}`} data-lit={band.lit ? 'true' : undefined}>
      <b style={{ fontSize: '0.8125rem', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{band.name}</b>
      <span style={{ opacity: 0.85 }}>{band.say}</span>
      {band.weekly ? <strong>{band.weekly}</strong> : null}
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ ...chip, background: 'var(--bg-violet-100)', color: 'var(--text-violet-800)' }} data-testid={`console-band-${band.key}-robots`}>
          {band.totalWords.robots}
        </span>
        <span style={{ ...chip, background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }} data-testid={`console-band-${band.key}-people`}>
          {band.totalWords.people}
        </span>
        <span style={{ ...chip, opacity: 0.85 }}>{folded ? `${SHOW_STEPS_WORDS} ▾` : `${HIDE_STEPS_WORDS} ▴`}</span>
      </span>
    </button>
  )
}

export function ConsoleChart({
  bands,
  folded,
  onToggle,
  onFoldAll,
  phone,
  todayYmd,
}: {
  bands: readonly ConsoleBandView[]
  folded: readonly ConsoleBandKey[]
  onToggle: (key: ConsoleBandKey) => void
  onFoldAll: (fold: boolean) => void
  phone: boolean
  todayYmd: string
}) {
  const grid: CSSProperties = phone
    ? { position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0 6px', alignItems: 'stretch' }
    : { position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 168px minmax(0, 1fr)', gap: '0 14px', alignItems: 'stretch' }
  const head = (side: ConsoleSideKey, words: string): ReactNode => <div style={{ ...colHead, color: SIDE_WORD[side], textAlign: side === 'robots' && !phone ? 'right' : 'left' }}>{words}</div>
  return (
    <div data-testid="console-chart">
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', margin: '0 0 4px', flexWrap: 'wrap' }}>
        <button type="button" style={{ ...quietPress, minHeight: phone ? 44 : undefined }} onClick={() => onFoldAll(true)} data-testid="console-hide-all">
          {HIDE_ALL_WORDS}
        </button>
        <button type="button" style={{ ...quietPress, minHeight: phone ? 44 : undefined }} onClick={() => onFoldAll(false)} data-testid="console-show-all">
          {SHOW_ALL_WORDS}
        </button>
      </div>
      <div style={grid}>
        {/* The line down the middle, through the steps' names. A phone has no middle column, so it has no line. */}
        {phone ? null : <div aria-hidden style={{ position: 'absolute', left: '50%', top: 34, bottom: 10, width: 2, marginLeft: -1, background: 'var(--border)' }} />}
        {head('robots', 'Robots · what waits on the computer')}
        {phone ? null : <div style={{ ...colHead, textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-subtle)' }}>The step</div>}
        {head('people', 'People · what waits on a person')}
        {bands.map((band) => {
          const shut = folded.includes(band.key)
          return (
            <Fragment key={band.key}>
              <Band band={band} folded={shut} phone={phone} onToggle={onToggle} />
              {shut ? null : (
                <>
                  {band.source ? (
                    <div style={{ gridColumn: '1 / -1', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 7, padding: '5px 10px', fontSize: '0.75rem', color: 'var(--text-600)', marginBottom: 2, position: 'relative', zIndex: 1 }} data-testid={`console-source-${band.key}`}>
                      {band.source}
                    </div>
                  ) : null}
                  {band.steps.map((step) => {
                    const name = <StepName step={step} sideRoad={band.kind === 'side'} phone={phone} />
                    const robots = <Side side="robots" load={step.robots} stepKey={step.key} phone={phone} todayYmd={todayYmd} />
                    const people = <Side side="people" load={step.people} stepKey={step.key} phone={phone} todayYmd={todayYmd} />
                    return phone ? (
                      <Fragment key={step.key}>
                        {name}
                        {robots}
                        {people}
                      </Fragment>
                    ) : (
                      <Fragment key={step.key}>
                        {robots}
                        {name}
                        {people}
                      </Fragment>
                    )
                  })}
                  {band.join ? (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', position: 'relative', zIndex: 1, margin: '6px 0 0' }}>
                      <span style={{ background: 'var(--bg-teal-tint)', color: 'var(--text-teal-700)', borderRadius: 999, padding: '2px 12px', fontSize: '0.72rem', fontWeight: 600 }}>{band.join} ↓</span>
                    </div>
                  ) : null}
                </>
              )}
            </Fragment>
          )
        })}
        <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '10px 0 2px', position: 'relative', zIndex: 1 }}>
          <b style={{ background: '#15803d', color: '#ffffff', borderRadius: 999, padding: '3px 14px', fontSize: '0.75rem' }} data-testid="console-paid">
            {CHAIN_END}
          </b>
        </div>
      </div>
    </div>
  )
}
