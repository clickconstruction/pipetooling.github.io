# 20261214085313_robot_question_rfi.sql (2026-12-14, v2.9749)

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Apply after merge before the client deploy. Adds optional robot_question_key, robot_revision and robot_impact to bids_rfis.
A partial unique index links a question to one RFI per human bid.
The invoker function checks the current Astra event or open estimator question and existing row policies.
Reads leave the queue alone. Saves lock the bid, validate the revision and write the draft and note together.
A stale edit cannot replace an approved RFI. Answers and delivery still use the existing controls.
The rollback is to restore the prior UI. Preserve the queue and its references.
Run `bash scripts/astra/test-robot-rfi.sh` with PostgreSQL server tools on PATH for the disposable database scenarios.
