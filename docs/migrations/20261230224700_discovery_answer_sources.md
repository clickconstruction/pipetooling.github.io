# 20261230224700_discovery_answer_sources.sql (2026-12-30, v2.9959)

The private discovery question now stores answer_refs independently of source_refs. Existing answers start with no linked answer sources. The office-only legal_discovery_answer RPC calls the existing revision-checked answer action and validates 1–12 references in the same transaction. Any failure leaves the question open. A respondent may explicitly select a question source again. Duplicate selections within one answer fail. Uncited answers still use legal_discovery_update.

The legal_discovery_questions read keeps sources for the question and adds answer_sources. Both lists use the same permission-aware labels. Neither raw array is returned. The private archive, portal and packet rules are unchanged.

Apply after merge with the linked migration script. Test with the rollback-only supabase/tests/legal_actions/isolated.sql in an empty local database. Keep the updated reader and private columns if rolling the UI back.
