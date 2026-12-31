import { useState } from 'react'
import {
  FileText,
  Sparkles,
  Check,
  Undo2,
  FastForward,
  Pause,
  Play,
} from 'lucide-react'
import {
  type Bid,
  deadline,
  dollars,
  estimate,
  phase,
  stages,
  options,
  status,
  work,
} from './board'

export function Drawing() {
  const [schedule, setSchedule] = useState(false)
  return (
    <div className="drawing">
      <div className="sheets">
        <button aria-pressed={!schedule} onClick={() => setSchedule(false)}>
          P2.1 · Floor plan
        </button>
        <button aria-pressed={schedule} onClick={() => setSchedule(true)}>
          P0.1 · Schedule
        </button>
      </div>
      {schedule ? (
        <div className="schedule">
          <strong>Fixture schedule</strong>
          <div>
            WC-1 <span>Water closet</span> New
          </div>
          <div>
            LV-1 <span>Lavatory</span> New
          </div>
          <div className="marked">
            MS-1 <span>Mop sink</span> Existing
          </div>
        </div>
      ) : (
        <svg
          viewBox="0 0 360 168"
          role="img"
          aria-label="Plumbing plan with MS-1 highlighted in janitor room 106"
        >
          <defs>
            <pattern
              id="grid"
              width="12"
              height="12"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 12V0H12"
                fill="none"
                stroke="var(--border-blue)"
                strokeWidth=".65"
              />
            </pattern>
          </defs>
          <rect width="360" height="168" fill="url(#grid)" />
          <g stroke="var(--text-slate-500)" fill="none" strokeWidth="1.4">
            <path d="M0 24H360 M0 28H360 M62 28v90H0 M66 28v90h60m37 0h60V28m4 0v90h45m37 0h51 M0 122h126m37 0h109m37 0h51 M126 120V83a37 37 0 0 1 37 37M272 120V83a37 37 0 0 1 37 37 M227 70H360 M269 28V70 M311 28V70 M0 60H62 M0 67H62 M0 74H62 M0 81H62 M0 88H62" />
            {[248, 290, 332].map((x) => (
              <g key={x}>
                <rect x={x - 10} y="28" width="20" height="8" />
                <ellipse cx={x} cy="47" rx="8" ry="11" />
              </g>
            ))}
          </g>
          <path
            d="M0 10H332v37M91 10v42M248 10v37M290 10v37"
            stroke="var(--text-link)"
            strokeWidth="1.5"
            strokeDasharray="5 3"
            fill="none"
          />
          <g
            stroke="var(--text-amber-800)"
            strokeWidth="1.8"
            fill="var(--bg-amber-100)"
          >
            <rect x="77" y="38" width="29" height="29" />
            <path d="m77 38 29 29m0-29L77 67" />
            <circle cx="91.5" cy="52.5" r="4" />
            <circle
              cx="91.5"
              cy="52.5"
              r="24"
              strokeDasharray="4 2"
              fill="none"
            />
            <path d="M111 39l18-18h12" fill="none" />
          </g>
          <rect
            x="139"
            y="9"
            width="55"
            height="24"
            rx="4"
            fill="var(--text-amber-800)"
          />
          <g
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="12"
            fill="var(--text-slate-600)"
          >
            <text
              x="166"
              y="25"
              fontSize="14"
              fontWeight="700"
              fill="var(--surface)"
            >
              MS-1
            </text>
            <text x="164" y="65">
              JANITOR
            </text>
            <text x="164" y="79">
              106
            </text>
            <text x="180" y="150" letterSpacing="2">
              CORRIDOR
            </text>
            <text x="293" y="85">
              RESTROOM
            </text>
          </g>
        </svg>
      )}
      <div className="caption">
        <FileText size={15} /> Room 106 <b>MS-1 · Existing per P0.1</b>
      </div>
    </div>
  )
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Evidence({ bid }: { bid: Bid }) {
  const { count, sink, total, rate } = estimate(bid)
  switch (phase(bid)) {
    case 0:
      return (
        <>
          <h3>Is this invitation correct?</h3>
          <p>
            Check the builder and deadline before Astra counts the sample plan.
          </p>
          <Facts
            rows={[
              ['Project', bid.name],
              ['General contractor', bid.builder],
              ['Bid due', deadline(bid.due)],
              ['Sample plan set', '4 sheets · 1 addendum'],
            ]}
          />
        </>
      )
    case 1:
      return (
        <>
          <h3>Is MS-1 a new fixture?</h3>
          <p>
            Astra found a mop sink on P2.1. The schedule marks it as existing. A
            new sink adds $860 to this bid.
          </p>
          <Drawing />
        </>
      )
    case 2:
      return (
        <>
          <h3>Are the assemblies correct?</h3>
          <p>
            Astra matched the fixture count to the sample assemblies. Check the
            quantities before pricing.
          </p>
          <Facts
            rows={[
              ['Water closets', String(bid.fixtures - 12)],
              ['Lavatories', '6'],
              ['Floor drains', '6'],
              ['Mop sink', sink ? '1 new · +$860' : 'Existing · excluded'],
              ['Total assemblies', String(count)],
            ]}
          />
        </>
      )
    case 3:
      return (
        <>
          <h3>Which price should Astra use?</h3>
          <p>
            The supplier quote is newer. Both prices cover the same six
            lavatories.
          </p>
          <Facts
            rows={[
              ['Supplier quote Q-18', '6 × $348 = $2,088'],
              ['Price book', '6 × $395 = $2,370'],
              ['Difference', '$282'],
            ]}
          />
        </>
      )
    default:
      return (
        <>
          <h3>
            {phase(bid) === 4
              ? 'Review the draft proposal'
              : 'Ready for manual submission'}
          </h3>
          <p>
            {phase(bid) === 4
              ? 'Check the amount and exclusions before marking this ready.'
              : 'The estimator approved this draft. Nothing has been sent.'}
          </p>
          <Facts
            rows={[
              ['Base scope', dollars(bid.base)],
              ['6 lavatories at ' + dollars(rate), dollars(6 * rate)],
              ['Mop sink', sink ? '$860' : 'Excluded'],
              ['Exclusions', 'Site utilities'],
              ['Proposal total', dollars(total)],
            ]}
          />
          <details>
            <summary>Read cover letter</summary>
            <p>To {bid.builder},</p>
            <p>
              We propose to furnish and install plumbing for {bid.name} for{' '}
              <b>{dollars(total)}</b>. This includes {count} fixtures and
              drains.{' '}
              {sink
                ? 'A new mop sink is included.'
                : 'Existing mop sink MS-1 will remain.'}{' '}
              Site utilities are excluded.
            </p>
          </details>
        </>
      )
  }
}

export function Inspector({
  bid,
  paused,
  approve,
  rewind,
  finish,
  toggle,
}: {
  bid: Bid
  paused: boolean
  approve: (choice: number) => void
  rewind: (index: number) => void
  finish: () => void
  toggle: () => void
}) {
  const pos = phase(bid)
  const [confirm, setConfirm] = useState<number | null>(null)
  return (
    <>
      {status(bid) === 'working' ? (
        <div className="workPanel">
          <h3>{paused ? 'Astra paused' : work[pos]}</h3>
          <p>
            {
              [
                'Reading project information',
                'Checking the plumbing sheets against the fixture schedule',
                'Matching approved quantities to assemblies',
                'Comparing supplier quotes with the price book',
                'Preparing the letter from your pricing',
              ][pos]
            }
            .
          </p>
          <progress
            aria-label="Stage progress"
            max={bid.duration}
            value={bid.duration - bid.remaining}
          />
          <div className="flex between">
            <small>{bid.remaining}s to review</small>
            <button onClick={toggle}>
              {paused ? <Play /> : <Pause />}
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
          <button className="primary" onClick={finish}>
            <FastForward />
            Finish this step
          </button>
        </div>
      ) : (
        <>
          <Evidence bid={bid} />
          {status(bid) === 'review' && (
            <div className="choices">
              {options[pos]?.map((label, i) => (
                <button
                  className={i === 0 ? 'primary' : ''}
                  key={label}
                  onClick={() => approve(i)}
                >
                  {i === 0 && <Check />}
                  {label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {pos > 0 && (
        <section className="history">
          <h4>Decisions</h4>
          {bid.decisions.map((choice, i) => (
            <div key={i} className="historyRow">
              <span>
                <Check />
                {stages[i]}
              </span>
              <b>{options[i]?.[choice]}</b>
              <button
                aria-label={'Revise ' + stages[i]}
                onClick={() => setConfirm(confirm === i ? null : i)}
              >
                <Undo2 />
                Revise
              </button>
              {confirm === i && (
                <div className="revise">
                  <p>
                    Reopen {stages[i]}? This clears this decision and any later
                    work on {bid.name}.
                  </p>
                  <div className="flex">
                    <button onClick={() => setConfirm(null)}>Cancel</button>
                    <button className="primary" onClick={() => rewind(i)}>
                      Reopen {stages[i]}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      <div className="fine">
        <Sparkles />
        Simulated Astra · Sample plans and prices
      </div>
    </>
  )
}
