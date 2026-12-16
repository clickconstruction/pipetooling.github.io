/** A job's team: the roles its pickers list and the diff a save writes, shared by the form, the people window and the dev seat. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { JOB_TEAM_DEV_ROLE, JOB_TEAM_PICKER_ROLES, diffTeamMemberIds, jobTeamPickerOffersRole } from './jobTeam'
import { diffTeamMemberIds as formDiff } from './jobFormAutosaveSlices'

describe('diffTeamMemberIds', () => {
  it('adds the ids the wanted team has and the record lacks, and removes the ones the record has and the wanted team lacks', () => {
    expect(diffTeamMemberIds(['a', 'b'], ['b', 'c'])).toEqual({ toAdd: ['a'], toRemove: ['c'] })
  })

  it('asks for nothing when the two hold the same people in any order', () => {
    expect(diffTeamMemberIds(['a', 'b'], ['b', 'a'])).toEqual({ toAdd: [], toRemove: [] })
  })

  it('names a repeated id once', () => {
    expect(diffTeamMemberIds(['a', 'a'], [])).toEqual({ toAdd: ['a'], toRemove: [] })
  })

  it('is the one function the form reads', () => {
    expect(formDiff).toBe(diffTeamMemberIds)
  })
})

describe('the roles a job picker lists', () => {
  it('are the eight roles of the roster, with a dev listed for a dev alone', () => {
    expect([...JOB_TEAM_PICKER_ROLES].sort()).toEqual(['assistant', 'controller', 'estimator', 'helpers', 'master_technician', 'primary', 'subcontractor', 'superintendent'])
    for (const role of JOB_TEAM_PICKER_ROLES) expect(jobTeamPickerOffersRole(role, false)).toBe(true)
    expect(jobTeamPickerOffersRole(JOB_TEAM_DEV_ROLE, true)).toBe(true)
    expect(jobTeamPickerOffersRole(JOB_TEAM_DEV_ROLE, false)).toBe(false)
  })

  it('leave out the two retired roles and an account with no role', () => {
    for (const role of ['owner', 'master', '', null, undefined]) expect(jobTeamPickerOffersRole(role, true)).toBe(false)
  })

  it('are read by the Edit Job form and by the people window, neither with a list of its own', () => {
    const form = readFileSync('src/components/jobs/JobFormModal.tsx', 'utf8')
    const people = readFileSync('src/components/jobs/ManageJobPeopleModal.tsx', 'utf8')
    expect(form).toContain('roles: JOB_TEAM_PICKER_ROLES,')
    expect(people).toContain('const ASSIGNABLE_ROLES = JOB_TEAM_PICKER_ROLES')
    expect(people).toContain(".in('role', ASSIGNABLE_ROLES)")
  })
})
