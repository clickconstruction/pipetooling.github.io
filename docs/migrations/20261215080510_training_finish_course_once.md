# 20261215080510_training_finish_course_once.sql (2026-12-15, v2.9781)

Adds a SECURITY INVOKER function for the signed-in learner. A new hand-in supplies a UUID for the existing training_passes primary key. The client sends the previous pass ID, including null for a first pass. A transaction advisory lock serializes this function for each learner and course. The function then reads the latest pass by passed_at and ID, both descending. An identical retry of the current pass returns its original day, even after midnight. A newer pass or a changed retake date returns PT409 so the page reloads the record. A new check based on the latest pass can still renew it. Changed answers, another identity or a changed retake rule cannot reuse it.

The original function remains for older clients. The new client requires this function before release and never falls back to an insert with a new ID. Regenerate types after an authorized migration push.
