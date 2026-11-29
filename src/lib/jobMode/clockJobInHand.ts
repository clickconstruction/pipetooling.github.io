/**
 * The job a person is clocked in to, as Job Mode's card draws it (punch list #439, finding 10).
 *
 * The card reads the job's own row for a job that is off today's schedule. A job this person must sign for first is
 * shut to that read, so the card had nothing and said *Clocked in* over *No job or bid linked yet*. The clock is
 * linked: its job is locked. So a session whose job is locked in this person's lists is still a job in hand, with no
 * name and no address, and the card draws it as it draws any locked job: *Papers to sign*, and the prompt below.
 *
 * A job that was read and is locked keeps its number and loses its name and address, as before.
 */
export interface ClockJobInHand {
  id: string
  hcp_number: string | null
  click_number: string | null
  job_name: string | null
  job_address: string | null
  service_type_id: string | null
}

export function clockJobInHand(read: ClockJobInHand | null, sessionJobId: string | null | undefined, lockedInLists: ReadonlySet<string>): ClockJobInHand | null {
  if (read) return lockedInLists.has(read.id) ? { ...read, job_name: null, job_address: null } : read
  const id = (sessionJobId ?? '').trim()
  if (!id || !lockedInLists.has(id)) return null
  return { id, hcp_number: null, click_number: null, job_name: null, job_address: null, service_type_id: null }
}

/** True when the job in hand has no number to draw: the head then says the words alone. */
export function clockJobHasNoNumber(job: Pick<ClockJobInHand, 'hcp_number' | 'click_number'>): boolean {
  return !(job.hcp_number ?? '').trim() && !(job.click_number ?? '').trim()
}
