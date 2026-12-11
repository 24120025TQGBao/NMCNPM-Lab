# QA08 — kiểm tra head tích hợp và sửa chuỗi triển khai, 11/12/2026

Đã fetch và xác nhận PR #38, #39, #40, #50 đều được merge vào `huong/integration-sprint3-20261209`, head **`f7ea081d6f7b776c9d2403cf972e86b6ed161f53`**. Nhánh làm việc riêng: **`hien/QA08-head-f7ea081`**, tạo từ main rồi tích hợp đúng cây source này. Bản sửa **`402a64df6b6ccf5f4c6c1ba22eca30f0756a4994`** đã commit bằng danh tính Git hiện tại, không co-author, chưa push.

## Đã sửa gì

Migration `202612100004_like_dislike.sql` đã có các trường số đếm; migration `202612110001_post_comments_read_reply.sql` đã có RPC đọc bình luận và tạo reply. Hai phần SQL này đã nằm trong head tích hợp. Không cần thêm số đếm giả ở frontend hoặc trả danh sách rỗng khi RPC lỗi.

Tuy nhiên, script `sprint3-rehearse-copy.sh` và bảng triển khai trước đó chỉ đi đến migration 007, bỏ sót bản sửa bình luận. Nhánh này đã:

- Thêm migration `202612110001` sau 007 trong script và tài liệu; ánh xạ thành bước 008 trong kiểm tra số hàng. Mất một hàng reaction vẫn bị từ chối.
- Thêm SQL cuối chuỗi [sprint3_post_interactions_contract.sql](../supabase/tests/sprint3_post_interactions_contract.sql): kiểm tra chữ ký RPC, grant đọc/ghi, overload reply yêu cầu parent rõ ràng, số đếm feed/detail và tổng bình luận. Nếu không có bài công khai, ghi rõ kiểm tra theo hàng bị bỏ qua.
- Bổ sung các RPC tương tác vào snapshot postflight. Script rehearsal phải chạy SQL contract và dừng nếu lỗi.
- Sửa test tương tác cũ để nạp migration reply hiện hành thay cho SQL reply legacy; ca root dùng parent NULL rõ ràng, đúng chữ ký backend đang gọi. Fixture nâng cấp vẫn giữ SQL tương tác Sprint 2 để thử tương thích client cũ, không dùng nó thay bằng chứng chuỗi hiện hành.
- Thêm hai regression test: contract đầy đủ đạt; RPC feed vẫn trả thành công nhưng thiếu số đếm thì bị phát hiện. Harness API thật cũng xác nhận contract thất bại trước bản sửa RPC và đạt sau bản sửa.
- Thêm script [qa08-hosted-public-smoke.mjs](../scripts/qa08-hosted-public-smoke.mjs) để tái kiểm tra GET với Supabase thật; kiểm tra cả `dislike_count`, không tạo fixture chung, không ghi token hoặc nội dung người dùng ra report.

Không thay đổi production JavaScript, contract API/frontend hoặc nội dung migration 004/008 đã review. Phần sửa là khép kín chuỗi triển khai, kiểm tra cuối chuỗi và bằng chứng.

## Kết quả kiểm thử

| Kiểm tra | Kết quả | Source/phạm vi |
|---|---|---|
| Backend Vitest sau sửa | **471/471 PASS** | Nội dung đã commit `402a64d`; tăng 2 regression test so với head tích hợp |
| Backend Node sau sửa | **10/10 PASS** | `402a64d` |
| Frontend toàn bộ | **525/525 PASS** | Đã chạy trên `f7ea081`; frontend không đổi sau sửa |
| QA09 risk subset | **69/69 PASS** | Là tập con của frontend, không cộng thêm vào 525 |
| QA07 oracle, hosted GET-only | **15/15 PASS** | Source backend `f7ea081`, tính lại từ đầu vào công thức thật |
| API/Auth/PostgREST/PostgreSQL local sau sửa | **21/21 PASS** | Chuỗi active 001–008, không nạp SQL reply legacy |
| UI authenticated reply + reload sau sửa | **4/4 PASS**, 0 runtime error | Chromium/Firefox, 1440/390px; session Auth thật |
| Lint backend/frontend | PASS | Frontend còn 4 warning có sẵn |
| Backend syntax | **77 file PASS** | Kiểm tra lại sau sửa |
| Migration filenames, Bash syntax, step 008 row counts | PASS | 8 version duy nhất; ca mất reaction bị từ chối |
| Build UI local để chạy E2E | PASS | Mock false; reply flag true riêng cho QA local; chunk 717.05 kB còn warning |
| Build frontend cấu hình mặc định sau E2E | PASS | Mock false; không ép reply flag; chunk 501.46 kB còn warning |

