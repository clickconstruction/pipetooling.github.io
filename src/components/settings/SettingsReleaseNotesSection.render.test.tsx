// @vitest-environment jsdom
/**
 * Render-smoke tests for Settings → Release notes (v2.944; paged + role-aware
 * since B16). The section is self-contained (static data, no supabase/auth),
 * so it renders bare: the "Current version" line matches the newest note, each
 * visible card shows its version + title, and the tail sits behind a
 * "Show N earlier updates" pager that reveals one page per click.
 */
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import SettingsReleaseNotesSection from './SettingsReleaseNotesSection'
import { RELEASE_NOTES } from '../../content/releaseNotes'
import { RELEASE_NOTES_PAGE_SIZE, releaseNotesForRole } from '../../lib/releaseNotes'
import { BUILD_SEEN_STORAGE_KEY } from '../../lib/buildSeen'

describe('SettingsReleaseNotesSection', () => {
  it('shows the current version from the newest note', () => {
    render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} />)
    expect(screen.getByText(/Current version:/)).toBeTruthy()
    const newest = RELEASE_NOTES[0]
    if (newest == null) throw new Error('release notes are empty')
    // Appears twice by design: the "Current version" line and the newest card.
    expect(screen.getAllByText(newest.version)).toHaveLength(2)
    expect(screen.getByText(newest.title)).toBeTruthy()
  })

  it('pages the tail: one page per click, never the whole list at once', () => {
    render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} />)
    const total = RELEASE_NOTES.length
    if (total <= RELEASE_NOTES_PAGE_SIZE * 2) return // list still short — nothing to page yet
    const oldest = RELEASE_NOTES[total - 1]
    const nextPageFirst = RELEASE_NOTES[RELEASE_NOTES_PAGE_SIZE]
    if (oldest == null || nextPageFirst == null) throw new Error('release notes are empty')
    expect(screen.queryByText(nextPageFirst.version)).toBeNull()
    const button = screen.getByRole('button', { name: new RegExp(`Show ${RELEASE_NOTES_PAGE_SIZE} earlier updates`) })
    fireEvent.click(button)
    expect(screen.getByText(nextPageFirst.version)).toBeTruthy()
    // Still paged — the oldest note is not mounted after one click.
    expect(screen.queryByText(oldest.version)).toBeNull()
    expect(screen.getByRole('button', { name: /earlier update/ })).toBeTruthy()
  })

  it('hides notes declared for other roles and says so', () => {
    const forHelpers = releaseNotesForRole(RELEASE_NOTES, 'helpers')
    render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} role="helpers" />)
    if (forHelpers.length === RELEASE_NOTES.length) {
      expect(screen.queryByText(/apply to your role/)).toBeNull()
      return
    }
    expect(screen.getByText(/apply to your role/)).toBeTruthy()
    const hiddenNote = RELEASE_NOTES.find((n) => n.roles && !n.roles.includes('helpers'))
    if (hiddenNote) expect(screen.queryByText(hiddenNote.title)).toBeNull()
  })

  // v2.9909: the app updates itself on the move to this page, so the page says when the device changed version.
  describe('when this device changed version', () => {
    const newest = RELEASE_NOTES[0]
    if (newest == null) throw new Error('release notes are empty')
    const now = new Date('2026-12-27T00:40:00.000Z')

    it('says when the device changed to the current version and what it ran before', () => {
      const { container } = render(
        <SettingsReleaseNotesSection notes={RELEASE_NOTES} now={now} seen={{ version: newest.version, since: '2026-12-27T00:17:00.000Z', before: 'v2.9869' }} />,
      )
      const block = container.querySelector('[data-build-seen]')
      expect(block?.textContent).toMatch(/This device changed to it(today|yesterday) at \d{1,2}:\d{2} [AP]M/)
      expect(block?.textContent).toContain('Before that it ranv2.9869')
      // Each value is drawn apart from its label, as a value the app worked out.
      expect([...(block?.querySelectorAll('[data-value="worked-out"]') ?? [])].map((el) => el.textContent)).toHaveLength(2)
    })

    it('a device with no earlier version says when it first opened this one', () => {
      const { container } = render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} now={now} seen={{ version: newest.version, since: '2026-12-27T00:17:00.000Z', before: null }} />)
      const block = container.querySelector('[data-build-seen]')
      expect(block?.textContent).toContain('First opened on this device')
      expect(block?.textContent).not.toContain('Before that')
    })

    it('says nothing for a device with no record, or with a record for another version', () => {
      const none = render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} seen={null} />)
      expect(none.container.querySelector('[data-build-seen]')).toBeNull()
      none.unmount()
      const other = render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} now={now} seen={{ version: 'v2.1', since: '2026-12-27T00:17:00.000Z', before: null }} />)
      expect(other.container.querySelector('[data-build-seen]')).toBeNull()
    })

    it('reads the record the app wrote on this device when none is handed in', () => {
      window.localStorage.setItem(BUILD_SEEN_STORAGE_KEY, JSON.stringify({ version: newest.version, since: '2026-12-27T00:17:00.000Z', before: 'v2.9869' }))
      try {
        const { container } = render(<SettingsReleaseNotesSection notes={RELEASE_NOTES} now={now} />)
        expect(container.querySelector('[data-build-seen]')?.textContent).toContain('Before that it ranv2.9869')
      } finally {
        window.localStorage.removeItem(BUILD_SEEN_STORAGE_KEY)
      }
    })
  })
})
