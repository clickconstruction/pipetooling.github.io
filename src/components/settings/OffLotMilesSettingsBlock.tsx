import { useEffect, useState } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { readOffLotMiles, saveOffLotMiles } from '../../lib/clock/pressPlaceLineIo'
import { OFF_LOT_MILES_HELP, OFF_LOT_MILES_LABEL, OFF_LOT_MILES_MAX, OFF_LOT_MILES_MIN, offLotMilesSavedWords, offLotMilesTyped } from '../../lib/clock/pressPlace'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * Settings → Jobs, bills and liens → Clock in away from the job (punch list #504, PR 3, the owner's call 2): how
 * far from the job's address a clock in may be before it reads as away from the job. One row of `app_settings`
 * (`clock_off_lot_miles_v1`), set by a dev and read by the clock-in question and by People → Hours. Self-contained
 * like TripFarMilesSettingsBlock: loads its own value, saves on Save. The io is injectable for the smoke.
 */
export type OffLotMilesIo = { read: () => Promise<number>; save: (miles: number) => Promise<void> }
const supabaseIo: OffLotMilesIo = { read: () => readOffLotMiles(), save: (miles) => saveOffLotMiles(miles) }

export default function OffLotMilesSettingsBlock({ io = supabaseIo }: { io?: OffLotMilesIo }) {
  const { showToast } = useToastContext()
  const [miles, setMiles] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    void io.read().then((m) => {
      if (!live) return
      setMiles(m)
      setTyped(String(m))
    })
    return () => {
      live = false
    }
  }, [io])

  const wanted = offLotMilesTyped(typed)
  const save = async () => {
    if (wanted == null) return
    setSaving(true)
    try {
      await io.save(wanted)
      setMiles(wanted)
      showToast(offLotMilesSavedWords(wanted), 'success')
    } catch (e) {
      showToast(formatErrorMessage(e, 'The distance did not change.'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ padding: '1rem' }} data-testid="off-lot-miles-block">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}
      >
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontWeight: 600 }}>
          {OFF_LOT_MILES_LABEL}
          <input
            type="number"
            inputMode="decimal"
            min={OFF_LOT_MILES_MIN}
            max={OFF_LOT_MILES_MAX}
            step={0.05}
            value={typed}
            disabled={miles === null || saving}
            onChange={(e) => setTyped(e.target.value)}
            data-testid="off-lot-miles-input"
            style={{ width: '5.5rem', padding: '0.3rem 0.45rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-base)' }}
          />
        </label>
        <button
          type="submit"
          disabled={miles === null || saving || wanted == null || wanted === miles}
          data-testid="off-lot-miles-save"
          style={{ padding: '0.35rem 0.75rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-base)', cursor: 'pointer' }}
        >
          Save
        </button>
      </form>
      <span style={{ display: 'block', fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: 6 }}>{OFF_LOT_MILES_HELP}</span>
    </div>
  )
}
