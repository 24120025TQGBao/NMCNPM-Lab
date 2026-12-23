# QA11 · Chạy hồi quy và lập báo cáo

KAN-321 · Cập nhật 23/12/2026. Xem [báo cáo kiểm thử tạm thời](sprint4-qa11-report.md) để biết các lỗi còn mở, bản đã thử và điều kiện chạy nghiệm thu. Các mục ngày 16–20/12 bên dưới là lịch sử.

## Lịch sử ngày 20/12

Nền `main@5304db6` đã chuyển sang thích hoặc bỏ thích và đổi contract hồ sơ. `integration/sprint4@b483a1a` chưa phải bản chốt. Kết quả dưới đây chỉ dùng để đối chiếu trước khi đóng tính năng. Những mục theo ngày cũ ở dưới giữ lại để truy vết.

| Hạng mục | Kết quả cục bộ | Việc tiếp theo |
|---|---|---|
| BE22 `06167f1`, DB `575e375` | 71/71 test chọn lọc. Trên 14 migration, nạp seed hai lần vẫn có 12 quán và 17 mục. Đạt 11 kiểm tra SQL gốc và 24 kiểm tra HTTP thông thường. S43 danh sách và chi tiết đều cho 3 lượt, trung bình 4,3 dù có thêm bài NULL. S49 đúng cả tên, phân trang, không khớp và hai đầu vào sai | Châu đã sửa hai lỗi trên BE22. Chạy lại sau INT04 và kiểm tra thống kê BE23 |
| BE23 `c6ee57a` | **FAIL** khi nạp `PENDING_be23_reviews.sql` trên DB mới. SQLSTATE 42703, `cx.loai_cam_xuc` không còn tồn tại sau `20261220104123_post_reactions_like_only.sql`. Đã hoàn tác phần nạp lỗi. Chưa thể kiểm tra danh sách và chi tiết riêng của BE23 | Linh, Bảo rà các dòng 88, 128–134 và biểu diễn my_reaction theo main. Kiểm tra lại trên bộ migration sạch trước khi đánh số |
| S50 | RPC thích, bình luận và chia sẻ nhận ghi khi quán ACTIVE. Cả 6 thao tác trên HIDDEN và DELETED vẫn nhận ghi. Tất cả được hoàn tác trên DB trong bộ nhớ | Châu và Bảo chặn tương tác khi quán không ACTIVE. Cần kiểm tra thêm báo cáo và HTTP 404 |
| S46 | Trên 10 migration của main, PUBLIC đúng, HIDDEN và DELETED vẫn lọt vào đối sánh và gợi ý dù đã bị chặn ở chi tiết | Chờ sửa RPC rồi chạy lại |
| S33–34 · BE25 `4d1c0ef` | 44/44 kiểm thử chọn lọc. RPC tìm đánh giá trả 4 bài công khai trên hai trang, không lặp, không trả bài khi quán bị ẩn hoặc xóa | Kiểm tra tìm bài trên giao diện tích hợp. Chưa kết luận về quyền sửa và xóa bình luận |
| FS01 `47304fd`, FS02 `90a99e4`, FE22 `55474e4` | FS01 đạt 28/28 backend và 12/12 frontend. FS02 đạt 32/32 backend và 40/40 frontend. FE22 đạt 16/16 về nháp và sửa bài | Các bộ test chạy trên từng nhánh. Đối chiếu thay đổi hồ sơ của main khi ghép FS02 |
| S07 · BE26 `fd99135` | 63/63 test gợi ý của nhánh. Thêm 4/4 ca thành viên dùng router và service thật, Auth và dữ liệu giả lập. FE25 đạt 5/5 ca giao diện Khám phá mới | Chờ xác nhận P1, kiểm thử chéo và kiểm tra với tài khoản thật |
| KAN-298 | 10/10 ca SQL tìm nguyên liệu đạt trên bộ thử | Xác minh migration tìm nguyên liệu được đưa vào INT04 |

