# Sprint 3 — Bàn giao Frontend

**Người ghi:** Linh Le (FE + SM) | **Nền:** `linh/sprint3-base` = `origin/huong/sprint3` (`981f562`) + merge `origin/fix/ui` (không conflict)
**Contract:** `docs/api.md` mục 8 trên `huong/sprint3`. Chỉ sửa trong `frontend/`.

## 1. Cần backend sửa

| # | Vấn đề | Ảnh hưởng FE | Người nên sửa |
|---|---|---|---|
| 1 | **BE19** (`feat/post-interactions`): reaction chỉ nhận `{ "value": "like" \| null }`, không có `dislike`. Response `{ my_reaction, like_count }`, không có `dislike_count` (contract 8.7 có cả hai). | FE17 chỉ làm nút Thích. Mapper chịu được khi thiếu `dislike_count`. | Châu |
| 2 | **BE19**: không có `GET /api/posts/:id/comments` (contract 8.5). | `comments.list` chạy mock. | Châu |
| 3 | **BE19**: `POST /api/posts/:id/comments` không nhận `parent_id`. Response không có `parent_id`; có thêm `edited_at`. | Trả lời bình luận chạy mock. FE vẫn gửi `parent_id` khi có. | Châu |
| 4 | **BE19**: thêm `POST /api/posts/:id/share` (trả `share_count`, `share_url`), không có trong contract. | FE17 gọi khi đã đăng nhập; cần bổ sung vào `docs/api.md`. | Châu, Hương (contract) |
| 5 | **BE19**: migration đặt sai thư mục `supabase/migrations/supabase/migrations/202612070001_post_interactions.sql`. | Không ảnh hưởng FE. | Châu |
| 6 | Chưa có API danh sách nhóm dị ứng (bảng `nhom_di_ung(ma_nhom, slug, ten_nhom)`). Đề xuất `GET /api/allergy-groups` công khai, trả `[{ id, slug, name }]`. | FE13, FE14 cần để hiện ô chọn; chạy mock. | Hương hoặc Châu |
| 7 | `unknown_allergy_ingredient_ids` (BE18) chỉ có ID, không có tên nguyên liệu. | Cảnh báo hiển thị được nhưng không nêu tên nguyên liệu. Cân nhắc trả kèm tên. | Châu |
| 8 | `GET /api/admin/reports` không trả ID tác giả của nội dung bị báo cáo. Với `POST` lấy qua `GET /api/posts/:id` → `author.id`; với `COMMENT` chưa có cách. | Nút "Khóa tác giả" bị vô hiệu với báo cáo `COMMENT`. Đề xuất thêm `target_author_id`. | Hương |
| 9 | Chưa có API liệt kê tài khoản bị khóa. | FE16 thêm ô "Mở khóa theo mã" (nhập UUID + lý do). | Hương |
| 10 | Giới hạn độ sâu bình luận (PO03 mục 4) vẫn mở. FE giả định tối đa 3 cấp. | Cần cả nhóm chốt. | Cả nhóm |
| 11 | Sau khi `RESOLVED` một báo cáo `POST`, bài bị ẩn nên `GET /api/posts/:id` trả 404 và FE không còn lấy được `author.id` để khóa tác giả. Đề xuất `target_author_id` (cùng #8) để khóa được cả sau khi ẩn. | FE16: nút "Khóa tác giả" chỉ ở báo cáo `PENDING`; admin phải khóa trước khi ẩn bài. | Hương |
| 12 | `PUT /api/admin/reports/:id/resolution` chưa nói rõ hành vi khi **một đích có nhiều báo cáo**: `RESOLVED` có xử lý luôn các báo cáo `PENDING` khác cùng đích không, và báo cáo còn lại sẽ trả gì (404?). **Cần Hương xác nhận và ghi vào contract.** | FE16 không giả định: chỉ cập nhật dòng vừa xử lý. Khi `RESOLVED` trả 404, FE giữ dòng và hiện "Nội dung có thể đã bị ẩn bởi báo cáo khác. Hãy chọn Bỏ qua."; khi `DISMISSED` trả 404 thì tải lại danh sách. | Hương |

**Phía frontend đã có sẵn nhưng lệch contract (sẽ sửa ở các phase sau):** `mapReport` đọc `excerpt`, `report_count`, `resolution{...}` mà contract không có (contract trả `reporter_id`, `resolved_by`, `resolved_at`, `resolution_reason`); `services/admin.js` còn `hideContent` và mock `/admin/content/:type/:id/hide` theo giả định cũ.

## 2. Phần còn chạy mock

| Phần | Service | Lý do | Gỡ mock khi |
|---|---|---|---|
| Danh sách nhóm dị ứng | `allergyGroups.list` (Phase 3) | Chưa có endpoint (#6) | Có `GET /api/allergy-groups` |
| Danh sách bình luận | `comments.list` (Phase 4) | Chưa có endpoint (#2) | BE19 thêm `GET` comments |
| Bình luận trả lời (`parent_id`) | `comments.create` (Phase 4) | BE19 bỏ qua `parent_id` (#3) | BE19 nhận `parent_id` |
| Không thích | — | Chưa hỗ trợ (#1) | BE19 thêm `dislike` |

Mock chỉ bật khi `DEV && VITE_USE_MOCK === 'true'`; bản build production loại bỏ code mock.

## 3. Kết quả kiểm tra từng task

### Phase 0 — Nền (07/12/2026)

Chạy trong `frontend/` sau `npm ci`:

| Lệnh | Kết quả gốc trên `linh/sprint3-base` |
|---|---|
| `npm run lint` | 0 lỗi, 4 cảnh báo có sẵn (`useIngredientSearch.js:21`, `IngredientPicker.jsx:26`, `useDishSuggestions.js:69`: set-state-in-effect; `SuggestSessionContext.jsx:24`: only-export-components) |
| `npm test` | 29 file, **238 test pass**, 0 fail |
| `npm run build` | Thành công; cảnh báo chunk `index-*.js` 668.87 kB (> 500 kB) có sẵn |

Hiện trạng đã đọc, ảnh hưởng tới các phase sau:
- Menu người dùng (`app/UserMenu.jsx`) **đã có** link "Quản trị" chỉ hiện khi `vai_tro === 'ADMIN'`; chưa có link hồ sơ.
- `RequireAuth`/`RequireRole` đã dùng `withRedirect`; `guards.test.jsx` chưa có ca query string, chưa có `useRequireMember()`.
- `PostDetailPage` chưa có reaction, bình luận, báo cáo, chia sẻ. `mapPostBase` đã đọc `like_count`, `dislike_count`, `comment_count`, `my_reaction`.
- Router: `/admin/reports` còn `wip(...)`; chưa có `/me/profile`.
- Mock server đã có các route reaction/comments/reports/admin theo giả định cũ, cần chỉnh theo contract ở Phase 2 và 4.

Các mục Phase 1 trở đi sẽ được điền khi làm.

### Phase 2 — FE16 (KAN-272), nhánh `linh/fe16-admin` (từ `linh/sprint3-base`)

**Đã làm:**
- `services/admin.js`: bỏ `hideContent`; thêm `resolveReport(id, { decision, reason })` (`PUT /api/admin/reports/:id/resolution`) và `setUserStatus(userId, { status, reason })` (`PUT /api/admin/users/:id/status`); `listReports` giữ nguyên đường dẫn.
- `mapReport` theo contract 8.3 (`id, targetType, targetId, reason, status, reporterId, resolvedBy, resolvedAt, resolutionReason, createdAt`); thêm `mapModerationResult`. Không còn `excerpt`, `reportCount`, `resolution` ở bất kỳ chỗ nào.
- Mock: seed đổi sang shape contract (có thêm báo cáo `DISMISSED`); 3 route đúng contract; xóa route `/admin/content/:type/:id/hide`; trùng báo cáo trả `409 REPORT_ALREADY_EXISTS`. Mock coi mọi người đã đăng nhập là admin (thử 403 bằng `__citrusMock.failNext(403)`).
- Trang `features/admin/AdminReportsPage.jsx` (route `/admin/reports`, trong `RequireRole`), `ReasonDialog.jsx`, `UnlockAccountForm.jsx`, `adminErrors.js`; chuỗi trong `i18n/vi.js` mục `admin`.

**Hành vi (theo yêu cầu):**
- Bộ lọc Chờ xử lý (mặc định) / Tất cả / Đã xử lý / Đã bỏ qua; phân trang theo `meta.total`.
- Báo cáo không có excerpt: `POST` chỉ hiện link `/posts/:id`, `COMMENT` chỉ hiện mã bình luận.
- Đang lọc "Chờ xử lý": xử lý xong thì bỏ dòng và giảm `total`. Nếu trang hết dòng mà còn báo cáo ở trang khác thì tải lại (lùi trang nếu cần). Bộ lọc khác: cập nhật trạng thái, thời điểm và lý do ngay tại dòng.
- Hộp thoại bắt buộc nhập lý do; **cả hai nút bị vô hiệu khi đang gửi**, có khóa chống gửi hai lần, Escape không đóng khi đang gửi.
- Khóa tác giả (chỉ báo cáo `POST`, `PENDING`): lấy `author.id` qua `posts.get`; `COMMENT` thì nút vô hiệu kèm chú thích. Chặn khóa chính mình ở giao diện, 400 từ server hiện thông báo rõ.
- Lỗi: 400 theo trường `reason` (hoặc thông báo chung); 401 chuyển `/login?redirectTo=/admin/reports`; 403 "không có quyền"; 404 khi xử lý báo cáo thì báo "đã được xử lý hoặc không còn" và tải lại danh sách; 500 khi xử lý báo cáo "hãy thử lại".
- **Khóa hoặc mở khóa bị 500: hiện "Chưa đồng bộ xong, hãy gửi lại."**, giữ hộp thoại, nút bật lại, **không tự thử lại** (theo contract 8.3 admin gửi lại cùng yêu cầu là hoàn tất).
- Mở khóa: ô "Mở khóa tài khoản theo mã" (UUID + lý do → `ACTIVE`), vì contract chưa có API liệt kê tài khoản bị khóa (mục 1 #9).

**Giới hạn đã biết:** xem mục 1 #8, #11, #12. `PUT .../resolution` chỉ trả `{ id, status }` nên dòng cập nhật tại chỗ để `resolvedBy = null` (đến khi tải lại).

**Kết quả `lint/test/build` (so với gốc Phase 0):** lint 0 lỗi, cùng 4 cảnh báo; test 30 file, **279 pass** (gốc 29 file, 238); build OK, bản production không chứa mock. Chưa chụp ảnh. Để chụp: cần **backend đang chạy** (trang đăng nhập gọi `GET /api/me` để lấy hồ sơ, không có thì không vào được) và đăng nhập bằng tài khoản có `nguoi_dung.vai_tro = 'ADMIN'`; sau đó chạy `VITE_USE_MOCK=true npm run dev` để dữ liệu báo cáo lấy từ mock (mock coi mọi người đã đăng nhập là admin, nhưng `RequireRole` vẫn đọc `vai_tro` từ `/api/me` thật).
