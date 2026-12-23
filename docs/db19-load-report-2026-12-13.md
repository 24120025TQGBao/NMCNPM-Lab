# DB19 (KAN-280) — Báo cáo cho QA07 và PO

**Ngày 13/12/2026 · Trạng thái: chờ đầu vào.** Đã kiểm tra schema v2 và phân quyền trên PostgreSQL local và đối chiếu database chung ở chế độ chỉ đọc. Chưa chạy được script DB14 với dataset DA07 chuẩn hóa từ DA04b vì chưa tìm thấy hai đầu vào. Đối chiếu Supabase chưa thấy dấu vết một đợt nạp DA07.

## Số liệu lần nạp DA07

| Chỉ số | Kết quả | Lý do |
| --- | --- | --- |
| Bản ghi đầu vào | Chưa xác định | Chưa có bản bàn giao DA07 hoặc commit/hash để xác định tập nạp. |
| Bản ghi do lần chạy DB19 này nạp | 0 | Script DB14 chưa được chạy. |
| Bản ghi bỏ qua | Chưa đo | Chưa có lần nạp để phân loại trùng, hàng đã có hoặc hàng ngoài phạm vi. |
| Lỗi theo bản ghi | Chưa đo | Chưa có lần nạp. Hai đầu vào còn thiếu là trở ngại ở cấp tác vụ. |

## Đối chiếu nhánh và đầu vào

