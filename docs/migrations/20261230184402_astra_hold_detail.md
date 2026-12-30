# Paused assisted takeoffs

An active lease may report one allowed code with an optional one-based row number.
The private table has row security and no client privileges.
The existing status response checks the run, event, lease, owner and assisted visibility before showing the reason.
A missed check-in has a separate message.
A rejected value, file path or error message never goes into that table.
Existing plan fallback and blind status paths are unchanged.

An estimator can retry an eligible held takeoff once per event.
The action keeps the open shadow, verified count, prior answers, thread and plan digest.
The worker obtains a new lease and compares the PDF again before asking the model.
The request fails closed for a changed source, missing count, new assignment, training, blind work or an old event.
The old worker and client continue to work without this optional detail.
Exercise both migration passes with bash scripts/astra/test-assisted.sh.
