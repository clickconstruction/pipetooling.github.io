---
name: "Docs: the People page map re-stamped at today's lines"
number: 490
group: ready
flagged: true
status: card only, written 2026-12-07 by run 26's `docs` lane on the person's word (*save it as the first action for the next person*) · nothing started
summary: >
  `docs/PEOPLE_TABS_ARCHITECTURE.md` is the refactor map of `src/pages/People.tsx`. It is stamped
  at `a05cef4c4` (2026-09-25), when the page was 4,700 lines. The page is 3,170 lines now, 75
  commits later, so the map's line numbers point at the wrong code: 87 of them are past the end of
  the file. Its counts are old too: it says 99 `useState` and 36 effects where the page has 59 and
  26. The Calendar page map carried the same stamp and was re-stamped in #11026. This card is the
  People half.
next: Re-stamp the map by the recipe below, in one docs-only PR.
size: M (one docs PR, about an hour or two)
blocker: none
ver: —
opinion: build · docs only, nothing waits on anyone, and every People refactor that trusts the map is misled until it is done
mockup: not required — a docs change, no screen moves
---

# Docs: the People page map re-stamped at today's lines

Written by run 26's `docs` lane at its wind-down. The person's words: *save the People page map as the first action for the next person working on*. It is flagged so it sits at the top of the board.

## What is wrong

`docs/PEOPLE_TABS_ARCHITECTURE.md` says *Line numbers are exact as of a05cef4c4*. That was true on 2026-09-25. Measured on main at `9e29c89715` (2026-12-07):

- `People.tsx` went from 4,700 lines to 3,170. The diff between the two commits is 216 hunks. 2,511 of the old lines still stand, unchanged.
- The map holds about 385 numbers that read as lines of the page. 87 of them are past line 3,170.
- The fact sheet (`npm run map -- src/pages/People.tsx`) gives 59 `useState`, 26 effects, 24 `useMemo`, 14 `useCallback`, 19 `useRef` and 31 custom hooks. The map's Overview and its four-cluster table still count 99 `useState` and 36 effects.
- `a05cef4c4` is written 11 times in the map: the `mapped_at` key, the *exact as of* sentence, the heading *Parent-owned regions (a05cef4c4)* and the links to that heading.
- No file outside the map links to one of its headings, so a renamed heading breaks nothing else. Check again with `grep -rn 'PEOPLE_TABS_ARCHITECTURE.md#' docs AGENTS.md CLAUDE.md src`.

## The recipe (it worked on the Calendar map, #11026)

1. **Branch from `origin/main`** and regenerate the fact sheet: `npm run -s map -- src/pages/People.tsx > /tmp/people.now.txt`.
2. **Shift the numbers by a script, not by hand.** Build an old line to new line map from `git diff -U0 a05cef4c4 HEAD -- src/pages/People.tsx`. A line outside every hunk moves by the running offset, and its text is byte for byte the same (all 2,511 such lines were checked on 2026-12-07). A line inside a hunk was edited or removed: mark it `GONE`. The script that did this for the Calendar map is below.
3. **Shift only numbers that are lines of `People.tsx`.** Leave alone the sizes of other files (*(1,033)*, *(442; 20 props*), prop counts, test counts, `v2.NNNN`, `#NNNN`, pixel sizes, dates and migration stamps. Lines of other files are not shifted by this map either: read each one again in its own file. Decide each number by its context, never by its size. A skip list keyed by the doc's line number was the simplest way.
4. **Anchor every `GONE` end by hand,** on the symbol the map names beside it (`grep -n` in today's page). When a whole region left the page for a component or a hook, say where it went in the sentence that held the range, flip that row's Status, and invent no range. Find the new home with `git log -S'<symbol>' --oneline -- src`.
5. **Count again from the fact sheet:** the Overview's totals, the four-cluster table (`useState`, effects, refs and lines a cluster, which must again add up to the fact sheet's totals; if they cannot, say what is left over), the props of the parent's mounts, and the keys of `PeopleTab`. Sentences of the shape *N `useState` off the fact sheet's total since v2.X* were bookkeeping against the old stamp: fold them into today's plain count and keep the version as history.
6. **Restamp:** `mapped_at`, the *exact as of* sentence, the `purpose:` line's *4,700 lines at a05cef4c4*, the heading and its links all read the new commit.
7. **Prove it with a script:** every `` `symbol` N `` and `` `symbol` a–b `` pair in the map has that symbol on that line, or inside that range, of today's page; every range is in order; none is past the end of the file. On the Calendar map 90 pairs held, and the three flagged were not faults.
8. **Ship docs only:** no version, no release note, no fragment. Run `npm run check:doc-lines` and the six tests a docs-only change runs (`scripts/lib/docsOnlyChange.mjs`), then open the PR and arm it. Delete this card in the same PR.

Keep every history clause (*since v2.9433 …*) with today's line numbers. Never run a formatter on the doc: its lines are long on purpose.

## The line-map script

```python
"""Old line -> new line for one file between a commit and HEAD.

  python3 linemap.py src/pages/People.tsx a05cef4c4 330 3981-4008
"""
import re, subprocess, sys

def sh(*a):
    return subprocess.run(a, capture_output=True, text=True, check=True).stdout

class LineMap:
    def __init__(self, path, old, new='HEAD'):
        self.old_lines = sh('git', 'show', f'{old}:{path}').split('\n')
        self.new_lines = sh('git', 'show', f'{new}:{path}').split('\n')
        diff = sh('git', 'diff', '-U0', old, new, '--', path)
        self.map, o, n = {}, 1, 1
        for m in re.finditer(r'^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@', diff, re.M):
            a, b = int(m.group(1)), int(m.group(2) if m.group(2) is not None else 1)
            c, d = int(m.group(3)), int(m.group(4) if m.group(4) is not None else 1)
            stop = a + 1 if b == 0 else a
            while o < stop:
                self.map[o] = n; o += 1; n += 1
            o += b
            n = (c + 1 if d == 0 else c) + d
        while o <= len(self.old_lines):
            self.map[o] = n; o += 1; n += 1

    def new(self, n):
        return self.map.get(n)

    def near(self, n):
        b = n - 1
        while b > 0 and b not in self.map: b -= 1
        a = n + 1
        while a <= len(self.old_lines) and a not in self.map: a += 1
        return self.map.get(b), self.map.get(a)

if __name__ == '__main__':
    path, old = sys.argv[1], sys.argv[2]
    lm = LineMap(path, old)
    for arg in sys.argv[3:]:
        for n in [int(x) for x in re.split(r'[-–]', arg)]:
            nn = lm.new(n)
            if nn:
                print(f'{n} -> {nn}   | {lm.new_lines[nn - 1].strip()[:100]}')
            else:
                print(f'{n} -> GONE (between {lm.near(n)})   | old: {lm.old_lines[n - 1].strip()[:90]}')
```

A range's start that is `GONE` takes the next surviving line, and its end takes the last surviving line before it. Then check both by eye against the symbol.

## How to verify

- `grep -c a05cef4c4 docs/PEOPLE_TABS_ARCHITECTURE.md` reads 0.
- The proof script of step 7 prints no failure.
- Open five ranges at random in today's `People.tsx` and read that the code there is what the map says.
