// @vitest-environment jsdom
/**
 * The New Job form's heading row: the title, the help icon, Import in the middle and the *Link to:* cluster. Finding
 * 1039: at a phone's width the middle slot shrank under its press, and Import drew over the icon and over *Link to:*.
 * jsdom lays nothing out, so this pins the rule that keeps them apart: the slot is never narrower than its press, and
 * the row wraps.
 */
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobFormHeaderRow } from './JobFormHeaderRow'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(() => cleanup())

describe('JobFormHeaderRow', () => {
  it('on a new job, Import stands in a slot as wide as itself in a row that wraps', () => {
    const noop = () => {}
    renderWithProviders(
      <JobFormHeaderRow mode="new" isEditing={false} editingId={null} importBlocked={false} bidId={null} projectId={null} onOpenImport={noop} onImportBlockedClick={noop} onJobDetailClick={noop} onOpenBidLinkChoice={noop} onOpenProjectLinkChoice={noop} nestedOverlayZIndex={10} />,
    )
    const press = screen.getByRole('button', { name: 'Import from estimate or bid' })
    const slot = press.closest('[data-job-form-import-slot]') as HTMLElement
    expect(slot.style.minWidth).toBe('max-content')
    expect((slot.parentElement as HTMLElement).style.flexWrap).toBe('wrap')
    expect(screen.getByText('Link to:')).toBeTruthy()
  })
})
