// @vitest-environment jsdom
/**
 * Finding 1042 (punch list #400, after finding 1040): Edit Job cleared an Account Man who was not on the job's team as
 * it opened, with no press, and its own save then carried the Account Man blank. A primary's save was refused; an
 * office role's would have landed. The app's picker cannot make that state, the dev seat's job update can. This goes
 * through the real Edit Job; the fact rows are a probe that records what they are handed and presses for the test.
 * Made-up job and people.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen } from '@testing-library/react'

const db = vi.hoisted(() => ({ job: null as unknown }))
const rows = vi.hoisted(() => ({ seen: [] as Array<Record<string, unknown>> }))

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: async () => db.job }))
vi.mock('./JobFormEditFactRows', () => ({
  JobFormEditFactRows: (p: Record<string, unknown>) => (rows.seen.push(p), <div data-testid="fact-rows-probe" />),
}))

import { makeJob, makeTeamMember, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import JobFormModal from './JobFormModal'

afterEach(() => {
  cleanup()
  rows.seen = []
})

const handed = () => rows.seen[rows.seen.length - 1]!

async function openEditJob(job: Record<string, unknown>) {
  db.job = makeJob({ id: 'the-job', hcp_number: '', click_number: '1042', job_name: 'ZZ Test Job', status: 'working', first_work_date: '2026-09-01', ...job })
  renderWithProviders(
    <JobFormModal mode="edit" editJobId="the-job" initialJob={null} billingCustomerHighlightInitial={false} fixturesSectionHighlightInitial={false} jobPicturesLinkHighlightInitial={false} alsoOpenCreateCustomerModal={false} onClose={() => {}} onSaved={() => {}} />,
  )
  await settle()
  await screen.findByDisplayValue('ZZ Test Job')
  await screen.findByTestId('fact-rows-probe')
  await settle()
}

describe('Edit Job — the Account Man a job opens with (finding 1042)', () => {
  it('keeps an Account Man who is not on the job’s team, with no press', async () => {
    await openEditJob({ account_manager_user_id: 'am-off', account_manager_relationship: 'preferred', team_members: [makeTeamMember('u-1', 'ZZ Test One')] })
    expect(handed().teamMemberIds).toEqual(['u-1'])
    expect(handed().accountManagerUserId).toBe('am-off')
    expect(handed().accountManagerRelationship).toBe('preferred')
  })

  it('still clears the Account Man when a press takes them off the team', async () => {
    await openEditJob({ account_manager_user_id: 'u-2', account_manager_relationship: 'primary', team_members: [makeTeamMember('u-1', 'ZZ Test One'), makeTeamMember('u-2', 'ZZ Test Two')] })
    expect(handed().accountManagerUserId).toBe('u-2')
    act(() => {
      ;(handed().setTeamMemberIds as (ids: string[]) => void)(['u-1'])
    })
    await settle()
    expect(handed().teamMemberIds).toEqual(['u-1'])
    expect(handed().accountManagerUserId).toBe(null)
  })

  it('leaves an off-team Account Man alone when someone else leaves the team', async () => {
    await openEditJob({ account_manager_user_id: 'am-off', account_manager_relationship: 'primary', team_members: [makeTeamMember('u-1', 'ZZ Test One'), makeTeamMember('u-2', 'ZZ Test Two')] })
    act(() => {
      ;(handed().setTeamMemberIds as (ids: string[]) => void)(['u-1'])
    })
    await settle()
    expect(handed().accountManagerUserId).toBe('am-off')
  })
})