| Nguồn | Kết quả đối chiếu |
| --- | --- |
| `origin/db@46f05a4`, DB16 tại `6495e46` | Có migration bảo mật, từ điển schema v2 và bộ test. `supabase/seed.sql` chỉ tạo 5 món mẫu và không nạp quan hệ công thức/nguyên liệu. [DB16](https://github.com/24120025TQGBao/NMCNPM-Lab/commit/6495e4692587cb99b2225ee6b640ddf38ead13e5) |
| PR #49 `5d422c1` | Có baseline và migrations `202612100001`–`202612100005`. Dùng đúng mốc ticket để kiểm tra local. [Mốc baseline](https://github.com/24120025TQGBao/NMCNPM-Lab/commit/5d422c1) |
| `origin/crawler@0782c74` | Báo cáo DA05 ghi 10 lượt thử, lưu 5 bản ghi raw và bỏ qua 5 URL đã có. Đích là `app_private.du_lieu_tho`. [Báo cáo crawler DA05](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/0782c74e77fc1c634c5fd80f8634182989066340/backend/scripts/crawler/reports/da05-report.json) |
| `origin/hien/QA07@3a2d2d5` | 15/15 ca matching dùng các công thức đã có. Báo cáo QA07 ghi rõ lần kiểm chứng chỉ đọc và việc bàn giao dữ liệu DA07/DB19 được theo dõi riêng. [Báo cáo QA07](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/3a2d2d5fe8212dcc2c9cffdbf673ec9228364616/docs/qa07-owner-review-2026-12-11.md) |

Đã fetch `origin` và rà soát nhánh, đầu PR, tag `sprint2-release`, lịch sử Git và các stash local. Tìm kiếm issue/PR trên GitHub chỉ trả về PR QA07 liên quan. Jira trả HTTP 404 cho DA07 với quyền đọc hiện tại, nên chưa xác minh được tệp đính kèm ở đó.

## Đối chiếu Supabase ngày 13/12/2026

Truy vấn trên project `zccymzcmljwqurdgfvul` lúc 22:38 (UTC+7) trong transaction `READ ONLY`. Chỉ ghi số tổng hợp vào báo cáo. Mốc đối chiếu là danh sách ID món trong audit QA07 ngày 09/12 và số tổng hợp trong báo cáo tích hợp Sprint 3 ngày 10/12. [Audit QA07](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/3a2d2d5fe8212dcc2c9cffdbf673ec9228364616/docs/qa07-provenance-audit-2026-12-09.json) · [Báo cáo tích hợp Sprint 3](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/3187da405da1272655daa5dfd4cb867dd0ee4b48/docs/sprint3-final-readiness.md)

| Dữ liệu | Mốc trước | Supabase ngày 13/12 |
| --- | ---: | --- |
| Món | 72 | 72, khớp đủ 72 ID món ACTIVE với audit ngày 09/12. Cả 72 có `nguon`, `url_nguon` và `ngay_thu_thap`, giống mẫu trường có giá trị ở lần audit trước. `giay_phep` vẫn `NULL` ở cả 72. |
| Công thức | 90 | 92. Hai công thức được tạo ngày 11/12 đều thuộc món đã có trong audit, đều gắn với bài đăng công thức của cùng tác giả và đều có bốn trường nguồn `NULL`. Cả 92 công thức hiện chưa có metadata nguồn. |
| Nguyên liệu | 296 | 297. |
| Ánh xạ dị ứng | 350 (75 chưa rõ) | 351 (76 chưa rõ). |
| Dữ liệu raw | 10 | 10 URL riêng biệt, tất cả ở trạng thái `CHUA_CHUAN_HOA`. Ngày thu thập mới nhất là 30/11. |

Hai công thức mới có dấu vết của bài đăng cộng đồng. Số liệu hiện có chưa cho thấy đợt nạp DA07. Vẫn cần revision dataset hoặc log nạp để xác minh một lần nạp do người khác chạy, nhất là nếu lần nạp chỉ cập nhật các hàng đã tồn tại.

## Kết quả PostgreSQL local

Chạy trên PostgreSQL 18.6, trong ba database riêng. Hai bộ test từ nhánh `db` chạy trên database rỗng của từng bộ. Baseline PR #49 dùng Auth giả lập tối thiểu và chạy qua cả năm migration.

| Kiểm tra | Kết quả |
| --- | --- |
| [`recipe_provenance.sql`](../supabase/tests/recipe_provenance.sql) | PASS. So sánh hàng cũ trước/sau migration bằng `EXCEPT ALL`. Xác nhận metadata nguồn của món và công thức được lưu riêng, timestamp thu thập được giữ đúng, `giay_phep` chưa biết được giữ `NULL`. |
| [`schema_v2_security.sql`](../supabase/tests/schema_v2_security.sql), gồm kiểm thử DB15 | PASS. Khách và thành viên thường bị giới hạn theo vai trò. Chủ công thức sửa được nội dung thuộc quyền nhưng không tự duyệt hoặc đổi nguồn tuyển chọn. Quản trị viên hoạt động có quyền duyệt, tài khoản bị khóa bị từ chối. |
| [`db19_pr49_preflight.sql`](../supabase/tests/db19_pr49_preflight.sql) | 13/13 phép thử với fixture local. Từ chối tên nguyên liệu trùng sau chuẩn hóa, cặp công thức/nguyên liệu trùng, khóa ngoại mồ côi và dấu dị ứng sai. Khách chỉ thấy món/công thức đang hoạt động trong fixture, khách không thêm được món và thành viên thường không ghi được ánh xạ dị ứng. Đếm lại sau `ROLLBACK` cho kết quả 0 hàng fixture trên cả 5 bảng được kiểm tra. |

Trên baseline PR #49, nguyên liệu mới tự có dấu `ma_nhom=NULL, chua_ro=true`. Khi có bộ lọc dị ứng, `recipe_allergy_assessment` trả cả nguyên liệu có dấu chưa rõ lẫn nguyên liệu chưa có dòng ánh xạ trong `unknown_ingredient_ids`. Ánh xạ đã biết vẫn loại công thức khi trùng nhóm dị ứng. Khi trình bày dữ liệu thiếu, dùng cảnh báo **chưa rõ thông tin dị ứng** và tránh khẳng định an toàn.

Kiểm kê quyền trực tiếp trên baseline local phát hiện `anon` và `authenticated` đều được cấp `TRUNCATE` trên 5 bảng kiểm tra (`mon_an`, `cong_thuc`, `ct_nguyen_lieu`, `nguyen_lieu`, `nguyen_lieu_nhom_di_ung`). PostgreSQL không áp RLS cho thao tác toàn bảng này. Ghi nhận cho DB16 rà soát quyền tối thiểu. Phạm vi xác minh là ACL PostgreSQL local. [Tài liệu PostgreSQL về RLS](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)

Để tái lập phần PR #49 trên PostgreSQL thuần, tạo database local rỗng có tên bắt đầu bằng `db19_pr49_`. Dùng phần khởi tạo role và Auth ở sáu dòng đầu của `supabase/tests/fixture.sql` tại `5d422c1`, áp năm file trong `supabase/migrations/` của commit đó theo thứ tự tên file, rồi chạy `db19_pr49_preflight.sql` với `psql -X -v ON_ERROR_STOP=1`. Hai script DB16 và provenance trong bảng trên mỗi script tự dựng fixture và cần một database local rỗng riêng.

## Bằng chứng còn thiếu để nghiệm thu

- Revision của script DB14 và commit hoặc SHA-256 của dataset DA07 chuẩn hóa.
- Log lần nạp trên bản local có dữ liệu nền, gồm số đầu vào/đã nạp/bỏ qua/lỗi theo từng nhóm dữ liệu và lý do từng trường hợp bỏ qua hoặc lỗi. Chạy lại cùng đầu vào để xác minh không tạo bản ghi trùng và đối chiếu các hàng có trước bằng giá trị, không chỉ bằng tổng số.
- Đối chiếu từng bản ghi DA07 với các giá trị nguồn đã có (`nguon`, `url_nguon`, `giay_phep`, `ngay_thu_thap`), cùng số nguyên liệu và công thức bị đánh dấu thiếu thông tin dị ứng. Theo quyết định PO ngày 10/12/2026, giữ nguyên giá trị từ nguồn, để giá trị chưa biết là `NULL` và không tính `giay_phep=NULL` là lỗi nghiệm thu.
