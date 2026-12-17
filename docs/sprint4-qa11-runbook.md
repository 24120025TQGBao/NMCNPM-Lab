# QA11 · Chạy hồi quy và lập báo cáo

KAN-321 · Chờ đóng tính năng 21/12/2026 lúc 22:00 giờ Việt Nam. Hạn báo cáo 22/12 trước Sprint Review. Kết quả bên dưới chỉ phục vụ chuẩn bị.

## Kiểm tra sớm ngày 16/12

| Bản kiểm tra | Đã chạy | Giới hạn |
|---|---|---|
| main 44a2d6d | Chuỗi tháng 12 có 9 migration. QA07 đọc Supabase qua backend cục bộ đạt 15/15 | Kiểm tra mã nguồn và dữ liệu công khai, chưa xác nhận lịch sử migration hosted |
| Backend cùng nền trên FE25 | 474/474 Vitest, 10 ca Node gốc và 6 tình huống lọc SQL cục bộ đạt. Lint đạt | Cần kiểm tra lại trên SHA đóng tính năng |
| FE25 | 541/541 Vitest, build đạt, lint còn 4 cảnh báo. Chromium 159 và Firefox 159 đều đạt 5/5 nhóm thao tác tìm món. Kiểm tra GET bộ lọc trên dữ liệu thật đạt 6/6 | Cần Linh kiểm thử chéo, chưa chạy điện thoại thật |
| KAN-297 8f0f656 | 10 loại đúng quy tắc, hai biên độ dài hợp lệ và 7 ca sai trả mã mong đợi. Khớp 99/99 liên kết khẩu vị trên 72 ID món khi so seed với GET | Trên nhánh riêng. Chưa coi migration mới đã được áp trên hosted |
| S46 trên main 44a2d6d | **FAIL cục bộ**. PUBLIC đạt, HIDDEN và DELETED vẫn trả công thức qua match_dishes_v2 | Đối chiếu riêng trên bản tích hợp sau sửa. Không đưa kết quả này vào bảng sau freeze |
| BE21 0d3d8ff | 59/59 ca restaurants.test.js đạt | Kiểm tra khung route, quyền, validation và phản hồi 501. Chưa có đủ nghiệp vụ quán |
| BE24 02e677d | 103/103 ca post-edits, post-edits-database và moderation đạt | Kiểm tra độc lập trên nhánh triển khai, chưa xác nhận DB18 hosted |
| FE18 3793453 | 11/11 ca BaseMap đạt | Component bản đồ riêng, chưa kiểm tra tích hợp FE19 và dữ liệu quán |
| DO05 | 12/12 GET đạt trên ứng dụng cục bộ và dữ liệu Supabase thật. Đã kiểm tra 401, danh mục, chi tiết công thức, số đếm bài và bình luận | Chưa triển khai production |

## Đối chiếu ngày 17/12

Remote `integration/sprint4-main-20261215` đã bị gỡ. Khi quét repo, các PR BE20–BE24 và FE18 hướng vào `integration/sprint4@b483a1a`, các PR #66–70 vẫn nhắm vào `main@44a2d6d`. Đề nghị PO xác nhận SHA tích hợp trước khi chạy chính thức. Không cộng kết quả từ các nhánh độc lập vào bảng sau freeze.

| Phiên bản | Kết quả cục bộ | Phạm vi |
|---|---|---|
| BE22 29e9253 + DB18 402f143 | Nạp 2 lần, 12 quán và 17 mục thực đơn. 11/11 kiểm tra SQL, 19/19 yêu cầu GET qua Express đạt | Supertest dùng router thật và kết nối RPC qua PGlite với vai trò anon. Không xác nhận PostgREST hosted hoặc quyền ghi |
| BE22 | 59/59 kiểm thử restaurants.test.js | Có kiểm tra 501 cho các thao tác ghi đang xây dựng, chưa đủ để kết luận BE21 hoàn tất |
| FE20 4ad0447 | 12/12 kiểm thử gồm 11 ca BaseMap và 1 ca form. Chromium giữ dữ liệu, gửi lần lượt false và true khi xác nhận nghi trùng, xử lý thông báo trùng hệt | Chạy component với phản hồi giả lập, chưa tạo quán thật |
| KAN-298 2359fb4 | 10/10 ca TC01–TC10 trên chuỗi migration đánh số | Kiểm tra SQL tìm theo từ giữa, dấu, tên đồng nghĩa, thứ tự và ký tự đặc biệt |
| DO05 | 7/7 kiểm thử script, gồm đối chiếu món và giá trên quán mẫu | Chưa chạy luồng quán trên production |

### Lỗi FE20 ở S20 · Tọa độ 0 hiển thị sai trên bản đồ

Tại `4ad0447`, form gửi đúng tọa độ nhưng giá trị truyền cho marker trên bản đồ bị thay khi một tọa độ bằng 0. Đã kiểm tra component thật với BaseMap và API giả lập, đối chiếu đối số marker với payload gửi khi nhấn **Thêm quán**. Kết quả chưa có mã Bug Jira.

