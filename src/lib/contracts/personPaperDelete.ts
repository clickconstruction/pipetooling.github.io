/**
 * Which of a person's papers a screen may delete (the contract editor's design of 2026-11-29, the owner's pick 6:
 * "a signed paper is never deleted from a screen"). Pure: no React, no supabase.
 *
 * Until now People → Contracts' **Delete** took an unsent, a sent and a signed paper alike, for the owner and a dev.
 * A signed paper is the record that someone agreed: its words, its signature and its day. Nothing else holds them, so
 * it stays. An unsent paper and one that waits are still deleted there, and **Take back** on Documents → Agreements
 * already refuses a signed one.
 */

/** The statuses of `person_contract_documents` a screen's Delete takes. `received` is a filed paper, kept like a signed one. */
export function personPaperDeletable(status: string | null | undefined): boolean {
  return status === 'unsent' || status === 'sent'
}

/** Whether a paper is one a screen keeps for good: signed, or received and filed. */
export function personPaperIsKept(status: string | null | undefined): boolean {
  return status === 'signed' || status === 'received'
}

export const KEPT_PAPER_WORDS = {
  /** In the row's menu, where Delete would stand. */
  menu: 'A signed paper is kept',
  /** In the paper's window, where Delete would stand. */
  line: 'A signed paper is kept. It cannot be deleted here.',
} as const

/** What the delete's confirm adds for a paper that is out: its link ends. Null for a paper never sent. */
export function personPaperDeleteNote(status: string | null | undefined): string | null {
  return status === 'sent' ? 'This paper is out for signature. Deleting it ends its signing link, and it can no longer be signed.' : null
}
