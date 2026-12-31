# Astra finding priorities

The private plan_check helper accepts a priority for each nonempty discrepancy, missing detail and cost note on the same count.
The worker uses resolve, cost or talk for each note independently.
A new note replaces the earlier priority. Unchanged findings survive the pricing pass.
Removing a missing detail after a source update removes its priority too.
Existing unclassified notes remain readable.
No public signatures, permissions, worksheet decisions or prices change.
Replay with bash scripts/astra/test-assisted.sh and install the worker after the database push.
