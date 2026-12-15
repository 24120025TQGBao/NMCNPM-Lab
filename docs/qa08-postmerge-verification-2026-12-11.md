# QA08 — xác minh sau merge PR53, 11/12/2026

Đã fetch PR49 head **`6cd07ae60bf772cf18f8f5c391be79e7ccf4435e`** và fast-forward **cùng nhánh** `hien/QA08-PR49-4eb179f-review` tới head đó. Cây mã trùng PR53 `08b5eab`; hai lỗi frontend sửa trước không bị merge làm mất.

Lượt mở rộng tìm thêm **hai lỗi code**, đã sửa và kiểm thử lại. Không đẩy chúng sang phần chờ DB. Các lỗi Supabase còn tồn tại được cập nhật trong [bản bàn giao hiện hành](qa08-pr49-frontend-fix-handoff-2026-12-11.md).

## Hai finding mới và bản sửa

| Finding | Bằng chứng trước sửa | Sửa trên nhánh hiện tại |
|---|---|---|
| **QA08-ND03 — logout khi Auth lỗi mạng** | Unit mới FAIL; chủ động ngắt request logout local trên product gây 4/4 FAIL và4 unhandled runtime error ở Chromium/Firefox1440/390 | **`6ca3f65`** bắt Promise reject tại UserMenu, hiển thị phản hồi trung tính về kết nối, giải phóng trạng thái busy/menu; không khẳng định server đã thu hồi phiên |
| **QA08-ND04 — catalog lọc dị ứng quá chậm** | Hai lượt GET `/api/dishes?limit=3&allergy_group_ids=1` vượt25s; không có SQL diagnostic. Hai regression test mới FAIL về truy vấn tên và chờ theo lô | **`37fed99`** dùng worker liên tục với cùng trần5 món, giữ thứ tự; chỉ tra tên cảnh báo một lần cho trang trả về, sau khi lọc đầy đủ và phân trang |

ND03 là kiểm tra **fault injection mạng có chủ đích trên local**, không phải kết luận Supabase Auth đã ngừng hoạt động. Các response nghiệp vụ/DB vẫn thật. Sau sửa có cảnh báo nhìn thấy được, không có unhandled error; request abort kỳ vọng vẫn được giữ trong trace, không lọc mất lỗi JavaScript để làm xanh.

ND04 giữ nguyên API, SQL và rule D4: loại công thức xung đột trước phân trang; tổng số đếm tập đã lọc; không dừng ở limit trang; vẫn xét công thức thay thế, thời gian/nguyên liệu và cảnh báo chưa rõ. Truy vấn tên dùng đúng allergy client theo request; không cache dữ liệu chung giữa user. Không tăng trần concurrency hoặc timeout25s. Lỗi tra tên cần hiển thị vẫn làm request thất bại, không tự tạo tên hoặc kết luận an toàn.

## Kết quả cuối

| Kiểm tra | Kết quả |
|---|---|
| Backend toàn bộ | **473/473 Vitest +10/10 Node PASS**, tăng2 regression test |
| Frontend toàn bộ | **536/536 PASS**, tăng2 test xử lý logout |
| QA09 risk subset | **69/69 PASS**, là tập con, không cộng thêm vào536 |
| API/Auth/PostgREST/PostgreSQL local thật | **22/22 PASS** trên backend mới |
| UI reply authenticated/reload | **4/4 PASS**,0runtime error |
| UI đầy đủ sau sửa | **29/29 PASS**,0runtime error;3/3 nhóm API setup PASS |
| GET hosted catalog/lookup/allergy | **16/16 PASS ×2 lượt**, dùng deadline25s không đổi |
| Catalog allergy request từng timeout | Sau sửa **13,7 giây** và **16,2 giây**, HTTP200; số đo của hai lượt, không phải SLA |
| QA07 oracle GET-only | **15/15 PASS**, pin tường minh source `37fed99` |
| Lint, syntax, build | PASS;4warning frontend và chunk-size warning có sẵn; backend77file |

