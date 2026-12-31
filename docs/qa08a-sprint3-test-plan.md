# QA08a / KAN-301 — test plan nháp29/11/2026

> Revision 11/12: [qa08a-pr49-revision-2026-12-11.md](qa08a-pr49-revision-2026-12-11.md) thay expected lịch sử bằng PO03 D1–D5 và fixed PR49 09928d5. Plan60 case đã có báo cáo QA08 từng case; không tự phê duyệt official AC.

> Revision 09/12: [qa08a-contract-delta-2026-12-09.md](qa08a-contract-delta-2026-12-09.md) cập nhật FE14/BE19 đã có code, thêm C54–C60; tổng 60 case, còn chờ PO/AC review.

> Revision 07/12: [qa08a-contract-delta-2026-12-07.md](qa08a-contract-delta-2026-12-07.md) bổ sung C48–C53 theo PR43/PR45 và thay các blocker cũ đã được gỡ. Tổng 53 case, vẫn cần PO/contract review.

> Cập nhật 06/12: [qa08a-schema-delta-2026-12-06.md](qa08a-schema-delta-2026-12-06.md) bổ sung C42–C47 và ghi nhận schema Supabase đã khác BE13/BE17. Đọc cùng 41 case ngày 01/12; vẫn cần contract đồng bộ và PO duyệt, không dùng các trạng thái lịch sử dưới đây làm hiện trạng.

> Cập nhật01/12: BE17 đã có ở `8969979`, không còn blocked vì chưa có contract. Bản test case endpoint cụ thể là [qa08a-contract-cases-2026-12-01.md](qa08a-contract-cases-2026-12-01.md). Các đoạn TBD dưới đây là bản nháp29/11, được thay thế ở những mục BE17 đã chốt. Vẫn cần PO duyệt, official Sprint3 AC IDs và làm rõ BE18/BE19/độ sâu bình luận.

Base main1652374; product decisions read from origin/huong/feature/PO03-schema-scope-and-sprint3-decision@7ec77b1 docs/sprint3-decisions.md. User attachment contains assignment/dependency descriptions, not full numbered AC. This file maps every decided rule currently available; does NOT claim every official Sprint3 AC is covered. BE17 not found on remote; docs/api.md main remains v2 Sprint2. Contract paths, field names, error envelopes and official AC IDs are TBD until BE17. Jira states/dates are snapshot from attachment, not live board.

## Scope, setup, gates

Guest, active USER, active ADMIN, locked account; isolated QA users and posts, known allergen, unknown classification, known safe-to-filter ingredient (never label medically safe). Test both suggestions and ingredient match. Read-only checks can run automatically when API exists. Writes/reactions/reports/lock actions require QA-only fixtures and authority; do not mutate shared real users. Backend middleware and RLS must both enforce rights; route guard tests alone do not prove authorization.

Entry: BE17 published and PO03 approved rules linked; DB15/16/17 and allergy mappings available; reusable fixtures with IDs/roles/expected known. Exit for plan: official AC→case coverage verified, all contract TBD resolved or explicitly deferred by PO, PO review recorded. QA08 owns execution; every row below is NOT RUN.

