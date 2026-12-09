// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import JobModeChangesLine from './JobModeChangesLine'

/** The Job Mode card's one line under the job's name (punch list #494, PR 3). */
describe('JobModeChangesLine', () => {
  it('reads On this job now with the count, and Open opens the job', () => {
    const onOpen = vi.fn()
    renderWithProviders(<JobModeChangesLine changes={2} onOpen={onOpen} />)
    expect(screen.getByTestId('job-mode-on-this-job-now').textContent).toBe('On this job now· 2 changesOpen')
    fireEvent.click(screen.getByRole('button', { name: 'Open this job' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('says 1 change for one, and draws no line for none', () => {
    const { unmount } = renderWithProviders(<JobModeChangesLine changes={1} onOpen={null} />)
    expect(screen.getByTestId('job-mode-on-this-job-now').textContent).toBe('On this job now· 1 change')
    unmount()
    renderWithProviders(<JobModeChangesLine changes={0} onOpen={() => undefined} />)
    expect(screen.queryByTestId('job-mode-on-this-job-now')).toBeNull()
  })
})
