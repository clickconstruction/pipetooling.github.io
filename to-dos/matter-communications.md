---
name: Private Legal Desk communications for a standalone job
number: 515
group: ready
status: built 2026-12-14 (v2.9767), both migrations on prod · left, verify the restricted archive and finish connector coverage
summary: Preserve selected mail and texts on a restricted internal review without tagging the job or disclosing a thread to a firm.
next: Verify applied access and source coverage. Extend native provider pagination, large Drive transfers and page extraction under the same authorization.
size: L
blocker: Each source needs its own authorization. A partial search must show the gaps.
---

# Review a job without collecting every project for the payer

The reviewer starts from one Pipeline job and explicitly adds any related change. Keep the review separate from Collections, billing and referrals. Preserve each source version. Promote only selected copies to private evidence. A public job tag is a separate decision.

## Delivery and verification

1. Legal and Platform own intake, scope, source grants and revocation. Check an unrelated job for the same payer stays out and no new packet, firm access or accounting entry appears.
2. Communications and Design own discovery and the archive. Test duplicate messages, failed pages, quoted replies and one attachment. Use the [operator guide](../docs/dev-mcp/MATTER_REVIEW.md).
3. Quality owns synthetic checks in scripts/tests/matterArchive and the React render tests. Check the deployed version independently of the merge.
4. Platform owns native provider changes, larger transfers and account-specific gaps. Legal owns document extraction quality and separate review of any derivative or proposed release. Keep unverified sources visible as gaps.
