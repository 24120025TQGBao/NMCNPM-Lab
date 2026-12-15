# TV5 — kết quả sau bình luận PO10/12, kiểm tra11/12/2026

Đã đối chiếu cập nhật Jira do Hiền cung cấp với repo. PR49 thực tế vẫn draft, head cố định `09928d5743652f72e5b5cc3cf164ba9e07357d0c`, CI của đúng SHA success. Main vẫn `b253f63`. Không bắt đầu feature Sprint4, lặp backup/restore, ghi DB chung hoặc đổi status/assignee.

| Task | Đã hoàn thành | Phần còn lại |
|---|---|---|
| QA07 | Đọc nguyên liệu/vai trò thực, tính độc lập và đối chiếu **15/15 PASS**; sửa điều kiện cũ về license | Kết quả kỹ thuật sẵn sàng review; nguồn chưa biết đượcNULL, không còn dùng NULL license làm blocker QA07. Không tự nghiệm thu DA07/import |
| QA09 | Xác nhận4 nhóm coverage trên fixed source/CI; gate local **69/69 PASS**, không TODO | Sẵn sàng review; gate/commit mới cần CI sau push được cho phép. Không gán CI fixed head cho commit mới |
| QA08a | Hợp nhất60 case, expected theo PO03 D1–D5, BE13/Like-Dislike và policy PO10/12 | PO review revision/official AC; không tự coi localcaseID là AC đã duyệt |
| QA08 | Đã có owner report + matrix60 case, lỗi và hướng dẫn; BE457+10, FE516 duy nhất có PASS sau recheck, UI28/28 trên2 browser/2viewport | **46 PASS_AUTO,4 REUSED_PASS,4 PARTIAL,6 FAIL_RELEASE**; chưa thể đóng task/release |

## Lỗi quan trọng mới

**QA08-B01:** active migration chain của `09928d5` thiếu `get_public_post_comments` và `create_post_comment` ba tham số. Test SQL interactions đang nạp legacy nên không phát hiện gap. GET comments thật500/PGRST202; sáu case C31–C34/C56/C60 FAIL cùng một lỗi này.

Đã chuẩn bị bản sửa riêng **`hien/QA08-PR49-comments-rpc-fix@b8711a8`**,8/8 test PGlite và lint PASS. Chỉ bổ sung RPC/grants/index cần thiết, giữ client hai tham số, tránh ghi đè Like/Dislike. Chưa push/tích hợp/áp DB. Kết quả lỗi trên09928d5 giữ nguyên tới khi PO chọn head mới và QA tái kiểm tra.

**QA08-B02:** `/api/dishes/categories` trả500/42501, UI có thông báo lỗi; liên quan carryover KAN-297, cần PO/DB owner quyết định sửa/defer, không tự GRANT. Counts hosted còn thiếu chờ004; không gộp vào nguyên nhân RPC bình luận.

## Giới hạn kết quả

Frontend lần đầu512/516 PASS,4 lỗi ở form khi chạy cùng BE. Chạy riêng lại toàn bộ13 ca form:13/13 PASS, không sửa source/timeout/assertion. Báo cáo giữ cả hai lượt, không gọi lượt đầu516/516 xanh. Có4 test QA08 mới;11 test supplemental gồm7 cũ, không cộng lặp. UI28 kiểm tra guest có32 ảnh thực, không request ghi/JS error; không thay thế login/role/RLS authenticated browser.

Các case PARTIAL: Auth login/token sau khóa thật (C25), reaction concurrency hai connection (C41), counts hosted sau004 (C55), reply flag/DB/config và reload thật (C57). Bằng chứng local API/JWT/RLS, D4, Auth trigger và copy/rollback đã PASS được reuse; Docker daemon trên máy hiện chưa chạy, không dựng lại copy hoặc tác động hosted để thay thế.

## Nhánh và tài liệu

- `hien/QA07@3a2d2d5`: `docs/qa07-owner-review-2026-12-11.md`, arithmetic evidence và script GET-only.
- `hien/QA08a@2090acb`: `docs/qa08a-pr49-revision-2026-12-11.md`, planJSON60 case.
- **`hien/QA08-PR49-09928d5@f0b0a73`**: `docs/qa08-pr49-owner-report-2026-12-11.md`, matrix, bug register, evidence,32ảnh, `docs/qa08-pr49-remaining-steps-2026-12-11.md`.
- **`hien/QA09-PR49-09928d5@a0e53e0`**: `docs/qa09-pr49-review-2026-12-11.md`, evidence, test/package/CI gate.
- **`hien/QA08-PR49-comments-rpc-fix@b8711a8`**: migration/test/bàn giao sửa bug. Tạo từ main rồi ghép fixed head; chưa sửa code fixed report.

Các nhánh mới được tạo từ main rồi ghép dependency cố định; không merge lại các PR thành viên cũ. Git identity Nguyễn Hà Minh Hiền, không co-author. **Mọi commit mới chưa push.** Không thay trạng thái Jira hay PR. Tài liệu hướng dẫn mới thay cho hướng dẫn cũ yêu cầu Hiền tự kiểm tra/migration DB chung hoặc chờ license khácNULL.