| Nhập và gửi (vĩ độ, kinh độ) | Marker nhận | Kết quả |
|---|---|---|
| (10.78, 106.69) | (10.78, 106.69) | PASS |
| (0, 106.69) | (10.7769, 106.69) | FAIL |
| (10.78, 0) | (10.78, 106.7009) | FAIL |

Để tái hiện, chép [bộ kiểm tra tọa độ](qa11-fixtures/RestaurantCoordinates.test.jsx) vào `frontend/src/features/restaurants/` trong bản thử FE20 riêng. Từ `frontend` chạy `npm ci` rồi `npm test -- src/features/restaurants src/components/map/BaseMap.test.jsx`.

Đề xuất cho Hương trong `CreateRestaurantPage.jsx` là chỉ dùng tọa độ mặc định khi ô trống. Biểu thức `Number(form.lat) || 10.7769` thay cả số 0 hợp lệ. Đã thử trên bản sao tách rời và đạt 15/15 ca gồm 3 ca tọa độ, 1 ca form và 11 ca bản đồ. Chưa sửa nhánh FE20 của nhóm.

```jsx
const point = {
  lat: form.lat === '' ? 10.7769 : Number(form.lat),
  lng: form.lng === '' ? 106.7009 : Number(form.lng),
}
```

### Tái lập trên máy thử

Tạo hai checkout riêng của BE22 tại `29e9253` và search-ingredients tại `2359fb4` bên cạnh checkout QA11. Đặt tên lần lượt là `BE22` và `Search17`. Cần có commit `402f143` của nhánh db trong lịch sử Git cục bộ. Từ thư mục `backend` của QA11 chạy các lệnh sau.

```powershell
npm ci
npm --prefix ../../BE22/backend ci
node tests/qa11-restaurants-local.mjs ../../BE22
node tests/qa11-ingredients-local.mjs ../../Search17
```

Bài thử quán dùng chín migration nền, hai tệp hosted DB18, `restaurants_read.sql` và seed của nhóm. Chủ quán và danh mục món là dữ liệu tạo trong bộ nhớ. Bài thử nguyên liệu chỉ lấy 10 ca KAN-298 từ script gốc, nạp trên nền mới và cho phép gán ID cố định vào cột identity của fixture. Không đặt khóa hosted và không ghi dữ liệu thật.

**Điểm cần chốt cho S43.** Ba bài có điểm 5, 4 và 4 cùng một bài ẩn 1 sao cho average=4,3 và count=3. Thêm một bài công khai NULL điểm làm count tăng lên 4 trong khi average vẫn là 4,3. Đã xác nhận cách tính hiện tại, chờ PO thống nhất cách hiển thị và Linh đối chiếu tên cột với Bảo.

## Phát hiện trước khi đóng tính năng · S46

**Công thức thuộc bài bị ẩn hoặc xóa mềm còn xuất hiện trong RPC đối sánh và gợi ý.** Tái hiện theo [bàn giao BE20](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/e9844a7/docs/sprint4-be-linh-handoff.md), mục 10.13 dòng 14 của contract. Châu phụ trách luồng gợi ý, Bảo hỗ trợ SQL. Chưa xác nhận mã Bug Jira.

1. Từ `backend` của nhánh QA11, chạy `npm ci` và `node tests/qa11-s46-local.mjs`. Script tạo DB PGlite trong bộ nhớ từ các migration có phiên bản số, không kết nối hosted.
2. Bộ thử có duy nhất một công thức đang hoạt động, một bài liên kết và một nguyên liệu. Nhóm dị ứng chọn để kiểm tra không xung đột với nguyên liệu. Từng trạng thái bài được thử độc lập rồi hoàn tác.
3. Đối chiếu `get_catalog_recipe` với `match_dishes_v2` trong hai trường hợp có nguyên liệu và không có nguyên liệu kèm lọc dị ứng. Bảng ghi sự xuất hiện của **ID công thức**.

| Trạng thái bài | Mong đợi cả ba phép kiểm | Chi tiết | Đối sánh | Gợi ý có lọc dị ứng |
|---|---|---|---|---|
| PUBLIC | Có | Có | Có | Có |
| HIDDEN | Không | Không | Có | Có |
| DELETED | Không | Không | Có | Có |

Script trả mã thoát 1 khi còn sai khác. Sau khi sửa, chạy lại trên chuỗi migration tích hợp và kiểm tra thêm món có cả công thức riêng tư lẫn công khai. Xác minh API chỉ chọn công thức công khai. Chưa kết luận về giao diện hoặc dữ liệu hosted từ phép thử SQL cục bộ.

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

Kế hoạch ngày 17/12 có 64 ca × 3 môi trường, tổng 192 lượt, gồm 180 P0 và 12 P1. Báo cáo đếm riêng số ca đạt cả ba môi trường và số lượt đạt. Có thể tạo bản luyện tập bằng cách bỏ `--build`. Bản PENDING không được ghi PASS hoặc FAIL. Mỗi ca đối chiếu ID với bảng QA10. Không sửa các cột nhận diện. Lưu CSV UTF-8, dấu phân cách phẩy.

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