| Case | Rule/source | Preconditions and steps | Expected behavior | Contract/AC status |
|---|---|---|---|---|
| S3-QA-001 | PO03§1 PRIMARY | Create/edit with no PRIMARY, then one PRIMARY | Missing PRIMARY rejected400; valid roles stored and returned | Endpoint/body/AC TBD BE17 |
| S3-QA-002 | PO03§1 legacy | Match legacy recipe missing role | Incomplete, never ready | Contract flag TBD |
| S3-QA-003 | PO03§1 best recipe | Two recipes different ratios; then tie dataset/user | Best ratio chosen; tie prefers dataset | DB schema/order TBD |
| S3-QA-004 | PO03§2 public | Guest opens suggestions/match/search/recipes/feed | No forced login; real API usable | Sprint2 regression retained |
| S3-QA-005 | PO03§2 auth | Guest calls protected interaction/profile/report endpoints directly |401; no side effect | Methods/paths TBD |
| S3-QA-006 | PO03§2 admin | USER then ADMIN calls moderation directly | USER403; ADMIN allowed, audit required | BE14/16 TBD |
| S3-QA-007 | PO03§2 identity | Authenticated request attempts another user ID | Identity derives from token; cannot act as another user | Reject/ignore policy TBD |
| S3-QA-008 | PO03§2 redirect | Guest opens protected action, logs in | Returns to same path/query; blocked user denied | UI and auth regression |
| S3-QA-009 | PO03§2.2 guest allergy | Select temporary allergy, navigate/reload same tab, close session | sessionStorage persists within tab session; not profile write | BE17 field TBD |
| S3-QA-010 | PO03§2.2 member allergy | Member has profile allergy; guest override attempted | Uses profile according to contract; no silent override | Precedence TBD |
| S3-QA-011 | BE18 + PO03§3 | Known allergen in PRIMARY/SECONDARY, pantry on/off; both tabs | Dish containing selected allergen excluded | BE18 + DA08 mapping |
| S3-QA-012 | PO03§3 unknown | Dish has ingredient unclassified for allergy group | Dish remains; warning on both tabs; never claims safe | Warning fields/copy TBD |
| S3-QA-013 | PO03§3 copy | Filtered result with known/unknown metadata | Copy limited to “không thấy nguyên liệu bạn đã chọn”; no safety guarantee | UI mapping TBD |
| S3-QA-014 | BE16 reporting | USER submits violation; guest attempts | USER can submit; guest401; owner set from token | Payload/dedupe TBD |
| S3-QA-015 | BE16 moderation | ADMIN resolves report and hides content | Logged; hidden not permanently deleted; public cannot read hidden | BE16/DB17 TBD |
| S3-QA-016 | BE16 locked account | Lock test user, retry login/session protected call; unlock | Locked user denied, unlock restores; audit | Active token policy TBD |
| S3-QA-017 | BE19 reaction | Repeat add/remove and concurrent clicks | One effective reaction; no duplicate count | Idempotency/body TBD |
| S3-QA-018 | PO03§4 comments | Root/reply/reply-to-reply, deleted/hidden parent | Parent reference consistent; valid ownership and visibility | Depth3 only proposed, NOT assertion |
| S3-QA-019 | BE19 share | Member obtains share URL; guest calls protected API | Valid public URL; guest401 for protected share API per task | Direct public viewing remains allowed; endpoint TBD |
| S3-QA-020 | BE14 + DB17 RLS | USER/guest access protected rows through authorized DB client | RLS denies access even outside server UI | QA auth fixtures required |
| S3-QA-021 | all async UI | Delayed/out-of-order responses and500 on affected screens | Loading/error/retry; no stale allergy/profile state overwrite | Feature implementation TBD |
| S3-QA-022 | Sprint1–2 regression | Auth, feed, create post, suggestions, matching, catalog, FE11 | Existing contracts remain; changed role validation tracked explicitly | On final S3 integration SHA |
| S3-QA-023 | DA07/DB19 | Count labeled dishes; verify source provenance fields |≥30; nguon/url_nguon/giay_phep/ngay_thu_thap present | QA07 data gate |

Out of scope: no Playwright implementation in QA09; restaurant full map/menu beyond PO03 foundation. Comment depth3 and schema column proposals are not accepted decisions. Old Sprint2 origin/linh/int03@9f8a6cb is NOT Sprint3 integration KAN-296.

## Manual next steps for Hiền

1. Obtain BE17 commit/PR from Hương; compare docs/api.md to this matrix. Fill exact method/path/body/error and official AC ID per case; add cases for any missing AC.
2. Ask PO for canonical Sprint3 AC list and depth decision; do not infer it from this provisional numbering. Record approval link/time/revision; no approval has been sent or claimed here.
3. Confirm DB/DA fixture and QA accounts via owners. For mutation tests, agree QA-only targets and restoration, including locked-account recovery.
4. Send plan revision to PO for review; after push authorization open draft until contract/coverage review complete. Link execution evidence in QA08 rather than marking this draft test plan as passed behavior.
