/**
 * A job's team: the roles its people pickers list and the diff a save writes. The rules live in
 * `supabase/functions/_shared/jobTeam.ts`, where the dev seat's `plan_job_team` reads them too.
 */
export { JOB_TEAM_DEV_ROLE, JOB_TEAM_PICKER_ROLES, diffTeamMemberIds, jobTeamPickerOffersRole } from '../../../supabase/functions/_shared/jobTeam'
