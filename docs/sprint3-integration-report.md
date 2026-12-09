# Báo cáo tích hợp và nghiệm thu Sprint 3 — 09/12/2026

## Kết luận

**NOT READY FOR SPRINT 4.** Chưa có bản tích hợp trên `main`, chưa kiểm chứng migration trên database của dự án, chưa đối chiếu được toàn bộ issue Sprint 3 từ Jira, và các khoảng cách D2–D5 còn tồn tại. Không bấm Complete/Start Sprint. PO quyết định sau khi có bằng chứng nghiệm thu.

## Phạm vi đã làm và bằng chứng

- Fetch tất cả branch ngày 09/12/2026; working tree ban đầu sạch. `origin/main` là `b253f63`, `huong/sprint3` là `981f562`, PR #37 cũ `7ec77b1` đứng trước Sprint 3 đúng 12 commit. Đã fast-forward nhánh PO03 đến `981f562`, không có conflict. Commit PO03 `091404f` đã push lên remote.
- Cập nhật `docs/api.md` mục 8.1, 8.3, 8.6, bảng lỗi và lịch sử; chốt D1–D5 trong `docs/sprint3-decisions.md`. Phần chưa triển khai được đánh dấu. Sửa bốn adapter frontend để mock chỉ bật khi `DEV` và cờ tường minh `VITE_USE_MOCK_API=true`; `.env.example` mặc định `false`. Thêm `GET /api/allergy-groups` đọc công khai `nhom_di_ung`, chỉ trả ID/slug/tên; test route gồm dữ liệu, rỗng và lỗi database. Danh sách báo cáo đọc tác giả từ đúng bảng POST/COMMENT theo nhóm ID; unit test kiểm tra hai loại cùng ID và báo cáo đã xử lý. GET/PUT dị ứng đọc tên nguyên liệu từ database và trả cùng từng hạn chế, không nhận tên từ body PUT.
- Gate trên nền PO03: backend `npm test` 341 Vitest + 10 Node PASS sau khi thêm route danh mục, tác giả báo cáo và tên nguyên liệu, với quyền loopback; backend `npm run lint` PASS. Frontend sau sửa adapter: `npm test` 237/237 PASS, `npm run lint` PASS (4 warning hiện có), `npm run build` PASS. Lần chạy backend đầu trong sandbox FAIL 298 ca do `listen EPERM 127.0.0.1`; lần chạy lại với loopback PASS. Đây là test mock/fixture, không phải E2E trên Supabase thật.
- GitHub status tại `091404f`: Vercel backend và frontend báo success; không thấy GitHub Actions run qua connector. Chưa smoke test các deployment này.
- Commit sửa bổ sung trên nhánh PO03: `091404f` (D1 và contract), `b872d81` (API danh mục nhóm dị ứng), `747243a` (tác giả đích báo cáo và tên nguyên liệu trong hồ sơ). Không PR nào được merge vào `main` trong lần kiểm kê này.

## PR và dependency

| PR | Head / base lúc kiểm kê | Kết luận |
|---|---|---|
| #37 PO03 | `091404f` / `main` | Đã push nhánh; cần chuyển base sang `huong/sprint3` để tránh lặp #43. GitHub connector từ chối cập nhật metadata PR với HTTP 403 `Resource not accessible by integration`; chưa đổi được base/body. |
| #43 KAN-266/267 | `981f562` / `main` | Chứa chuỗi PO03 → BE17 → BE14 → BE16 → BE13 → BE15. Chưa merge: D2/D3 và migration triển khai chưa đạt. |
| #44 QA08 UI | `287a223` / `main` | Toàn bộ head là tổ tiên của #47; tránh merge hai lần, xác nhận #47 là PR thay thế khi đạt gate. |
| #47 V7 + QA08 | `44f7339` / `huong/sprint3` | Chứa `fix/ui` và #44 theo ancestry; chờ backend/FE Sprint 3 tích hợp và QA retest. |
| #45 BE18 | `8d3f73c` / `main` | Có thêm lọc `/dishes` và search, nhưng chưa chứng minh D4 trên database thật và tên nguyên liệu cảnh báo D5. Cần review logic món nhiều công thức, auth và phân trang sau tích hợp. |
| #46 BE19 | `5fc7802` / `main` | Contract PR chỉ hỗ trợ `like`/`null`, trong khi mục 8.7 hiện có `dislike`; mâu thuẫn nghiệp vụ cần PO chốt trước merge. |
| #42 DA05 | `0782c74` / `main` | Crawler phụ thuộc DB20 và giấy phép/nguồn đã duyệt; chưa chứng minh dữ liệu nạp và QA07 trên bản tích hợp. |
| #48 tìm kiếm | `ee94da1` / `main` | Branch phân kỳ 79 commit từ main, đổi hành vi tìm khi bấm nút; cần rebase/review cùng V7 và API search trước merge. |
| #38 QA09, #39 QA08a, #40 QA07, #41 QA08 | Draft | Giữ draft. Bằng chứng hiện có chạy trên các candidate riêng, chưa nghiệm thu bản tích hợp. |

