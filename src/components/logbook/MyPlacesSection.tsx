import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { googleMapsUrlForLatLng } from '../../lib/ipGeolocationMaps'
import type { LatLng } from '../../lib/jobTravelEstimate'
import type { PressLineSetup } from '../../lib/clock/pressPlaceLine'
import {
  MY_PLACES_FIRST_DAYS,
  MY_PLACES_MAP,
  MY_PLACES_MORE_DAYS,
  MY_PLACES_RULE,
  MY_PLACES_TITLE,
  MY_PLACES_WHO,
  myPlaceAddressKeys,
  myPlaceDays,
  myPlacesFromYmd,
  myPlacesMoreLabel,
  myPlacesReachTheStart,
  myPlacesStartWords,
  myPlacesSummary,
  type MyPlaceSession,
} from '../../lib/logbook/myPlaces'
import { supabaseMyPlacesIo, type MyPlacesIo } from '../../lib/logbook/myPlacesIo'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../../utils/dateUtils'

/**
 * *Where the app knows I was*, on My logbook (punch list #504, PR 4): the signed-in person's own clock presses,
 * each with the place it kept. It reads for everyone, whether or not the office has shown them their logbook,
 * since nothing is kept about a person that the person cannot read. The words are the kernel's
 * (`lib/logbook/myPlaces.ts`), the reads `myPlacesIo.ts`.
 */
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '1rem', background: 'var(--surface)' }
const btn: CSSProperties = {
  padding: '0.35rem 0.8rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 4,
  background: 'var(--surface)',
  color: 'var(--text-base)',
  cursor: 'pointer',
  fontSize: '0.85rem',
  fontFamily: 'inherit',
}
const quiet: CSSProperties = { margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }

type Loaded = { sessions: MyPlaceSession[]; setup: PressLineSetup; points: Map<string, LatLng>; firstYmd: string | null }

export function MyPlacesSection({ userId, todayYmd = todayYmdInAppTz(), io = supabaseMyPlacesIo }: { userId: string; todayYmd?: string; io?: MyPlacesIo }) {
  const [span, setSpan] = useState(MY_PLACES_FIRST_DAYS)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [busy, setBusy] = useState(true)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [tick, setTick] = useState(0)
  const fromYmd = myPlacesFromYmd(todayYmd, span)

  useEffect(() => {
    let live = true
    setBusy(true)
    void (async () => {
      try {
        const [sessions, setup, firstYmd] = await Promise.all([io.readSessions(userId, fromYmd), io.readSetup(), io.readFirstDay(userId)])
        const points = await io.readJobPoints(myPlaceAddressKeys(sessions, setup.officeJobId))
        if (!live) return
        setLoaded({ sessions, setup, points, firstYmd })
        setFailure(null)
      } catch (e) {
        if (live) setFailure(recoveryFailureFromError(e, 'Your places could not be read'))
      } finally {
        if (live) setBusy(false)
      }
    })()
    return () => {
      live = false
    }
  }, [io, userId, fromYmd, tick])

  const retry = useCallback(() => setTick((n) => n + 1), [])
  const days = useMemo(() => (loaded ? myPlaceDays(loaded.sessions, loaded.setup, loaded.points, todayYmd) : []), [loaded, todayYmd])
  const atTheStart = loaded ? myPlacesReachTheStart(fromYmd, loaded.firstYmd) : false

  return (
    <section style={card} data-testid="my-places">
      <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{MY_PLACES_TITLE}</h2>
      <p style={{ ...quiet, marginTop: 4 }}>{MY_PLACES_RULE}</p>
      <p style={{ ...quiet, marginTop: 2 }}>{MY_PLACES_WHO}</p>

      <OfflineRetryPanel failure={failure} onRetry={retry} surface="my-logbook-places" idempotent busy={busy} style={{ marginTop: 10 }} />

      {loaded ? (
        <>
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.9rem' }} data-testid="my-places-summary">
            <ValueSentence text={myPlacesSummary(days, span)} />
          </p>
          {days.map((day) => (
            <div key={day.ymd} style={{ marginTop: 12 }} data-testid="my-places-day">
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>{day.label}</div>
              {day.entries.map((e) => (
                <div
                  key={e.key}
                  data-testid={`my-places-${e.press}`}
                  style={{ display: 'grid', gridTemplateColumns: '5.25rem 1fr auto', gap: 8, alignItems: 'baseline', padding: '0.3rem 0', borderTop: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <WorkedOutValue>
                    <span style={{ whiteSpace: 'nowrap' }}>{e.time}</span>
                  </WorkedOutValue>
                  <span>
                    <ValueSentence text={e.words} />
                    {e.said ? <span style={{ color: 'var(--text-muted)' }}> · {e.said}</span> : null}
                  </span>
                  {e.place ? (
                    <a href={googleMapsUrlForLatLng(e.place.lat, e.place.lng)} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.8rem' }} aria-label={`${MY_PLACES_MAP}, ${e.time}`}>
                      {MY_PLACES_MAP}
                    </a>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
          ))}
          <div style={{ marginTop: 12 }}>
            {atTheStart ? (
              <p style={quiet} data-testid="my-places-start">
                <ValueSentence text={myPlacesStartWords(loaded.firstYmd)} />
              </p>
            ) : (
              <button type="button" style={btn} disabled={busy} onClick={() => setSpan((n) => n + MY_PLACES_MORE_DAYS)} data-testid="my-places-more">
                {myPlacesMoreLabel()}
              </button>
            )}
          </div>
        </>
      ) : busy ? (
        <p style={{ ...quiet, marginTop: 10 }}>Reading your places…</p>
      ) : null}
    </section>
  )
}
