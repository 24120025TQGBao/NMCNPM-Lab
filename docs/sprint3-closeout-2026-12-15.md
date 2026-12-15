# Sprint 3 closeout và nền Sprint 4 — 15/12/2026

## Kết luận nghiệm thu

Code Sprint 3 đã ở main qua #49 → #43; main lúc bắt đầu review là
`e15d0b61eae2ed474a1a7c05001f19c853657573`. Cây file main trùng với nhánh
`huong/sprint3` sau squash #49; không thiếu phần chức năng của các PR đã đóng.
Đây là xác nhận tích hợp code, **chưa phải nghiệm thu hosted toàn Sprint 3**.
Không đổi status/assignee Jira, không chạy migration/crawler/check-db lên hosted,
không thay cấu hình hoặc kích hoạt redeploy Vercel thủ công.

GitHub Actions checks trên main PASS:
[run 49481764160](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/49481764160).
Supabase Preview trên cùng SHA **FAIL**: baseline 001 cố tạo
`app_private.du_lieu_tho` đã tồn tại, SQLSTATE 42P07.
Bảo cần kiểm tra đúng môi trường, lịch sử migration và baseline theo kế hoạch đã duyệt.
Không chạy lại baseline trên DB có dữ liệu, không thêm IF NOT EXISTS để che drift,
không dùng kết quả CI app thay cho nghiệm thu database.

## PR và bằng chứng đối chiếu

Tất cả PR dưới đây được comment dẫn chiếu #49/#43 trước khi đóng, giữ nguyên branch nguồn.

| PR | Kết quả | Căn cứ |
|---|---|---|
| #37 | Đóng, không merge lại | PO03/PRIMARY/profile/admin là tổ tiên của head #49; main giữ contract và sửa mới hơn. |
| #44 | Đóng, không merge lại | UI V7/QA08 có trong #49; QA tích hợp 11/12 thay evidence cũ. |
| #45 | Đóng, không merge lại | BE18 suggestions/match/catalog allergy filtering có trong #49; main giữ batching và test mới. |
| #46 | Đóng, không merge lại | BE19 interaction/read/reply/counts có trong #49; migration cũ lưu legacy, chuỗi hiện hành có 004/008. |
| #47 | Đóng, không merge lại | Head UI V7/QA08 là tổ tiên #49; giữ sửa mới, migration legacy được lưu lại. |
| #48 | Đóng, không merge lại | Patch tối ưu search có trong #49 qua 64f878e; main còn bổ sung allergy filtering và test catalog. |
| #41 | Đóng, bằng chứng được thay thế | Review đủ 4 file: báo cáo/evidence 01/12 và handoff cũ bị thay bởi owner report/case-results/bug register/fixed retest 11/12. Summarizer gắn cứng SHA và số Node test nên không tái sử dụng. |
| #42 | Giữ mở, còn gate DA05/DB20 | Đã merge main vào head crawler, sửa runner CI và bổ sung kiểm thử. Chờ PO duyệt nguồn/điều khoản, owner xác nhận dependency/DB20. NULL giấy phép không phải blocker. |

