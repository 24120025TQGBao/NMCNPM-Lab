# TV5 — trạng thái task ngày 09/12/2026

Đã fetch origin; main vẫn `b253f63`. Đã đọc BE18/19 mới, FE12–FE17, DB và PR48; tạo nhánh kiểm chứng từ main, xử lý ghép phụ thuộc và chạy test. Không merge main, sửa branch thành viên, thay trạng thái Jira/PR hoặc push trong lượt này.

| Task | Phần tự động hiện tại | Phần còn thiếu |
|---|---|---|
| **QA09** | **Đã thay 3 TODO bằng test FE14 thật**. Nhánh verification 27 risk/370 FE PASS; bản ghép 35 risk/520 FE PASS, không TODO | Chốt contract/AC và base tích hợp, push được cho phép rồi CI/review. Nhánh QA09 cũ còn TODO vì chưa có dependency FE14; code mới nằm nhánh verification |
| **QA08** | Bản ghép có BE18/19, FE12–17, DB/search; **467 Vitest BE +10 Node, 520 FE**, lint/build PASS; 11 GET hai tab PASS; kiểm chứng thêm 9 GET và replay SQL | API nhóm404; counts feed/detail thiếu; RPC comments500/PGRST202; migration LIKE-only và hồ sơ chưa đồng bộ; contract chưa chốt; data, tài khoản QA/reset, live auth/RLS và INT/deployment |
| **QA08a** | Cập nhật theo code mới, bổ sung C54–C60; **60 case** | PO duyệt official AC mapping/revision; đồng bộ contract profile, LIKE/dislike, comments/share. Không gọi cả 60 case là PASS |
| **QA07** | Audit lại Supabase đủ **72/72 ACTIVE**, **0 đủ bốn trường nguồn**; oracle6/6 PASS | DA07 dataset≥30 món có nhãn/nguồn được duyệt và DB19 import revision để thực hiện 10–15 ca tính tay |

## Kết quả tích hợp và giới hạn

Nhánh **`hien/QA08-sprint3-final-check`** tạo từ main; source đã kiểm chứng `795baa1`, commit báo cáo `00e5ce7`. Bản QA09 riêng **`hien/QA09-fe14-verification@b2f4447`** cũng tạo từ main, ghép FE14 và framework QA09. Không yêu cầu chờ FE14 xuất hiện nữa. Bản ghép QA chỉ là kiểm chứng local, chưa thay INT chính thức của nhóm.

Risk35 là tập con của FE520, không cộng thêm. Lint còn 4 cảnh báo kế thừa; build tắt cả `VITE_USE_MOCK` và `VITE_USE_MOCK_API` thành công, còn cảnh báo chunk khoảng 500.51kB. Lượt FE đầu có lỗi ghép nhãn/mapper và timeout khi chạy nhiều worker cùng BE; đã sửa và chạy lại toàn bộ với 2 worker, không nới timeout hoặc bỏ test.

GET mở rộng: **5 PASS, 2 FAIL counts, 1 BLOCKED_IMPLEMENTATION, 1 BLOCKED_SCHEMA**. Replay dựng schema Git rồi SQL BE19 dừng đúng tại yêu cầu LIKE-only; không tự chạy migration lên DB chung. Metadata không expose đối tượng hồ sơ cũ không tự chứng minh DROP/RLS; cần TV3 kiểm tra catalog/quyền và bàn giao migration thật. BE19 đã có code comments/replies/counts/optional JWT; các điểm live này là thiếu đồng bộ, không phải tiếp tục chờ implementation như handoff cũ.

## Nhánh và tài liệu bàn giao

- `hien/QA07@6768109`: `docs/qa07-update-2026-12-09.md`, audit JSON, hướng dẫn data/oracle có sẵn.
- `hien/QA08a@b8edbb2`: `docs/qa08a-contract-delta-2026-12-09.md`, plan60 và snapshot schema.
- `hien/QA08`: `docs/qa08-update-2026-12-09.md`, `docs/qa08-remaining-manual-2026-12-09.md`: SELECT Supabase, cách nhận phụ thuộc, lệnh tái chạy, guest/member/admin/Auth/RLS và cách lưu evidence.
- `hien/QA08-sprint3-final-check`: source tích hợp, script GET/replay, báo cáo `docs/qa08-final-check-2026-12-09.md` và evidence JSON.
- `hien/QA09-fe14-verification`: test thật và `docs/qa09-fe14-verification-2026-12-09.md`; nhánh QA09 cũ chỉ cập nhật báo cáo để không kéo cả code FE vào PR framework trước khi chốt base.

Các commit mới dùng danh tính Git hiện tại Nguyễn Hà Minh Hiền, không co-author, **chưa push**. CI xanh của nhánh thành viên/commit remote không phải CI của source ghép local. PR draft đang mở chưa tự được chuyển ready; QA09 có phần tự động sẵn sàng review local, các task còn phụ thuộc giữ trạng thái chưa hoàn tất theo bảng trên.
