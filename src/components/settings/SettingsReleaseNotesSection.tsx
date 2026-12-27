import { useMemo, useState } from 'react'
import type { UserRole } from '../../hooks/useAuth'
import {
  RELEASE_NOTES_PAGE_SIZE,
  describeEarlierUpdatesButton,
  releaseNotesForRole,
  releaseNotesPage,
  type ReleaseNote,
  type ReleaseNoteKind,
} from '../../lib/releaseNotes'
import { buildSeenFacts, deviceStorage, readBuildSeen, type BuildSeen } from '../../lib/buildSeen'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const KIND_BADGE: Record<ReleaseNoteKind, { label: string; color: string }> = {
  feature: { label: 'New', color: '#16a34a' },
  fix: { label: 'Fix', color: '#d97706' },
  infra: { label: 'Infra', color: 'var(--text-muted)' },
}

type Props = {
  /**
   * Every note, newest first: `RELEASE_NOTES` from `src/content/releaseNotes.ts`, handed down by the page. The
   * section does not import it: `src/content` is thousands of files of its own, and a component that reads none
   * of them can be checked in a project with the other components (punch list #434, the split's step 6a).
   */
  notes: ReleaseNote[]
  /** Viewer's role; notes that declare `roles` are hidden from other roles (devs and unknown see all). */
  role?: UserRole | null
  /**
   * The device's record of when it changed version (`buildSeen.ts`). Left out, the section reads the device's
   * own. A test hands one in, or null for a device that holds none.
   */
  seen?: BuildSeen | null
  /** The moment the record's time is said against. A test's clock. */
  now?: Date
}

/**
 * Settings → Release notes: the in-app update feed, one entry per release.
 * Paged (B16 / J28-F5): 15 at a time behind a "Show earlier" button instead of
 * ~1,800 cards in one commit, and role-aware (J28-F12) when a note says who it is for.
 */
export default function SettingsReleaseNotesSection({ notes, role = null, seen, now }: Props) {
  const [shown, setShown] = useState(RELEASE_NOTES_PAGE_SIZE)
  const newest = notes[0]
  // The app updates itself on a move between pages, the move to this one included. These lines say so: a
  // screen that looked old a minute ago may have been the version before (the owner's iPhone, 2026-12-26).
  const deviceFacts = useMemo(
    () => buildSeenFacts(seen === undefined ? readBuildSeen(deviceStorage()) : seen, newest?.version, now ?? new Date()),
    [seen, newest?.version, now],
  )
  const feed = useMemo(() => releaseNotesForRole(notes, role), [notes, role])
  const page = releaseNotesPage(feed.length, shown)
  const visible = feed.slice(0, page.visible)
  const buttonLabel = describeEarlierUpdatesButton(page)
  const hiddenForRole = notes.length - feed.length

  return (
    <div>
      <p style={{ marginTop: 0, marginBottom: deviceFacts.length > 0 ? '0.5rem' : '1rem', color: 'var(--text-muted)' }}>
        Current version: <strong style={{ color: 'var(--text-strong)' }}>{newest?.version ?? '—'}</strong>. Every
        update ships with a note of what changed, newest first.
        {hiddenForRole > 0 && (
          <>
            {' '}
            Showing the {feed.length.toLocaleString('en-US')} notes that apply to your role
            {' '}({hiddenForRole.toLocaleString('en-US')} for other roles hidden).
          </>
        )}
      </p>
      {deviceFacts.length > 0 ? (
        <div data-build-seen style={{ marginBottom: '1rem', fontSize: '0.875rem' }}>
          <ValueLines>
            {deviceFacts.map((fact) => (
              <ValueLine key={fact.key} label={fact.label}>
                <WorkedOutValue>{fact.value}</WorkedOutValue>
              </ValueLine>
            ))}
          </ValueLines>
        </div>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {visible.map((note) => {
          const badge = KIND_BADGE[note.kind]
          return (
            <div
              key={note.version}
              style={{
                border: '1px solid var(--border)',
                borderRadius: '8px',
                background: 'var(--surface)',
                padding: '0.75rem 1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{note.version}</span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: badge.color,
                    border: `1px solid ${badge.color}`,
                    borderRadius: '999px',
                    padding: '0 0.5rem',
                    lineHeight: 1.6,
                  }}
                >
                  {badge.label}
                </span>
                <span style={{ fontWeight: 600 }}>{note.title}</span>
                <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{note.date}</span>
              </div>
              <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem' }}>
                {note.highlights.map((highlight, i) => (
                  <li key={i} style={{ marginBottom: '0.15rem' }}>
                    {highlight}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      {buttonLabel && (
        <button
          type="button"
          onClick={() => setShown(page.visible + page.nextStep)}
          style={{
            marginTop: '0.75rem',
            padding: '0.4rem 0.9rem',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            background: 'var(--surface)',
            color: 'var(--text-strong)',
            cursor: 'pointer',
          }}
        >
          {buttonLabel}
        </button>
      )}
    </div>
  )
}
