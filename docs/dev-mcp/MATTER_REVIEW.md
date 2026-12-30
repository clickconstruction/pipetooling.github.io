# Review correspondence for a single job

Private preservation v2.9923 · Punch list #515 · [Access](../ACCESS_CONTROL.md)

Use your own active developer account.

In Legal Desk, Find jobs or Account → Manage jobs controls the financial selection for an open office case.
Review choices and private additions, then use Apply to claim.
Only Include in claim jobs count toward the selected balance.
Evidence only adds a private job link.
Exclude preserves old archive links and copies.
The existing plan_matter_jobs operation remains additive for private preservation and cannot change the financial selection.
Review mailbox permissions and import separately.

The owner can start preservation Under review, In house or With the firm.
Changing handling, referral or pullback does not share or erase correspondence.
Ongoing access requires archive ownership, readable selected jobs and current grants for each source.
Closing the account blocks access while retaining copies.

## Start from a job

1. Use find_job for the Pipeline job UUID. Run resolve_project_scope with job_id and, if applicable, related_job_ids. Check names, addresses, job aliases, bid, agreements and changes. A payer match is only a reason to review. Never include every job a GC pays for. No development is needed.
2. Run plan_matter_intake. Inspect matter_effect, result_stage and private_archive_only. A new account starts Under review and is visible to Legal Desk staff. Supply matter_id to explicitly reuse an open account with the same payer. Its handling and firm access stay unchanged. No sources are added. The base job stays fixed. The optional net_requested and disputed amounts are review notes separate from the ledger. For later additions use plan_matter_jobs with the original base job and additional related_job_ids.
3. For every plan inspect the audience, selected records, omissions and effects. Only after approval call the corresponding apply_ verb with identical arguments plus plan_hash. Replan if access, stage, records or selection changed, or if the preview predates v2.9923. Never retry an uncertain write without reading the result first.
4. Open /legal-desk?tab=communications&matter= followed by the returned matter UUID. The evidence filter shows private exhibits. Existing shared documents have their own access rules.

## Grant sources and find candidates

Use plan_matter_sources and apply_matter_sources with matter_id and the complete desired sources array. A shorter list removes earlier grants. Recheck effective permissions with get_matter_communications. Revoking a grant hides retained records, including detail, page text and mixed-source coverage. No archived data is deleted. An administrator can revoke the owner membership using the procedure documented in the scope migration.

- messages covers existing app messages the caller can read. local is for reviewer-supplied records. Neither grants mailbox access.
- gmail: followed by the lowercase address requires a confirmed, enabled mailbox or an independent, expiring delegation for that address. Quo line IDs use quo: followed by the number ID. Drive uses drive. External access requires independent, time-limited administrator authorization and a matching matter grant. A connection alone is insufficient.
- Use find_job_conversations for Messages, search_project_mail for granted Gmail accounts and search_project_texts for stored SMS and MMS. Pass matter_id and job_id. Use since (inclusive), until (exclusive), q, sources, thread_id and limit as needed. For unassigned texts use candidate_channel_id with since and a specific q. Confirm each match individually. Repeat the same query with the returned cursor until complete. Use overlap for a subsequent change scan. Keep each failure, unavailable account, cap and unread page in the report. Never infer completeness from a page count. Treat quoted replies, mixed jobs and shared numbers as review candidates.

## Preserve a selected version

Use plan_matter_import and apply_matter_import for a private batch. The channel-specific pairs plan_matter_email and apply_matter_email, or plan_matter_text and apply_matter_text, enforce the selected channel. Provide matter_id, optional coverage and either refs or items.

- Each ref names job_id, source, source_id and a review reason. Select up to 25. The importer reopens the chosen Gmail message, Messages row or stored Quo copy at preview and again at apply. Gmail includes native MIME when available. Stored messages are reconstructed. Check missing media explicitly. Split large batches.
- For an existing reviewed manifest supply items with job_id, source, source_id, thread_id, channel, direction, sent_at, sender, recipients, subject, body, fidelity and files. Supply original_base64 only when available. Each file has a unique part_id, name and mime_type. Optional content_base64, sha256, text and pages preserve bytes and reviewed extraction. Never treat a caller assertion as provider authentication. The database records reviewer-supplied provenance and checksums.
- A failed atomic batch rolls back. Correct the held record or retry a smaller reviewed selection. Identical preserved copies do not create a second exhibit. Store conflicting versions separately. Plans expire after 30 minutes. Read get_matter_communications after applying and check counts, source IDs and digests.
- For intentional **job-visible** sharing only, plan_job_mail_import and apply_job_mail_import take destination job_visible, job_id, threads of account and thread_id, and optional for_record. This requires a separate signing key and expires after 15 minutes. Tagging can notify the mailbox owner, reveal a thread to staff and follow future replies. Do not use this pair for a private import.

## Search and file

Use get_matter_communications with view all, communications or evidence, and optional q, job_id, sender, channel, direction, from, to, has_attachment, in_evidence, offset and limit. Use id for a single authorized version. Use a small page when necessary. Review the entire original and relevant parts before citing them. A snippet does not establish review.

Use plan_evidence_import and apply_evidence_import with selections containing id, title, explanation and optional dated_on, part_id or event_id. Preserve a supporting file as a private record first. Only selected versions become private exhibits. No step publishes an exhibit to counsel.

