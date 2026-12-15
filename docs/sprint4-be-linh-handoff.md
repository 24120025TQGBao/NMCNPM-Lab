# Bàn giao backend Sprint 4 của Linh

## Lệch giữa contract và schema thật

Đối chiếu [contract chiều 15/12/2026, mục 10.13](api.md#1013-các-câu-hỏi-đã-chốt-1512-bảo) với [baseline SQL](../supabase/migrations/202612100001_hosted_baseline.sql) và các migration tiếp theo. Các số dòng trong bảng thuộc baseline, giống nhau ở `e5b51a3` và `3ed901e`. Chưa kiểm tra Supabase hosted.

### Trạng thái các dòng 4–12 trong mục 10.13 — đã xử lý bằng cách sửa contract

Các quyết định dưới đây giữ nguyên trigger và RLS. Riêng dòng 8 cần Bảo nới CHECK `bai_dang_target` trong DB18. Phase 1 chỉ cập nhật tài liệu. BE21, BE23 và BE24 sẽ triển khai hành vi tương ứng.

| Dòng | Phát hiện ở Phase 0 | Quyết định trong contract |
|---|---|---|
| 4 | `quan_an_exact_unique` chặn trùng hệt tên sau trim, viết thường và tọa độ với quán ACTIVE hoặc HIDDEN (dòng 2131). | Giữ index. Trùng hệt luôn trả `409 RESTAURANT_ALREADY_EXISTS`. Chỉ cảnh báo nghi trùng theo S4-D2 mới được bỏ qua bằng `confirm_not_duplicate: true`. |
| 5 | `guard_write` chặn tác giả thường chuyển bài HIDDEN sang DELETED (dòng 484–548). | Với bài và quán HIDDEN, chủ sửa hoặc xóa nhận `409 POST_NOT_EDITABLE` hoặc `409 RESTAURANT_NOT_EDITABLE`. Người khác nhận 404. Quy tắc này cũng áp dụng cho thực đơn. |
| 6 | `guard_write` cấm thay đổi `cong_thuc.ma_mon` (dòng 484–548). | Khi sửa RECIPE, đổi món trả `400 VALIDATION_ERROR` tại `dish_id`. |
| 7 | `guard_community_payload` chỉ nhận nháp RECIPE (dòng 353–371). | Chỉ lưu nháp RECIPE. Gửi loại khác trả 400. |
| 8 | `guard_write` và RLS chặn xóa cứng bài, RLS ẩn nháp của người khác (dòng 491–493, 2269–2281). | Xóa mềm nháp bằng trạng thái DELETED, trả 204 và loại khỏi danh sách. Nháp của người khác trả 404. DB18 cần cho phép RECIPE thiếu `ma_ct` ở cả DRAFT và DELETED (10.12 mục 6). |
| 9 | [get_public_posts và get_public_post](../supabase/migrations/202612100004_like_dislike.sql#L62) chỉ đọc RECIPE PUBLIC. | Giữ nguyên hai RPC và mặc định RECIPE. BE23 thêm `get_public_reviews` và `get_public_review` cho REVIEW PUBLIC của quán ACTIVE. `type=ALL` trả 400. |
| 10 | RLS `nguoi_dung` giới hạn quyền đọc hồ sơ (dòng 2549, 2557). | `Restaurant.owner` chỉ có `id`. RPC REVIEW dùng `SECURITY DEFINER` để trả `display_name` tác giả, giữ kín email. |
| 11 | [express.json](../backend/src/app.js) giới hạn toàn bộ body ở 100 KB. | Áp dụng giới hạn này cho cả body chứa nháp. BE24 xử lý `entity.too.large` trong [errorHandler](../backend/src/middleware/errorHandler.js) để trả `413 PAYLOAD_TOO_LARGE`. |
| 12 | `gia_da_tra` và `gia_ban` có kiểu `numeric(12,2)` (dòng 67, 272). | `price` và `price_paid` dạng số phải từ 0 đến dưới 10 tỷ đồng, tối đa hai chữ số thập phân. Giá sai trả 400. Có thể bỏ qua `price_paid` hoặc gửi `null`. |

**Phần đã có.** `thuc_don` đã có khóa chính `(ma_quan, ma_mon)`, hai khóa ngoại tới `mon_an` và `quan_an`, giá `numeric(12,2)` và trigger cập nhật `cap_nhat_luc` (dòng 1971, 2079–2081, 2207). RLS cho phép chủ đọc quán HIDDEN và quản lý quán, thực đơn (dòng 2645–2659, 2709–2727). Hàm `owns_restaurant` chỉ xét chủ sở hữu nên BE21 vẫn cần kiểm tra trạng thái quán.

### Việc còn lại ở backend

- Mọi route ghi cần kiểm tra hồ sơ như [getCurrentProfile](../backend/src/services/me.service.js). Tài khoản LOCKED nhận 403, thiếu hồ sơ nhận `409 PROFILE_NOT_FOUND`.
- BE23 cần lưu ý mục 10.6 yêu cầu `type` và `edited_at` cho cả hai loại bài. RPC chi tiết RECIPE hiện chưa trả `sua_luc`. Giữ nguyên RPC theo dòng 9 và ghi nhận phần còn thiếu khi triển khai.
- BE24 cần bổ sung kiểm tra trong [createReport](../backend/src/services/moderation.service.js) để báo cáo nháp trả 404, kể cả khi người gọi đọc được nháp qua RLS.

## Phần đang chờ người khác

- **Xóa mềm nháp (BE24) — đã chuyển cho Bảo qua DB18.** Theo mục 10.12 dòng 6 và 10.13 dòng 8, Bảo cần nới [CHECK bai_dang_target](../supabase/migrations/202612100001_hosted_baseline.sql#L1757) để RECIPE có `ma_ct IS NULL` được ở trạng thái DRAFT hoặc DELETED. PGlite đã xác nhận CHECK hiện tại trả `23514` khi xóa mềm nháp chưa có công thức dù đủ tiêu đề và nội dung. Chờ kiểm tra lại sau khi có migration DB18.
- **Bảo (DB18)** — Phase 0 chưa thấy nhánh DB18 trên remote. Chờ các cột `quan_an.gio_mo_cua`, `mo_ta`, `la_du_lieu_mau`, `bai_dang.so_sao`, ràng buộc sao 1–5 và cách tính điểm từ REVIEW PUBLIC. Hàm `nearby_restaurants` (dòng 1312) mới lọc theo khoảng cách. Chờ `find_duplicate_restaurants` hỗ trợ so tên, trả khoảng cách, độ tương đồng và loại trừ chính quán đang sửa. [Fixture hiện tại](../supabase/tests/fixture.sql) chưa có cột DB18.
- **Bảo (nháp và migration)** — Dòng 1 mục 10.13 vẫn cần nới NOT NULL và CHECK của `bai_dang.tieu_de`, `noi_dung` cho RECIPE DRAFT (dòng 58–70, 1751–1759). Backend không ghi tiêu đề giả. Bảo sẽ duyệt và đánh số SQL tạm của BE23, BE24 khi có.
- **Châu và Bảo** — Bổ sung lần lượt mục 10.10 và 10.11. BE21 và BE22 dùng chung cấu trúc quán, thực đơn ở mục 10.0.
- **Linh** — Duyệt Phase 1 trước khi chuyển sang Phase 2. Phase 3 chờ Linh xác nhận đã có DB18.

## Kết quả kiểm tra từng Phase

Nền Phase 0 ngày 15/12/2026 là `origin/integration/sprint4` tại `e5b51a3c055ee3fbdb60a089bba668676143d317`. Head PR #49 `90d74ff` đã vào nền qua merge `f14eacc` (PR #60). So với `3187da4`, hai migration mới là `202612110001_post_comments_read_reply.sql` và `202612130001_categories_service_role_read.sql`.

Nền chính thức của Phase 1 sau rebase là `origin/integration/sprint4-main-20261215` tại `3ed901eeea9e2f808906bc216181242dcb561267`. Commit handoff `77604a4` sau cherry-pick và rebase là `6e6f37b`. Đã chạy lại `npm run lint && npm test` trên bản sao sạch sau khi xác minh `backend/` và `supabase/` trùng với nền mới.

Theo [INT04](sprint3-closeout-2026-12-15.md#int04-và-các-nhánh), các nhánh Sprint 4 mới của Linh xuất phát từ `integration/sprint4-main-20261215` và mở PR vào nhánh này.

| Phase | Nhánh local | Lint | Vitest | Node test | Tổng |
|---|---|---|---|---|---|
| 0 · Đo nền | `linh/sprint4-be-phase0` | Đạt | 474/474, 24 tệp | 10/10 | 484 đạt, 0 lỗi, 0 bỏ qua |
| 1 · BE20 | `linh/be20-contract` | Đạt | 474/474, 24 tệp | 10/10 | 484 đạt, 0 lỗi, 0 bỏ qua |

Phase 0 chạy `npm ci` rồi `npm run lint && npm test` trong `backend/` của bản sao sạch, với Node.js 22.23.4, npm 10.9.9 và fixture SQL cục bộ. Mỗi lần chạy đều gồm 53 test `posts.test.js` và 12 test `post-interactions-database.test.js`. npm báo 5 lỗ hổng phụ thuộc (1 trung bình, 1 cao, 3 nghiêm trọng). Giữ nguyên lockfile để so sánh các Phase tiếp theo.
