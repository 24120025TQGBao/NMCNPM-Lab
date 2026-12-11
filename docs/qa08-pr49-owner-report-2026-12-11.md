# QA08 — báo cáo kiểm thử owner trên PR49 `09928d5`

> Đây là kết quả lịch sử của fixed09928d5. Bản tích hợp có patch và kiểm chứng mới ở [qa08-integrated-review-2026-12-11.md](qa08-integrated-review-2026-12-11.md); không dùng lỗi/gap cũ ở dưới làm trạng thái hiện tại của nhánh đã sửa.

**Kết luận: đã hoàn tất báo cáo trên mốc được PO chỉ định; chưa đề nghị đóng QA08 hoặc nghiệm thu release.** Có một lỗi release chain mới cần xử lý trước luồng bình luận: QA08-B01. Bản sửa riêng đã có test local nhưng chưa được tích hợp vào mốc báo cáo.

Ngày11/12/2026. Fixed source `09928d5743652f72e5b5cc3cf164ba9e07357d0c`, PR49 draft, base `huong/sprint3`. Đã xác nhận head và CI trực tiếp qua GitHub API. Thông tin Jira lấy từ bình luận PO10/12 do Hiền cung cấp; không tuyên bố đã truy cập trực tiếp board. Không đổi status/assignee, push, merge hoặc ghi Supabase chung.

## Đạt/tổng và cách đếm

| Lớp | Kết quả | Giới hạn |
|---|---|---|
| Backend fixed head | **457/457 Vitest +10/10 Node PASS** | HTTP mock và SQL fixture; không tự đại diện live auth |
| Frontend fixed head | **516 test duy nhất có kết quả PASS sau recheck** | Lượt đầu512 PASS/4 lỗi; file form chạy riêng13/13 PASS. Không cộng lặp13 vào516 hoặc gọi lượt đầu xanh |
| QA08 bổ sung | **4 test mới PASS**; nhóm chạy11/11 gồm7 cũ | Migration002 canonical/RLS ADMIN và rollback khi audit lỗi. Không sửa production source |
| QA09 gate overlay riêng | **69/69 PASS, 0 TODO** | 9 test framework bổ sung + các test hiện hữu; không cộng69 vào516 |
| QA07 độc lập | **15/15 mẫu thực PASS** | Tính lại từ nguyên liệu/vai trò, GET-only hosted; không chứng nhận DA07/import |
| Public GET hai tab | **11/11 PASS** | Validation, guest/bad token, warning envelope; không mutation |
| Public GET mở rộng | **6 PASS /9**, 2 FAIL counts, 1 BLOCKED_SCHEMA | Counts chờ migration004; comments RPC thiếu trong active chain |
| UI browser thực | **28/28 PASS**;32 ảnh | Chromium/Firefox,1440/390px, production mock=false, guest. Kiểm tra chức năng được nêu, không có nghĩa mọi API/UI feature đạt |
| Categories regression GET riêng | **0/1**, HTTP500/42501 | Carryover KAN-297; UI hiện lỗi rõ và vẫn có danh sách |
| Lint/syntax/build | PASS | FE4 warning hiện có; backend fixed syntax75 file; build có chunk716.84kB warning, dùng cấu hình Supabase public thật |
| CI đúng fixed head | completed/success | Run48579913849; không phải CI commit QA local mới |

Không cộng các lớp/tập con thành một tổng testcase. Không lặp backup, restore hoặc rehearsal copy đã PASS. Bằng chứng DB/JWT/RLS/D4/signup/rollback đã được đọc và reuse đúng source theo chỉ đạo PO; không gọi là tự chạy lại trong môi trường Windows này.

## Đối chiếu plan QA08a

**60 case: 46 PASS_AUTO +4 REUSED_PASS +4 PARTIAL +6 FAIL_RELEASE.** PASS_AUTO là lớp tự động được liệt kê, không là full hosted acceptance. REUSED_PASS dùng bằng chứng owner đã có. Sáu FAIL cùng bug QA08-B01, không phải sáu bug độc lập. Chưa tuyên bố đủ mọi official AC vì mapping/revision vẫn cần PO review.

Chi tiết expected/actual/lớp bằng chứng từng case: [matrix](qa08-pr49-case-results-2026-12-11.md), JSON cùng tên. Plan revision mới bỏ expected lỗi thời về LIKE-only, bỏ ghi chú hoặc chờ FE14 chưa có; áp dụng PO03 D1–D5 và chính sách licenseNULL.

## Những luồng đã kiểm tra

- **401/403 và phân quyền:** backend/me/admin/profile/post tests, guard RTL, canonical RLS test mới gồm cả ADMIN không đọc/sửa hồ sơ ăn uống của người khác. Guest browser vào tạo bài/hồ sơ/admin bị chuyển login, giữ đúng path/query. Reuse API/JWT/RLS local đã bàn giao; Auth ban thật của hosted còn phần riêng.
- **Dị ứng/chưa rõ:** API hai tab/catalog và RTL kiểm tra recipe conflict/unknown, tên+ID từ DTO, incomplete không hiện câu trấn an, không khẳng định an toàn. Browser gọi API nhóm thật, chọn nhóm, đổi tab/reload giữ session; mock bị tắt. Không biến tên nhóm/nguồnNULL thành xác nhận món an toàn.
- **Kiểm duyệt:** unit/SQL D2 fan-out,409, target author POST/COMMENT, không tự khóa, UI tải lại và retry. Bổ sung lỗi audit để xác nhận hide/report/audit rollback; reuse race hai admin trên Postgres mà owner đã kiểm chứng.
- **Tương tác:** Like/Dislike/null/counts, optimistic rollback, guest share không ghi sự kiện, comments/replies unit/SQL. Nhưng test comments cũ nạp legacy, nên bị đánh FAIL_RELEASE khi đối chiếu chuỗi SQL thực.
- **UI và Sprint1–2:** home/search/community/hai tab, responsive/overflow, guest guards trên2 browser×2 viewport; catalog/form/FE11/session/auth tests hiện hữu. Đã xem ảnh mobile ingredient và desktop search; ghi lỗi category hiện trên ảnh thay vì bỏ qua vì trang vẫn tải.

## Lỗi và bàn giao

[Bug register](qa08-pr49-bugs-2026-12-11.md) có actual, cách tái hiện và phần chờ:

1. **QA08-B01:** thiếu GET comments và overload create reply trong migration chain; ảnh hưởng C31–C34/C56/C60. Bản sửa `hien/QA08-PR49-comments-rpc-fix@b8711a8`,8/8 test PASS, chưa push/tích hợp/áp DB.
2. **QA08-B02 / KAN-297 carryover:** category500/42501; PO/DB owner xác nhận sửa hoặc defer chính thức, không tự GRANT.
3. C25/C41/C55/C57 còn giới hạn được nêu trong matrix và hướng dẫn còn lại. Trạng thái hosted chưa migration không tự là lỗi code mới; riêng RPC comments có bằng chứng thiếu cả trong source release chain.

**Đề nghị PO review báo cáo/plan, xác nhận người nhận và hạn cho bug, chọn head mới nếu nhận bản sửa.** Giữ NO-GO theo gate tích hợp; không đánh dấu Sprint3 hoàn tất hoặc coi bình luận đã hoạt động chỉ từ test kỹ thuật xanh. Hướng dẫn tiếp theo: [qa08-pr49-remaining-steps-2026-12-11.md](qa08-pr49-remaining-steps-2026-12-11.md).
