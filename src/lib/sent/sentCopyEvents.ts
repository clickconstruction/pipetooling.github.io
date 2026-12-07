/**
 * Sent copies: how a list hears that a copy was just filed (finding 1020, run 26). A window event, as the counter
 * tickets use: a list that is not mounted hears nothing and loses nothing, since it reads on its next open.
 *
 * `fileSentCopy` announces once its row is written, with the jobs the copy is about. A print or a send made in a
 * window that stands over a job's Documents tab (the Lien window, a bill, a contract) is then on the tab's *Sent
 * from this job* with no fresh open of the job. A copy the server files (a signing code's paper, a legal link) is
 * not announced: the client never learns its row was written.
 */
export const SENT_COPY_FILED_EVENT = 'sent-copy-filed'

/** Say a copy about these jobs was just filed. A copy about no job is announced with an empty list. */
export function announceSentCopy(jobIds: ReadonlyArray<string>): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SENT_COPY_FILED_EVENT, { detail: [...jobIds] }))
}

/** Hear every filing until the returned function is called. */
export function onSentCopyFiled(listener: (jobIds: string[]) => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const handler = (e: Event) => {
    const detail: unknown = (e as CustomEvent).detail
    listener(Array.isArray(detail) ? detail.filter((x): x is string => typeof x === 'string') : [])
  }
  window.addEventListener(SENT_COPY_FILED_EVENT, handler)
  return () => window.removeEventListener(SENT_COPY_FILED_EVENT, handler)
}
