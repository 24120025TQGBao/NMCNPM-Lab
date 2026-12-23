# QA11 · Báo cáo kiểm thử Sprint 4 ngày 23/12/2026

**Chưa đủ điều kiện nghiệm thu.** S46 và S50 còn sai khác ở tầng dữ liệu. Khi đối chiếu GitHub, `main` ở `c43683e`, `integration/sprint4` vẫn ở `b483a1a` ngày 15/12. Chưa xác định được một SHA tích hợp cuối bao gồm các thay đổi vừa kiểm thử.

## 1. Phạm vi và kết quả

QA10 phiên bản `bee8f8ae93c5` gồm 50 ca Sprint 4 và 16 ca hồi quy trên 26 user story. Ma trận bản cuối còn 198 lượt chưa chạy (186 P0, 12 P1). Chưa có user story nào được xác nhận đạt trên cả ba môi trường. Không tính các lần chạy lặp, kiểm tra từng bước hay kiểm thử nhánh thành lượt đạt của ma trận.

| Môi trường hoặc bản thử | Kết quả | Giới hạn |
|---|---|---|
| FE25 `30066f7`, Chromium 159.0.8154.6 | 9/9 bước đạt | Phiên khách, cửa sổ 1180 × 800, ứng dụng cục bộ |
| Cùng bản, Firefox 159.0 | 9/9 bước đạt | Cùng dữ liệu và tình huống |
| Điện thoại thật | Chưa chạy | Cần URL HTTPS và thiết bị thực tế |
| DO05, FE25 `30066f7` và Supabase | 12/12 GET cơ bản. Ghép thêm router BE22 `d3a9b55` và BE23 `c6ee57a` đạt 15/15 với món 39, quán 1 | Định tuyến cục bộ theo API. Chưa kiểm tra deployment Vercel. Không cộng hai lượt chạy |
| R08, main `c43683e` | 15/15 món đúng công thức, tỷ lệ và ID nguyên liệu thiếu. Thứ tự 64 kết quả đúng với bộ đầu vào thử | Chỉ đối chiếu dữ liệu công khai qua GET |
| KAN-298 trên main | 10/10 ca tra cứu SQL đạt | PostgreSQL trong bộ nhớ |

### Luồng trên hai trình duyệt

Mỗi trình duyệt hoàn thành cùng chín bước sau, không ghi nhận lỗi JavaScript của trang.

1. Tìm `pho` với loại `MON_NUOC` được bốn món.
2. Thêm `THANH` và 120 phút, nhận đúng các ID 39, 40, 41, 42.
3. Vào chi tiết rồi quay lại, giữ đủ bốn tiêu chí.
4. Chuyển sang `CAY` và 60 phút, báo rỗng và giữ hết tiêu chí trong URL.
5. Tải lại, chọn từ khóa đã tìm, xóa lịch sử và kiểm tra sau lần tải lại kế tiếp.
6. Đổi gợi ý, quay lại và đối chiếu đúng đường dẫn món trước.
7. Mở chi tiết từ thẻ gợi ý.
8. Từ món 42 mở danh sách công thức qua **Tự nấu**.
9. Mở công thức từ danh sách, kiểm tra đường dẫn, tên từng nguyên liệu và nội dung từng bước nấu với phản hồi API.

Các bước trên cung cấp bằng chứng cho US1, US2, US3, US8, US9. Vẫn cần kiểm tra phân trang, phiên thành viên, định lượng và các biên của QA10 trên bản chốt.

### Kiểm tra nhánh phụ thuộc

| Phạm vi | Mốc kiểm tra | Kết quả |
|---|---|---|
| US2, US6, US10–11, US15 | FE21 `c94506e` chứa FE19 `3ac28e4`, dùng bộ SearchHistory FE25 | 43/43 ca chọn lọc. Kỳ vọng liên kết Ăn ngoài đã được sửa ở nguồn |
| US10–11 | BE22 `d3a9b55` | 71/71 test chọn lọc. 13 kiểm tra SQL và 24 kiểm tra HTTP trong bộ ghép đạt. Điểm 4,3 từ 3 lượt chấm trên 4 đánh giá công khai |
| US14 | BE24 `bca4a98` | 146/146 ca chọn lọc đạt. Khi nạp thử thêm SQL PENDING, thành viên khác không đăng được nháp, nháp thiếu dữ liệu được giữ, đăng thành công tạo ID mới và xóa mềm nháp |
| US15–16 | DB `81e985d` và BE25 `f3f3338` | Lỗi BE23 42703 đã hết. Thích và bỏ thích trả đúng số lượt và trạng thái. Tìm bài theo tên quán không dấu, phân trang và loại quán ẩn hoặc xóa đều đạt. Còn S50 |
| US16 | BE25 `f3f3338` | 54/54 ca đã chạy đạt. 18 ca tìm bài bị chặn ngay khi chuẩn bị dữ liệu, 27 ca thay đổi bình luận chưa chạy trên DB thật. Trong DB cục bộ, sửa và xóa mềm bình luận của mình đạt, người khác bị từ chối. Không thể sửa hoặc xóa khi quán bị ẩn hoặc xóa |
| US14, US22 | FS03 `e012f31` | Backend 16/16, frontend 9/9 trên các bộ chọn lọc. Chưa tải tệp thật lên Storage |

