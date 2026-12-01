# QA08 — partial branch verification01/12/2026

Main1652374 unchanged. Tested detached checkout `4389256` of Hương FE PRIMARY branch (contains BE13/14/15/16 + BE17 docs), separately DB branch `3b8fbf6`. No source merges or live Supabase writes. These are two different tested trees, not a certified integrated frontend/backend/database deployment.

| Layer | Result | Scope |
|---|---|---|
| BE candidate Vitest |334 PASS,0 FAIL | Member API mocks + local PostgreSQL business tests |
| BE candidate Node |10 PASS,0 FAIL | backend/src/dishes.test.js, separate runner |
| FE candidate Vitest |234 PASS,0 FAIL | RTL/jsdom including PRIMARY form13 tests and validation8 tests |
| DB candidate |2 Vitest wrappers PASS | Executes full schema-v2 security and DB17 community RLS SQL files; do not call this two SQL assertions |
| Lint |BE/FE no errors | Four inherited FE warnings |
| Build |PASS | Both mock flags false; no feature code changed by QA |

Counts above are test assertions, not official AC totals. See `qa08-partial-evidence-2026-12-01.json` for file/check names and source SHA; summarizer strips absolute worktree paths and does not store tokens. Dependencies reused via local junctions; not clean install CI. No remote CI for new task commit before authorized push.

## Available evidence vs remaining execution

Profile/restrictions routes now exist on member branch (`/api/me/profile`, `/api/me/allergies`); middleware401/403 and moderation routes have member tests; PRIMARY form/backend validation also tested. Candidate-specific regression passes, but does not prove DB migrations deployed or full QA08a AC list accepted. Do not mark C01–C41 all PASS solely from these aggregate counts.

BE17 contract gaps: allergy§8.6 only `/api/dishes` despite BE18 requiring suggestions/match; reaction/share request/response absent; comment depth3 assumption; lock via DB does not necessarily revoke Supabase Auth login/session; best-recipe dataset tie behavior remains a documented mismatch. Known gaps are owner questions, not new Jira tickets or bugs automatically assigned by QA.

## What Hiền/owners must provide next

1. BE18 and BE19 branches + complete contracts; final integration KAN-296 with DB15/16/17 migration versions. Old linh/int03 is Sprint2, not this milestone.
2. Approved QA08a official AC mapping and isolated QA-only USER/ADMIN/LOCKED identities. Never commit credentials. Check live JWT/RLS/lock recovery separately with backend and Auth owner; local mocks cannot certify Supabase Auth login ban.
3. Before live mutation, confirm named QA records and reset procedure. Run POST/PUT profile/report/reaction/lock only on those records; no user-data mutation was performed here.
4. Execute remaining contract cases on final integration and collect per-case evidence, bug ticket/confirmed owner and retest results. PO decides acceptance, QA report stays draft until then.
