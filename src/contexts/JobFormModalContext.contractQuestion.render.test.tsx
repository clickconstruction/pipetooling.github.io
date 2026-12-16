// @vitest-environment jsdom
/**
 * The contract question on demand (v2.9303). `JobFormModalProvider` is mounted for everyone signed in, and it used
 * to import the question, which put the contract window and all it reads in the chunk every visit loads. Now the
 * question is a chunk of its own, drawn only while it has a job to ask about.
 *
 * Held here: nothing of the question is drawn before a job is saved, it opens for the job the form just saved, and
 * closing it passes on to the accounts question, as it did.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

import { JobFormModalProvider, useJobFormModal } from './JobFormModalContext'
import { renderWithProviders } from '../test/renderSmokeMocks'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  return {
    useAuth: () => makeUseAuthValue({ role: 'dev' }),
    useOptionalAuth: () => makeUseAuthValue({ role: 'dev' }),
    AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  }
})

vi.mock('../components/jobs/JobFormModal', () => ({
  default: ({ onCreatedJobId }: { onCreatedJobId?: (jobId: string) => void }) => (
    <button type="button" onClick={() => onCreatedJobId?.('job-1')}>
      save the job
    </button>
  ),
}))

vi.mock('../components/jobs/JobContractAfterCreatePrompt', () => ({
  default: ({ jobId, onClose }: { jobId: string | null; onClose: () => void }) => (
    <div data-testid="contract-question" data-job={jobId ?? ''}>
      <button type="button" onClick={onClose}>
        close the contract question
      </button>
    </div>
  ),
}))

vi.mock('../components/jobs/JobAccountsAfterCreatePrompt', () => ({
  default: ({ jobId }: { jobId: string | null }) => (jobId ? <div data-testid="accounts-question" data-job={jobId} /> : null),
}))

vi.mock('../components/jobs/JobSubmittalsAfterCreatePrompt', () => ({
  default: () => null,
}))

function OpenNewJob() {
  const form = useJobFormModal()
  return (
    <button type="button" onClick={() => form?.openNewJob()}>
      new job
    </button>
  )
}

describe('JobFormModalProvider · the contract question on demand (v2.9303)', () => {
  it('draws nothing of the question until a job is saved, then opens it for that job and passes on when it closes', async () => {
    renderWithProviders(
      <JobFormModalProvider>
        <OpenNewJob />
      </JobFormModalProvider>,
    )
    expect(screen.queryByTestId('contract-question')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'new job' }))
    fireEvent.click(await screen.findByRole('button', { name: 'save the job' }))

    const question = await screen.findByTestId('contract-question')
    expect(question.getAttribute('data-job')).toBe('job-1')
    expect(screen.queryByTestId('accounts-question')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'close the contract question' }))
    await waitFor(() => expect(screen.queryByTestId('contract-question')).toBeNull())
    expect(screen.getByTestId('accounts-question').getAttribute('data-job')).toBe('job-1')
  })
})