API thật dùng PostgreSQL **17.12**, GoTrue **v2.199.0**, PostgREST **v14.18**, chỉ loopback và dữ liệu synthetic. Bao gồm guest/invalid JWT 401, member bị khóa, phân quyền/RLS, reply sai bài/parent ẩn, nội dung parent ẩn không lộ, C25 khóa/mở qua Auth thật, C41 bốn request với **4 backend PID/4 transaction**, C55 số đếm và cache riêng tư, C57 reply được lưu và hiển thị đúng sau reload. Sáu ca comments từng FAIL C31/C32/C33/C34/C56/C60 đều PASS_LOCAL.

Hai lượt CI của **head tích hợp `f7ea081`** đều success: [48697882970](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/48697882970), [48697874886](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/48697874886). GitGuardian và Vercel frontend/backend success; Supabase Preview skipped. Đây chưa phải CI cho commit local `402a64d`, vì commit mới chưa push.

## Kết quả hosted còn lại

Chạy lại GET với backend source của nhánh và Supabase thật: **6 PASS / 9 kiểm tra**, **2 FAIL**, **1 BLOCKED_SCHEMA**:

| Luồng | Quan sát thực tế | Phần tương ứng trong repo |
|---|---|---|
| Feed công khai | HTTP 200 nhưng thiếu số đếm hợp lệ | Migration 004 cập nhật `get_public_posts` |
| Chi tiết công khai | HTTP 200 nhưng thiếu số đếm hợp lệ | Migration 004 cập nhật `get_public_post` |
| GET comments | HTTP 500, `INTERNAL_ERROR`, diagnostic `PGRST202` | Migration 008 bổ sung chữ ký RPC/grant và reload schema |

Đây là backend source local gọi DB hosted, không phải bằng chứng Vercel đã deploy commit mới. DB hosted chưa được thay đổi trong lượt này. `PGRST202` cần DB owner đối chiếu định nghĩa/chữ ký/grant/cache; không suy luận chỉ từ OpenAPI rằng function hoặc bảng đã bị xóa.

**Phần sửa trong repo đã hoàn thành và kiểm thử local đạt; phần hosted chưa thể ghi PASS trước khi DB owner triển khai/đồng bộ rồi kiểm tra lại.** Xem [hướng dẫn bàn giao DB](qa08-post-interactions-hosted-handoff-2026-12-11.md). Không lặp backup/restore/rehearsal đã có chỉ để lấy thêm report; script Bash mới chỉ được kiểm tra syntax, SQL contract mới đã chạy trên PostgreSQL local thật, chưa được tuyên bố chạy rehearsal trên bản sao hosted.

`KAN-297` danh mục `500/42501` là carryover riêng, không được đóng bởi thay đổi này. `giay_phep` chưa biết có thể NULL theo PO 10/12; không tính NULL license thành lỗi QA. Giữ kiểm tra dị ứng/chưa rõ theo contract.

## Bằng chứng

- [JSON tổng hợp đã lọc thông tin nhạy cảm](qa08-head-f7ea081-fixed-evidence-2026-12-11.json): source SHA, hash file sửa, kết quả API, oracle, hosted smoke và phạm vi CI. Trường `fixedBase=09928d5` của harness cũ được ghi riêng như bối cảnh hồi quy; không thay thế SHA source hiện tại.
- [UI result](qa08-head-f7ea081-fixed-reply-browser-2026-12-11/results.json).
- Ảnh product thực local sau reply/reload: [Chromium desktop](qa08-head-f7ea081-fixed-reply-browser-2026-12-11/chromium-1440-reply-persisted.png), [Chromium mobile](qa08-head-f7ea081-fixed-reply-browser-2026-12-11/chromium-390-reply-persisted.png), [Firefox desktop](qa08-head-f7ea081-fixed-reply-browser-2026-12-11/firefox-1440-reply-persisted.png), [Firefox mobile](qa08-head-f7ea081-fixed-reply-browser-2026-12-11/firefox-390-reply-persisted.png).

Không sửa Jira, không đổi trạng thái PR, không push, không ghi DB chung. Auth session và khóa local nằm ngoài nhánh, không đưa vào evidence.

Đã dừng API/preview local, xóa riêng Docker project synthetic của lượt QA cùng các file khóa/session local; giữ lại report và ảnh đã lọc. Fetch cuối lượt vẫn xác nhận head tích hợp `f7ea081`.
