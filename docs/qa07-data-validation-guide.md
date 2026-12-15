# QA07 / KAN-287 — chuẩn bị29/11/2026

> Hiện hành 11/12: [qa07-owner-review-2026-12-11.md](qa07-owner-review-2026-12-11.md). Đã đối chiếu độc lập 15/15 mẫu trên PR49 09928d5. PO cho phép provenance/license chưa biết là NULL; các yêu cầu lịch sử về đủ bốn trường không còn là blocker cho QA07 này.

> Mới nhất 07/12: [qa07-update-2026-12-07.md](qa07-update-2026-12-07.md). Audit lặp lại vẫn 72 món ACTIVE/0 đủ bốn trường nguồn; chưa có bàn giao DA07/DB19 để nghiệm thu 10–15 ca tính tay.

> Cập nhật mới nhất 06/12: xem [qa07-update-2026-12-06.md](qa07-update-2026-12-06.md). Audit GET-only dữ liệu thật: 72 món ACTIVE, 0 món đủ cả bốn trường nguồn; vẫn chờ DA07/DB19. Nội dung ngày cũ bên dưới là lịch sử.

## Context refresh01/12

DB now3b8fbf6 includes provenance/schema-v2/security migrations and DB17; crawler0782c74 has DA05 raw persistence report (saved5 in that run), not a reviewed DA07 dataset≥30 nor DB19 normalized import report. Therefore final10–15 dish acceptance still waits DA07+DB19. No need recrawl or import shared DB on QA's behalf. Existing independent oracle remains preparation only. Use DB15 provenance report to audit fields, not merely total old dish count. DB security local execution is recorded under QA08 separately; it is not data import acceptance.

main1652374 contains completed Sprint2 QA05 oracle56/API tests and tag correction evidence. Jira description “QA05 chưa đối chiếu được” is stale relative to merged source: five independent recipe25 cases already exist. QA07 is additional 10–15 real dishes with schema-v2 DA07 + DB19 import, not a rename of those old tests. DB branch2cfad3b adds raw crawler DB20 only; it does not prove DA07 or DB19 ready. No new live DA07 data or DB mutations performed in this task.

Prepared independent weighted oracle (PRIMARY2/SECONDARY1, pantry opt-in, canonical missing IDs) and GET-only comparator, default offline. Tests use synthetic fixtures only; never count them as 10–15 real dishes validated. Unknown role is rejected until schema-v2 data and contract are known. Multiple recipe tie dataset preference is decided by PO03, but the runner requires fixture reviewer to independently verify chosen best recipe; it does not infer expected from match response. Q4 excludes pantry-only candidates, allergy filtering may remove dishes; choose eligible dishes and record these preconditions.

## Hiền/TV3/DA07 steps after dependencies ready

1. Request DA07 dataset revision and DB19 successful import report:≥30 labeled dishes, all nguon/url_nguon/giay_phep/ngay_thu_thap present, zero unknown-source records. DB16 schema revision and allergy mapping must be identified. Do not treat old72 dishes as DA07 simply by count.
2. Export public recipe ingredients/role/flags on QA DB only, choose10–15 distinct dish IDs. For every recipe compute independent weight totals, selected ingredient intersection and missing IDs; have reviewer confirm best recipe/tie behavior. Do not use match response as expected.
3. Prepare reviewed-fixtures.json with datasetRef, dbImportRef, sourceSha, cases. Each case: id, dishId, recipeId, reviewedBy, bestRecipeVerified:true, ingredients:[{id,role}], selectedIds:[...], pantryIds:[...], pantry:boolean. IDs and roles come from DB QA, not examples. Add low/partial/full/pantry on/off and incomplete100% cases as applicable; comparator covers ratios/counts/missing only, separately verify readiness/incomplete/visibility/Q4 and allergy policy through approved QA08a.
4. `node --test scripts/qa07-oracle.test.mjs`; offline `node scripts/qa07-check.mjs reviewed-fixtures.json qa07-expected.json`. This does not call API; results NOT RUN.
5. Set QA_API_BASE to backend origin without credentials, then `node scripts/qa07-check.mjs reviewed-fixtures.json qa07-result.json --live`. It only GETs public match. Record actual backend SHA independently; script records provided SHA, does not certify deployment identity.
6. Inspect FAIL/absent candidates; source/order changes may affect best recipe. For product bugs create Jira manually with case, SHA, dataset, expected arithmetic, response, severity proposal and confirmed owner. No Jira tickets created or assigned by the script. Review result with PO before Done.

Current: oracle and runner ready; acceptance blocked by DA07 + DB19. No invented fixture file filled with production-looking IDs. No database import, seed or service-role mutation is authorized by this preparation.
