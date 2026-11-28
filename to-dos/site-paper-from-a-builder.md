---
name: "A builder makes the paper a site asks for"
number: 451
group: gated
status: asked 2026-11-28 · read in the code the same day, in run 9 · the owner's answer the same day, *Picks stand*, to test secrecy on a site with a hand-written paper now and open this card to connect the builder later · nothing is built
summary: >
  Secrecy on a site asks our own people to sign one paper before a job there opens. The Turn on panel
  takes a paper written by hand in the Contract library, as plain words, a link or a form. The owner
  expects to build that paper in a builder. The app has two builders and neither feeds the panel: a
  paper built from settings is set one job at a time and a site refuses it, and the Document builder's
  Sub NDA is a look-only walk that holds no agreement text. This card joins one of them to a site.
next: The owner's call between the two joins under *The two joins*. The pick written here is the smaller one, which keeps a built paper's words as a paper of plain words. Then a drawing of the press and its window, since no mock-up is drawn yet.
ask: owner · decide · A site signs one fixed wording made in the builder, or each site sets its own levels in the builder?
size: M as a train of three for the first join (S · S · S); the second join is L with a migration
blocker: The owner's call between the two joins. An attorney's read of the wording before a real site is asked to sign it.
opinion: build — the smaller join is client only and stands on what the Contract library and the clause kernel already do
---

# A builder makes the paper a site asks for (#451)

No mock-up is drawn yet. Every name here is made up, and no clause wording goes in the repo.

## The ask

2026-11-28, on turning secrecy on for a real site: "if there is no NDA agreed on, then we need to use the NDA builder to build one. And we need to make sure that works too. And it's smooth for a dev setting it up or a controller setting it up."

## What was found

Read in the code on `main` on 2026-11-28. Check each again on the day.

- **Secrecy on a site** is card #439 (`to-dos/site-nda-for-vendors/README.md`). Its Turn on panel lists the Contract library's papers under **The paper our own people sign** (`src/components/jobs/SiteSecrecy.tsx`, `secrecyPapers` in `src/lib/addresses/siteSecrecy.ts`).
- **A paper built from settings is left out of that list**, and the database refuses one: *… is built from settings, which are set a job at a time. Pick a paper of plain words for a site.* (`site_secrecy_turn_on`, `supabase/migrations/20261127052337_site_secrecy.sql`). This is the Sub NDA builder of card #389 (`to-dos/sub-nda-builder/README.md`): a Contract library entry with a settings list, put together from clauses for one job's picks.
- **The Document builder's Sub NDA** (cards #404 and #416) writes its own table, `document_builders`. It is a dev's alone. Card #416 says it holds no clause wording, and card #389 says of the two: *Nothing joins them yet.*
- **What works today:** a paper written by hand. People → Contracts or Documents → Agreements, **Contract library**, **Add Contract**, a name and a body, **Save**. A dev and a controller can both do it. The panel opens that window in place once PR #10164 is on `main`.

So the sentence in the ask names a road that does not exist. The owner was told on 2026-11-28 and answered *Picks stand* to: *test with a hand-written paper in the Contract library now, and open a card to connect the builder later.*

## The two joins

| | Join 1: keep a built paper's words as a plain paper | Join 2: a site takes a paper built from settings |
|---|---|---|
| What a person does | In the builder of card #389, sets the levels, reads the paper as it comes out, and presses **Keep these words as a paper**. A new Contract library entry holds those words. The site's panel lists it like any paper. | In the site's panel, picks the built paper. The settings walk opens for the site. The site keeps its picks, and every job there carries them. |
| What a site signs | One fixed wording, as it stood on the day it was kept | The clauses for the site's picks, read from the library each time someone opens the paper |
| A later change of a clause | Does not reach the site. That is the rule a site already follows: it keeps the words it had the day it went on. | Reaches the site, as a new version. Everyone signs again. |
| What a GC can be shown | Nothing new. A plain paper is not on a GC's page. | The site's levels in plain words, as a job's are today |
| The attorney's read | The mark stays on the built paper. The kept paper says which revision it was made from. | The rule that holds a real job to a read revision would hold a real site too |
| Spanish | A kept paper is plain words, read in English alone. A second kept paper would be needed for Spanish. | The clauses carry their Spanish, as a job's built paper does |
| Migration | None | One: the site's row keeps picks, typed words, a basis and a revision, and the turn-on and the sync write them onto each job's row |
| Size | M as three PRs (S · S · S) | L (M the ground with its bed · M the panel and the walk for a site · S the guide and the docs) |
| Who can do it | Whoever sets a paper's settings today: a dev, the owner, a controller | The same, and it reaches a site only through the office's four roles |

**The pick: join 1.** A site wants one wording that does not move under the people who signed it, and the site's own rule already says so. It is client only. Join 2 is worth its migration only if a site's levels must differ from site to site and be shown to a GC.

**Not a join:** a press in the Document builder tab that writes its Sub NDA into the library. That builder has no field for an agreement's own sections, so there is nothing to write.

## Where it plugs in

- `src/lib/contracts/assemble.ts` puts a built paper together from its clauses for a set of picks. The settings page's preview and the sample already read it.
- `src/components/settings/SettingsClausesTab.tsx` is the builder's own screen, Settings → Contracts and clauses, where the preview is drawn for any mix.
- `src/components/contracts/ContractBookModal.tsx` adds a library entry by a plain insert, under the table's own policies, which let a dev, the owner, an assistant and a controller write.
- `src/lib/jobs/jobPapers.ts`, `pickablePapers`: a kept paper is plain words with no settings list, so the site's panel and a job's **Add a paper** list it with no change.
- New for join 1: a kernel that turns an assembled paper into a library entry's fields, a name that says where it came from, and the press with its window.

## The plan, join 1

One PR at a time, each with its release note, fragment and guide.

| # | PR | What a person can do after it | Size |
|---|---|---|---|
| 1 | The kernel | Nothing on a screen. A pure function takes a built paper, its picks and its typed words, and answers the entry to keep: a name such as *Job Secrecy Agreement, Elevated, kept Nov 28*, the body, and a line that says which paper and revision it was made from. Tests with made-up clauses. | S |
| 2 | The press | On the preview of Settings → Contracts and clauses, **Keep these words as a paper** opens a small window: the name, the packet, and what is kept. Its button names the act. A blank the mix needs is held, named, with its door. | S |
| 3 | The site's panel | Under *Is the paper not here?* a second press, **Build one from settings**, for whoever may. It opens the builder at its preview and comes back to the panel with the kept paper in the list. The guide says the whole road. | S |

## How to verify

- Kernels first, with made-up names and placeholder words. No clause wording in a test.
- On the live site, ZZ Test rows only: a ZZ Test built paper with two topics, kept as *ZZ Test kept paper*, then picked in the panel of *ZZ Test development* and turned on and off in one sitting. The run-9 sheet for card #439 has the turn-on's own steps (`nda-439-live-test-run9.md`, kept outside the repo).
- At 375 px and 1200 px, in light and in dark.
- Before a real site: an attorney's read of the wording, and the kept paper's line naming the revision that was read.
