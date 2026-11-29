# 20261128234500_site_secrecy_takes_its_address.sql (2026-11-28, v2.8805)

Secrecy on a site, piece 4 of punch list #439 (`to-dos/site-nda-for-vendors/README.md`): a development's site also takes the jobs at its address. It restates three functions of `20261127052337_site_secrecy.sql` and one more, adds one, and puts one trigger on `bids`. It makes no table and writes no row.

**Held.** Its PR is open with HOLD on its title and is not armed. The push is `db-lane-443`'s chain and the person's own typed line. Read *Before the push* first.

## Why

A development's secrecy shut the jobs whose own development is that one, and never read an address. A job at the same address that nobody put in the development stayed open, and so did a new job made there with no development picked on its form. The owner's own understanding, 2026-11-28, was that secrecy is tied to the address. Asked the same day *Should a secret site also take the jobs at its address?*, the answer relayed was "Picks stand", to the pick *yes*.

The development's page already has this idea of the place. Its head counts *N not in* the development by the addresses its bids and jobs share (`memberAddressKeys`, `src/lib/developments/overview.ts`). This file gives the database the same idea.

## What a development's site reaches now

- **The jobs in the development**, as before.
- **The jobs whose own address is one of the development's addresses.** A development's addresses are the cleaned key (`address_key`) of every job and bid in it, with every key a **Same place** answer joins to one of them. A job in another development counts too: the place is what is secret.

**Only a key that opens on a street number is a development's address.** A member written *TBD*, a city alone, or a lot with no number would otherwise shut every job in the company written the same way. Such a job is still reached when it is in the development. This is a call, open to a flip.

An address's own site reaches what it reached. No screen on `main` turns one on.

## What it makes or restates

| Thing | What changed |
|---|---|
| `site_secrecy_development_keys(uuid)` | **New, internal.** The address keys of a development's site. Granted to nobody. |
| `site_secrecy_sync(uuid, uuid)` | Restated. A development's site reads those keys beside its members. Nothing else moved: a row taken off earlier comes back with its signatures, and a job that already requires the same paper by itself keeps its own row. |
| `site_secrecy_preview(uuid, text)` | Restated. It counts the same jobs, and answers `outside_jobs`: how many of them are not in the development. Null for an address's site. The people are counted as before, over the jobs it now reaches. |
| `site_secrecy_on_job_change()` | Restated. A job that is, or was, in a development whose site is on brings that whole site in line, since its address may be one the site reaches other jobs by. Any other job is brought in line alone, as before. **The trigger is not remade.** |
| `site_secrecy_on_answer_change()` | Restated. A **Same place** answer brings every site in line, where it was the address sites alone. **The trigger is not remade.** |
| `site_secrecy_on_bid_change()` | **New**, with the trigger `site_secrecy_bid_sync` on `bids`: after an insert, a delete, or an update that names `address` or `development_id`. A bid lends its development its address. It stops at once for a bid in no development and for a development whose secrecy is off. It never refuses the bid's save. |

Not restated: `site_secrecy_turn_on` and `site_secrecy_turn_off`, which call the sync, and the nine functions of the gate, which read `job_required_papers`' rows and not how a row came to be there. So nothing reads differently for a signed-in user, and a read of a job costs what it cost.

## Before the push

One read, and one thing to know.

1. **Read `site_secrecy` where `turned_off_at` is null.** It should hold no row: secrecy has never been on on prod. If a row stands, name its development to the person first. This file writes no row, so a site that is on at the push keeps the jobs it had until its next job change, its next answer, or one more press of **Turn on secrecy for this site** with the same paper, which is left on and brought in line.
2. **Read that the three restated functions on prod are the ground's.** `site_secrecy_sync`, `site_secrecy_preview` and `site_secrecy_on_job_change` have one definition each on `main` before this file. A function changed by hand on prod would be written over.

**After the push**, one client change is owed, and it is not in this PR: the Turn on panel reads `outside_jobs` and says those jobs shut too. Until it lands, the panel of v2.8803 says the jobs at the address *would stay open* while the database shuts them. That is wrong on the safe side, and it is wrong, so the client change is built to read the field before the push and lands first. Then the types PR.

## Locks

The file runs as one transaction with `SET lock_timeout = '3s'`.

- **`CREATE TRIGGER` on `bids`**: a lock that waits for the bid writes in flight and holds back new ones until the file ends. It lets every read through. This is the one wait. The Bid Board keeps reading. Push it in a quiet moment for the people who price.
- Everything else is a new function or a `CREATE OR REPLACE FUNCTION`, which takes no lock on a table. `jobs_ledger`, `job_required_papers` and `address_place_answers` are not touched.

## What it costs

- **A read of a job: nothing more.** The fence still asks `jobs_shut_to_me` once a statement, and no read works out an address key. The bed holds the plan to that.
- **A save of a job** fires the trigger as before, after an insert or a change of its address or development. With no site on, it returns after one look at a small table. With a site on, a job outside every secret development is one job's worth of work. A job in a secret development now brings its whole site in line: one pass over `jobs_ledger` that cleans each address. That is a few thousand short strings, on a write, for a development whose secrecy is on.
- **A save of a bid** fires the new trigger after an insert, a delete, or a change of its address or development. For a bid in no development it returns before reading anything.

## What it does not do

- **A job deleted from a secret development does not bring the site in line by itself.** The jobs' trigger fires on an insert and an update. Remaking it would lock `jobs_ledger`. The site is brought in line at the next job or bid change, answer, or turn-on.
- **It does not shut a bid.** Bids are never shut. That is sized apart, and it is the owner's call.
- **It does not take a job written at a lot or a place with no street number**, unless the job is in the development.

## Order

Either. No screen calls a new name. The panel of v2.8803 reads `jobs` and `people`, which keep their meaning, and an older client ignores `outside_jobs`.

## Its bed

`supabase/tests/site_secrecy_address/20_scenario.sql` (`npm run test:pg:site-secrecy-address`), which applies this file a second time first. By name:

- A development's addresses are its numbered jobs' and its bid's. A member with no street number lends none.
- What a press would reach counts the jobs at those addresses, and says how many are outside the development. An address's own site says nothing of a development.
- Turning it on puts the paper on the development's jobs, on a job at the address written another way, on one in another development, and on one at the address of a bid. A neighbour, a unit nobody answered and a job written like the unnumbered member take nothing.
- One signature opens every job the site reaches, the ones outside the development among them.
- A new job made at the address, with no development, takes the paper by the trigger. A job made elsewhere takes nothing.
- A job readdressed away loses its row, and gets the same row back.
- A member readdressed moves what the site reaches. A member that leaves takes its address with it, and brings it back.
- A bid readdressed, taken out, put back or deleted does the same. A change of a bid that is not its address or its development touches nothing.
- A **Same place** answer joins a unit, and Undo takes it off.
- Turning off takes the paper off every job. On again, the same site comes back with a job made while it was off.
- An address's own site reaches what it reached.
- A helper's plain read of jobs asks the fence once, in an InitPlan, and never calls `address_key`.

The ground's own bed, `site-secrecy`, now applies this file after the ground, so its whole scenario runs over the functions as they stand on `main`.

**Not run on the machine that wrote it.** It has no Docker. The SQL beds job on the PR is the proof.

**Applied** to prod on 2026-11-29 at 11:18 UTC with `bash scripts/db-push.sh`, after #10169 merged and its client change, v2.8886, was live, the plain push asking for `--include-all`, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).
