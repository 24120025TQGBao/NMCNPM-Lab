# Kế hoạch migration Sprint 3

> Cập nhật 15/12/2026: code #49 đã vào main qua squash #43. Xem [báo cáo closeout hiện tại](sprint3-closeout-2026-12-15.md) về PR đã đóng, CI, lỗi Supabase Preview và các gate nghiệm thu còn lại. Nội dung và trạng thái kiểm tra bên dưới là bằng chứng lịch sử, không xác nhận hosted đã đạt.

Kế hoạch ban đầu ngày 10/12/2026 áp dụng cho project `zccymzcmljwqurdgfvul`. Trạng thái **NO-GO** của đợt đó được lưu trong phần chứng cứ lịch sử. Khi đối chiếu gần nhất, Supabase chung đã ghi nhận 10 version đến `20261220104123`. Hai bước 11 và 12 trong bảng dưới đây nằm trên nhánh cập nhật. Kiểm tra lại history và schema trước cửa sổ triển khai.

## Chọn cách chạy theo môi trường

- **Database local mới:** chạy toàn bộ file trong `supabase/migrations` theo thứ tự tên, bắt đầu từ `202612100001_hosted_baseline.sql`. Baseline tạo schema ban đầu, gồm cả `app_private.du_lieu_tho`.
- **Supabase chung đã có schema:** đối chiếu tên version và schema thực tế trước khi áp dụng các migration còn thiếu theo thứ tự. Giữ nguyên baseline đã ghi nhận và bảng `app_private.du_lieu_tho`. Nếu phát hiện thiếu marker baseline, version lạ hoặc một bước đã có trong schema nhưng thiếu history, dừng để người phụ trách database đối chiếu trước khi ghi.
- **Bản restore cục bộ:** sau khi đã kiểm tra bản restore và xác nhận marker baseline, chạy `scripts/sprint3-rehearse-copy.sh` theo hướng dẫn bên dưới. Script chỉ nhận history là một đoạn liên tiếp từ baseline và chạy phần còn thiếu.

## Chứng cứ đã có và gate thiếu

- [Manifest catalog tại commit archive cố định](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/fda2058afbd3b0d1f384ce6dd138c7b37d8896c3/docs/sprint3-hosted-schema-manifest.json) ghi 47 relation, 49 function, 226 policy trong `public`/`app_private`; lịch sử migration hosted có 0 hàng. [Audit 11 nhóm](../supabase/tests/audit_hosted_baseline.py) PASS trên baseline local. Hai version cũ `202611300001` được chuyển vào `supabase/legacy-migrations/`.
- Database local Supabase/Postgres 17.12 chưa link project thật đã áp `001`–`006`, chạy API/JWT, SQL test và security advisor PASS. `006` bật `security_invoker` cho view công thức, giữ nguyên cột/grant.
- **Đã có rehearsal chuỗi cuối trên bản sao hosted, vẫn NO-GO.** `pg_dump` 17.12 qua Session Pooler đã tạo full archive mã hóa ngoài repo; restore local giữ owner/ACL, schema diff chỉ có dấu ngoặc thừa của constraint tọa độ giữa PG 17.11/17.12 và được chuẩn hóa cụ thể. Bản restore mới chạy `002`–`006` + `20261210131208_secure_post_recipe_rpc.sql` với timeout 5s/60s, SQL postflight, row counts, test RPC và Security Advisor PASS; rollback `005→002` sau `007` giữ dữ liệu synthetic và guard bảo mật. Bản mã hóa đã được lưu tại `~/it/nmcnpm/th/backup` và checksum tại đích PASS. [Checklist](sprint3-go-nogo-checklist.md) ghi các gate còn thiếu. Script backup hiện ưu tiên direct IPv6 cho lần chạy sau; archive hiện có được tạo qua Session Pooler.

## Điều kiện cho bản sao thật và backup

