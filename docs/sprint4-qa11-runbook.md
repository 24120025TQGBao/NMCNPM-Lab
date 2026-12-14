# QA11 · Chạy hồi quy và lập báo cáo

KAN-321 · Chờ đóng tính năng 21/12/2026 lúc 22:00 giờ Việt Nam. Hạn báo cáo 22/12 trước Sprint Review. Kết quả bên dưới chỉ phục vụ chuẩn bị.

## Kiểm tra sớm ngày 14/12

| Bản kiểm tra | Đã chạy | Giới hạn |
|---|---|---|
| PR #49, 90d74ff | Backend cục bộ dùng Supabase thật, 9/9 GET công khai đạt. Danh mục trả 200 khi kiểm riêng | Kiểm tra INT03. Chưa xác nhận lịch sử migration trên hosted hay nghiệp vụ ghi |
| Nền 3187da4, backend giữ nguyên trên nhánh FE25 | 457/457 Vitest, 10/10 Node, lint đạt | Nhánh tạm thiếu hai migration so với PR #49 |
| FE25 trên nền 3187da4 | 521/521 Vitest, build đạt, lint còn 4 cảnh báo. Đã thử tìm món trên Chromium 159 và Firefox 159 | Khẩu vị chưa có mẫu dương. Chưa tính vào QA11 |

## 1. Chốt đầu vào cùng PO

- Xác nhận SHA sau INT04 và danh sách thay đổi kể từ bản thử. Đối chiếu đúng chuỗi migration, bao gồm RPC bình luận và quyền đọc danh mục, với Bảo. Chuỗi tháng 11 trên main cũ không phải chuỗi tháng 12 của Sprint 3.
- Đối chiếu 19 đầu vào. Nền và hợp đồng gồm KAN-274, 279, 297, 302. Backend gồm KAN-303 đến 307. Frontend gồm KAN-309 đến 314. Hai luồng xuyên suốt là KAN-315 và 316. Tích hợp và kế hoạch là KAN-318 và 320. Ghi SHA và ca bị ảnh hưởng nếu còn thiếu đầu vào.
- Xin PO duyệt QA10, phạm vi P1, cách tính FE18 và xác nhận mốc đóng tính năng với SM04. DO05 và DOC02 nhận kết quả sau QA11. Không chờ hai mục đó để bắt đầu QA11.
- Chốt máy thử, URL frontend, backend, DB thử, tài khoản mẫu, dữ liệu chuẩn, người trực sửa lỗi và người duyệt. Linh kiểm thử chéo FE25. Chỉ dùng dữ liệu thử cho ca ghi. Không ghi vào DB chung khi chưa được phép.

## 2. Chuẩn bị môi trường

1. Dùng bản tích hợp đã chốt. Trong từng thư mục `backend` và `frontend` chạy `npm ci`, `npm test`, `npm run lint`. Trong frontend chạy thêm `npm run build`. Lưu phiên bản Node, SHA, kết quả, số ca bỏ qua và cảnh báo. Nếu sai bản, dừng ghi nhận kết quả nghiệm thu.
2. Đối chiếu `.env.example` của hai thư mục, tắt mock, kiểm tra CORS, đăng nhập và đăng xuất. Dùng URL thử qua HTTPS mà cả máy tính và điện thoại truy cập được. Không nhập localhost của máy tính vào điện thoại.
3. Dùng hai hồ sơ trình duyệt sạch trên máy tính và một điện thoại thật. Ghi tên, phiên bản trình duyệt, hệ điều hành và model điện thoại. Thử cấp và từ chối quyền vị trí, dùng bàn phím máy tính, chạm và cuộn trên điện thoại.
4. Chuẩn bị dữ liệu trong QA10. Kiểm tra đầu vào dương tính cho tìm kiếm và quán, số lượt tương tác ban đầu, tài khoản A, B, Q và L. Không để lộ token, cookie, khóa, vị trí cá nhân hoặc email trong ảnh và log.

## 3. Lập bảng và chạy

Dùng Python 3.10+ từ gốc repo. Ví dụ PowerShell khi QA10 ở worktree bên cạnh. Sau tích hợp, thay đường dẫn kế hoạch bằng `docs/sprint4-qa10-plan.md`. Dùng SHA của **bản ứng dụng đang kiểm tra**. Thư mục kết quả này nằm ngoài cây mã của worktree.

```powershell
$plan = '../QA10/docs/sprint4-qa10-plan.md'
$sha = Read-Host 'SHA bản tích hợp đã chốt'
$csv = "../QA11-$sha.csv"
python -X utf8 -B -m unittest discover -s scripts -p test_qa11_report.py
python -X utf8 -B scripts/qa11_report.py init $csv --plan $plan --build $sha
```

Bản kế hoạch đầu tiên có 52 ca × 3 môi trường, tổng 156 lượt, gồm 144 P0 và 12 P1. Có thể tạo bản luyện tập bằng cách bỏ `--build`. Bản PENDING không được ghi PASS hoặc FAIL. Mỗi ca đối chiếu ID với bảng QA10. Không sửa các cột nhận diện. Lưu CSV UTF-8, dấu phân cách phẩy.

| Cột | Cách điền |
|---|---|
| environment | Trình duyệt, phiên bản, hệ điều hành, model nếu là điện thoại |
| result | NOT_RUN khi chưa chạy, BLOCKED khi thiếu đầu vào, PASS hoặc FAIL sau khi thực hiện đủ bước |
| actual, evidence | Ghi điều quan sát được và đường dẫn bằng chứng đã che thông tin riêng. BLOCKED cần lý do trong actual |
| bug, owner, bug_priority, bug_status | Khi FAIL, tạo Bug Jira, liên kết ticket gốc và điền mã KAN, người sửa, mức P0–P3, OPEN hoặc CLOSED. Nhập thống nhất khi lặp trên nhiều thiết bị |
| po_decision | Ghi liên kết hoặc nội dung quyết định cho từng P0 còn mở. Chỉ dùng CUT cho P1 được PO bỏ trên cả ba môi trường |

Mỗi Bug cần có SHA, điều kiện, bước lặp, kỳ vọng, thực tế, phạm vi ảnh hưởng và bằng chứng. Nếu có nhiều lỗi trên một lượt, ghi Bug chính và dẫn các Bug bổ sung trong actual. Đối chiếu mọi Bug trên Jira khi bàn giao vì công cụ chỉ tổng hợp cột bug. Lưu bản cũ, tạo bảng riêng khi đổi SHA hoặc sửa kế hoạch. Chạy lại ca lỗi và luồng liên quan.

## 4. Tổng hợp trước Review

```powershell
python -X utf8 -B scripts/qa11_report.py report $csv --plan $plan --out "../QA11-$sha.md"
```

Lệnh tạo tệp mới và từ chối ghi đè. Đổi tên đầu ra khi lập lại báo cáo. Xem từng US, số đạt trên tổng lượt theo thiết bị, ca chặn, chưa chạy và P1 đã cắt. Một US chỉ ghi đạt khi mọi lượt trong phạm vi đều PASS. Kết luận này chỉ áp dụng cho ca được liệt kê. So sánh danh sách Bug còn mở với Jira, xin quyết định PO cho từng P0 chưa đóng, ghi rủi ro và gửi báo cáo cho PO trước Review. Chuyển SHA, kết quả, phạm vi cắt và vấn đề còn mở cho DO05 và DOC02.
