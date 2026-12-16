import { useEffect, useRef, useState } from 'react'
import { PhoneSheet } from '../PhoneSheet'
import { SETTINGS_SECTION_WORDS, settingsRailZones, type SettingsGroupDef } from '../../lib/settingsGroups'

/**
 * The section pick of the Settings rail's narrow layout (the owner, 2026-12-02, with a picture of Chrome on a Mac:
 * "in settings, I don't like how this dropdown menu looks"). It was the browser's own list: a grey slab the width of
 * the page with 26 choices, drawn like nothing else in the app.
 *
 * It is one press that reads *Section* over the open section's name. The press opens the app's own sheet
 * (`PhoneSheet`: from the bottom on a phone, a centred box above that) with the list the desk's rail draws: the
 * zones as small headings, a row a section, the open one tinted. A press on a row goes there and closes the sheet.
 * The sheet opens with the cursor on the open section's row, which also brings that row into view, and hands the
 * cursor back to the press when it closes.
 */
export function SettingsSectionPick(props: { groups: readonly SettingsGroupDef[]; activeId: string; onSelect: (id: string) => void }) {
  const { groups, activeId } = props
  const [open, setOpen] = useState(false)
  const press = useRef<HTMLButtonElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const active = groups.find((g) => g.id === activeId)

  useEffect(() => {
    if (!open) return
    const back = press.current
    current.current?.focus()
    return () => {
      if (back?.isConnected) back.focus()
    }
  }, [open])

  return (
    <>
      <button ref={press} type="button" className="settingsRailPick" aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid="settings-section-pick">
        <span className="settingsRailSelectLabel">{SETTINGS_SECTION_WORDS.label}</span>
        <span className="settingsRailPickRow">
          <span className="settingsRailPickValue">{active?.label ?? ''}</span>
          <span aria-hidden="true" className="settingsRailPickMark">
            ▾
          </span>
        </span>
      </button>
      {open ? (
        <PhoneSheet label={SETTINGS_SECTION_WORDS.sheet} title={SETTINGS_SECTION_WORDS.label} onClose={() => setOpen(false)} dataAttrs={{ 'data-settings-sections': '' }}>
          <div className="settingsRailSheet">
            {settingsRailZones(groups).map((z) => (
              <div key={z.zone} className="settingsRailZone" role="group" aria-label={z.label}>
                <div className="settingsRailZoneLabel" aria-hidden="true">
                  {z.label}
                </div>
                <div className="settingsRailList">
                  {z.groups.map((g) => {
                    const on = g.id === activeId
                    return (
                      <button
                        key={g.id}
                        ref={on ? current : undefined}
                        type="button"
                        aria-current={on ? 'true' : undefined}
                        className={`settingsRailItem${on ? ' settingsRailItem--on' : ''}`}
                        onClick={() => {
                          setOpen(false)
                          props.onSelect(g.id)
                        }}
                      >
                        {g.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </PhoneSheet>
      ) : null}
    </>
  )
}
