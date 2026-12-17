# 20261215064406_lien_owner_review.sql (2026-12-15, v2.9770)

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Push immediately after merge, before Pages finishes. Deploy `mail-send-docsmit` and `send-lien-filing-email` after the push. Regenerate both type sets. No data backfill.

`lien_owner_review(p_job_id)` returns the effective owner and parcel snapshot, completeness, confirmation, last material change and whether an unsent signature or print predates it. Require `ready` and no `stale_paper` for dispatch, or call `lien_notice_dispatch_ready`. Missing reads fail closed. The five desk readers share the review rule. The job review table is read-only for the office. Only `confirm_lien_owner` records the office user's explicit review, with a locked snapshot comparison. An override review never confirms the shared property's owner. Material property changes invalidate every job by the shared property revision. The review also shows each pending notice’s own replacement owner and mailing address. Job address, link and override changes, including a notice-specific owner destination, invalidate the affected job separately. Case, whitespace, notes, contact details and lookup times do not restart review.

## Existing records

No past snapshot exists for an old stamp. An attributable stamp with no later edit can stand on the matching site without an override. All pre-release pending notices require a job review because even an unchanged timestamp cannot prove what went on paper. A later edit is ambiguous even if it only changed a note. The guard holds these jobs for review without deleting stamps. A historical change with no timestamp trail can escape that screen. Compare known discrepancies against current source documents and the original paper even if a stamp looks clean.

For triage, run this read as an office user. Review flagged jobs individually, starting with printed papers. Include known suspect jobs even if the query reports ready.

```sql
SELECT i.job_id, i.id, i.printed_at, v->>'ready' AS reviewed, v->>'stale_paper' AS old_paper
FROM public.job_lien_desk_items i
CROSS JOIN LATERAL (SELECT public.lien_owner_review(i.job_id) v) state
WHERE i.kind IN ('notice_53_056','retainage_53_057')
  AND i.status NOT IN ('sent','missed') AND i.voided_at IS NULL
ORDER BY i.printed_at NULLS LAST;
```

Set aside unmailed copies. Verify the current owner, exact site, parcel, legal description and mailing address independently. Correct the specific property, override or link if needed. Confirm each job in gate 1, take back outdated paper and sign and print again. If it already went, record the actual day and recipients through Already mailed. Never restamp in bulk or edit filing history to clear a gate.
