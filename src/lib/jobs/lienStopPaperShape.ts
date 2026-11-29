import type { LienStopChecklistRow, LienStopRecordCard } from '../legal/lienStopEvidence'
import type { LienMailProof, LienMailProofEnvelope } from './lienMailProof'
import type { LienMailProofDoorPress } from './lienMailProofDoor'
import type { LienStopPaperPage } from './lienStopPaperPages'

/**
 * A stop's paper as `LienStopPaperWindow` takes it: the pages, the envelope, what must be true first, the record
 * and the stop's acts. Its home is here, under `src/lib`, so the kernels that build one can name it without
 * reading the window (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/jobs/LienStopPaperWindow.tsx` exports it again.
 */
export interface LienStopPaper {
  /** The pages, as the packet prints them; empty when the stop has none to show. */
  pages: ReadonlyArray<LienStopPaperPage>
  /** `To JBI LIBERTY HILL LLC and Brund & Assoc. by certified mail · courtesy PDF to …`; null when nothing is mailed. */
  envelope: string | null
  /** What must be true before the paper can go — the gates not yet clear. */
  before: ReadonlyArray<{ key: string; words: string }>
  /** The paper as it went out, when the stop is done: the words and the stored document, if any. */
  record: { words: string; href: string | null; /** What went out (`lienMailProof.ts`): the files and each envelope's receipt, read-only here. */ proof?: LienMailProof | null; /** The press on a recipient's card for what its copy lacks (`lienMailProofDoor.ts`): the host closes this window and opens the place. Null, or absent, draws none. */ proofDoor?: ((envelope: LienMailProofEnvelope) => LienMailProofDoorPress | null) | null } | null
  /** The stop's one act. */
  act: { label: string; onPress: () => void } | null
  /** The months the stop's notice carries, when known — the title names them all. */
  noticeMonths?: ReadonlyArray<string> | null
  /** A line under the pages, when the host has one — why a page is missing, or where it lives. */
  note?: string | null
  /** Counsel's side (v2.4800): the title and line in the firm's words, in place of the kernel's. */
  words?: { title: string; line: string } | null
  /** The record cards — the envelope as it went out — drawn in place of pages. */
  cards?: ReadonlyArray<LienStopRecordCard> | null
  /** The suit's filing checklist, on file and not. */
  checklist?: { rows: ReadonlyArray<LienStopChecklistRow>; note: string | null } | null
  /** What this paper does for the claim. */
  does?: string | null
  /** The rule in one sentence, inline — for a reader with no rules window (the portal). */
  ruleWords?: string | null
  /** More rail sections after the envelope: What follows, Venue. */
  rail?: ReadonlyArray<{ key: string; label: string; words: string }> | null
  /** The move pill under the date — `OURS · DONE`, `COUNSEL`. */
  moveWords?: string | null
  /** A second, plain act under the first. */
  secondAct?: { label: string; onPress: () => void } | null
}
