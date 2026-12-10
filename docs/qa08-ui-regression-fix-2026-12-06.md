# QA08 — sửa hồi quy UI-R01, 06/12/2026

Nhánh: `hien/QA08-ui-regression-fix`. Tạo từ main `b253f63`, sau đó lấy code `origin/fix/ui@b95b0a0` để sửa đúng component của thành viên. Không sửa hoặc push nhánh `fix/ui`.

## Lỗi và căn cứ

**UI-R01 là mã ghi nhận local, chưa phải Jira Bug.** Nhóm kết quả không có món vẫn xuất hiện dưới dạng tab số 0. AC `docs/sprint2-acceptance-criteria.md`, **S2-02.10**, yêu cầu nhóm không có món không hiển thị. Chưa thấy quyết định PO thay thế quy tắc này trên repo.

Tái hiện: có kết quả chỉ thuộc `MISSING_1_2` và `INCOMPLETE`. UI trước sửa hiển thị cả bốn tab, gồm Nấu ngay/Cần đi chợ rỗng. Test mới mong đúng hai tab; trước sửa **4 PASS, 1 FAIL**.

Bản sửa chỉ tạo tab cho nhóm có món; khi truy vấn mới loại nhóm đang chọn, giao diện chọn nhóm còn tồn tại theo thứ tự chuẩn. Giữ thiết kế tab V7, thứ tự món từ API, tỷ lệ có trọng số, nhóm thiếu dữ liệu và các tiện ích FE11.

## Kiểm chứng

- 5 test mới: ẩn nhóm rỗng; công thức thiếu dữ liệu dù khớp 100%; thứ tự API/tỷ lệ khác số đếm; thay kết quả khi tab cũ mất; kết quả rỗng không thành lỗi.
- Toàn bộ frontend: **235 PASS, 0 FAIL**. Lint: 0 lỗi, 4 cảnh báo có sẵn. Build đạt.
- [Bằng chứng QA08 đã lưu trên branch archive](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/fda2058afbd3b0d1f384ce6dd138c7b37d8896c3/docs/qa08-ui-regression-evidence-2026-12-06.json). Dependency dùng lại qua junction, không phải một lần `npm ci` sạch.
- Không dùng dữ liệu giả để thay contract, không kiểm thử E2E Playwright, không ghi Supabase. Đây là hồi quy UI, chưa phải nghiệm thu bản tích hợp Sprint 3.

## Bàn giao

Chạy `npm test --prefix frontend`, `npm run lint --prefix frontend`, `npm run build --prefix frontend`. Xem phạm vi sửa so với nhánh thành viên bằng `git diff origin/fix/ui...hien/QA08-ui-regression-fix` sau khi commit.

Code đã sẵn sàng review local. Chưa push; CI của commit sửa chưa chạy trên GitHub. Sau khi được phép push, có thể review phần sửa trên nền `fix/ui`; không nhập toàn bộ code UI vào PR tài liệu QA08 một cách ngầm định. Hương/TV2 cần review component; Hiền tạo Jira Bug bằng tài khoản được cấp, kèm AC, bước tái hiện, test đỏ/xanh và SHA bản sửa; người nhận/hạn xử lý phải được xác nhận, không tự coi đã gán ticket.
