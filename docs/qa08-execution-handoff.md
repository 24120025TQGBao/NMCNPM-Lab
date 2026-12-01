# QA08 / KAN-288 — execution preparation29/11/2026

> Cập nhật01/12: BE17/BE13/BE14/BE15/BE16 và FE PRIMARY đã xuất hiện. Xem [qa08-partial-report-2026-12-01.md](qa08-partial-report-2026-12-01.md) và JSON evidence mới. Các trạng thái “absent” bên dưới là snapshot29/11, không phải hiện trạng. Vẫn chưa có BE18/BE19/Sprint3 integration final trên remote.

Base main1652374 (Sprint2 release). No Sprint3 integration branch, BE14/16/18/19 or BE17 code found in latest fetch. INT03 KAN-296 for Sprint3 is a different task from old origin/linh/int03 Sprint2. QA08a plan is prepared on hien/QA08a but not approved or contract-complete. No Sprint3 execution has been claimed.

## Readiness

| Input | Evidence | Effect |
|---|---|---|
| QA08a | provisional cases, BE17/officialAC pending | Cannot claim full coverage |
| INT03 KAN-296 | no new S3 integration on remote | Need stable FE/BE/DB SHA |
| BE14/16 | no S3 implementation; existing UI guard is not server auth proof |401/403/moderation/lock tests wait |
| BE18 | no allergy contract or known/unknown mappings yet | live allergy assertions wait |
| BE19 | no interaction implementation branch | reaction/comments/share tests wait |

## Before execution (manual handoff)

1. Owners provide integration commit, BE17, migration/import report, QA-only USER/ADMIN/locked accounts and reset procedure. Record URLs, schema revision, UTC/local time and dataset hash; never commit passwords or bearer keys.
2. Use approved QA08a revision and official AC coverage. Set both mock flags false for integration; auth/RLS tests need real QA sessions. Existing frontend mocks only prove components.
3. Run automated suites, lint/build then planned API/RTL tests. Scope writes to named QA records. For lock/unlock have separate ADMIN recovery account; do not lock yourself or shared real users.
4. For each case record actual, PASS/FAIL/BLOCKED, evidence file, source SHA and bug link. Bug: severity proposal, owner confirmation, deadline and retest SHA. No Jira tool available in this session; create tickets manually, do not treat local bug IDs as assigned tickets.
5. Run Sprint1–2 regression on final integration (reuse existing tests and prior docs). Mark PRIMARY validation change as intended contract delta; do not require an old test to pass by removing new validation.
6. Aggregate counts without adding unit checks to AC totals. Ask PO to accept final report; only remove draft after execution is complete. Push needs user's separate confirmation.

## Report template (not run)

| Case/official AC | FE/BE/DB SHA | Fixture/user role | Actual | Status | Evidence | Bug/owner/retest |
|---|---|---|---|---|---|---|
| TBD from approved QA08a | TBD | TBD | Not executed | NOT RUN | none | none |

Summary: executed0; pass0; fail0; blocked tests not enumerated until plan approved. Dependency readiness blocked, not a fabricated failing product test. Midpoint02/12 and final06/12 are dates from user attachment, not a monitoring job.
