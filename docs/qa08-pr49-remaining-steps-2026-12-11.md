# QA08 — phần còn lại sau báo cáo fixed `09928d5`

## Hiền cần bàn giao/review

1. Đọc `qa08-pr49-owner-report-2026-12-11.md`, matrix60 case và bug register. Có thể gửi nội dung báo cáo cho PO khi Hiền chủ động gửi; agent chưa gửi Jira/chat hay đổi status/assignee.
2. Đề nghị PO review expected theo D1–D5, cách đếm46 AUTO/4 REUSED/4 PARTIAL/6 FAIL, và xác nhận người nhận/hạn cho QA08-B01. Không cần tự sửa Supabase hoặc xin lại backup/rehearsal đã PASS.
3. Khi cho phép push, publish các nhánh QA tương ứng; PR có phần chưa hoàn tất giữ draft. CI fixed head đã xanh; CI gate QA09 mới chỉ chạy remote sau push. Chưa dùng CI cũ để xác nhận commit mới.

## BE19/TV3/người tích hợp

1. Review nhánh `hien/QA08-PR49-comments-rpc-fix`, commit `b8711a8`. Migration mới chỉ bổ sung reader/create reply và grants/index, giữ hàm2 tham số, không chép đè reaction/feed legacy.
2. Chạy test riêng8 ca và review chữ ký bắt buộc `p_parent_id` (NULL cho root), tránh overload DEFAULT làm PostgREST mơ hồ. Chạy smoke PostgREST GET/root/reply trên local QA đã có, kiểm tra cha khác bài/ẩn/mất, token guest/locked và Like/Dislike vẫn đúng. Không cần lặp backup/restore chỉ để kiểm thử RPC này; DB owner đánh giá thay đổi chain/gate cần kiểm tra bổ sung gì trước GO.
3. Nếu nhận patch, PO/người tích hợp chọn **SHA mới** và bàn giao. Mốc09928d5 vẫn FAIL6 case; QA chỉ đổi actual sau tái kiểm tra head mới. Khi migration/config đủ, chốt `VITE_COMMENT_REPLIES=true` nếu cần nghiệm thu UI reply; không tự bật production trên DB thiếu RPC.
4. Category500/42501 đã gắn carryover KAN-297: xác nhận chính sách quyền/contract hoặc quyết định defer, không mở rộng quyền theo suy đoán.

## Bốn phần PARTIAL cần môi trường/fixture

Chuẩn bị USER A/B, ADMIN QA và ADMIN dự phòng, bài/report QA và reset. Chỉ thao tác trên môi trường/đối tượng được chủ môi trường cấp cho QA; hosted writes/migration vẫn thuộc Bảo và GO/NO-GO của PO.

- **C25 Auth lock:** đăng nhập USER A, giữ token cũ; ADMIN QA khóa A. Kiểm tra protected request/token cũ bị403, refresh/login không cấp phiên; mở lại và xác nhận đăng nhập/quyền phục hồi. Nếu DB đổi mà Auth sync500, không coi thành công; retry đúng yêu cầu và ghi audit. Giữ ADMIN dự phòng, không tự khóa ADMIN đang dùng. Đây không được chứng minh chỉ bằng test mock ban_duration.
- **C41 reaction race:** dùng hai request đồng thời của cùng USER QA trên một bài QA (like/dislike rồi null theo contract). Đọc lại trạng thái/counts và so DB: một phản ứng/người/bài, không âm/nhân đôi. Lưu thứ tự response và trạng thái cuối; khôi phục record QA. Không gọi two requests trên người/bài thật hoặc suy tính cạnh tranh từ PGlite một connection.
- **C55 counts:** sau Bảo triển khai004 theo GO, GET feed/detail bằng guest và token A/B: số đếm tồn tại, 0 thật không bị coi thiếu, `my_reaction` theo đúng người, detail không cache chung. Kiểm tra migration/grants/schema cache nếu còn lỗi; không tự chạy SQL trên project chung.
- **C57 reply UI:** sau RPC fix/backend/DB/config, mở bài QA, tạo root và reply, reload để xác nhận parent_id lưu thật; ẩn cha vẫn không lộ nội dung cha. Chạy lại2 browser/viewport liên quan; không dùng phiên UI giữ state giả để coi dữ liệu đã lưu.

Mỗi case ghi SHA mới, URL QA, cấu hình flag, role QA, expected/actual, PASS/FAIL và bằng chứng đã che JWT/PII. Bàn giao kết quả cho PO review, không tự đổi Jira/PR.

## Tái chạy phần tự động

Ở checkout fixed/bản mới được chỉ định, cấu hình backend `.env` local và frontend chỉ URL/publishable key đúng project. Không đưa service key vào frontend.

```powershell
npm.cmd test --prefix backend
npm.cmd run lint --prefix backend
npm.cmd test --prefix frontend -- --maxWorkers=1
npm.cmd run lint --prefix frontend
$env:VITE_USE_MOCK = 'false'
$env:VITE_USE_MOCK_API = 'false'
$env:VITE_API_URL = ''
npm.cmd run build --prefix frontend
$env:QA_ENV_FILE = '<backend-env-local>'
$env:QA_PORT = '5190'
node scripts/qa08-pr49-readonly-server.mjs
```

Trong terminal khác (Playwright được cài tách khỏi dependency sản phẩm):

```powershell
$env:QA_PLAYWRIGHT = '<duong-dan-module-playwright-core>'
$env:QA_UI_BASE = 'http://127.0.0.1:5190'
$env:QA_UI_OUTPUT = '<thu-muc-evidence-QA>'
node scripts/qa08-pr49-browser.cjs
```

Server/harness chỉ GET/HEAD, chặn request ghi; browser không intercept response API để giả dữ liệu. 28 kiểm tra guest không thay thế authenticated UI/RLS. QA07 runner và hướng dẫn ở nhánh `hien/QA07`; không yêu cầu mọi provenance/license phải khácNULL.
