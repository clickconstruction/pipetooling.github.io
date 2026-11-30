# 20261130084700_site_details_and_blank_values.sql (2026-11-30, v2.9060)

Punch list #457, step 2 (2c). The home for a site's contact, the one function that sets a site's code name and contact, and the home for the values a signed copy's blanks read.

- **`site_secrecy.contact_name`, `contact_phone`**: nullable text, 120 and 40 characters at most, never blank. `site_secrecy.code_name` has stood since `20261127052337`.
- **`site_secrecy_set_details(p_site_secrecy_id, p_code_name, p_contact_name, p_contact_phone)`**: the office's four roles set all three on a site whose secrecy is on, and get back `{id, code_name, contact_name, contact_phone}`. Each value is trimmed and an empty one clears it. Refused in words for a caller outside the office, an archived account, a digital twin and training mode, for a value too long, and for a site whose secrecy is off. The table has no write policy, so this joins `site_secrecy_turn_on` and `site_secrecy_turn_off` as the only ways in.
- **`person_contract_documents.blank_values`**: nullable jsonb, the value each blank read when the copy was signed, by the blank's key. The signing writes it in the update that signs the copy.
- **`person_paper_blank_values_kept()`** and its trigger, `BEFORE UPDATE OF blank_values`: a signed copy keeps the values it was signed with.

Additive and idempotent: `ADD COLUMN IF NOT EXISTS`, nullable, no default, no rewrite, nothing backfilled; the two checks are added only when missing; `CREATE OR REPLACE` and `DROP TRIGGER IF EXISTS`. No table is made, so no fence call, and no policy changes.

**Locks:** two `ALTER TABLE ... ADD COLUMN` and one `CREATE TRIGGER`, each a moment on `site_secrecy` and `person_contract_documents`, three seconds at most by the file's `lock_timeout`. Adding the two checks reads `site_secrecy` once; it holds a handful of rows.

**Order on prod:** push any time after the merge. Nothing on `main` reads or writes the new columns or calls the function when this lands: the site's panel and the signing that use them are later PRs, and each of those waits on this push.

**No SQL bed.** The function is the shape of `job_paper_set_settings`'s guards over one update, and the trigger is one comparison. Its rules are read back by hand after the push.

**Read back after the push:** both columns exist and are null on every row of `site_secrecy`; `blank_values` exists and is null on every row of `person_contract_documents`; `site_secrecy_set_details` is in the catalog with four arguments; the trigger `person_paper_blank_values_kept` is on `person_contract_documents`.

**Applied** to prod on 2026-11-30 at 15:17 UTC by `scripts/db-push.sh`, which listed this one file. The ledger then held 1,541 versions, this one newest, against 1,541 files on `origin/main` (`check:migration-drift` OK), and the types generated from prod carry the three columns and `site_secrecy_set_details` with four arguments.
