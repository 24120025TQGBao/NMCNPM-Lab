# TV5 — trạng thái task 07/12/2026

Đã fetch toàn bộ origin. Main vẫn `b253f63`; đầu vào mới là PR43 `981f562` và PR45 `f5dda49`. PR44 `287a223` đã push, hiện ready-for-review và có CI xanh; PR38–41 vẫn draft. Không tự đổi trạng thái/merge PR hoặc cập nhật Jira.

## Đã hoàn thành phần tự động mới

Tạo nhánh **`hien/QA08-sprint3-preflight@e1e4afd`** từ main, ghép PR43/45/44, DB `29ca825` và bộ risk QA09. Xử lý xung đột route hồ sơ, contract và SQL manifest; giữ router Sprint 1–2, active-account guard và các migration đã commit. Bản ghép này chưa phải INT03/KAN-296 được PO/người tích hợp bàn giao.

Kết quả: **372 backend Vitest + 10 Node PASS; 249 frontend PASS và 3 TODO; risk QA09 21 PASS/3TODO; lint/syntax/build đạt**. Risk là tập con, không cộng thêm vào frontend. Có 14 test QA mới: replay SQL trên PGlite, 10 boundary case dị ứng, 3 quản trị về mapping/retry/permission. Không áp dụng migration lên Supabase.

GET thật với source QA ghép nối Supabase đạt **11/11**: response hai tab, group hợp lệ/sai/không tồn tại, token sai, guest admin-list. Không có mutation, login tài khoản thật hoặc Auth Admin call. Expected/known/unknown chi tiết còn cần dữ liệu QA được duyệt; số GET này không phải số AC đã nghiệm thu.

## Trạng thái từng task

| Task | Đã làm | Còn thiếu | Commit nội dung mới |
|---|---|---|---|
| QA07 | Audit lại đủ 72 món ACTIVE; 0 đủ bốn trường nguồn | DA07 dataset ≥30 món có nhãn/nguồn và DB19 import revision để chọn 10–15 ca tính tay | `1a92eb1` |
| QA08a | Cập nhật theo PR43/45, bổ sung C48–C53; tổng 53 case | PO/official AC review; contract hồ sơ/reaction và docs hai tab đồng bộ | `3b90714` |
| QA08 | Kiểm thử nhánh riêng và bản ghép, 14 test mới, 11 GET thật, thêm script tái chạy và hướng dẫn | Bản cuối được người tích hợp xác nhận; schema hồ sơ, BE19, QA identities/reset, dataset và live auth/RLS | `1b8f567`; bản ghép `e1e4afd` |
| QA09 | Kiểm tra trên cây ghép, sửa lời mô tả TODO theo backend đã có | Component/state cảnh báo và chọn dị ứng frontend còn thiếu, 3 TODO chưa thể thay bằng test feature thật | Xem HEAD `hien/QA09` |

## Những blocker đã thay đổi

**BE18 đã có backend**, không tiếp tục báo chờ code hai tab. **BE16 đã có Auth ban và GET admin reports**; chưa nghiệm thu login/token thật chỉ bằng mock.

Các điểm còn lệch: BE13/docs vẫn dùng hồ sơ/ghi chú cũ; metadata live không expose bảng/RPC tương ứng dưới credential đã đọc. DB được báo đã đổi nhưng migration 02–03/12 chưa commit. Reaction contract mới có `value:like|dislike|null` nhưng DB live chỉ LIKE và API vẫn chưa triển khai. Metadata không tự chứng minh DROP/RLS/function vật lý; cần chủ DB xác nhận catalog và quyền. Không tự chạy lại SQL hoặc sửa expected để né mâu thuẫn.

## Review và hướng dẫn

- Bản ghép: `hien/QA08-sprint3-preflight:docs/qa08-preflight-2026-12-07.md`, JSON evidence và test mới.
- Phần cần thao tác thủ công: `hien/QA08:docs/qa08-remaining-manual-2026-12-07.md`; có SELECT catalog/quyền, cách nhận QA identities, chạy GET-only và test live.
- Kế hoạch: `hien/QA08a:docs/qa08a-contract-delta-2026-12-07.md`; giữ lịch sử C01–C47, không đánh dấu cả case PASS bằng tổng unit test.

Các worktree task cũ trong Temp có hàng loạt file tracked bị mất ngoài phần sửa của lượt này. Chỉ stage/commit file QA được liệt kê, không commit các xóa đó. Checkout làm việc được tạo lại từ Git tại `D:/GitHub/NMCNPM-Lab/.qa-worktrees/{QA07,QA08,QA08a,QA09,QA08-sprint3-preflight}`; giữ thư mục Temp cũ và thay đổi ở đó. Không reset/delete thư mục cũ.

Mọi commit mới dùng Nguyễn Hà Minh Hiền / `181040963+LuftNguyen@users.noreply.github.com`, không co-author. Các commit của lượt này **chưa push**; CI xanh đã xác nhận chỉ thuộc SHA remote đã công bố, không phải nhánh preflight chưa publish.
