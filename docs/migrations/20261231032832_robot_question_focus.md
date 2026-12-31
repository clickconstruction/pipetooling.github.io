# Optional drawing locations for a verified question

The worker returns up to 16 suggested regions with the question. Each has an exact question phrase, a printed sheet, a one-based PDF page, a drawing or note role and integer x, y, w and h in thousandths of the full page from the top left.
The private validator rebuilds only permitted fields. The existing question object carries them into the owner's answer history. No backfill, new public signature, new table or new grant.
On the question_plan path, focus=1 asks for the array in place of true after the existing access, file and exact question checks. Repeated identical answers get an empty array. Legacy callers still receive true.
Clients verify the printed ID against the page and render crops locally. Unknown locations fall back to text matches or browsing. Neither coordinates nor plan bytes go in the team list.
Apply after merge, then install the reviewed worker for future turns. Old clients and old workers remain compatible. Check with scripts/astra/test-assisted.sh.