Branch FE `linh/sprint3-base`, `linh/fe13-profile`, `linh/fe14-allergy-filter`, `linh/fe16-admin`, `linh/fe17-interactions` đã có trên remote nhưng chưa có PR riêng trong danh sách #37–#48. Cần tạo PR đúng task sau khi xác định dependency và giải quyết phần giao nhau. `linh/fe14-allergy-filter` đã có gate mock DEV ở commit `6905c5a`; bản sửa PO03 đồng bộ bốn adapter còn lại ở mức gate. Không tự merge các branch FE vào `main` khi contract/backend chưa đạt.

## Database

`origin/db` có DB15/16/17 và các migration `202611280003_profiles_allergies.sql`, `202611280004_community_foundation.sql`, `202611280005_allergy_queries.sql`, `202611300001_db17_community_security.sql`. Nền `huong/sprint3` có `202611300001_profile_allergy_api.sql`. Hai file cuối trùng version `202611300001`; chưa được giải quyết và không đổi tên file đã áp dụng khi chưa có lịch sử migration thật. Kết nối Supabase hiện chỉ liệt kê project không liên quan `momo-scamdesk`; chưa có quyền project của “Hôm nay ăn gì?”. Chưa xác nhận schema v2, RPC, RLS, grant, DB19/20 hoặc migration đã áp dụng trên môi trường triển khai. Không reset hay ghi database chung.

## Khoảng cách contract và blocker

| Phạm vi | Hiện trạng / việc cần hoàn thành | Phụ trách theo PR |
|---|---|---|
| D1 | Gate production đã sửa trên PO03; cần test production bundle và API thật sau tích hợp. | PO03, FE14 |
| D2 | `resolve_report` hiện xử lý một báo cáo; chưa có giao dịch giải quyết mọi `PENDING` cùng loại/ID, cạnh tranh admin, đích đã ẩn, lỗi 409 và refresh total/phân trang. | #43, DB17, FE16 |
| D3 | Backend `listReports` đã trả `target_author_id` trên nhánh PO03, kể cả bản ghi báo cáo đã xử lý theo unit test. Cần thử đích ẩn trên database thật, tích hợp FE16 và thử khóa/mở khóa trên Auth thật. | #43, FE16 |
| D4 | #45 chưa ở nền tích hợp; cần chứng minh lọc trên bốn route, từng công thức, trước pagination, token sai và RLS thật. | #45, FE14, DB15/16 |
| D5 | `GET /api/allergy-groups` và tên trong restrictions đã có trên nhánh PO03, chưa thử với database dự án. Vẫn thiếu `unknown_allergy_ingredients` và tích hợp FE; UI không được tạo trang danh mục mới. | BE13/BE18, FE14 |
| BE19 | Quy tắc `dislike` trong contract khác PR #46; PO quyết định trước khi sửa hoặc merge. | PO, #46 |
| Jira | Plugin Atlassian chưa cài/kết nối, board không mở được qua web. Không xác định được Sprint ID, toàn bộ issue, assignee, AC hay workflow. | PO cấp kết nối Jira |
| GitHub PR metadata | Đã push code, nhưng kết nối GitHub trả 403 khi sửa base/body PR #37. Chưa đổi metadata; không giả nhận đã cập nhật mô tả PR. | Quyền GitHub integration |

## Ma trận Jira Sprint 3 (chưa đủ dữ liệu)

Các key sau xuất hiện trong PR hoặc contract, **không phải danh sách toàn bộ Sprint 3**. Status Jira, assignee và AC chưa xác minh; không cập nhật Jira hay tự đánh dấu DONE.

| Jira key | Task theo PR/contract | Assignee | Status Jira | PR/commit | Code thực tế | Test | Kết luận |
|---|---|---|---|---|---|---|---|
| KAN-263 | PRIMARY khi đăng bài | Chưa xác minh | Chưa truy cập | #43 / `68f4155` | Có backend + RPC trên nhánh | Fixture PASS, DB thật chưa kiểm | IMPLEMENTED NOT MERGED |
| KAN-264 | Hồ sơ và dị ứng | Chưa xác minh | Chưa truy cập | #43 / `325dd77` | Có API trên nhánh, thiếu D5 | Fixture PASS, DB thật chưa kiểm | PARTIAL |
| KAN-265 | Vai trò và quyền | Chưa xác minh | Chưa truy cập | #43 | Có middleware, RLS phụ thuộc migration | Fixture PASS, DB thật chưa kiểm | IMPLEMENTED NOT MERGED |
| KAN-266 | Kiểm duyệt và khóa tài khoản | Chưa xác minh | Chưa truy cập | #43 | Có route, thiếu D2/D3 | Unit PASS, E2E chưa chạy | PARTIAL |
| KAN-267 | API contract Sprint 3 | Chưa xác minh | Chưa truy cập | #37, #43 | PO03 đã cập nhật D1–D5 trên nhánh | Review tài liệu, chưa ký nhận | IMPLEMENTED NOT MERGED |

## Sprint 4

Chưa lập kế hoạch task/phân công Sprint 4 vì chưa đọc được backlog, epic và Sprint 4 thật trên Jira, cũng chưa đối chiếu hết Sprint 3. Sau khi có quyền Jira: lấy đúng sprint và toàn bộ issue/subtask, đối chiếu AC với commit/test, comment nghiệm thu từng task, trình PO phần chuyển tiếp; chỉ sau đó sắp thứ tự dependency, phân công và gate integration/QA Sprint 4. Không tự chuyển task hoặc bấm Complete/Start Sprint.