1. DB owner cung cấp phiên `pg_dump` chỉ đọc tới đúng project qua direct hoặc session pooler (không dùng transaction pooler), hoặc một bản dump tương đương do PO kiểm soát. Kiểm tra `pg_dump --version` không cũ hơn server, host/project ref, TLS và quyền SELECT trên `public`, `app_private`, dependency `auth` và các schema liên quan. Không ghi credential vào lệnh/log/PR/Jira.
2. Dump format custom gồm schema, dữ liệu, sequence, trigger, constraint, RLS, ACL, function, dependency cần thiết; `pg_dump --schema-only` riêng để diff. Backup phải mã hóa ở nơi PO kiểm soát ngoài repo, giới hạn người đọc, ghi timestamp/PG version/SHA-256. Xác nhận phạm vi schema do Supabase quản lý; restore vào local tách biệt đã chuẩn bị roles/extensions, không ghi đè mù quáng schema hệ thống. `pg_restore --list` chỉ là kiểm tra phụ; restore hoàn tất và kiểm kê dữ liệu mới là gate.
3. Bản copy không có outbound email/webhook/job và không dùng cấu hình production. Tạo tài khoản thử riêng, không giả danh người dùng thật. Sau nghiệm thu, DB owner xóa bản sao và backup theo thời hạn PO chốt; lưu biên bản xóa/checksum, không đưa dữ liệu nhạy cảm vào báo cáo.
4. Chạy [diff schema dump](../supabase/tests/compare_schema_dumps.py) bằng cùng phiên bản/cùng tùy chọn `pg_dump` trên hosted và baseline local, song song audit catalog 11 nhóm. Diff giữ DDL/ACL/RLS; mọi khác biệt do owner, version hoặc schema hệ thống phải được giải thích cụ thể. Drift nghiệp vụ hoặc bảo mật chưa giải thích là NO-GO.
5. Trên bản restore thật, đối chiếu history với schema. Với bản sao lịch sử có schema khớp baseline và history rỗng, ghi marker `001` **chỉ ở bản copy** sau khi xác minh. Rehearsal chạy các bước còn thiếu, ghi thời lượng, thời điểm và số hàng. Sau đó chạy API/JWT, QA, Security Advisor và diff schema. Tạo bản copy thứ hai nếu cần rehearsal rollback.

## Preflight và dừng writer

Trước cửa sổ, DB owner xác nhận checksum dump, schema fingerprint, extension, auth FK, số hàng dữ liệu thô, user, restriction, reaction và report, cùng trạng thái history và tính duy nhất của version. [Script preflight](../supabase/tests/sprint3_preflight.py) là kiểm tra cho kế hoạch ban đầu. Chụp kết quả vào kho chứng cứ riêng. Chạy [snapshot số hàng](../supabase/tests/sprint3_counts.sql) trước và sau từng bước rồi [so sánh tự động](../supabase/tests/compare_sprint3_counts.py). Nếu bước 10 còn thiếu, xác nhận trước `cam_xuc` rỗng. Migration dừng nếu bảng có bất kỳ phản ứng nào.

Ngừng backend mutation API và RPC ghi trực tiếp từ frontend; dừng Auth signup và background job/cron/crawler, tạm ngưng quyền ghi thủ công của thành viên theo điều phối DB owner. Cần chứng minh cơ chế dừng writer thực tế, gồm client còn phiên cũ có thể gọi Supabase trực tiếp. Kiểm tra `pg_stat_activity` không còn transaction ghi kéo dài và không có lock cản DDL. PO dự kiến cửa sổ 60 phút, đề xuất `lock_timeout=5s`, `statement_timeout=60s`; chỉ dùng sau khi chuỗi cuối PASS trên copy với cùng timeout và kiểm tra lock hosted tại cửa sổ. Nếu timeout, lock chờ, drift hoặc writer tái xuất hiện: dừng ở migration hiện tại, không tiếp tục bước sau.

## Thứ tự triển khai sau khi các điều kiện GO đạt

