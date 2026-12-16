# 20261203043643_one_live_release_a_lien.sql (2026-12-02, v2.9240)

One live release a lien: step 8 of punch list #479 (the release road's faults), finding 817.

A release of record names the affidavit it releases in `fields ->> 'releasesFilingId'`. Nothing in the database tied one release to one lien, so two saves around the Lien window's reload, or two windows, could each write a row. The migration adds one partial unique index, `job_lien_filings_one_live_release_idx`, on that key over rows where `kind = 'release_of_record'`, `voided_at IS NULL` and the key is present and not empty.

- A voided release does not count, so a release made again after a void is taken.
- A release from before the key was kept is left out.
- Putting a voided release back while another is live is refused. That is the rule working. The dev's **Put back** shows the database's own words for it.
- The client reads the refusal by the index's name (`ONE_LIVE_RELEASE_INDEX` in `src/lib/jobs/lienReleaseOfRecord.ts`). Rename one and rename the other.

**Order.** The client ships first and is whole without the index: it asks the database for a live release before it saves. Push after the merge, in a quiet moment. The build takes a brief lock on `job_lien_filings`, a small table, under `lock_timeout = '3s'`.

**If the push fails** with *could not create unique index … is duplicated*, two live releases already name one lien. Nothing was changed. Void the extra one in the app and push again. A read of prod on 2026-12-02 found three live releases on three liens and no duplicate.

**Proved** on a throwaway local Postgres 15 with a stub table, since Docker was not running for the SQL beds: applied twice, nine checks (a second live release refused by name, another lien taken, a release after a void taken, a put-back beside a live one refused, rows with no key or an empty key left out, another kind of paper not held, a fact kept on the live release taken, a release re-pointed at a released lien refused), and a table that already held a duplicate, where the build failed and changed nothing. The stub is not the app's schema and Postgres 15 is not the app's 17, so the dry run at the push still counts.

**Applied.** On prod: `npm run check:migration-drift` read 1,549 local files and 1,549 remote versions, fully applied, on 2026-12-03 at 16:54 UTC, and this file is the newest of them.