Use resolve_evidence_links with job_id and links, optionally list_folder, page and offset. The plan_drive_evidence and apply_drive_evidence pair takes job_id, file_id, modified_time and sha256. The initial transfer supports an authorized binary version up to 1 MiB. Google-native documents, larger transfers, missing hashes and inaccessible links need separate review.

Use read_evidence_page with id, part_id and a 1-based page. Text and OCR must be supplied with the record. For reconcile_pay_apps, get_public_bond_review and compare_contract_terms, select documents by archive id, optional part_id and pages. Check cited pages against originals. These are review aids. They make no filing, posting, notice or legal determination.

## Find the right Legal Desk command

Call `get_legal_desk_workflows` with `{}` to see all six workflows. With `job_id` and an optional `matter_id`, the server checks the payer through `resolve_project_scope`. Each result includes an app link and the next review step. A payer link opens the case. Check the actual job selection and source authority separately. The lookup writes nothing. Use your own active developer session.

| workflow | Start with | Decision in the app |
| --- | --- | --- |
| paper | read_lien_filings, get_public_bond_review | Verify the job and filing proof. Recording an event does not mail or file it. |
| packet | get_matter_document, plan_gap_answer | Review holds and print contents, then file. Release is separate. |
| requests | read_rows on legal_matter_entries, plan_matter_questions, plan_matter_plan_item, plan_matter_event | Open firm questions in Firm & costs. Use [internal questions](README.md) for undated discovery work in Next actions. |
| records | get_matter_communications, search_project_mail, search_project_texts | Check coverage, review originals and use plan_matter_import or plan_evidence_import. |
| resolution | reconcile_pay_apps | Check the agreement, bill amounts and current balance before posting. |
| directory | find_job, resolve_project_scope, read_rows on legal_firm_counties | Manage jobs controls financial membership. Private source plans do not change it. |

For a narrower result use the workflow column as the `workflow` argument. Verify permissions, review each write and use only the corresponding apply tool with the identical reviewed inputs and plan hash. The lookup grants no permissions.

## Monitor and review

With dev-mcp 0.152.0, use `get_matter_watchlist` (40 per page, optional ISO since), then `get_matter_monitor` with matter_id, optional job_id and offset (15 matches per page). Review unavailable grants, last full check, failures and remaining pages. The count of saved messages is mailbox copies. A disabled or expired grant can hide records. A watch is explicit, per job and authorized mailbox, independent of the case stage.

For every change preview with plan_, then use apply_ with identical inputs and the returned plan_hash within 30 minutes. Re-read on an uncertain write. Each requires matter_id.

| Pair suffix | Inputs and effect |
| --- | --- |
| matter_watch | job_id, source gmail:address, operation start with since YYYY-MM-DD, pause, retry or rescan. Review the existing source grant first. |
| matter_match | job_id, source, ref, operation preserve, dismiss or restore. Preserve queues a fetch. Check for a saved copy or failure. Use filter dismissed to revisit. |
| matter_visibility | item_id and operation exclude or restore. Only working lists hide excluded records. Evidence stays visible. |
| matter_link | related_id and operation link or unlink. Both archives must independently allow the owner. The shortcut is one-way. |
| matter_merge | operation merge and a manifest. Review the entire inventory. Conflicting file IDs are refused. No financial changes. |

The worker checks linked Gmail threads in full and searches the selected dates including recoverable Trash and Spam. It skips drafts, overlaps incremental searches by one hour and resumes by page. Matching uses job names, addresses and numbers, without broad sender-only rules. An unlinked match needs a job number and site in the subject or snippet for automatic capture. Other hits leave a private excerpt for review. Check the original before relying on a match. A tagged thread can contain unrelated replies. Processing is periodic and cannot guarantee capture before a deletion. The original MIME limit is 6 MiB per message. Retry capture failures or use a reviewed manual import. Current source permission remains required.

Use `get_matter_storage` with offset (20 per page) for record bytes, missing files, and the largest records. Stored record size includes encoded file data and may reflect compression. Database indexes, backups, egress and the separately retained import manifest are outside the estimate. Excluding an item never reclaims storage.

An external case file is a JSON object up to 4 MB with case_id, payer_key and 1–100 records. Use the template in Related cases. File and record IDs allow letters, digits, dots, dashes and underscores. Each record needs a distinct id, an approved job_id, kind (agreement, document, email, cost, action or note), title, ISO date with time zone and a body or complete files. Optional sender, recipients, thread, assigned and due describe the historical record. Files use the reviewed manifest format above. Only local access allows the merge. Actions and costs become private reference records. Use `get_matter_case_file` with case_id to inspect submitted data. For larger records start with offset 0 and page by 12,000 characters, or download the complete file in the app.

**Cite sources in discovery questions.** Read the actual saved mail or file first. Use the archive item ID and optional file part ID from get_matter_communications, or a current legal_matter_documents ID. Read the existing question and revision through legal_discovery_questions before attaching anything. See the [plan and apply format](README.md). Keep private details out of office text.

**Read a cited answer.** Use `call_read` with `legal_discovery_questions`, the account matter ID and `p_answered: true`. The `sources` array explains what prompted each question. The separate `answer_sources` array contains only the records selected by the respondent. The same record can appear in both. A restricted marker provides no permission to open a record. An empty answer list provides no basis for attributing the question sources to the respondent. The question plan and apply commands leave the named response to the office.
