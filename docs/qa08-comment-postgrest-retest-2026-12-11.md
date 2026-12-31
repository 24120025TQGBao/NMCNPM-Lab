# QA08-B01 — thử patch qua API/PostgREST thật ngày11/12/2026

**Kết quả:16/16 kiểm tra PASS; sáu case C31,C32,C33,C34,C56,C60 đều PASS_LOCAL trên source `09928d5` cộng patch `b8711a8`.** Đây là kiểm chứng mới qua dịch vụ thật, không chỉ PGlite. Chưa tích hợp patch vào PR49, chưa áp SQL lên project chung, chưa push nhánh sửa.

## Môi trường và cách so sánh

- PostgreSQL17, Supabase Auth/GoTrue `v2.199.0`, PostgREST `v14.18`; Docker project riêng `nmcnpm-qa08-b01-20261211`, port chỉ bind127.0.0.1.
- CSDL mới chỉ chứa dữ liệu QA synthetic. Không đọc credential hosted, dump hoặc restore DB thật. JWT người dùng do **GoTrue signup thật** phát hành; backend gọi Auth `/user` thật, PostgREST xác minh JWT và thực thi quyền/RLS thật. Gateway local chỉ chuyển tiếp HTTP, không giả response.
- Áp baseline001 và migration002–007 hiện hành vào DB local, không nạp file read/reply legacy. Backend Express/production source giữ nguyên. Chạy GET comments và POST root trước patch: cả hai trả500, DB không ghi bình luận.
- Sau đó áp riêng `202612110001_post_comments_read_reply.sql` lên DB local này, chờ PostgREST reload schema rồi kiểm tra lại. Không sửa source API hoặc cấp quyền ngoài baseline/patch để chạy xanh.

## Kết quả theo sáu case

| Case | Bằng chứng sau patch | Kết quả |
|---|---|---|
| C31 | Guest đọc danh sách rỗng/có dữ liệu, data/meta,total,page/limit và thứ tự đúng | PASS_LOCAL |
| C32 | USER A tạo root, USER B reply; author từ JWT, parent_id lưu thật và đọc lại quaHTTP | PASS_LOCAL |
| C33 | Guest/token sai401, JWT hợp lệ nhưng LOCKED403; content rỗng/cha mất/khác bài/ẩn400; bài ẩn hoặc không tồn tại404 | PASS_LOCAL |
| C34 | ADMIN ẩn cha bằng API report/resolution thật; con PUBLIC giữparent_id, GET và RLS bảng trực tiếp không lộ cha; không reply vào cha đã ẩn | PASS_LOCAL |
| C56 | Reader công khai phân trang đúng, giữ quan hệ reply; nội dung nonpublic không trả | PASS_LOCAL |
| C60 | Chuỗi SQL thực cộng patch có đủ RPC/grants; client hai tham số vẫn gọi qua PostgREST, ba tham số không DEFAULT; anon không ghi được, JWT sai bị PostgREST từ chối; Like/Dislike/counts và RLS hồ sơ người khác giữ đúng | PASS_LOCAL |

16 subcheck gồm các biến thể trong bảng, không cộng thành16 AC độc lập. JSON sanitized `qa08-comment-postgrest-evidence-2026-12-11.json` giữ expected/actual trước patch, danh sách migration và actual từng subcheck, không có JWT/password/email/row snapshot riêng tư.

## Phần đã được xác nhận và phần còn lại

- Lỗi RPC thiếu trong active chain **được tái hiện trước và khắc phục sau patch trên local thật**. Bản sửa sẵn sàng review cùng bằng chứng API/PostgREST/JWT/RLS mới.
- Báo cáo của fixed PR49 `09928d5` vẫn có sáu FAIL_RELEASE vì patch chưa thuộc SHA đó. Không sửa lịch sử kết quả fixed head thành PASS.
- Chưa chứng minh patch đã được tích hợp/triển khai trên môi trường chung. BE19/TV3/người tích hợp cần review, chọn head mới và bàn giao; Bảo giữ quyền vận hành migration theo GO/NO-GO. Không tự bật flag reply production, thay PR49, đổi Jira hoặc ghi hosted.
- `KAN-297` là lỗi riêng. Patch không thay ACL của `thuoc_tinh_mon`; không coi16/16 này là danh mục đã hết500/42501. Các phần Auth login revocation, race reaction hai connection, hosted counts và UI reply build vẫn theo guide QA08.

## Tái chạy

Harness từ chối URL ngoài loopback; Docker project/runtime có marker owner riêng. Runtime chứa khóa local ngẫu nhiên, nằm ngoài worktree branch và không được commit. Chạy trên runtime **mới, trống**, không trên DB đã có dữ liệu:

```powershell
python scripts/qa08-comment-e2e-prepare.py
docker compose --env-file ../_qa08-b01-runtime/.env -f ../_qa08-b01-runtime/compose.yaml pull
docker compose --env-file ../_qa08-b01-runtime/.env -f ../_qa08-b01-runtime/compose.yaml up -d --wait db
node scripts/qa08-comment-postgrest-e2e.mjs ../_qa08-b01-runtime/e2e-result.json
```

Script khởi động Auth/PostgREST, áp SQL và chỉ tạo/xử lý dữ liệu QA local. Sau khi lưu JSON sanitized, dừng và xóa **riêng project QA này**:

```powershell
docker compose --env-file ../_qa08-b01-runtime/.env -f ../_qa08-b01-runtime/compose.yaml down --volumes
```

DB dùng tmpfs nên dữ liệu synthetic biến mất khi dọn project. Không chạy lệnh reset/down trên project khác hoặc Supabase hosted. Kết quả không yêu cầu lặp backup/restore/rehearsal copy đã PASS trước đây.
