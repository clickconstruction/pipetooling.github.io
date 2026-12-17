# Lien paper checks

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

The office reads lien_paper_check and records its comparison with record_lien_paper_review. The actor, source facts, proposed paper, scope and explanation are kept in lien_paper_events. Envelope edits keep before and after sends by filing. Direct client mutations are denied. No historical records are rewritten.

The envelope trigger serializes corrected numbers, ignores voided history and permits a packet shared by the same recipient. The affidavit trigger rechecks the review on approval, signing and print stamps. Recording an existing filing and its service remain separate.

Push after merge. The new client needs these functions before fresh approval or printing. Deploy mail-poll, mail-send-docsmit and dev-mcp. Test with scripts/pgtest-lien-paper-checks.sh. Preserve the event log in a rollback and use a forward fix.
