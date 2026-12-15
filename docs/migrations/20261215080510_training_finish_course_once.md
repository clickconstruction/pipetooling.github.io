# 20261215080510_training_finish_course_once.sql (2026-12-15, v2.9781)

Adds a SECURITY INVOKER function for the signed-in learner. A new hand-in supplies a UUID for the existing training_passes primary key. Identical retries return the original recording day, even after midnight. Changed answers, another identity or a changed retake rule cannot reuse it.

The original function remains for older clients. The new client requires this function before release and never falls back to an insert with a new ID. Regenerate types after an authorized migration push.