**Ghép thử FS02 và BE26.** Hai nhánh cùng thay danh sách tham số `getSuggestions` trong `backend/src/services/suggestions.service.js`. Trên bản sao, giữ cả `explore = false`, `userId = null` và `prioritizePreferences = false`. Ghép phần controller, thêm route BE26, giữ cờ ưu tiên của FS02 cho gợi ý thường và cờ explore cho nhánh khám phá. Ba tệp `suggestions.test.js`, `suggestions-preferences.test.js` và `qa11-explore.test.js` đạt 75/75. Đây là lượt thử có các ca trùng với kiểm tra từng nhánh. Chưa sửa nhánh của thành viên hoặc INT04.

Để tái lập S07, chép [bộ thử thành viên](qa11-fixtures/qa11-explore.test.js) vào `backend/tests` của checkout BE26 dùng riêng cho QA. Chạy `npm ci` rồi `npx vitest run tests/qa11-explore.test.js` trong backend. Bộ thử cấp danh sách món đủ điều kiện giả lập từ RPC, chưa xác nhận nội dung lọc dị ứng thực tế của DB hoặc RLS.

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

### S20 · Lỗi tọa độ 0 ở bản cũ, đã kiểm tra lại bản sửa ngày 19/12

Tại `4ad0447`, form gửi đúng tọa độ nhưng giá trị truyền cho marker trên bản đồ bị thay khi một tọa độ bằng 0. Đã kiểm tra component thật với BaseMap và API giả lập, đối chiếu đối số marker với payload gửi khi nhấn **Thêm quán**. Kết quả chưa có mã Bug Jira.

| Nhập và gửi (vĩ độ, kinh độ) | Marker nhận | Kết quả |
|---|---|---|
| (10.78, 106.69) | (10.78, 106.69) | PASS |
| (0, 106.69) | (10.7769, 106.69) | FAIL |
| (10.78, 0) | (10.78, 106.7009) | FAIL |

Để tái hiện, chép [bộ kiểm tra tọa độ](qa11-fixtures/RestaurantCoordinates.test.jsx) vào `frontend/src/features/restaurants/` trong bản thử FE20 riêng. Từ `frontend` chạy `npm ci` rồi `npm test -- src/features/restaurants src/components/map/BaseMap.test.jsx`.

Hương sửa tại `030cd26`. Tại `d21e91f`, cả ba tọa độ đều đúng. Tổng 17/17 đạt, gồm 11 ca BaseMap, 2 ca tạo quán, 1 ca quản lý thực đơn và 3 ca độc lập. Cần chạy lại với API thật trên INT04.

## Đối chiếu ngày 19/12

