# DB20 — dữ liệu thô từ crawler

Migration: [`202611280001_raw_crawler_data.sql`](../supabase/migrations/202611280001_raw_crawler_data.sql).

Tên triển khai là `app_private.du_lieu_tho`, theo schema nội bộ đã có trong repo. Không có FK tới món, công thức hoặc bảng công khai; một URL có thể có nhiều lần thu thập. Không tạo view/RPC công khai cho bảng này.

| Cột | Kiểu / quy ước |
|---|---|
| `id` | bigint identity, khóa chính, tự sinh |
| `nguon` | text bắt buộc, tên/mã nguồn do crawler cung cấp |
| `url_nguon` | text bắt buộc, URL HTTP/HTTPS không chứa khoảng trắng |
| `loai_noi_dung` | `HTML` hoặc `JSON` |
| `noi_dung_tho` | text bắt buộc, giữ nguyên nội dung nhận được, không parse/serialize lại JSON |
| `ngay_thu_thap` | timestamptz, mặc định `now()`; crawler có thể truyền thời gian thực tế |
| `trang_thai_xu_ly` | `CHUA_CHUAN_HOA` mặc định, `DA_CHUAN_HOA`, `LOI` |
| `giay_phep` | text tên/nội dung/URL giấy phép; NULL khi chưa biết, không có nghĩa được phép công bố |

Nội dung không được để trống. JSON được lưu dạng text để bảo toàn dữ liệu thô, kể cả JSON lỗi để DA08 xử lý và đánh dấu `LOI`. Index `(trang_thai_xu_ly, ngay_thu_thap, id)` phục vụ đọc hàng đợi theo thứ tự thu thập.

## Quyền truy cập và tích hợp DA05/DA08

- `anon`: không được cấp quyền bảng/sequence.
- `authenticated`: chỉ người có hồ sơ `ADMIN` và `ACTIVE` được SELECT/INSERT/UPDATE qua RLS. Thành viên thường, admin bị khóa, JWT thiếu định danh không đọc/ghi được. Policy restrictive giữ giới hạn ngay cả khi thêm nhầm policy permissive.
- `service_role`: tài khoản kỹ thuật tin cậy hiện có, được SELECT/INSERT/UPDATE và dùng sequence; BYPASSRLS theo cấu hình Supabase. Không cấp DELETE/TRUNCATE cho các vai trò ứng dụng.
- Không đưa `app_private` vào **Exposed schemas** của Supabase/PostgREST. Quyền USAGE trên schema không tự công khai schema qua REST. Không đưa thông tin kết nối hay service key ra frontend.

DA05/DA08 dùng **kết nối PostgreSQL phía server** với vai trò kỹ thuật; `.from('du_lieu_tho')` trên Supabase REST client không dùng cho bảng nội bộ này. Không bổ sung endpoint công khai chỉ để crawler truy cập. Quản trị dùng kết nối nội bộ có vai trò `authenticated` và định danh JWT do server xác minh, hoặc SQL Editor của quản trị DB.

Ví dụ DA05, dùng tham số bind từ driver PostgreSQL:

```sql
INSERT INTO app_private.du_lieu_tho
  (nguon, url_nguon, loai_noi_dung, noi_dung_tho, giay_phep)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, ngay_thu_thap, trang_thai_xu_ly;
```

Ví dụ DA08 cho một worker:

```sql
SELECT id, nguon, url_nguon, loai_noi_dung, noi_dung_tho, giay_phep
FROM app_private.du_lieu_tho
WHERE trang_thai_xu_ly = 'CHUA_CHUAN_HOA'
ORDER BY ngay_thu_thap, id
LIMIT $1;

UPDATE app_private.du_lieu_tho
SET trang_thai_xu_ly = $2 -- DA_CHUAN_HOA hoặc LOI
WHERE id = $1;
```

Chỉ đánh dấu `DA_CHUAN_HOA` sau khi lưu dữ liệu chuẩn hóa thành công. Nếu chạy nhiều worker, DA08 cần transaction/khóa `FOR UPDATE SKIP LOCKED` để tránh xử lý trùng; DB20 chưa triển khai worker.

## Triển khai và kiểm chứng

Repo chưa có tài liệu xác nhận PO03 hoặc bản schema v2 đóng băng DB15 ngày 26/11. Cần đối chiếu tên bảng/cột với hai đầu việc này trước khi triển khai; không coi migration là bằng chứng các phụ thuộc đã được duyệt. Phụ thuộc SQL trực tiếp là `app_private.is_admin()` từ migration `202611110002_access.sql`.

Trên DB hiện có, chạy riêng migration DB20 bằng SQL Editor/quyền quản trị; chạy lại được và giữ dữ liệu. `supabase/apply.sql` đã thêm DB20 cho DB mới có baseline. Không chạy lại toàn bộ migration nền trên DB đang sử dụng.

Bộ kiểm tra tự dựng fixture và chạy toàn bộ chuỗi migration, sau đó chạy DB20 lần nữa trên dữ liệu đã ghi. Chỉ chạy trên DB trống dùng một lần:

```sh
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/raw_crawler_data.sql
```

Kiểm tra bao gồm ghi HTML/JSON bằng `service_role`, DA08 đọc/đổi trạng thái, giữ nguyên nội dung, mặc định/ràng buộc, quyền admin/thành viên/khách/admin khóa, policy permissive thêm nhầm và không có liên kết FK. Test SQL xác minh bảng không nằm trong schema `public`; cấu hình Exposed schemas và phản hồi HTTP thực tế cần kiểm tra trên môi trường triển khai: OpenAPI public không có `du_lieu_tho`, yêu cầu dùng anon key tới `/rest/v1/du_lieu_tho` hoặc profile `app_private` phải bị từ chối và không trả dữ liệu thô.
