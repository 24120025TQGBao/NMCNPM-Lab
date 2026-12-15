# Kế hoạch migration Sprint 3 — đề nghị PO quyết định GO/NO-GO

> Cập nhật 15/12/2026: code #49 đã vào main qua squash #43. Xem [báo cáo closeout hiện tại](sprint3-closeout-2026-12-15.md) về PR đã đóng, CI, lỗi Supabase Preview và các gate nghiệm thu còn lại. Nội dung và trạng thái kiểm tra bên dưới là bằng chứng lịch sử, không xác nhận hosted đã đạt.

Ngày 10/12/2026. Project đích duy nhất: `zccymzcmljwqurdgfvul`. **Trạng thái hosted: NO-GO.** Theo quyết định PO mới, Bảo là DB owner phụ trách toàn bộ backup, migration hosted, bảo trì và recovery; Hương chỉ bàn giao code/bằng chứng. Sprint 4 bắt đầu trên branch tạm `integration/sprint4` từ head Sprint 3 `09928d5`, không phải bản production. Chưa ghi database chung, đánh dấu baseline applied, merge PR #49 hoặc mua tài nguyên. [Hướng dẫn bàn giao](sprint3-db-owner-handoff.md).

## Chứng cứ đã có và gate thiếu

- [Manifest catalog tại commit archive cố định](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/fda2058afbd3b0d1f384ce6dd138c7b37d8896c3/docs/sprint3-hosted-schema-manifest.json) ghi 47 relation, 49 function, 226 policy trong `public`/`app_private`; lịch sử migration hosted có 0 hàng. [Audit 11 nhóm](../supabase/tests/audit_hosted_baseline.py) PASS trên baseline local. Hai version cũ `202611300001` được chuyển vào `supabase/legacy-migrations/`.
- Database local Supabase/Postgres 17.12 chưa link project thật đã áp `001`–`006`, chạy API/JWT, SQL test và security advisor PASS. `006` bật `security_invoker` cho view công thức, giữ nguyên cột/grant.
- **Đã có rehearsal chuỗi cuối trên bản sao hosted, vẫn NO-GO.** `pg_dump` 17.12 qua Session Pooler đã tạo full archive mã hóa ngoài repo; restore local giữ owner/ACL, schema diff chỉ có dấu ngoặc thừa của constraint tọa độ giữa PG 17.11/17.12 và được chuẩn hóa cụ thể. Bản restore mới chạy `002`–`006` + `20261210131208_secure_post_recipe_rpc.sql` với timeout 5s/60s, SQL postflight, row counts, test RPC và Security Advisor PASS; rollback `005→002` sau `007` giữ dữ liệu synthetic và guard bảo mật. Bản mã hóa đã được lưu tại `~/it/nmcnpm/th/backup` và checksum tại đích PASS. [Checklist](sprint3-go-nogo-checklist.md) ghi các gate còn thiếu. Không lặp lại backup/restore/rehearsal đã PASS trừ khi drift hoặc thay đổi có ảnh hưởng đến kết quả; preflight ngắn tại cửa sổ vẫn cần. Script backup hiện ưu tiên direct IPv6 cho lần chạy sau; archive hiện có được tạo qua Session Pooler.

## Điều kiện cho bản sao thật và backup

1. DB owner cung cấp phiên `pg_dump` chỉ đọc tới đúng project qua direct hoặc session pooler (không dùng transaction pooler), hoặc một bản dump tương đương do PO kiểm soát. Kiểm tra `pg_dump --version` không cũ hơn server, host/project ref, TLS và quyền SELECT trên `public`, `app_private`, dependency `auth` và các schema liên quan. Không ghi credential vào lệnh/log/PR/Jira.
2. Dump format custom gồm schema, dữ liệu, sequence, trigger, constraint, RLS, ACL, function, dependency cần thiết; `pg_dump --schema-only` riêng để diff. Backup phải mã hóa ở nơi PO kiểm soát ngoài repo, giới hạn người đọc, ghi timestamp/PG version/SHA-256. Xác nhận phạm vi schema do Supabase quản lý; restore vào local tách biệt đã chuẩn bị roles/extensions, không ghi đè mù quáng schema hệ thống. `pg_restore --list` chỉ là kiểm tra phụ; restore hoàn tất và kiểm kê dữ liệu mới là gate.
3. Bản copy không có outbound email/webhook/job và không dùng cấu hình production. Tạo tài khoản thử riêng, không giả danh người dùng thật. Sau nghiệm thu, DB owner xóa bản sao và backup theo thời hạn PO chốt; lưu biên bản xóa/checksum, không đưa dữ liệu nhạy cảm vào báo cáo.
4. Chạy [diff schema dump](../supabase/tests/compare_schema_dumps.py) bằng cùng phiên bản/cùng tùy chọn `pg_dump` trên hosted và baseline local, song song audit catalog 11 nhóm. Diff giữ DDL/ACL/RLS; mọi khác biệt do owner, version hoặc schema hệ thống phải được giải thích cụ thể. Drift nghiệp vụ hoặc bảo mật chưa giải thích là NO-GO.
5. Trên bản restore thật, xác minh history rỗng, đánh dấu `001` applied **chỉ ở bản copy**, chạy tuần tự các bước 002–009 theo bảng bên dưới, ghi thời lượng/timestamp/row counts và chạy API/JWT, QA, Security Advisor, diff sau áp. Tạo bản copy thứ hai để rehearsal rollback trước/sau dữ liệu mới.

