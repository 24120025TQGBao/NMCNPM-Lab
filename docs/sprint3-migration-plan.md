# Kế hoạch migration Sprint 3 — trình PO duyệt

Ngày 10/12/2026. Project đích duy nhất: `zccymzcmljwqurdgfvul`. **Chưa được phép ghi database chung**. Toàn bộ bước triển khai dưới đây chỉ thực hiện sau khi PO duyệt kế hoạch, backup và cửa sổ triển khai. Không tạo Supabase branch, nâng gói hoặc mua tài nguyên.

## Nền đã kiểm toán

- [Manifest schema hiện tại](sprint3-hosted-schema-manifest.json) lấy từ `pg_catalog`/`information_schema` qua Supabase MCP đọc thuần, gồm cột, constraint, index, view, RLS/policy, trigger, RPC hash và grant. Database có 47 relation trong `public`/`app_private`, 49 function, 224 policy `public`; migration history có **0 hàng**.
- `app_private.du_lieu_tho` có 10 hàng DB20. `han_che_an_uong` là bảng hạn chế hiện hữu; không có `han_che_nguyen_lieu`. Archive `app_private.schema_change_archive` có 12 hồ sơ cũ, chỉ gồm ID và timestamp. Hiện `han_che_an_uong` có 0 hàng; thiết kế vẫn bảo toàn mọi hàng nếu dữ liệu thay đổi trước khi triển khai.
- Các file cũ và bản BE13 tham chiếu schema không còn đúng được giữ tại `supabase/legacy-migrations/` để truy vết. Hai tên version `202611300001` không còn trong thư mục migration chạy tự động. [Baseline](../supabase/migrations/202612100001_hosted_baseline.sql) dựng DB local mới từ schema thật; **không chạy baseline trên project thật**.

## Điều kiện trước triển khai

1. PO duyệt bản kế hoạch, thời gian triển khai và cách xử lý nếu backup không làm được. Xác nhận đường kết nối đúng ref; không dùng project khác. Tạm dừng các writer ứng dụng trong cửa sổ triển khai để tránh race và thay đổi schema/data giữa preflight và migration.
2. Lấy backup logic **đầy đủ schema và dữ liệu** bằng `pg_dump -Fc` từ kết nối trực tiếp chỉ đến project đích, lưu ngoài repo ở nơi PO kiểm soát; ghi SHA-256, thời điểm, phiên bản PostgreSQL, số hàng bảng quan trọng và thử `pg_restore --list`. Kiểm thử restore trên database local riêng. Nếu thiếu quyền/kết nối hoặc backup/restore kiểm tra không đạt, **dừng**. Không dùng backup tự động có phí hoặc nâng gói.
3. Đọc lại manifest cùng các truy vấn kiểm tra dưới đây. So sánh đầy đủ object names, định nghĩa constraint/policy, function hash và grant với snapshot. Bất kỳ drift không giải thích được thì dừng, cập nhật baseline/migration và thử local lại.
4. Xác nhận `SELECT count(*) FROM supabase_migrations.schema_migrations` vẫn là 0; mọi version `202612100001`–`005` chưa tồn tại. Kiểm tra duplicate version bằng cách liệt kê file `supabase/migrations`; mọi tên đúng regex `^[0-9]{14}_.+\.sql$` và version duy nhất.

## Thứ tự áp dụng sau khi PO duyệt

| Bước | Thao tác | Ảnh hưởng dữ liệu |
|---|---|---|
| 1 | Đánh dấu `202612100001_hosted_baseline` là **applied** trong Supabase migration history bằng CLI migration repair trên đúng project đã link, sau khi đối chiếu manifest. Không chạy DDL của file này. | Chỉ thêm metadata migration. |
| 2 | Áp `202612100002_be13_profile_allergy.sql`. | Tạo `ho_so_an_uong`, thêm một hồ sơ trống cho mỗi user hiện có; không xóa/đổi `han_che_an_uong`; thêm trigger, RLS, RPC. |
| 3 | Áp `202612100003_resolve_reports.sql`. | Chỉ thay RPC D2; không sửa báo cáo cũ khi migration chạy. |
| 4 | Áp `202612100004_like_dislike.sql`. | Thêm cột `cam_xuc.loai_cam_xuc`, mọi reaction cũ thành `LIKE`; giữ PK hiện hữu `(ma_nd,ma_bai)`; thêm index, thay RPC/list/detail. |
| 5 | Áp `202612100005_match_recipe_priority.sql`. | Chỉ thay RPC chọn công thức; không sửa recipe. |