| Bước | Thao tác | Ảnh hưởng dữ liệu/ứng dụng |
|---|---|---|
| 0 | Backup, restore rehearsal, preflight, khóa writer, GO | Không ghi DB chung trước GO. |
| 1 | `202612100001_hosted_baseline.sql` | Chạy DDL khi dựng database mới. Với Supabase chung, kiểm tra marker đã ghi. |
| 2 | `202612100002_be13_profile_allergy.sql` | Thêm RPC hồ sơ và dị ứng, dùng `nguoi_dung` và `han_che_an_uong`. |
| 3 | `202612100003_resolve_reports.sql` | Thay RPC D2; không sửa báo cáo cũ. |
| 4 | `202612100004_like_dislike.sql` | Thêm loại phản ứng, reaction cũ thành LIKE; giữ wrapper boolean cũ cho backend đang chạy, text RPC cho bản mới. DISLIKE không bị đọc thành LIKE bởi wrapper. |
| 5 | `202612100005_match_recipe_priority.sql` | Thay thứ tự RPC công thức, ưu tiên điểm khớp rồi dataset khi hòa. |
| 6 | `20261210044605_secure_recipe_view.sql` | View dùng quyền caller để không vượt RLS công thức. |
| 7 | `20261210131208_secure_post_recipe_rpc.sql` | Chặn lời gọi RPC trực tiếp đăng công thức không có PRIMARY/role sai; thu hồi EXECUTE của function chỉ dùng cho Auth trigger. |
| 8 | `202612110001_post_comments_read_reply.sql` | Bổ sung RPC đọc bình luận và tạo reply; giữ chữ ký tạo bình luận 2 tham số cho client cũ, chữ ký 3 tham số yêu cầu parent rõ ràng. Không ghi lại reaction hoặc RPC số đếm của bước 4. |
| 9 | `202612130001_categories_service_role_read.sql` | Cấp `service_role` quyền SELECT trên hai cột `nhom_tt` và `gia_tri` của `public.thuoc_tinh_mon` cho GET `/api/dishes/categories` (KAN-297). |
| 10 | `20261220104123_post_reactions_like_only.sql` | Khôi phục like-only, bỏ cột `loai_cam_xuc` và giữ cả hai chữ ký RPC phản ứng. Yêu cầu `cam_xuc` rỗng trước khi chạy. |
| 11 | `20261221000000_revoke_legacy_profile_rpc.sql` | Thu hồi quyền API gọi RPC hồ sơ ba tham số nếu còn tồn tại. Giữ RPC hai tham số và dữ liệu hồ sơ cũ. |
| 12 | `20261221000100_ingredient_search_infix.sql` | Thay cách tìm và xếp hạng của `search_ingredients`, giữ chữ ký và quyền gọi hiện có (KAN-298). |
| 13 | `202612150001_db18_restaurants.sql` | Bổ sung cột giờ mở cửa, mô tả, cờ dữ liệu mẫu và trigger bảo vệ nguồn gốc cho `quan_an` (DB18; đã áp trên hosted theo thứ tự version). |
| 14 | `202612170002_restaurant_review_score.sql` | Bổ sung `bai_dang.diem_danh_gia` (1–5 cho bài `REVIEW`; đã áp trên hosted). |
| 15 | `202612180001_be22_restaurants_read.sql` | Thêm RPC đọc quán công khai `search_public_restaurants`, `get_public_restaurant` (BE22; đã áp trên hosted). |
| 16 | `202612200001_draft_post_constraints.sql` | Nới ràng buộc `tieu_de`/`noi_dung`/`ma_ct` cho nháp `RECIPE` và xóa mềm nháp (DB18; đã áp trên hosted). |
| 17 | `20261221000200_be25_post_search.sql` | Thêm RPC `search_public_posts` tương thích Like-only (BE25; chờ áp trên hosted). |
| 18 | `20261221000300_be25_comment_mutations.sql` | Thêm RPC sửa và xóa mềm bình luận `update_post_comment`, `delete_post_comment` (BE25; chờ áp trên hosted). |
| 19 | `20261222000100_be21_restaurants.sql` | Thêm `find_duplicate_restaurants`, `get_restaurant_ratings` và trigger bảo vệ quán/thực đơn ẩn (BE21; chờ áp trên hosted). |
| 20 | `20261222000200_be23_reviews.sql` | Thêm `create_review_post`, `get_public_reviews`, `get_public_review` tương thích Like-only (BE23; chờ áp trên hosted). |
| 21 | `20261222000300_be24_post_edit_drafts.sql` | Thêm `update_post_with_recipe`, `update_review_post` và 6 RPC bản nháp `RECIPE` (BE24; Bảo đã duyệt số và hợp nhất, chờ áp trên hosted). |
| 22 | `202612260001_fix_s46_recipe_visibility.sql` | Loại công thức gắn bài ẩn/xóa khỏi `match_dishes_v2` và gợi ý lọc dị ứng (KAN-321 S46; chờ áp trên hosted). |
| 23 | `202612260002_fix_s50_review_interactions.sql` | Chặn tương tác, báo cáo và đọc đính kèm/bình luận công khai trên bài `REVIEW` của quán `HIDDEN`/`DELETED` (KAN-321 S50; chờ áp trên hosted). |
| 24 | `202612260003_dish_category_grants.sql` | Cấp `SELECT` đầy đủ bảng `public.thuoc_tinh_mon` cho `service_role` (đối chiếu KAN-297 / DO05; chờ áp trên hosted). |
| 25 | `202612260004_fs03_supabase_storage.sql` | Thiết lập bucket/RLS Supabase Storage (`avatars`, `post-media`), trigger đường dẫn `tep_dinh_kem`, `attach_post_media` và RPC bài viết có đính kèm (FS03; chờ áp trên hosted). |

