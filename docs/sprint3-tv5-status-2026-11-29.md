# TV5 Sprint3 — context and remaining work29/11/2026

> Superseded for current status by [sprint3-tv5-status-2026-12-01.md](sprint3-tv5-status-2026-12-01.md). BE17 and several backend/DB branches now exist; the absence statements below describe29/11 only.

Inputs: newest user attachment1f0ad1fe (task assignments and full direct dependencies); git fetch29/11; main fast-forward1652374; tag sprint2-release; PO03 source branch7ec77b1; db2cfad3b (DB20). All work branches created from main1652374. No remote writes or new PRs: user requires explicit confirmation before push. Commits use existing Nguyễn Hà Minh Hiền identity without coauthor.

| Task | Automatic preparation performed | Ready/manual/blocked |
|---|---|---|
| QA09 KAN-289 | Existing Vitest/RTL/CI reused, six risk regressions added, explicit high-risk CI step |21 risk PASS and235 total PASS;3 allergy TODO. Missing real allergy warning component/BE17 fields; remote CI waits user-approved push |
| QA08a KAN-301 |23 provisional cases from all decided PO03 rules and supplied task AC | BE17 absent on remote; official complete Sprint3 AC list absent. PO must review full official AC mapping after contract available |
| QA07 KAN-287 | Independent arithmetic oracle + GET-only CLI,6 tests PASS, manual fixture/import guide | DA07 reviewed schema-v2 dataset and DB19 load report missing. DB20 raw storage is not DB19 import |
| QA08 KAN-288 | Execution entry/exit gates, dependency checklist and report/manual instructions | QA08a approval, S3 integration KAN-296 and BE14/16/18/19 absent; do not use old S2 linh/int03 as S3 readiness |

QA09 ticket lists no dependencies, but its allergy test coverage depends on a real feature; framework is ready, task acceptance not fully achieved. No fabricated warning component or guessed BE17 payload was added to claim Done. QA08a is useful draft now, not contract-complete or PO-approved. Other members' pending tasks were not implemented on their behalf.

## User's next steps

1. Obtain BE17 PR/SHA from Hương and canonical Sprint3 AC list from PO. Those unlock contract-based QA08a and later allergy RTL tests.
2. Ask DA07/DB19 owners for dataset and import report when ready (03/12 snapshot deadline). Use QA07 guide to build independently reviewed10–15 dish fixtures.
3. Before QA08 execution, obtain S3 integration SHA and isolated QA USER/ADMIN/locked-user credentials through a private channel. No credentials in Markdown or repository.
4. Review local changes then explicitly authorize push. Until then commits stay local, no remote CI or PR creation is claimed. After push incomplete tasks should remain draft; ready state requires actual acceptance evidence.

Known decisions: PRIMARY≥1 on create/edit; best recipe with dataset tie preference; guest temporary allergies in sessionStorage; known allergen excluded, unknown displayed with warning/no safety claim;401 guest/403 unauthorized; moderation hides rather than permanently deletes; comments nested, depth3 not yet approved. PO03 schema columns partly proposed; DB20 now exists despite PO03 text saying raw storage absent—code evidence takes precedence for implementation inventory, not product policy.