Mỗi file là một transaction; chạy CLI với dry run/`migration list` trước và dừng ở lỗi đầu tiên. Không chạy lại SQL legacy. Không `db reset` hoặc `db push` trước khi kiểm tra diff chính xác; ưu tiên áp từng migration có log/timestamp trong cửa sổ đã duyệt.

## Xác minh sau mỗi bước

```sql
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
SELECT count(*) FROM public.nguoi_dung;
SELECT count(*) FROM public.ho_so_an_uong;
SELECT count(*) FROM public.han_che_an_uong;
SELECT loai_han_che, count(*) FROM public.han_che_an_uong GROUP BY 1;
SELECT count(*) FROM public.cam_xuc;
SELECT loai_cam_xuc, count(*) FROM public.cam_xuc GROUP BY 1;
SELECT count(*) FROM app_private.du_lieu_tho;
SELECT count(*) FROM public.bao_cao GROUP BY trang_thai;
SELECT proname, pg_get_function_identity_arguments(oid) AS args FROM pg_proc
 WHERE pronamespace='public'::regnamespace AND proname IN
 ('update_own_profile','get_own_allergies','replace_own_allergies','resolve_report',
  'set_post_reaction','match_dishes_v2') ORDER BY 1,2;
SELECT relname, relrowsecurity FROM pg_class
 WHERE relnamespace='public'::regnamespace AND relname IN ('ho_so_an_uong','han_che_an_uong','cam_xuc');
```

Đối chiếu số hàng trước/sau: user, restriction, raw DB20 và báo cáo giữ nguyên; `ho_so_an_uong` bằng số user; reaction giữ số hàng cũ và tất cả giá trị cũ là LIKE. Chạy smoke API/JWT bằng tài khoản thử được PO cho phép: GET/PUT profile, GET/PUT allergy, D2 admin/forbidden member, Like/Dislike/null và kết quả D4; không dùng dữ liệu người dùng thật để mutate. Chạy QA07–QA09 trên bản tích hợp, lưu log, cập nhật Jira/PR theo bằng chứng.

## Rollback và điểm dừng

- Nếu một migration lỗi, transaction đó rollback; không tiếp tục bước sau. Giữ bản backup và log, đối chiếu database ở bước đã thành công.
- Nếu cần quay lại trước khi có dữ liệu mới, khôi phục logic backup lên **môi trường local để kiểm tra**, sau đó lên kế hoạch thao tác reverse riêng trên database chung; PO duyệt thao tác reverse. Không tự restore đè database chung.
- BE13: có thể vô hiệu hóa RPC/trigger mới để quay lại contract cũ; giữ `ho_so_an_uong` và dữ liệu ghi sau triển khai cho đến khi trích xuất/đối chiếu xong. Không `DROP TABLE` khi còn dữ liệu.
- D2/D4: phục hồi định nghĩa RPC cũ từ baseline/backup trong migration đảo chiều có kiểm toán. Like/Dislike: giữ cột và reaction mới; phục hồi RPC boolean cũ chỉ sau khi quyết định cách biểu diễn DISLIKE để không mất dữ liệu. Không tự chuyển DISLIKE thành LIKE hoặc xóa reaction.
- Nếu phát sinh ghi ứng dụng sau triển khai, rollback bằng restore toàn DB có thể làm mất các ghi đó. Dừng writer, trích xuất delta và xin phương án PO trước khi phục hồi.

**Cổng duyệt PO:** chấp thuận cụ thể backup/restore, cửa sổ triển khai, bước đánh dấu baseline và thứ tự `002`–`005`. Cho đến khi có duyệt, PR #49 giữ draft, database chung chỉ đọc.
