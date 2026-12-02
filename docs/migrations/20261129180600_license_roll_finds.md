# 20261129180600_license_roll_finds.sql (2026-11-29, v2.8952)

State roll finds (punch list #454; `to-dos/roll-finds/`). A home for what a search of public, professional sources finds about a person on the state's roll. It ships alone, ahead of the screen that reads it and the dev seat's pair that loads it.

## What it does

- **`license_roll_finds`**: one fact about one license on the roll, with where it was read.
  - `roll_id` points at the roll row, and the find is deleted with it. So Leave off takes a person's finds with their rows.
  - `kind` is `employer`, `phone`, `email` or `place`. `value` is the fact as read.
  - `value_key` is worked out by the database with `license_roll_find_key()`. One fact is kept once for a license: `(roll_id, kind, value_key)` is unique.
  - `owner_kind` says whose line a phone or an email is: `own_company` or `employer`. A phone or an email must carry it, and nothing else may.
  - `source_url` is the page, or `permit:<id>` for a plumbing permit we already hold in `permits`, and `source_kind` is `state_record`, `permit`, `company_site`, `trade_directory`, `profile`, `listing` or `review`.
  - `match_basis` is `license_number`, `same_person_across_classes` or `city_employer`.
  - `found_on` and `found_by` are the search's. `loaded_by` and `loaded_at` are stamped at the load.
  - `verdict` is empty until a person here checks the find, then `right` or `wrong`. A trigger stamps `checked_by`, `checked_by_name` and `checked_at` as the verdict is set, and clears them as it is taken back.
- **`license_roll_find_key(kind, value)`**: a value folded for matching. A phone is its ten digits, with a leading 1 dropped. An email is lower case. Anything else is lower case letters and digits with single spaces. `src/lib/licenseRoll/finds.ts` folds the same way.
- **`license_roll_no_contact`**: a person nobody here is to call, with a note, who marked it and when.
  - Kept by `source` and `license_number`, and by `name_key`, as `license_roll_left_off` is. A mark on the roll row would be lost with the row, and a new rank is a new row with a new number.
  - The person stays on the roll. A trigger stamps who and when.
- **`dev_roll_finds_load(p, dry_run)`**: the dev seat's loader.
  - Takes `p`, an object whose `rows` is a JSON list of up to 500 finds, the shape the dev seat posts and hashes. A row names its license by `roll_id`, or by `license_class` and `license_number` with `source` (`tsbpe` when left out).
  - A dry run writes nothing and answers the counts the write would land. The write lands the clean rows and answers the same counts with `landed`.
  - It holds, and counts: a match by name alone (`doubtful`), a person marked do not contact, a license that is not on the roll, one of our own, a fact already there, a second source for one fact, and a row it refuses, with why.
  - Of two sources for one fact in a list, the strongest is kept: a state record, a permit, the company's own site, a trade directory, a profile, a listing, a review.
  - The answer names no person. A refusal is a row's place in the list and a reason.

## What cannot be kept

The table's own checks refuse these, whoever writes.

- **A match by name alone.** `match_basis` has no such value. The person ruled on 2026-11-29 that such a match is doubtful and never counts as a find.
- **A person's own cell or address.** A phone or an email is `own_company` or `employer`.
- **A fact with no source.** `source_url` must be a web address, or `permit:<id>` for a permit we hold.

## Who

- **Reads a find:** the people who hold the Hiring switch, through `user_can_read_license_roll()`, as for every roll table.
- **Checks a find:** the same people. `verdict` is the only column a signed-in person may write.
- **Inserts a find:** nobody signed in. Only `dev_roll_finds_load()` does, for a dev.
- **Deletes a find:** nobody signed in. A find marked `wrong` stays as a row, so the next load does not bring it back as new.
- **Marks a person do not contact:** any Hiring holder, with a note.
- **Lifts the mark:** a master or a dev alone.
- A training account, a digital twin and an archived account write nothing: the four fences are applied at the foot, and the loader holds them itself.

## The bed

`npm run test:pg:license-roll-finds` (`supabase/tests/license_roll_finds/10_finds.sql`, on `scripts/sql-beds.txt`). It loads a list of eight rows as a dev, a dry run and then the write. It checks a find as a holder, tries each write a holder may not make, sets and lifts a do not contact mark, and presses Leave off. Every name, number, company and link in it is made up.

## Applying it

`supabase db push`, once the file is on `main`. Then regenerate `src/types/database.ts` and the dev seat's catalog. Nothing reads or writes the tables until the screen and the dev seat's pair ship. **No find of a real person is loaded by this file or by its push.** The first load waits on the person's own yes.
