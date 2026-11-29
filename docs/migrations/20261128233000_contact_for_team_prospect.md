# 20261128233000_contact_for_team_prospect.sql (2026-11-28, v2.8789)

A candidate on the Hiring board gets a Messages thread from their card (punch list #450, PR 9). One function, no table, no fence call. It ships alone: no client names it yet, so it is pushed once it is on `main`, and the press that calls it merges after the push.

## What it does

`contact_for_team_prospect(p_team_prospect_id uuid) RETURNS uuid`, `contact_for_prospect`'s shape (`20261028220000`) for a Hiring board row:

1. Refuses in words anyone signed out, anyone outside the office team (`gc_office_team()`, the contacts' own policy), a candidate that is not there, and anyone who may not work the card (`user_can_work_team_prospect`: a dev, a holder of the Hiring board, or someone the card's column is shared with).
2. Answers the contact on the row (`contacts.team_prospect_id`, one per row by `contacts_team_prospect_once`) when it holds the number and the address the card has: a read, which a training account and a digital twin may do.
3. Otherwise refuses a training account and a twin in words (a definer passes the house fences), makes the contact when there is none (kind `candidate`, as `contacts_kind_record` gives a Hiring board row, named after the card), and puts the card's number and address on it as channels where missing (`contact_channels_once`, `ON CONFLICT DO NOTHING`).

`SECURITY DEFINER`, owned by `postgres`. Every role is named: `anon` cannot run it; `authenticated` and the service role can.

A deleted card leaves the thread, as it did: the trigger `contacts_keep_thread` (`20261013180000`) turns the contact into a number nobody has named and keeps the name.

## The bed

`contact-for-team-prospect` (`npm run test:pg:contact-for-team-prospect`, `supabase/tests/contact_for_team_prospect/`) runs each refusal in its words, the make, a second press, a column share on its own column and on another, a training account and a twin before and after the make, a card with nothing on file, a contact a stranger's text made gaining the card's number, and a card deleted. The migration is applied twice and must change nothing the second time.

## Verify

After the push, as the dev: `read_rows contacts` filtered by `team_prospect_id` on a ZZ Test candidate shows no row. Once the press has shipped, **Open their thread** on that card makes one row of kind `candidate` named after the card, and `read_rows contact_channels` by that `contact_id` shows the card's number; a second press adds nothing.

**Applied** to prod by 2026-11-28: `npm run check:migration-drift` read 1,516 versions applied against 1,516 files on `origin/main`, this version among them (read in the docs pass after #10146); types regenerated in #10159, and the press that calls it is v2.8794.
