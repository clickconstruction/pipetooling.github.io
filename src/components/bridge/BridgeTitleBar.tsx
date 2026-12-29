import { useState, type ReactNode } from 'react'
import type { UserRole } from '../../types/userRole'
import { BridgeSisterTabs } from './BridgeSisterTabs'
import './BridgeTitleBar.css'

type Props = {
  role: UserRole | null | undefined
  today?: string
  payWeek: string
  weeks: number
  since: string
  loading: boolean
  onRefresh: () => void
  children: ReactNode
}

export function BridgeTitleBar({ role, today, payWeek, weeks, since, loading, onRefresh, children }: Props) {
  const [showDates, setShowDates] = useState(false)
  return (
    <header className="bridge-title">
      <div className="bridge-title-row">
        <BridgeSisterTabs role={role} compact />
        {today && (
          <>
            <button
              className="bridge-tool bridge-period"
              type="button"
              aria-label={`Pay week ${payWeek}, reporting dates`}
              aria-expanded={showDates}
              aria-controls="bridge-dates"
              onClick={() => setShowDates(!showDates)}
            >
              <span>Pay week </span>
              {payWeek} {showDates ? '▴' : '▾'}
            </button>
            <div className="bridge-dates" id="bridge-dates" data-testid="bridge-date" data-open={showDates}>
              <b>
                {new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </b>
              <span> · Pay week {payWeek}</span>
              <span data-testid="bridge-window">
                {' '}
                · {weeks} weeks since {since}
              </span>
            </div>
          </>
        )}
        {children}
        <button
          type="button"
          onClick={onRefresh}
          className="bridge-tool bridge-refresh"
          disabled={loading}
          aria-label={loading ? 'Reading…' : 'Refresh'}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 4v6h-6M20 10a8.3 8.3 0 1 0 0 5" />
          </svg>
          <span>{loading ? 'Reading…' : 'Refresh'}</span>
        </button>
      </div>
    </header>
  )
}
