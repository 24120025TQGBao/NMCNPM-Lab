# DB15a nguồn dữ liệu và khẩu phần

Migration: [`202611280002_recipe_provenance.sql`](../supabase/migrations/202611280002_recipe_provenance.sql). Trạng thái ngày 28/11/2026: đã kiểm thử PostgreSQL local; người phụ trách đã chạy trên Supabase và gửi kết quả xác nhận đủ 11 cột đúng kiểu, nullable và mặc định. Kết quả cột không tự chứng minh dữ liệu cũ được bảo toàn; phần đó đã kiểm thử local.

## Cột và mặc định

Thêm các cột sau vào cả `mon_an` và `cong_thuc`:

| Cột | Kiểu và mặc định | Quy tắc |
|---|---|---|
| `nguon` | text DEFAULT NULL | NULL hoặc chuỗi khác rỗng |
| `url_nguon` | text DEFAULT NULL | NULL hoặc URL HTTP/HTTPS không chứa khoảng trắng |
| `giay_phep` | text DEFAULT NULL | NULL hoặc chuỗi khác rỗng; NULL không phải cho phép công bố |
| `ngay_thu_thap` | timestamptz DEFAULT NULL | Thời điểm thu thập thực tế; không tự đặt ngày migration cho dữ liệu cũ |
| `trang_thai_du_lieu` | text NOT NULL DEFAULT CHUA_RA_SOAT | CHUA_RA_SOAT, CAN_BO_SUNG, DA_RA_SOAT |

`cong_thuc.servings` là integer DEFAULT NULL, CHECK > 0 khi có giá trị. Dữ liệu cũ giữ NULL. `thoi_gian_phut` được dùng lại; chưa thêm độ khó hoặc loại nguồn trong DB15a.

Miền trạng thái là đề xuất triển khai từ bản thiết kế DB15, cần PO03 xác nhận trước khi áp dụng lên Supabase chung. Trạng thái này mô tả rà soát dữ liệu, không thay ACTIVE/HIDDEN/DELETED, COMPLETE/INCOMPLETE hoặc trạng thái xử lý DB20; không được dùng để khẳng định an toàn hoặc quyền công bố.

Nguồn công thức độc lập với nguồn món; không tự kế thừa khi tạo công thức. Đường chuẩn hóa TV4 cần truyền nguồn, URL và thời gian thực tế. Các cột nullable giữ tương thích dữ liệu nhập tay và các lệnh insert cũ.

## Quyền và triển khai

Migration không cấp thêm quyền, không thay RLS/trigger hiện tại. Các cột mới chịu quyền trên bảng hiện có; người có quyền ghi công thức vẫn có thể ghi metadata của công thức theo quyền hiện tại. DA_RA_SOAT không phải nhãn phê duyệt được bảo vệ riêng cho admin. Nếu PO yêu cầu nhãn chỉ admin được đặt, cần thêm quy tắc kiểm soát cột trước khi dùng nó cho nghiệp vụ đó.

Sau khi PO chốt phạm vi, lưu backup, kiểm tra DB đích chưa có các cột mới và chạy riêng file migration một lần trong Supabase SQL Editor. File có BEGIN/COMMIT và không dùng chỉ thị psql. Cột đã tồn tại sẽ làm migration dừng thay vì tự chấp nhận kiểu/ràng buộc khác. Nếu transaction thất bại, ROLLBACK trước khi sửa nguyên nhân và chạy lại. Không chạy toàn bộ `apply.sql` trên DB đang sử dụng.

`apply.sql` đã thêm migration ở cuối cho môi trường thử nghiệm có baseline. Migration không UPDATE, xóa hay đổi ID của hàng cũ; chưa thêm liên kết tới `app_private.du_lieu_tho`.

## Kiểm chứng

Chỉ trên PostgreSQL trống dùng một lần, bằng tài khoản kiểm thử có quyền superuser:

```sh
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/recipe_provenance.sql
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/requirements.sql
```

Hai bộ đã chạy thành công trên database local `db15a_20261128_test4`. Bộ DB15a dựng nền đến DB20, chèn dữ liệu trước migration, so sánh toàn bộ giá trị cũ gồm ID, COMPLETE, thời gian, vai trò, lượng và bước nấu, rồi kiểm tra mặc định, ghi metadata, múi giờ, nguồn món/công thức độc lập, input sai và quyền khách. Fixture bổ sung quyền service-role ghi hai bảng để mô phỏng backend tin cậy; đây là quyền trong test, không phải thay đổi ACL của migration.

Nghiệm thu Supabase vẫn cần chạy migration đã duyệt trên môi trường đích, đối chiếu metadata, kiểm tra luồng tạo/đọc công thức và xác nhận cấu hình quyền thực tế.
