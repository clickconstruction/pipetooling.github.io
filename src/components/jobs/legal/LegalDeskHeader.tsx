import { useState, type ReactNode } from 'react'
import { Building2, CircleHelp, LayoutTemplate, ListChecks, Map as MapIcon, Scale } from 'lucide-react'
import { LegendButton } from '../../help/LegendButton'
import { DeskLegendCard } from '../../help/LegendCard'
import { LEGAL_DESK_LEGEND } from '../../../lib/legal/legalDeskLegend'
import type { DeskView } from './legalDeskShared'
import './LegalDeskHeader.css'

type Props = {
  back: ReactNode
  warning?: ReactNode
  stacked: boolean
  onShowList?: () => void
  view: DeskView
  openView: (view: DeskView) => void
  actions: boolean
  classic: boolean
  toggleLayout?: () => void
  children: ReactNode
}

/** The optional tools, notices and expanded panels always share one bounded grid row. */
export function LegalDeskHeader({ back, warning, stacked, onShowList, view, openView, actions, classic, toggleLayout, children }: Props) {
  const [help, setHelp] = useState(false)
  const returnToList = onShowList && view === 'accounts'
  return (
    <div data-legal-desk-header className="ldh" style={{ minWidth: 0, overflow: 'auto' }}>
      {warning}
      <div className="ldh-main">
        <div className="ldh-title">
          {back}
          <h2><Scale size={22} aria-hidden />Legal Desk</h2>
        </div>
        <div role="group" aria-label="View" data-legal-view-group className="ldh-views">
          <button type="button" data-legal-view="accounts" aria-pressed={view === 'accounts'}
            data-legal-desk-accounts={returnToList || undefined}
            aria-label={returnToList ? 'Back to the accounts' : undefined}
            title={returnToList ? 'Back to the accounts' : undefined}
            onClick={returnToList ? onShowList : () => openView('accounts')}>
            <Building2 size={16} aria-hidden />Accounts
          </button>
          {actions && (
            <button type="button" onClick={() => openView('actions')} aria-pressed={view === 'actions'} data-legal-view="actions">
              <ListChecks size={16} aria-hidden />{classic ? 'Actions' : 'Next actions'}
            </button>
          )}
          <button type="button" onClick={() => openView('map')} aria-pressed={view === 'map'} data-legal-view="map"
            title="Every Collections account on the county map, with the firm that covers each county">
            <MapIcon size={16} aria-hidden />Map
          </button>
        </div>
        <div className="ldh-options">
          {toggleLayout && (
            <button type="button" onClick={toggleLayout}>
              <LayoutTemplate size={16} aria-hidden />{classic ? 'Case workspace' : 'Classic layout'}
            </button>
          )}
          <LegendButton legend={LEGAL_DESK_LEGEND} open={help} onToggle={setHelp}>
            <CircleHelp size={17} aria-hidden /><span className="ldh-help-label">Help</span>
          </LegendButton>
        </div>
      </div>
      <div className="ldh-tools">{children}</div>
      {help && <DeskLegendCard legend={LEGAL_DESK_LEGEND} phone={stacked} onClose={() => setHelp(false)} style={{ margin: '10px 16px' }} />}
    </div>
  )
}