## Preflight và dừng writer

Trước cửa sổ, DB owner xác nhận checksum dump, schema fingerprint, extension, auth FK, 10 hàng `app_private.du_lieu_tho`, số hàng user/restriction/reaction/report, trạng thái history và version migration duy nhất. Dùng [script preflight](../supabase/tests/sprint3_preflight.py) để kiểm tra tên/version; truy vấn history phải xử lý trường hợp schema/table chưa tồn tại. Chụp kết quả vào kho chứng cứ riêng, không lộ PII. Chạy [snapshot số hàng](../supabase/tests/sprint3_counts.sql) trước/sau từng bước và [so sánh tự động](../supabase/tests/compare_sprint3_counts.py); đối chiếu riêng backfill profile sau `002` và giá trị LIKE cũ sau `004`.

Ngừng backend mutation API và RPC ghi trực tiếp từ frontend; dừng Auth signup và background job/cron/crawler, tạm ngưng quyền ghi thủ công của thành viên theo điều phối DB owner. Cần chứng minh cơ chế dừng writer thực tế, gồm client còn phiên cũ có thể gọi Supabase trực tiếp. Kiểm tra `pg_stat_activity` không còn transaction ghi kéo dài và không có lock cản DDL. PO dự kiến cửa sổ 60 phút, đề xuất `lock_timeout=5s`, `statement_timeout=60s`; chỉ dùng sau khi chuỗi cuối PASS trên copy với cùng timeout và kiểm tra lock hosted tại cửa sổ. Nếu timeout, lock chờ, drift hoặc writer tái xuất hiện: dừng ở migration hiện tại, không tiếp tục bước sau.

## Thứ tự triển khai sau khi các điều kiện GO đạt

| Bước | Thao tác | Ảnh hưởng dữ liệu/ứng dụng |
|---|---|---|
| 0 | Backup, restore rehearsal, preflight, khóa writer, GO | Không ghi DB chung trước GO. |
| 1 | Đánh dấu `202612100001_hosted_baseline` applied bằng CLI trên đúng project | Chỉ ghi migration metadata; **không chạy DDL baseline**. |
| 2 | `202612100002_be13_profile_allergy.sql` | Backfill hồ sơ trống, giữ `han_che_an_uong` canonical và mọi hàng cũ. |
| 3 | `202612100003_resolve_reports.sql` | Thay RPC D2; không sửa báo cáo cũ. |
| 4 | `202612100004_like_dislike.sql` | Thêm loại phản ứng, reaction cũ thành LIKE; giữ wrapper boolean cũ cho backend đang chạy, text RPC cho bản mới. DISLIKE không bị đọc thành LIKE bởi wrapper. |
| 5 | `202612100005_match_recipe_priority.sql` | Thay thứ tự RPC công thức, ưu tiên điểm khớp rồi dataset khi hòa. |
| 6 | `20261210044605_secure_recipe_view.sql` | View dùng quyền caller để không vượt RLS công thức. |
| 7 | `20261210131208_secure_post_recipe_rpc.sql` | Chặn lời gọi RPC trực tiếp đăng công thức không có PRIMARY/role sai; thu hồi EXECUTE của function chỉ dùng cho Auth trigger. |
| 8 | `202612110001_post_comments_read_reply.sql` | Bổ sung RPC đọc bình luận và tạo reply; giữ chữ ký tạo bình luận 2 tham số cho client cũ, chữ ký 3 tham số yêu cầu parent rõ ràng. Không ghi lại reaction hoặc RPC số đếm của bước 4. |
| 9 | `202612130001_categories_service_role_read.sql` | Cấp `service_role` quyền SELECT trên hai cột `nhom_tt` và `gia_tri` của `public.thuoc_tinh_mon` cho GET `/api/dishes/categories` (KAN-297). |

