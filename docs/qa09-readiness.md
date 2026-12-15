# QA09 / KAN-289 — 29/11/2026

> Hiện trạng 09/12: [qa09-update-2026-12-09.md](qa09-update-2026-12-09.md). FE14 đã có code; nhánh verification đã thay 3 TODO, 27/27 risk PASS; bản ghép 35/35. Kết quả thuộc các nhánh có dependency, chưa nằm trong code PR framework cũ.

> Hiện trạng 07/12: [qa09-update-2026-12-07.md](qa09-update-2026-12-07.md). BE18 backend đã có code/GET thật đạt; blocker còn lại là component/state dị ứng frontend và xác nhận contract hai tab. Risk vẫn 21 PASS/3TODO, không đếm TODO là đạt.

> Hiện trạng 06/12 ở [qa09-update-2026-12-06.md](qa09-update-2026-12-06.md): main đã cập nhật, bộ risk trên `fix/ui@b95b0a0` đạt 21 test và còn 3 TODO dị ứng; CI bản đã push xanh, bản local mới chưa push.

## Context refresh01/12

BE17 now exists at8969979: unknown warning field `unknown_allergy_ingredient_ids` specified for GET /api/dishes (§8.6). PO03 says warning on BOTH suggestion tabs, but BE17 does not yet specify that field/query for /api/suggestions and /api/dishes/match (BE18 scope). Member FE branch4389256 implements PRIMARY checkbox, not allergy warning UI. Therefore existing three TODOs remain real coverage gaps; do not invent endpoint fields or add a pretend component to turn tests green. Initial framework local suite235 PASS+3TODO remains valid for unchanged QA09 source; not rerun unnecessarily. CI after authorized push had to be checked separately. Main still1652374.

Base main1652374, sprint2-release. Vite/Vitest5 + RTL/jsdom, setup cleanup, test script and GitHub Actions already exist. Reused them without installing competing frameworks or Playwright (E2E deferred Sprint4 by task). Added explicit test:qa09 CI gate, six risk boundary tests, and three allergy TODOs visible in Vitest.

Coverage: adapters existing4 + new weighted/incomplete regression; session existing reducer tests + malformed storage/pantry false/reset; auth existing8 + query redirect/blocked admin. Allergy warning UI and BE17 response fields are absent on main and remote. TODOs are NOT passing feature tests; do not mark QA09 Done until the real component can be rendered and tested. PO03 source7ec77b1 section3 supplies behavior, not HTTP field names. No fabricated allergy endpoint/response or temporary product component was introduced.

## Run locally and remaining manual work

1. Node24 compatible with lockfile; `npm.cmd ci --prefix frontend` (PowerShell: use npm.cmd).
2. `npm.cmd run test:qa09 --prefix frontend`, then `npm.cmd test --prefix frontend`, lint and build. Three TODOs must be listed separately from passes.
3. After BE17/FE allergy implementation is available, replace TODOs with RTL tests through real adapters/session/UI; guest session, unknown warning, no safety claim must be verified on both tabs.
4. After user authorizes push, open draft PR while allergy coverage is missing. Verify GitHub Actions on exact pushed SHA; local pass is not remote CI success. Reviewer/PO confirm completion. No Supabase key or browser E2E needed for this framework task.

Status: framework and three risk groups implemented; fourth risk group blocked by missing feature/contract. Existing framework means the task need not reinstall dependencies. Sprint3 task scope is taken from user attachment; Jira state is snapshot29/11, not live verification.

## Local verification29/11

Risk suite21 PASS +3 TODO; full frontend235 PASS +3 TODO across30 files. Lint no errors, four inherited warnings. Build passes with both mock flags false. Reused local node_modules via junction; not a clean npm ci run. Remote CI for the new revision cannot run until the user approves push; do not claim CI green on an unpublished commit. New dependencies were not required. Scope time kept to framework/unit/RTL preparation, no browser E2E or Supabase operations.
