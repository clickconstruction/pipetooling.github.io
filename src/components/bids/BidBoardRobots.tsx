import { useId, useState } from 'react'
import { Activity, ArrowRight, Bot, ChevronRight, Files, MessageCircleQuestion } from 'lucide-react'
import { astraAsks, astraAvailability, checkerWords, needsAstra } from '../../lib/bids/astraFleet'
import { plansWaitingWords } from '../../lib/bids/bidPlansFolder'
import { bidsTabOpenFor, canOpenBids } from '../../lib/bids/bidsTabAccess'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraSurface } from './AstraSurface'
import './BidBoardRobots.css'

type Bid = Pick<BidWithBuilder, 'id' | 'bid_number' | 'project_name'>
type Props<B extends Bid> = {
  role: string | null | undefined
  astra: AstraSurface | null
  bids: ReadonlyMap<string, B>
  waiting: readonly B[]
  failed: boolean
  retry: () => void
  openBoard: () => void
  addPlans: (bid: B) => void
}
function title(bid: Bid) {
  return [bid.project_name, bid.bid_number && 'b' + bid.bid_number].filter(Boolean).join(' · ') || 'Untitled bid'
}

// Personal Astra requests and missing plans can overlap. Each shortcut keeps its own scope.
export function BidBoardRobots<B extends Bid>({
  role,
  astra,
  bids,
  waiting,
  failed,
  retry,
  openBoard,
  addPlans,
}: Props<B>) {
  const [view, setView] = useState<'details' | 'plans' | 'requests' | null>(null)
  const id = useId()
  if (!canOpenBids(role) || !bidsTabOpenFor('robot-board', role)) return null
  const fleet = failed ? undefined : astra?.fleet
  const status = fleet && astraAvailability(fleet)
  const pickup = role === 'dev' && fleet?.pickup
  const requests = fleet?.rows.filter((row) => row.mine && needsAstra(row)) ?? []
  const count = requests.length
  const n = waiting.length
  if (!failed && !fleet && !n) return null

  const open = view !== null
  const plans = view === 'plans' && n > 0
  const mine = view === 'requests' && count > 0
  const details = !plans && !mine
  function review(key: string) {
    if (astra && bids.has(key)) astra.open(key)
    else openBoard()
  }
  function showRequests() {
    if (count === 1 && requests[0]) review(requests[0].id)
    else setView(mine ? 'details' : 'requests')
  }
  const board = (
    <button type="button" className="br-board" onClick={openBoard}>
      Robot Board <ArrowRight size={15} />
    </button>
  )
  return (
    <section className="br" aria-label="Bid Board robots">
      <div className="br-line">
        <button
          type="button"
          className="br-expand"
          aria-label="Robots"
          aria-describedby={status ? id + '-health' : undefined}
          aria-controls={id}
          aria-expanded={open}
          onClick={() => setView(open ? null : 'details')}
        >
          <ChevronRight size={16} />
          <Bot size={19} />
          <span className="br-title">
            <span>Robots</span>
            {status && (
              <span id={id + '-health'} className="br-health" data-state={status}>
                <span>Astra </span>
                {status}
              </span>
            )}
          </span>
        </button>
        {failed && (
          <button type="button" className="br-alert" onClick={retry}>
            <span>Status unknown · Retry</span>
          </button>
        )}
        {count > 0 && (
          <button type="button" className="br-alert" onClick={showRequests}>
            <span>
              {count} {count === 1 ? 'needs' : 'need'} you
            </span>
          </button>
        )}
        {n > 0 && (
          <button type="button" className="br-action" onClick={() => setView(plans ? 'details' : 'plans')}>
            {n} {n === 1 ? 'needs' : 'need'} plans
          </button>
        )}
        {board}
      </div>
      <div id={id} className="br-detail" hidden={!open}>
        {!details && (
          <button type="button" className="br-action" onClick={() => setView('details')}>
            ← All robot details
          </button>
        )}
        {open &&
          (details || mine) &&
          count > 0 &&
          (mine || count === 1 ? (
            requests.map((row) => {
              const bid = bids.get(row.id)
              return (
                <div className="br-task" key={row.id}>
                  <MessageCircleQuestion size={17} />
                  <div>
                    <strong>{astraAsks(row)?.why ?? 'Astra needs your attention'}</strong>
                    <small>{bid ? title(bid) : 'Check the Robot Board for the latest status.'}</small>
                  </div>
                  <button type="button" className="br-action" onClick={() => review(row.id)}>
                    {bid ? 'Review' : 'Robot Board'} <ArrowRight size={15} />
                  </button>
                </div>
              )
            })
          ) : (
            <div className="br-task">
              <MessageCircleQuestion size={17} />
              <strong>{count} bids need your attention</strong>
              <button type="button" className="br-action" onClick={showRequests}>
                Review <ArrowRight size={15} />
              </button>
            </div>
          ))}
        {open && details && n > 0 && (
          <div className="br-task">
            <Files size={17} />
            <div>
              <strong>{plansWaitingWords(n)}</strong>
              <small>Link the PDFs so Astra can start.</small>
            </div>
            <button type="button" className="br-action" onClick={() => setView('plans')}>
              Add plans <ArrowRight size={15} />
            </button>
          </div>
        )}
        {plans &&
          waiting.map((bid) => (
            <div className="br-task" key={bid.id}>
              <Files size={17} />
              <strong>{title(bid)}</strong>
              <button type="button" className="br-action" onClick={() => addPlans(bid)}>
                Link plans <ArrowRight size={15} />
              </button>
            </div>
          ))}
        <div className="br-task br-status">
          <Activity size={17} />
          <div>
            {fleet ? (
              <>
                <strong>Astra · {status}</strong> · {fleet.busy ? 1 : 0} working · {fleet.queued} queued
                <small>{checkerWords(fleet)}</small>
                {status === 'Overdue' && <small>Check with the operator before relying on Astra.</small>}
              </>
            ) : failed ? (
              'Could not read Astra status'
            ) : (
              'Plumbing bids'
            )}
          </div>
          {board}
        </div>
        {pickup && <div hidden={!details}>{astra?.summary}</div>}
      </div>
    </section>
  )
}
