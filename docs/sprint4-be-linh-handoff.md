# Bàn giao backend Sprint 4 của Linh

## Lệch giữa contract và schema thật

Đối chiếu bản nháp mục 10 ngày 15/12/2026 với [baseline SQL](../supabase/migrations/202612100001_hosted_baseline.sql) và các migration tiếp theo trên `origin/integration/sprint4`. Các số dòng trong bảng thuộc baseline ở SHA `e5b51a3`. Chưa kiểm tra Supabase hosted.

| Mục | Hiện trạng | Tác động |
|---|---|---|
| 10.0–10.2, 10.12 | `quan_an` thiếu `gio_mo_cua`, `mo_ta`, `la_du_lieu_mau`. `bai_dang` thiếu `so_sao` và ràng buộc sao cho REVIEW công khai. Chưa có view hoặc RPC tổng hợp điểm. | Chờ DB18 để xác định tên cột, kiểu, giá trị mặc định và cách lấy điểm. |
| 10.1–10.2, S4-D2 | `nearby_restaurants(latitude, longitude, radius_metres)` chỉ trả khoảng cách `distance_metres` cùng mã, tên và địa chỉ quán ACTIVE (dòng 1312). Chưa có `find_duplicate_restaurants`. Index duy nhất `quan_an_exact_unique` áp dụng cho cả ACTIVE và HIDDEN theo tên đã trim, viết thường và tọa độ (dòng 2131). | Ngay cả khi gửi `confirm_not_duplicate: true`, DB vẫn chặn trùng tuyệt đối. RPC hiện tại thiếu so tên, `similarity` và tham số loại trừ chính quán đang sửa. |
| 10.6–10.7 | [get_public_posts và get_public_post](../supabase/migrations/202612100004_like_dislike.sql#L62) chỉ lấy RECIPE PUBLIC, bắt buộc có công thức và chưa trả `type`, `edited_at`. RLS của `nguoi_dung` giới hạn đọc hồ sơ cho chính chủ hoặc admin (dòng 2549, 2557). | BE23 cần hỗ trợ REVIEW, lọc theo loại trước khi phân trang và ẩn đánh giá của quán đã xóa. Cần cách đọc tên hiển thị công khai của chủ quán và tác giả mà không lộ email. |
| 10.8 | `guard_write` cấm tác giả thường chuyển bài HIDDEN sang DELETED và cấm đổi `cong_thuc.ma_mon` khi UPDATE (dòng 484–548). | Cản xóa bài đã ẩn. Khi sửa RECIPE đổi món cần tính đến ràng buộc này trong giao dịch. |
| 10.9, 10.13 | `bai_dang.tieu_de` và `noi_dung` có cả NOT NULL và CHECK không trống (dòng 58–70, 1751–1759). `guard_community_payload` chỉ nhận RECIPE DRAFT trong `ban_nhap_cong_thuc` (dòng 353–371). | Nháp thiếu tiêu đề hoặc nội dung bị từ chối. Chỉ nới hai cột vẫn chưa lưu được nháp REVIEW. |
| 10.9 | `guard_write` cấm xóa cứng mọi `bai_dang` (dòng 491–493). RLS cũng chặn DELETE (dòng 2269, 2277) và ẩn nháp của người khác với thành viên thường (dòng 2273, 2281). | Cần hỗ trợ xóa hẳn nháp của chính tác giả và phân biệt nháp người khác (403) với nháp không tồn tại (404) mà không trả nội dung. |

**Phần đã có.** `thuc_don` đã có khóa chính `(ma_quan, ma_mon)`, hai khóa ngoại tới `mon_an` và `quan_an`, giá `numeric(12,2)` và trigger cập nhật `cap_nhat_luc` (dòng 1971, 2079–2081, 2207). RLS cho phép chủ đọc quán HIDDEN và quản lý quán, thực đơn (dòng 2645–2659, 2709–2727). Hàm `owns_restaurant` chỉ xét chủ sở hữu nên BE21 vẫn cần kiểm tra trạng thái quán.

**Điểm cần lưu ý ở backend**

- `requireAuth` xác minh token. Các route thành viên cần kiểm tra thêm tài khoản LOCKED và hồ sơ bị thiếu như [getCurrentProfile](../backend/src/services/me.service.js).
- [createReport](../backend/src/services/moderation.service.js) chỉ loại DELETED. Tác giả hoặc admin có thể đọc DRAFT qua RLS nên cần kiểm tra việc từ chối báo cáo nháp ở 10.9.
- [express.json](../backend/src/app.js) giới hạn 100 KB cho toàn bộ body. Mục 10.9 đặt giới hạn cho riêng `data`. Body có thể vượt giới hạn dù `data` hợp lệ. [errorHandler](../backend/src/middleware/errorHandler.js) chưa xử lý riêng lỗi quá dung lượng.
- `gia_da_tra` là `numeric(12,2)`. Mục 10.6 chỉ nêu `price_paid >= 0` hoặc `null`. Cần chốt cách xử lý số vượt phạm vi hoặc có hơn hai chữ số thập phân.

## Phần đang chờ người khác

- **Bảo (DB18)** — Sau `git fetch --all --prune`, không thấy nhánh remote khớp `db18|bao` hay migration Sprint 4 chứa các cột và RPC mới. Chưa có SHA, tên migration hoặc chữ ký hàm DB18 để xác nhận. Cần đối chiếu lại mục 10.12, index trùng tuyệt đối, trigger và RLS nêu trên khi có SQL. [Fixture hiện tại](../supabase/tests/fixture.sql) chưa có cột DB18.
- **Linh** — Duyệt Phase 0 trước Phase 1 và quyết định có thêm ghi chú tại mục 2.4 hay không. Phase 3 chờ Linh xác nhận đã có DB18. Trước BE23 cần thống nhất phạm vi đổi RPC đọc bài dùng chung. Trước BE24 cần chốt giới hạn nháp và phân công thay đổi trigger với Bảo.
- **Châu và Bảo** — Thống nhất cách lấy tên hiển thị và điểm quán cho BE21, BE22 và BE23. Mục 10.10 và 10.11 do từng người phụ trách bổ sung.

## Kết quả kiểm tra từng Phase

Nền ngày 15/12/2026 là `origin/integration/sprint4` tại `e5b51a3c055ee3fbdb60a089bba668676143d317`. Head PR #49 `90d74ff` đã vào nền qua merge `f14eacc` (PR #60). So với `3187da4`, hai migration mới là `202612110001_post_comments_read_reply.sql` và `202612130001_categories_service_role_read.sql`.

| Phase | Nhánh local | Lint | Vitest | Node test | Tổng |
|---|---|---|---|---|---|
| 0 · Đo nền | `linh/sprint4-be-phase0` | Đạt | 474/474, 24 tệp | 10/10 | 484 đạt, 0 lỗi, 0 bỏ qua |

Chạy `npm ci` rồi `npm run lint && npm test` trong `backend/` của bản sao sạch từ cùng SHA, với Node.js 22.23.4, npm 10.9.9 và fixture SQL cục bộ. Kết quả gồm 53 test `posts.test.js` và 12 test `post-interactions-database.test.js`. npm báo 5 lỗ hổng phụ thuộc (1 trung bình, 1 cao, 3 nghiêm trọng). Giữ nguyên lockfile để so sánh các Phase tiếp theo.
