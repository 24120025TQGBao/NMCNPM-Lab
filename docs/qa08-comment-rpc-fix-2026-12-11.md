# QA08-B01 — bổ sung RPC bình luận vào chuỗi migration hiện hành

Base kiểm chứng: PR49 `09928d5743652f72e5b5cc3cf164ba9e07357d0c`. Nhánh sửa riêng `hien/QA08-PR49-comments-rpc-fix`, tạo từ main rồi ghép base cố định. Không áp dụng SQL lên Supabase hoặc thay mốc báo cáo QA08.

> Cập nhật sau khi thử patch: [API/PostgREST retest](qa08-comment-postgrest-retest-2026-12-11.md) đạt16/16 kiểm tra thật trên local; C31/C32/C33/C34/C56/C60 đều PASS_LOCAL. Trước patch tái hiện500; không nạp legacy để chạy xanh. Chưa áp patch lên DB chung hoặc PR49.

## Lỗi và bản sửa

Backend gọi `get_public_post_comments(bigint,integer,integer)` và `create_post_comment(bigint,text,bigint)`. Baseline hiện chỉ có hàm tạo bình luận hai tham số; chuỗi migration hiện hành không thêm hai chữ ký còn thiếu. Test interactions cũ nạp `legacy-migrations/202612080001_post_interactions_read_reply.sql`, nên không phát hiện thiếu trong release chain.

Migration mới `202612110001_post_comments_read_reply.sql` đưa **riêng** hai RPC bình luận và quyền/index tương ứng từ implementation BE19 vào chuỗi hiện hành. Không chép phần reaction/feed của migration legacy vì phần đó sẽ ghi đè Like/Dislike của migration004.

Hàm tạo ba tham số bắt buộc truyền `p_parent_id` (NULL cho bình luận gốc), đúng cách backend đang gọi. Giữ hàm hai tham số cho client cũ, không để tham số thứ ba có DEFAULT vì có thể làm PostgREST không phân biệt hai overload. Giữ kiểm tra JWT/ACTIVE, bài PUBLIC, cha PUBLIC cùng bài, nội dung hợp lệ và response `parent_id`; GET chỉ trả nội dung công khai, giữ quan hệ con khi cha bị ẩn.

## Kiểm chứng

8/8 test PGlite và backend lint PASS. Fixture lấy hàm hai tham số từ baseline thật, áp migration004 trước, xác nhận hai RPC mới còn thiếu rồi mới áp bản sửa. Kiểm tra grants, overload không mơ hồ, gốc/reply/phân trang, cha ẩn/khác bài/không tồn tại, locked/hidden post và Like/Dislike vẫn đúng. Không nạp migration legacy read/reply để làm bài test xanh.

Lệnh tái chạy:

```powershell
node backend/node_modules/vitest/vitest.mjs run --root backend tests/qa08-comment-rpc-migration.test.js --maxWorkers=1
npm.cmd run lint --prefix backend
```

## Bàn giao

Đây là bản sửa local chờ BE19/TV3 review, chưa push. Đã chạy smoke PostgREST GET/root/reply và client hai tham số trên môi trường local thật riêng; DB owner vẫn cần kiểm tra trên bản tích hợp/head được cập nhật và xác nhận gate vận hành. Không tự bật flag reply production, chạy SQL hosted, sửa history hoặc đánh dấu PR49 `09928d5` đã hết lỗi. Migration mới làm thay đổi release chain nên người tích hợp phải chọn head mới và cập nhật QA/gate tương ứng; bằng chứng backup/rehearsal cũ không tự chứng minh bản sửa mới đã được nghiệm thu.
