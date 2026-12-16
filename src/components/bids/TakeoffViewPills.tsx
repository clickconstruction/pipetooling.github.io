import { PanelLeft, Table2 } from 'lucide-react'
import { TAKEOFF_VIEWS, type TakeoffView } from '../../lib/bids/takeoffView'
import './TakeoffViews.css'

/** The tab owns the selected fixture and browser preference. */
export function TakeoffViewPills({ view, onChange }: { view: TakeoffView; onChange: (next: TakeoffView) => void }) {
  return (
    <span role="tablist" aria-label="Takeoffs view" className="takeoff-switch">
      <span aria-hidden="true" className="takeoff-switch-label">Switch view</span>
      <span role="presentation" className="takeoff-switch-options">
        {TAKEOFF_VIEWS.map((v) => {
          const Icon = v.id === 'new1' ? PanelLeft : Table2
          return (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              tabIndex={view === v.id ? 0 : -1}
              title={v.title}
              onClick={() => onChange(v.id)}
              onKeyDown={(event) => {
                const { key, currentTarget } = event
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
                event.preventDefault()
                event.stopPropagation()
                const tabs = currentTarget.parentElement?.querySelectorAll('button')
                const target = key === 'Home' ? 0 : key === 'End' ? 1 : v.id === 'new1' ? 1 : 0
                tabs?.[target]?.focus()
                tabs?.[target]?.click()
              }}
            >
              <Icon size={16} aria-hidden="true" />
              {v.label}
            </button>
          )
        })}
      </span>
    </span>
  )
}
