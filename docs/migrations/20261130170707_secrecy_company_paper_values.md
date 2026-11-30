# 20261130170707_secrecy_company_paper_values.sql (2026-11-30, v2.9081)

Punch list #457, step 2: the owner's own write on two rows of `app_settings`, the company's two values a secrecy paper prints.

- `secrecy_company_legal_name_v1`: the name the company signs under. The blank `{company_name}` prints it on the base agreement and a vendor's paper.
- `secrecy_outside_paper_goes_to_v1`: a name or a title, who a secrecy paper from outside the company goes to first (that card's settled call 15).

- **`master_or_dev_insert_secrecy_company_values`** and **`master_or_dev_update_secrecy_company_values`** on `app_settings`: `key IN (the two keys) AND is_master_or_dev()`, the shape the other owner-set keys have. Until now only the devs' blanket policy could write a new key. Everyone signed in already reads `app_settings`. No delete policy is added: a value is cleared by saving it empty.
- No table is created, so there are no fence calls: the read-only, twin and archived fences on `app_settings` stand as they are.
- No row is seeded. A value not set is no row, and a paper that holds its blank is not ready.

`CREATE POLICY` takes a brief lock on `app_settings`; `lock_timeout` is 3 s, so on a busy moment the push fails fast and is run again.

**Apply order**: any. Until the push the owner's save on Settings → Company is refused with the policy's own words and a dev's still lands. No function reads the two rows yet, so the signing road reads nothing new.

**Applied** to prod on 2026-11-30 at 21:50 UTC by `scripts/db-push.sh`, in one push with `20261130210442_signing_codes`, this one first. The ledger then held 1,543 versions against 1,543 files on `origin/main` (`check:migration-drift` OK).