Chuỗi đầy đủ trong `supabase/migrations/` gồm **25 migration** (xem thứ tự tên file chính xác trong [`supabase/hosted/apply.sql`](../supabase/hosted/apply.sql) và [`supabase/hosted/README.md`](../supabase/hosted/README.md)). Bằng chứng rehearsal trên bản sao hosted ngày 10/12 chỉ bao phủ đến bước 7 Sprint 3; toàn bộ chuỗi 25 migration và `verify.sql` đã được kiểm thử cục bộ trên PGlite (bao gồm S46, S50, BE24, BE25, FS03 và KAN-297). Rehearsal/backup trên bản sao hosted trước cửa sổ triển khai vẫn là gate bắt buộc.

Chạy script trên database cục bộ đã restore, trong container `supabase_db_nmcnpm-s3-local`. Thư mục ghi kết quả phải có sẵn và nằm ngoài repo.

```sh
bash scripts/sprint3-rehearse-copy.sh s3_hosted_copy_YYYYMMDDHHMMSS /private/tmp/private-evidence-dir
```

Script đọc lịch sử và dừng nếu version không khớp hoặc thiếu ở giữa chuỗi. Script ghi version sau khi từng file chạy thành công và dừng ở lỗi đầu tiên. Nếu lỗi xảy ra lúc ghi history, đối chiếu schema và lịch sử trước khi thử lại. Kiểm tra cuối gồm RPC bình luận, số đếm tương tác, quyền đọc danh mục, schema like-only và quyền RPC hồ sơ cũ. Nếu bản sao thiếu bài RECIPE công khai, kiểm tra SQL bỏ qua số đếm theo hàng.

Sau triển khai, kiểm tra danh mục, đọc bình luận, số đếm bảng tin và chi tiết, luồng like/bỏ like, cập nhật hồ sơ và tìm nguyên liệu qua API. Xác nhận `create_post_with_recipe` vẫn yêu cầu `PRIMARY`. Mở writer khi các kiểm tra của đợt triển khai đạt.

## Xác minh tự động và bảo mật

[Truy vấn snapshot](../supabase/tests/sprint3_postflight.sql) ghi version, grants/RLS, chữ ký hàm, view `security_invoker` và số hàng theo bảng. Script so sánh số user, restriction, reaction, report và dữ liệu thô trước và sau từng bước. Kiểm thử bằng JWT cho khách, hai thành viên và admin để xác nhận quyền hồ sơ, kiểm duyệt, tương tác bài bị ẩn và bảng private. Kiểm tra thêm D2 khi hai admin xử lý đồng thời, D4 khi công thức bằng điểm và quyền EXECUTE của các RPC.

## Rollback

Các file rollback dưới đây thuộc chuỗi ban đầu. Sau bước 10, schema đã bỏ `loai_cam_xuc`. Cần phương án tương thích riêng trước khi dùng một bản backend cũ đòi hỏi like/dislike. Với bước 11 và 12, xác nhận phương án khôi phục quyền RPC hoặc hành vi tìm kiếm trên bản sao trước khi thay đổi hosted.

[Script rollback riêng](../supabase/rollback/) được thử local theo thứ tự ngược `005→004→003→002`, cả trước và sau dữ liệu mới. `002` thu hồi BE13 write RPC nhưng giữ bảng/hồ sơ/dị ứng; `003` khôi phục RPC D2 cũ, không đảo quyết định moderation/audit; `004` thu hồi text RPC và giữ boolean wrapper, **giữ DISLIKE**; `005` khôi phục D4 cũ. `006` và `007` là bản sửa bảo mật forward-only; không hạ `security_invoker` hoặc mở lại RPC đăng bài thiếu PRIMARY khi rollback tương thích. Migration history đã ghi không tự xóa vì schema/data vẫn tồn tại; migration tiếp theo phải tính từ version đã áp. Khi dữ liệu đã phát sinh, không restore đè database chung; dừng writer, bảo toàn delta và xin PO quyết định. Rehearsal chuỗi cuối trên bản sao thật vẫn là gate bắt buộc.

## GO/NO-GO cho PO

GO cho đợt triển khai mới do PO và người phụ trách database xác nhận dựa trên backup/restore, lịch sử và schema, rehearsal các bước còn thiếu, phương án rollback, kiểm tra API/JWT, CI và cửa sổ triển khai. Bằng chứng lịch sử của PR #49 cần đọc theo đúng mốc ngày.