Các PR #37/#44/#45/#46/#47 có head là tổ tiên
`90d74ff5011a30336b73e1c2553144fc26b40804` (#49).
Các file migration cũ không còn ở active migrations đã chuyển sang
`supabase/legacy-migrations`; không khôi phục chúng vào chuỗi đang chạy.
Code search #48 khác blob main do main bổ sung allergy; không có nghĩa mất chức năng.

## Crawler #42

Head trước review: `0782c74`; merge main: `9c9ac0b`; bản sửa: `6d8d95c`.
[Review chi tiết trên nhánh crawler](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/crawler/docs/da05-integration-review-2026-12-15.md).

Nguyên nhân CI: Vitest thu thập file import `node:test`, các ca Node chạy nhưng
không đăng ký suite Vitest. Script nay exclude **có quote glob** và chạy tất cả Node
tests bằng runner Node. Không bỏ test hoặc làm yếu assertion. Lint/syntax gồm crawler.
Giữ 13 ca cũ, thêm 8 ca CLI và 4 ca dùng parser/robots/stream thật; có test DB20 PGlite
đọc DDL/check/grant/RLS từ baseline, SQL từ crawler, bảo toàn nguồn/URL/time/raw/NULL license,
đọc/đổi trạng thái chuẩn hóa và quyền guest/member/admin/service-role.

Không thay 9 migration. Chống trùng tuần tự theo nguồn/URL; baseline không UNIQUE cho
cặp này nên **không chạy nhiều writer đồng thời**. Báo cáo mặc định ghi đè: owner đặt
đường dẫn riêng từng lượt. Cấu hình nguồn chưa phải bằng chứng PO duyệt; DB20/DB15a–e/DB16
vẫn In Review trên Jira. Không merge #42 khi chưa có xác nhận các gate này.

CI #42 tại `6d8d95c` đã PASS cả push và pull_request:
[49483546275](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/49483546275),
[49483550811](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/49483550811).
GitGuardian và Vercel PASS, Supabase Preview SKIPPED; không xem skipped là DB PASS.

## Kiểm thử local

| Cây file | Backend Vitest | Backend Node | Frontend | Lint / build / syntax |
|---|---:|---:|---:|---|
| main + bản sửa #42 | 475 PASS | 35 PASS (10 dishes + 25 crawler), 0 skip | 536 PASS | PASS; syntax 83 file |
| Sprint 4 chuyển từ main, trước cập nhật tài liệu | 474 PASS | 10 PASS, 0 skip | 541 PASS | PASS |
| Công cụ Sprint 4 | — | DO05 3/3 | — | QA11 Python unittest 6/6 |

Frontend có 4 cảnh báo lint cũ và bundle >500 kB; không có lỗi lint/build.
Backend không có bước transpile: script syntax là build gate theo workflow.
HTTP/API dùng mocks, SQL dùng PGlite cục bộ; không có credentials hosted trong test.
Các test FE25 cần DB thật chưa chạy; không biến chúng thành bằng chứng nghiệm thu dữ liệu.
CI remote của mỗi head mới phải kiểm tra riêng; không gọi local PASS là remote PASS.

## INT04 và các nhánh

- Mốc Sprint 4 cũ: `integration/sprint4` tại
  `e5b51a3c055ee3fbdb60a089bba668676143d317`.
- Lưu mốc nguyên trạng ở `archive/sprint4-before-int04-20261215`.
- Nhánh chính thức mới: `integration/sprint4-main-20261215`, bắt đầu từ main.
- Chỉ chuyển commit bàn giao PO `3187da4`, phần xử lý checklist `40265af`
  (đã gộp trong giải quyết conflict), rồi commit feature của #55–#59 theo đúng thứ tự.
  Không cherry-pick lại 56 commit Sprint 3 trong #60 đã được squash lên main.
- Cây sau chuyển `91890f2` **trùng hoàn toàn** cây Sprint 4 cũ `e5b51a3`.
  Điều này xác nhận giữ đủ FE25, QA10, QA11, DO05, DOC02, migration 008/009
  và mọi sửa tài liệu #60, kể cả quyết định giấy phép NULL/bàn giao Bảo.
- Sau cập nhật tài liệu main, đồng bộ main vào nhánh mới; nhánh cũ nhận merge từ
  nhánh mới để tương thích. Không force push, không xóa nhánh.
- Linh cần xác nhận mọi thành viên đã chuyển nền/nhánh theo KAN-318;
  có nhánh đúng và test PASS chưa đủ để đánh dấu INT04 Done.
- CI Sprint 4 bổ sung chạy DO05 offline 3 ca và QA11 Python unittest 6 ca;
  các lệnh này chỉ dùng fixture, không gọi hệ thống hosted.

## Công việc còn lại theo thành viên

| Người | Phần cần hoàn tất/xác nhận |
|---|---|
| Bảo | Xử lý lỗi Supabase Preview baseline trùng bảng; xác nhận 9 migration/history/drift theo cửa sổ được duyệt, DB15/16/17/20 và DB19 import count/error. Cung cấp chứng cứ crawler raw/normalization/private access bằng tài khoản kỹ thuật. Giữ quyền vận hành hosted/backup/recovery. |
| Châu | Cung cấp robots/điều khoản và PO duyệt nguồn DA05, xác nhận một writer, báo cáo raw/count/error; nghiệm thu DA06/DA07/DA08 và ánh xạ dị ứng với TV3/TV1; xác nhận BE18/BE19 trên DB tương thích. |
| Hiền | Chốt QA08a được PO duyệt, QA07 oracle và QA08 pass/total/bug report; smoke hosted sau DB owner: public 9/9, categories 200, comments/counts, Auth lock/recovery và role regression. QA09 owner review. |
| Linh | Nghiệm thu FE12–FE17, xác nhận chuyển nhánh toàn nhóm INT04, Review/Retrospective SM03. Các kết quả test không tự đóng các gate này. |
| Hương/PO | Review bằng chứng DB/QA và duyệt nghiệm thu INT03/Sprint 3; duyệt nguồn DA05 và phạm vi P1. Main đã có code nhưng không thể suy ra hosted đã đạt. |

## Snapshot backlog Jira đọc ngày 15/12/2026

Query: `project = KAN AND (labels = Sprint3 OR key in (KAN-318,KAN-295,KAN-281)) ORDER BY key`.
Đã đọc hết một trang 37 issue; không đổi trạng thái. Các tài liệu readiness cũ là lịch sử,
bảng này ghi trạng thái Jira tại lần review, không phải đề xuất chuyển Done.

| Issue | Nội dung | Người phụ trách | Trạng thái Jira |
|---|---|---|---|
| [KAN-261](https://nmcnpm1661.atlassian.net/browse/KAN-261) | [BUG][FE09] Thẻ món hiện "Có 0/0 nguyên liệu" khi công thức không có nguyên liệu | Nguyễn Lưu Hương | Idea |
| [KAN-262](https://nmcnpm1661.atlassian.net/browse/KAN-262) | PO03: Chốt phạm vi schema v2 và các quyết định Sprint 3 (mục 3–5) | Nguyễn Lưu Hương | Done |
| [KAN-263](https://nmcnpm1661.atlassian.net/browse/KAN-263) | BE15: Server kiểm tra bài công thức có ít nhất 1 nguyên liệu chính | Nguyễn Lưu Hương | Done |
| [KAN-264](https://nmcnpm1661.atlassian.net/browse/KAN-264) | BE13: API hồ sơ cá nhân và danh sách dị ứng/kiêng kỵ | Nguyễn Lưu Hương | Done |
| [KAN-265](https://nmcnpm1661.atlassian.net/browse/KAN-265) | BE14: Phân quyền vai trò quản trị (middleware) | Nguyễn Lưu Hương | Done |
| [KAN-266](https://nmcnpm1661.atlassian.net/browse/KAN-266) | BE16: API báo cáo, kiểm duyệt, khóa/mở khóa tài khoản | Nguyễn Lưu Hương | Done |
| [KAN-267](https://nmcnpm1661.atlassian.net/browse/KAN-267) | BE17: Cập nhật docs/api.md (contract) cho Sprint 3 | Nguyễn Lưu Hương | Done |
| [KAN-268](https://nmcnpm1661.atlassian.net/browse/KAN-268) | FE12: Form đăng bài có ô tick "nguyên liệu chính" | Linh Le | In Review |
| [KAN-269](https://nmcnpm1661.atlassian.net/browse/KAN-269) | FE13: Trang hồ sơ cá nhân và danh sách dị ứng/kiêng kỵ | Linh Le | In Review |
| [KAN-270](https://nmcnpm1661.atlassian.net/browse/KAN-270) | FE14: Lọc dị ứng cho khách (sessionStorage) và cảnh báo trên thẻ món | Linh Le | In Review |
| [KAN-271](https://nmcnpm1661.atlassian.net/browse/KAN-271) | FE15: Guard route và quay lại đúng trang sau khi đăng nhập | Linh Le | In Review |
| [KAN-272](https://nmcnpm1661.atlassian.net/browse/KAN-272) | FE16: Giao diện quản trị (báo cáo, kiểm duyệt, khóa tài khoản) | Linh Le | In Review |
| [KAN-273](https://nmcnpm1661.atlassian.net/browse/KAN-273) | FE17: Giao diện tương tác bài viết (cảm xúc, bình luận, sao chép liên kết) | Linh Le | In Review |
| [KAN-275](https://nmcnpm1661.atlassian.net/browse/KAN-275) | SM03: Điều phối Scrum Sprint 3, Review và Retrospective | Linh Le | Idea |
| [KAN-276](https://nmcnpm1661.atlassian.net/browse/KAN-276) | DB15: Migration schema v2 (món, dị ứng, hồ sơ, cộng đồng, quản trị, quán) | Bao Thieu | In Review |
| [KAN-277](https://nmcnpm1661.atlassian.net/browse/KAN-277) | DB16: RLS và data dictionary v2 | Bao Thieu | In Review |
| [KAN-278](https://nmcnpm1661.atlassian.net/browse/KAN-278) | DB17: Bảng và RLS cho báo cáo, kiểm duyệt, nhật ký, cảm xúc và bình luận | Bao Thieu | In Review |
| [KAN-280](https://nmcnpm1661.atlassian.net/browse/KAN-280) | DB19: Chạy lại script nạp (DB14) với dữ liệu mới | Bao Thieu | In Progress |
| [KAN-281](https://nmcnpm1661.atlassian.net/browse/KAN-281) | DA05: Crawler lưu dữ liệu thô (HTML/JSON + URL nguồn) | Ngoc Chau Ly | In Review |
| [KAN-282](https://nmcnpm1661.atlassian.net/browse/KAN-282) | DA06: DA04a (demo) nạp tag, vùng miền, cờ tủ bếp, xử lý món 17–18 | Ngoc Chau Ly | In Review |
| [KAN-283](https://nmcnpm1661.atlassian.net/browse/KAN-283) | DA08: Chuẩn hóa tách riêng và ánh xạ nguyên liệu → nhóm dị ứng | Ngoc Chau Ly | In Review |
| [KAN-284](https://nmcnpm1661.atlassian.net/browse/KAN-284) | DA07: DA04b (crawl) theo schema v2, chuẩn hóa, ánh xạ dị ứng | Ngoc Chau Ly | In Review |
| [KAN-285](https://nmcnpm1661.atlassian.net/browse/KAN-285) | BE18: Lọc dị ứng ở /api/suggestions và /api/dishes/match (logic) | Ngoc Chau Ly | In Review |
| [KAN-286](https://nmcnpm1661.atlassian.net/browse/KAN-286) | BE19: API tương tác bài viết (cảm xúc, bình luận, sao chép liên kết) | Ngoc Chau Ly | In Review |
| [KAN-287](https://nmcnpm1661.atlassian.net/browse/KAN-287) | QA07: Kiểm tra dữ liệu, đối chiếu đối sánh nguyên liệu với ca tính tay | Nguyen Ha Minh Hien | To Do |
| [KAN-288](https://nmcnpm1661.atlassian.net/browse/KAN-288) | QA08: Test plan Sprint 3 và kiểm thử lọc dị ứng, phân quyền, tương tác, hồi quy | Nguyen Ha Minh Hien | To Do |
| [KAN-289](https://nmcnpm1661.atlassian.net/browse/KAN-289) | QA09: Dựng khung test frontend (Vitest + RTL) chạy trong CI | Nguyen Ha Minh Hien | In Progress |
| [KAN-290](https://nmcnpm1661.atlassian.net/browse/KAN-290) | DB15a: Cột nguồn và trạng thái dữ liệu cho món/công thức | Bao Thieu | In Review |
| [KAN-291](https://nmcnpm1661.atlassian.net/browse/KAN-291) | DB15b: Bảng nhóm dị ứng, ánh xạ nguyên liệu → nhóm, dị ứng theo hồ sơ | Bao Thieu | In Review |
| [KAN-292](https://nmcnpm1661.atlassian.net/browse/KAN-292) | DB15c: Bảng hồ sơ, sở thích ăn uống và món yêu thích | Bao Thieu | In Review |
| [KAN-293](https://nmcnpm1661.atlassian.net/browse/KAN-293) | DB15d: Bảng cảm xúc, bình luận, bản nháp và chia sẻ (cộng đồng) | Bao Thieu | In Review |
| [KAN-294](https://nmcnpm1661.atlassian.net/browse/KAN-294) | DB15e: Vai trò, báo cáo vi phạm, nhật ký xử lý và trạng thái khóa tài khoản | Bao Thieu | In Review |
| [KAN-295](https://nmcnpm1661.atlassian.net/browse/KAN-295) | DB20: Bảng lưu dữ liệu thô từ crawler (HTML/JSON + URL nguồn) | Bao Thieu | In Review |
| [KAN-296](https://nmcnpm1661.atlassian.net/browse/KAN-296) | INT03: Tích hợp Sprint 3 (mốc giữa sprint và cuối sprint) | Nguyễn Lưu Hương | Idea |
| [KAN-300](https://nmcnpm1661.atlassian.net/browse/KAN-300) | DA08b: Chuẩn hóa và gán nhóm dị ứng cho nguyên liệu mới sau crawl | Ngoc Chau Ly | Idea |
| [KAN-301](https://nmcnpm1661.atlassian.net/browse/KAN-301) | QA08a: Test plan và test case Sprint 3 (viết sớm từ contract) | Nguyen Ha Minh Hien | Idea |
| [KAN-318](https://nmcnpm1661.atlassian.net/browse/KAN-318) | INT04: Chuyển code Sprint 4 sang nhánh mới sau khi Sprint 3 vào main | Linh Le | Idea |

Nguồn gate: [DA05](https://nmcnpm1661.atlassian.net/browse/KAN-281),
[DB20](https://nmcnpm1661.atlassian.net/browse/KAN-295),
[INT03](https://nmcnpm1661.atlassian.net/browse/KAN-296),
[INT04](https://nmcnpm1661.atlassian.net/browse/KAN-318).