US4, US5, US7, US12 và US13 cần kiểm tra lại luồng thành viên và chủ quán trên INT04. US17–19 cần xác minh đầy đủ hành vi dị ứng, đối sánh và ghim nguyên liệu. US20–26 cần tài khoản thử và bằng chứng cho từng vai trò. Xem [nhật ký các lượt trước](sprint4-qa11-runbook.md) để đối chiếu từng nhánh.

### Đầu vào còn thiếu cho BE25

Kiểm tra chỉ đọc ngày 23/12 cho thấy vai trò anon đọc được 8 bài RECIPE phù hợp, 12 quán và không có bài REVIEW công khai gắn quán ACTIVE đáp ứng điều kiện test. Truy vấn `search_public_posts` trả 200. Thiếu bài mẫu làm bước chuẩn bị của `be25-post-search-db.test.js` dừng trước 18 ca. Số liệu quán 15/15 chỉ xác nhận trường hợp danh sách đánh giá trống trên mẫu đã chọn. Ca có điểm, NULL và bài ẩn đã kiểm tra trong DB cục bộ. Xem [hướng dẫn chuẩn bị dữ liệu và điện thoại](sprint4-qa11-runbook.md#kiem-thu-thu-cong).

## 2. Hai lỗi cần xử lý

| Ca QA10 | Bước tái hiện và kết quả | Hướng xử lý đề xuất |
|---|---|---|
| S46 · US14 · P0 | Main `c43683e` với 12 migration. Tạo một bài công khai liên kết một công thức. Chuyển bài sang HIDDEN rồi DELETED trong hai giao dịch riêng. Chi tiết bị chặn đúng nhưng cả đối sánh và gợi ý lọc dị ứng vẫn trả ID công thức ở hai trạng thái | Châu và Bảo rà `match_dishes_v2`. Giữ công thức công khai còn hợp lệ, loại công thức chỉ thuộc bài ẩn hoặc xóa. Thử thêm món có nhiều công thức |
| S50 · US15 · P0 | Nạp 18 migration DB và 2 migration BE25 theo phiên bản. Thành viên khác tương tác với REVIEW công khai khi quán ACTIVE đạt. Đổi quán sang HIDDEN rồi DELETED. Chi tiết và tìm bài đã ẩn nhưng cả 6 lệnh thích, tạo bình luận, chia sẻ vẫn nhận ghi | Châu và Bảo kiểm tra điều kiện quán ACTIVE của cả ba RPC. Kỳ vọng ERR_POST_NOT_FOUND, API 404 và không phát sinh dữ liệu. Thử thêm báo cáo qua HTTP |

Các lỗi trên được tái hiện cục bộ và mọi phép ghi đều thực hiện trên DB thử trong bộ nhớ. P0 là mức của ca QA10. Chưa xác minh mã Bug Jira hay quyết định của PO. Không suy ra tình trạng DB hosted từ các phép thử này.

## 3. Chạy lại và bàn giao

- [Hướng dẫn tái lập SQL và lập ma trận QA11](sprint4-qa11-runbook.md). Đối chiếu lại dữ liệu mẫu nếu seed thay đổi.
- Để lặp các bước trình duyệt, dùng checkout FE25 với `npm ci` cho backend và frontend, build frontend ở chế độ API cùng origin. Cần Node, Playwright với Chromium và Firefox, đường dẫn module `playwright-core` trong `QA_PLAYWRIGHT` và cấu hình backend hợp lệ. Chạy từ gốc QA11 với biến môi trường chỉ nạp vào tiến trình backend. Script chỉ phục vụ localhost và các luồng công khai.
- Sau khi nhận SHA chốt, tạo ma trận mới cho SHA đó. Chạy Chromium, Firefox và điện thoại thật trên cùng bản. Ghi phiên bản hệ điều hành và trình duyệt, URL, kết quả, bằng chứng đã lọc thông tin cá nhân và mã lỗi liên quan. Đối chiếu Bug với Jira, kiểm tra lại S46, S50 và xác nhận quyết định PO trước khi phát hành.

```powershell
node --env-file=../../../backend/.env scripts/qa11-public-browser.mjs ../FE25
```

Đường dẫn trên dùng bố cục worktree của nhóm. Không sao chép khóa vào mã nguồn hoặc ảnh chụp.
