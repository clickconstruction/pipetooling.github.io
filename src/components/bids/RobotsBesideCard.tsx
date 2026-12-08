import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { useRobotsBeside } from '../../hooks/useRobotsBeside'
import { saveRobotsBeside } from '../../lib/bids/robotsBesideStore'
import {
  personHasBeside,
  ROBOTS_BESIDE_CARD_TITLE,
  ROBOTS_BESIDE_LIVE_LABEL,
  robotsBesideLiveWords,
  robotsBesidePeopleWords,
  withPersonBeside,
  type RobotsBesideSettings,
} from '../../lib/bids/robotWay'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { CARD, CARD_TITLE, MUTED, TWIN_VIOLET } from './twinConsoleStyles'

type Person = { id: string; name: string | null; email: string }

/**
 * Who is offered *Beside me* (punch list #468, step 2), on the Console, a dev's page: the switch for live bids,
 * off until the owner says, and a switch a person, on for every estimator, so one person can be turned off
 * without turning the rest off. One `app_settings` row holds both (`robotsBesideStore.ts`); the bid's form and
 * the robot's sheet read the same row.
 */
export function RobotsBesideCard() {
  const { showToast } = useToastContext()
  const { settings, loaded } = useRobotsBeside()
  const [people, setPeople] = useState<Person[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const rows = await withSupabaseRetry(
          async () => supabase.from('users').select('id, name, email').eq('role', 'estimator').eq('is_digital_twin', false).eq('is_sample', false).eq('is_walk_tester', false).is('archived_at', null).order('name', { ascending: true, nullsFirst: false }),
          'load the people who bid',
        )
        if (!cancelled) setPeople((rows as Person[] | null) ?? [])
      } catch {
        // The list is a convenience: the switch for live bids still works without it.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function save(next: RobotsBesideSettings) {
    setBusy(true)
    try {
      await saveRobotsBeside(next)
    } catch (e) {
      showToast(`Couldn't save who is offered Beside me: ${formatErrorMessage(e)}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const off = people.filter((p) => !personHasBeside(settings, p.id)).length
  return (
    <div style={CARD} data-testid="robots-beside-card">
      <h3 style={CARD_TITLE}>{ROBOTS_BESIDE_CARD_TITLE}</h3>
      <p style={{ ...MUTED, margin: '0 0 0.6rem' }}>A robot bids beside the estimator, and she sees each step by checking it. This card says who is offered it.</p>
      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem', fontWeight: 600, cursor: busy ? 'default' : 'pointer' }}>
        <input type="checkbox" checked={settings.liveBids} disabled={busy || !loaded} onChange={(e) => void save({ ...settings, liveBids: e.target.checked })} style={{ accentColor: TWIN_VIOLET }} />
        {ROBOTS_BESIDE_LIVE_LABEL}
      </label>
      <p style={{ ...MUTED, margin: '0.2rem 0 0.7rem 1.55rem' }} data-testid="robots-beside-live-words">{robotsBesideLiveWords(settings.liveBids)}</p>
      <div style={{ ...MUTED, fontWeight: 600, color: 'var(--text-700)' }} data-testid="robots-beside-people-words">{robotsBesidePeopleWords(people.length, off)}</div>
      {people.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(13rem, 1fr))', gap: '0.25rem 0.9rem', marginTop: '0.4rem' }}>
          {people.map((p) => (
            <label key={p.id} style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', fontSize: '0.82rem', cursor: busy ? 'default' : 'pointer' }}>
              <input type="checkbox" checked={personHasBeside(settings, p.id)} disabled={busy || !loaded} onChange={(e) => void save(withPersonBeside(settings, p.id, e.target.checked))} style={{ accentColor: TWIN_VIOLET }} />
              {p.name?.trim() || p.email}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}
