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

  it('draws another card’s part after the changes, alone when nothing changed, and leaves an empty one out (punch list #503)', () => {
    const { unmount } = renderWithProviders(<JobModeChangesLine changes={2} more={['1 part running low', null]} onOpen={null} />)
    expect(screen.getByTestId('job-mode-on-this-job-now').textContent).toBe('On this job now· 2 changes· 1 part running low')
    unmount()
    const alone = renderWithProviders(<JobModeChangesLine changes={0} more={['3 parts running low']} onOpen={null} />)
    expect(screen.getByTestId('job-mode-on-this-job-now').textContent).toBe('On this job now· 3 parts running low')
    alone.unmount()
    renderWithProviders(<JobModeChangesLine changes={0} more={[null, '']} onOpen={() => undefined} />)
    expect(screen.queryByTestId('job-mode-on-this-job-now')).toBeNull()
  })

  it('draws a part’s own press before Open: It’s here beside the loads that arrive today (punch list #502)', () => {
    const onPress = vi.fn()
    const onOpen = vi.fn()
    renderWithProviders(<JobModeChangesLine changes={0} more={['1 load arrives today', '1 part running low']} press={{ label: 'It’s here', name: 'It’s here: say a delivery came', onPress }} onOpen={onOpen} />)
    expect(screen.getByTestId('job-mode-on-this-job-now').textContent).toBe('On this job now· 1 load arrives today· 1 part running lowIt’s hereOpen')
    fireEvent.click(screen.getByRole('button', { name: 'It’s here: say a delivery came' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('says 1 change for one, and draws no line for none', () => {
    const { unmount } = renderWithProviders(<JobModeChangesLine changes={1} onOpen={null} />)
    expect(screen.getByTestId('job-mode-on-this-job-now').textContent).toBe('On this job now· 1 change')
    unmount()
    renderWithProviders(<JobModeChangesLine changes={0} onOpen={() => undefined} />)
    expect(screen.queryByTestId('job-mode-on-this-job-now')).toBeNull()
  })
})