Frontend full suite chạy tại `6ca3f65`; frontend không thay đổi ở commit catalog `37fed99`. Backend full suite chạy sau tối ưu; API local và browser cuối dùng source `37fed99`. So sánh Git xác nhận các file được tái sử dụng bằng chứng không đổi. QA07 giữ guard không sửa backend/fixture so với pin, bổ sung tùy chọn `QA_EXPECTED_SOURCE_SHA` cho integration head mới; default vẫn là pin lịch sử.

29 kiểm tra UI gồm: guest redirect đúng; member/admin guard và API thật; lưu/reload ghi chú; tên nguyên liệu GET/PUT vẫn hiển thị; Dislike→Like→null qua reload; đăng xuất trên cùng trang xóa phản ứng actor; bốn kiểm tra mất kết nối logout hiển thị feedback. Reply được kiểm tra riêng trên hai browser/hai viewport. Tất cả dùng product build tắt mock; reply flag chỉ bật riêng cho QA local.

## Lỗi hosted giữ riêng để bàn giao

Public smoke mới trên source bổ sung vẫn **6 PASS/9**, gồm hai FAIL số đếm và một `BLOCKED_SCHEMA`; categories probe riêng vẫn500/42501:

- Feed/detail HTTP200 nhưng thiếu số đếm: DB owner đối chiếu migration004 và RPC tương ứng.
- Comments HTTP500/PGRST202: đối chiếu migration008, chữ ký/grant/expose/schema cache.
- Categories HTTP500/42501: KAN-297; kiểm tra quyền service_role đọc `public.thuoc_tinh_mon`, không coi004/008 tự xử lý quyền này.

Không có FAIL mới trong hai lượt GET mở rộng16case sau sửa. Timeout catalog đã được xử lý bằng code và được ghi là **đã sửa**, không thêm vào hàng chờ Supabase. Chưa áp DDL, grant, migration, Auth mutation hoặc dữ liệu hosted; không lặp backup/restore. Hosted JWT/RLS có ghi vẫn cần DB owner/QA dùng tài khoản và fixture được nhóm cho phép sau rollout.

## Bằng chứng và điều kiện push

[Evidence sau merge](qa08-postmerge-evidence-2026-12-11.json) lưu SHA, hash file, kết quả trước/sau, thời gian, hai lượt GET và phân loại DB riêng. [Baseline fault injection](qa08-postmerge-auth-error-baseline-2026-12-11/results.json) giữ nguyên4FAIL; [UI cuối](qa08-postmerge-browser-2026-12-11/results.json) và [reply cuối](qa08-postmerge-reply-browser-2026-12-11/results.json) là kết quả mới, không ghi đè baseline thànhPASS.

Ảnh product sau sửa: [Chromium mobile feedback](qa08-postmerge-browser-2026-12-11/chromium-390-logout-network-error-feedback.png), [Firefox mobile feedback](qa08-postmerge-browser-2026-12-11/firefox-390-logout-network-error-feedback.png), [tên nguyên liệu](qa08-postmerge-browser-2026-12-11/chromium-390-D5-profile-restriction-name-after-reload.png), [Dislike sau reload](qa08-postmerge-browser-2026-12-11/chromium-390-post-dislike-selected-after-reload.png).

Chỉ push khi gate kiểm tra đủ suite, API, browser0runtime error, hai lượt catalog16/16 và chỉ còn đúng các exception Supabase nêu trên. Bản sửa và report được commit bằng danh tính Git hiện tại, không co-author. Không tự merge tiếp vào PR49/main, không đổi Jira/assignee. CI của SHA thực sự đã push được đối chiếu trong PR tương ứng; kết quả local không thay thế hosted acceptance.

Đã dừng và xóa riêng Docker project/API/preview synthetic của lượt QA, xóa khóa và Auth session local, build lại cấu hình mặc định. Chỉ giữ report/ảnh đã lọc để review; workspace product giữ nguyên nội dung đã kiểm thử.