Chuỗi hiện hành gồm **9 migration**. Bằng chứng rehearsal trên bản sao hosted ngày 10/12 chỉ bao phủ đến bước 7. Script `sprint3-rehearse-copy.sh` chạy đến bước 9 và kiểm tra cuối chuỗi bằng `supabase/tests/sprint3_post_interactions_contract.sql`. Kiểm tra này bao gồm chữ ký và quyền RPC, tham số parent bắt buộc, số đếm tương tác, tổng bình luận và quyền đọc danh mục. Chạy SQL với `ON_ERROR_STOP=1` sau chuỗi đầy đủ. Khi chưa có bài RECIPE công khai, SQL bỏ qua kiểm tra số đếm theo hàng. Cần một bài công khai để xác nhận kết quả qua API.

Bước 9 dùng nguyên file từ `db` tại `46f05a4`. Với DB đã nhận bản sửa, đối chiếu lịch sử migration và quyền thực tế trước khi triển khai. Không chạy lại baseline hoặc nạp cả hai chuỗi SQL trên cùng DB. Sau triển khai, xác nhận số đếm trên bảng tin và chi tiết, đọc bình luận và kiểm tra danh mục trả 200 với các cặp mã và tên hợp lệ.

Mỗi file tự chứa transaction; chạy từng file, `ON_ERROR_STOP=1`, ghi version sau từng bước, dừng ngay lỗi đầu tiên. Migrations gửi `NOTIFY pgrst, 'reload schema'`; xác minh endpoint RPC thực sự trả kết quả. Sau `004`, backend cũ gọi `p_liked` và backend mới gọi `p_value` đều phải PASS qua PostgREST. Sau `007`, lời gọi trực tiếp `create_post_with_recipe` không PRIMARY phải bị từ chối, lời gọi hợp lệ vẫn thành công và signup vẫn tạo profile. Triển khai backend/frontend mới, rồi mở writer khi QA/API/JWT PASS. Chỉ thu hồi overload boolean bằng migration sau, khi kiểm kê client cũ đã hết.

## Xác minh tự động và bảo mật

[Truy vấn snapshot](../supabase/tests/sprint3_postflight.sql) so row counts theo bảng, migration versions, grants/RLS, function signatures, view `security_invoker` và invariant: user/restriction/DB20/report không giảm; profile bằng user; reaction giữ số hàng và các hàng cũ là LIKE. Kết quả được đối chiếu trước/sau từng bước, không chỉ cuối chuỗi. Kiểm thử guest, hai member và admin riêng bằng JWT: không đọc/ghi hồ sơ hoặc hạn chế người khác; guest không gọi RPC riêng; member không duyệt báo cáo; bài HIDDEN không nhận reaction; bảng private không lộ; D2 hai admin đồng thời; D4 tie-break. Chạy Security Advisor và kiểm tra EXECUTE của function SECURITY DEFINER; exception public RPC phải có mục đích nghiệp vụ và kiểm thử cụ thể.

## Rollback

[Script rollback riêng](../supabase/rollback/) được thử local theo thứ tự ngược `005→004→003→002`, cả trước và sau dữ liệu mới. `002` thu hồi BE13 write RPC nhưng giữ bảng/hồ sơ/dị ứng; `003` khôi phục RPC D2 cũ, không đảo quyết định moderation/audit; `004` thu hồi text RPC và giữ boolean wrapper, **giữ DISLIKE**; `005` khôi phục D4 cũ. `006` và `007` là bản sửa bảo mật forward-only; không hạ `security_invoker` hoặc mở lại RPC đăng bài thiếu PRIMARY khi rollback tương thích. Migration history đã ghi không tự xóa vì schema/data vẫn tồn tại; migration tiếp theo phải tính từ version đã áp. Khi dữ liệu đã phát sinh, không restore đè database chung; dừng writer, bảo toàn delta và xin PO quyết định. Rehearsal chuỗi cuối trên bản sao thật vẫn là gate bắt buộc.

## GO/NO-GO cho PO

GO chỉ khi Bảo xác nhận custody backup mã hóa + restore thật, schema dump/catalog diff không drift, rehearsal chuỗi cuối và rollback trên copy thật, thời lượng/timeout/cửa sổ, dừng writer, smoke JWT/security/QA, CI và người trực vận hành. Các bằng chứng backup/restore/rehearsal đã PASS được tái sử dụng nếu không có thay đổi làm mất hiệu lực. PO quyết định nghiệm thu; Bảo điều phối GO/NO-GO vận hành tại cửa sổ. Thiếu điều kiện an toàn bắt buộc: NO-GO hosted; PR #49 giữ draft và DB chung chỉ đọc. `giay_phep` chưa xác định có thể NULL, không phải gate độc lập; vẫn giữ nguồn đã có, kiểm tra chất lượng dữ liệu và ánh xạ dị ứng, không bịa dữ liệu.
