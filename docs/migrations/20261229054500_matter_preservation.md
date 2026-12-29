# 20261229054500_matter_preservation.sql (2026-12-28, v2.9923)

After merge, apply through the linked migration ledger following the existing scope and archive migrations.
The public RPC signatures are unchanged.
The private open_account helper allows recognized open account stages, including firm handling and pullback.
Closed and written-down matters remain inaccessible and retain their copies.
The archive gate continues to require an active developer, unrevoked ownership, readable selected jobs and matching payer.
Source checks remain in the archive RPC.
Intake creates a review account or requires an explicit matching account ID and leaves the existing row untouched.
No existing rows are rewritten and no disclosure rights are granted.
Old intake and scope previews expire on deployment.
Preview again before applying.
The new client refuses legacy setup previews if deployed first.
Roll forward with a corrective migration if needed, preserving the private tables and their audit history.
Run scripts/tests/matterArchive/run.sh to exercise both the scope and archive contracts on invented data.