Dùng [BE20 b9c0d6f](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/b9c0d6f/docs/api.md) và phản hồi [DB18](https://nmcnpm1661.atlassian.net/browse/KAN-279?focusedCommentId=10088). Các kết quả sau là kiểm tra riêng từng nhánh trước khi tích hợp.

| Ca | Kết quả quan sát | Cần xử lý |
|---|---|---|
| S43 | DB18 nạp hai lần vẫn có 12 quán, 17 mục. Với bài công khai 4, 4, 5, NULL và bài ẩn 1 sao, BE21 và BE23 cho 4 bài công khai, 3 lượt chấm, trung bình 4,3. BE22 vẫn trả count=4 ở cả danh sách và chi tiết | Châu kiểm tra hai phép đếm ở BE22. Chỉ đếm điểm khác NULL, giữ tổng phân trang của BE23 là 4 |
| S49 | BE22 lọc Phở bò và `  pHo    mAy SOM  ` với limit=1 cho tổng 3 thay vì 1. Tên không tồn tại cho tổng 12 thay vì 0. Cả q trắng và q=x trả 200 | Châu bổ sung lọc tên theo mục 10.10, trả 400 VALIDATION_ERROR tại q khi quá ngắn |
| S50 | Khi quán HIDDEN hoặc DELETED, get_public_review trả NULL nhưng RPC cảm xúc, bình luận và chia sẻ đều nhận ghi. Đã hoàn tác sau mỗi phép thử | Châu và Bảo kiểm tra điều kiện quán ACTIVE theo 10.13 dòng 15. Cần ERR_POST_NOT_FOUND. Kiểm tra tiếp báo cáo và HTTP 404 trên bản tích hợp |
| S46 | Chạy lại trên 9 migration của main, hai trạng thái ẩn và xóa vẫn sai như bảng bên dưới | Chờ sửa RPC đối sánh và gợi ý |
| FE19/21 | `59f4b94` đạt 40/41 ca chọn lọc. `CatalogFlow.test.jsx` còn kiểm tra nút Quán ăn Sắp có đã bị thay bằng liên kết Ăn ngoài | Hương cập nhật kỳ vọng tại FE19. Bản thử đổi sang kiểm tra href `/restaurants?dish_id=101` và dùng SearchHistory của FE25 `b50da74` đạt 556/556, build đạt, có cảnh báo kích thước bundle |
| BE21/23, BE24 | `c6ee57a` đạt 300/300 ca chọn lọc liên quan bài viết, quán, đánh giá và tương tác. `3244180` đạt 111/111 ca chọn lọc về chỉnh sửa và kiểm duyệt | Kiểm tra lại sau INT04 |

Script quán đạt 11 kiểm tra SQL gốc và 24 kiểm tra HTTP qua hàm `get`. Ba RPC tương tác đều nhận ghi hợp lệ từ thành viên khác khi quán ACTIVE. Có 12 sai khác khi đối chiếu thêm dữ liệu trả về, hai yêu cầu q sai và quyền ghi, gồm 2 ở S43, 4 ở S49 và 6 ở S50. Script thoát 1 khi còn sai khác. Các lượt thử này không cộng vào báo cáo nghiệm thu.

## Tái lập với các phiên bản ngày 23/12

Dùng checkout riêng của BE22 tại `d3a9b55` bên cạnh QA11, đặt tên `BE22d23`. Cần có lịch sử Git của `81e985d` (DB), `f3f3338` (BE25) và `bca4a98` (BE24) để đọc SQL. Chạy trong thư mục `backend` của QA11 đã đồng bộ main `c43683e`.

```powershell
npm ci
npm --prefix ../../BE22d23/backend ci
node tests/qa11-ingredients-local.mjs ..
node tests/qa11-s46-local.mjs
node tests/qa11-restaurants-local.mjs ../../BE22d23 --pending-drafts
```

Chạy từng lệnh riêng. S46 và bài thử quán trả mã 1 khi phát hiện sai khác. Bài thử quán ghép theo thứ tự phiên bản 18 migration DB (đã gồm BE21 và BE23) và hai migration BE25. Không nạp lại SQL PENDING cũ của BE23. Khối thử NULL cuối tệp SQL BE22 được bọc giao dịch riêng để không làm thay đổi bộ mẫu. Cờ `--pending-drafts` chỉ thêm phép thử nháp riêng sau khi chạy xong các ca quán. Bỏ cờ để dùng riêng 20 migration đánh số.

Tất cả dữ liệu ghi trong các lệnh trên nằm ở PGlite trong bộ nhớ. Không cần khóa hosted. Không bật `BE25_RUN_REAL_DB` cho DB chung. Trong CI clone nông, phải lấy đủ các commit liên quan trước khi chạy phép kiểm tra ghép nhánh.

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

<a id="kiem-thu-thu-cong"></a>

## Việc cần phối hợp sau ngày 23/12

### Dữ liệu BE25 và tài khoản thử

1. Nhờ PO xác nhận SHA INT04, URL thử và một dự án Supabase thử được phép ghi. Cần đủ migration DB18, BE21, BE22, BE23 và hai migration BE25. Không dùng tài khoản cá nhân hoặc DB chung cho bộ thử tạo và xóa bình luận.
2. Dùng hai tài khoản thành viên thử A, B khác nhau, đang ACTIVE và có hồ sơ. Kiểm tra bằng A có một bài công thức công khai có công thức và một bài đánh giá công khai gắn quán ACTIVE. Nếu thiếu, tạo trên môi trường thử bằng giao diện hoặc API đã tích hợp. Tiêu đề mỗi bài có ít nhất hai ký tự sau trim. Chấm điểm nguyên 1–5 cho đánh giá.
3. Đăng xuất, tìm lại hai bài bằng tiêu đề ở từng loại RECIPE và REVIEW. Tra cứu được khi là khách mới chạy tiếp. Nếu không thấy, kiểm tra trạng thái bài, quán và quyền đọc trước khi thay đổi dữ liệu.
4. Trong backend của bản thử có BE25, cấu hình Supabase cho đúng môi trường thử và khai báo `BE25_TEST_EMAIL_A`, `BE25_TEST_PASSWORD_A`, `BE25_TEST_EMAIL_B`, `BE25_TEST_PASSWORD_B` qua biến môi trường cục bộ. Không đưa các giá trị vào Git, Jira hoặc bằng chứng.
5. Chạy từng bộ riêng. Bài thứ hai ghi, sửa và xóa mềm bình luận. Chỉ chạy trên dự án thử đã xác nhận. Sau khi chạy, đối chiếu kết quả, kiểm tra dữ liệu thử còn lại và dọn theo phân công.

```powershell
$env:BE25_RUN_REAL_DB = '1'
try {
  npx vitest run tests/be25-post-search-db.test.js
  if ($LASTEXITCODE -ne 0) { throw 'Cần kiểm tra lại dữ liệu bài công khai.' }
  npx vitest run tests/be25-comment-mutations-db.test.js
  if ($LASTEXITCODE -ne 0) { throw 'Cần đối chiếu lỗi bình luận.' }
} finally {
  Remove-Item Env:BE25_RUN_REAL_DB -ErrorAction SilentlyContinue
}
```

### Điện thoại và nghiệm thu

1. Dùng cùng URL HTTPS và SHA với hai trình duyệt desktop. Ghi model, hệ điều hành và phiên bản trình duyệt. Tạo bảng theo mục 3 rồi lọc cột device = Phone.
2. Chạy đủ các dòng theo QA10. Với S13–S17 kiểm tra cho phép và từ chối vị trí, nhập tay, chạm marker, cuộn danh sách, xoay màn hình và quay lại. Với R07 kiểm tra sao chép danh sách vào ứng dụng ghi chú. Với các ca đổi tài khoản, xác minh thông tin cũ không còn hiển thị.
3. Lưu bằng chứng theo mã ca, loại thiết bị và SHA. Ẩn thông tin riêng tư. Ghi kết quả vào đúng dòng, không dùng kết quả mô phỏng desktop cho Phone.
4. Nhờ PO đối chiếu hai phát hiện S46 và S50 với Bug hiện có trước khi tạo mới. Khi có mã Jira, ghi chủ xử lý, mức độ, trạng thái và quyết định PO vào báo cáo. Nếu SHA thay đổi, lập ma trận mới.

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

Kế hoạch ngày 23/12 có 66 ca × 3 môi trường, tổng 198 lượt, gồm 186 P0 và 12 P1. Báo cáo đếm riêng số ca đạt cả ba môi trường và số lượt đạt. Có thể tạo bản luyện tập bằng cách bỏ `--build`. Bản PENDING không được ghi PASS hoặc FAIL. Mỗi ca đối chiếu ID với bảng QA10. Không sửa các cột nhận diện. Lưu CSV UTF-8, dấu phân cách phẩy.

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
