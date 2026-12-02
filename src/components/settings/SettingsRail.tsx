import type { ReactNode } from 'react'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { settingsRailZones, type SettingsGroupDef } from '../../lib/settingsGroups'
import { SettingsSectionPick } from './SettingsSectionPick'

/**
 * The Settings rail (v2.3539): the page's groups as one vertical list beside the setting —
 * search on top, the doors row (Job Parts Tally / View as… / Punch list, v2.4041 · v2.4061), the last tabs opened as chips, the four zones as short headings, and a plain
 * note when the role hides tabs. Under 900 px the same list is one press that opens a sheet
 * (`SettingsSectionPick.tsx`; it was the browser's own select until 2026-12-02). The wide rail's items keep
 * `role="tab"` and their labels, so the smoke suite finds them unchanged.
 */

export const SETTINGS_RAIL_MEDIA = '(min-width: 900px)'

export function SettingsRail(props: {
  groups: readonly SettingsGroupDef[]
  activeId: string
  onSelect: (id: string) => void
  /** The search bar, rendered by the page (it owns the jump logic). */
  search: ReactNode
  /** The doors row (v2.4041): Job Parts Tally / View as… / Punch list, rendered by the page (it owns the panel and the routes). */
  doors?: ReactNode
  recent: readonly SettingsGroupDef[]
  hiddenNote: string | null
  /** Sign out · Change password, rendered by the page. */
  footer: ReactNode
}) {
  const wide = useMatchMedia(SETTINGS_RAIL_MEDIA)
  const { groups, activeId } = props
  if (groups.length === 0) return null

  const recent = props.recent.length ? (
    <div className="settingsRailRecent" aria-label="Recent">
      <span className="settingsRailRecentWord">Recent</span>
      {props.recent.map((g) => (
        <button key={g.id} type="button" className="settingsRailChip" onClick={() => props.onSelect(g.id)}>
          {g.label}
        </button>
      ))}
    </div>
  ) : null

  if (!wide) {
    return (
      <nav aria-label="Settings sections" className="settingsRail settingsRail--narrow">
        <div className="settingsRailHead">
          <h1 className="settingsRailTitle">Settings</h1>
        </div>
        {props.search}
        {props.doors}
        {recent}
        <SettingsSectionPick groups={groups} activeId={activeId} onSelect={props.onSelect} />
        {props.hiddenNote ? <p className="settingsRailNote">{props.hiddenNote}</p> : null}
        <div className="settingsRailFooter">{props.footer}</div>
      </nav>
    )
  }

  return (
    <nav aria-label="Settings sections" className="settingsRail">
      <div className="settingsRailHead">
        <h1 className="settingsRailTitle">Settings</h1>
      </div>
      {props.search}
      {props.doors}
      {recent}
      {settingsRailZones(groups).map((z) => (
        <div key={z.zone} className="settingsRailZone">
          <div className="settingsRailZoneLabel">{z.label}</div>
          <div role="tablist" aria-label={z.label} aria-orientation="vertical" className="settingsRailList">
            {z.groups.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={activeId === g.id}
                className={`settingsRailItem${activeId === g.id ? ' settingsRailItem--on' : ''}`}
                onClick={() => props.onSelect(g.id)}
                title={g.pagesHint}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {props.hiddenNote ? <p className="settingsRailNote">{props.hiddenNote}</p> : null}
      <div className="settingsRailFooter">{props.footer}</div>
    </nav>
  )
}
