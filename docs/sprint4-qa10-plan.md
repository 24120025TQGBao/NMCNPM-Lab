# QA10 · Kế hoạch kiểm thử Sprint 4

KAN-320 · Cập nhật 23/12/2026 trên main `c43683e` theo [dự thảo BE20 mục 10](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/c50cebf/docs/api.md). Mục tiêu là kiểm tra tính đúng đắn của từng luồng, quyền trên từng bản ghi và hồi quy Sprint 1–3. Đã đối chiếu nhánh BE22 và DB18. Chờ xác nhận các phần còn dự thảo và PO duyệt 66 ca, gồm 50 ca Sprint 4 và 16 ca hồi quy. Mốc rà kế hoạch 17/12, đóng tính năng 21/12 lúc 22:00 giờ Việt Nam.

## Cách chuẩn bị

1. Ghi SHA tích hợp sau INT04, phiên bản [API](api.md), tập migration và dữ liệu mẫu. Đối chiếu [kế hoạch nhóm](sprint4-backlog-proposal.md) với phạm vi Jira mới nhất. Xác nhận lại FE18 vì tên ticket còn P1 nhưng danh sách đầu vào QA11 đã tính vào P0.
2. Tạo môi trường thử riêng. Chuẩn bị khách K, thành viên A và B, quản trị viên Q, tài khoản bị khóa L. A tạo quán R, B tạo S. Có quán ẩn H, quán không bán món X, cặp gần/xa, giá thấp/cao, quán chưa có đánh giá. Ghi tọa độ, giá từng món và danh sách ID kỳ vọng trước khi chạy. Dùng dữ liệu thử do nhóm lập, không đưa khóa hoặc dữ liệu cá nhân vào báo cáo.
3. Chuẩn bị món X có tên, loại, khẩu vị và thời gian đã xác nhận, món Y khác từng tiêu chí, một món bị gỡ, công thức đầy đủ và thiếu dữ liệu, nguyên liệu gây dị ứng và chưa phân loại. Tạo bài công khai, nháp, bài ẩn, bình luận nhiều cấp và lượt tương tác đã biết. Dùng dữ liệu riêng cho từng lần chạy để ca xóa không ảnh hưởng ca đọc.
4. Chạy API với phiên tương ứng, đối chiếu Network và UI. Kiểm tra quyền dữ liệu bằng phiên người dùng trên DB thử có RLS. Không dùng service role để kết luận quyền người dùng. Chạy thao tác ghi, mô phỏng mất mạng và khôi phục dữ liệu trong môi trường thử. Môi trường chung chỉ đọc nếu chưa được phép ghi.
5. Kiểm tra từng luồng trên hai trình duyệt máy tính và một điện thoại thật. Với phần API/DB dùng chung, dẫn lại bằng chứng cùng SHA và dữ liệu, ghi riêng kết quả giao diện của từng thiết bị. Dùng bàn phím trên máy tính, thử thao tác chạm, cuộn và xoay màn hình trên điện thoại.

## Ma trận quyền

| Hành động | Khách K | Thành viên B | A, chủ R | Quản trị Q |
|---|---|---|---|---|
| Xem món, quán, đánh giá công khai | Có | Có | Có | Có |
| Tạo quán, đăng bài, đánh giá | Đăng nhập, API 401 | Có | Có | Theo quyền đăng bài của tài khoản |
| Quản lý thực đơn R | 401 | 403 dù sở hữu S | Có | Không tự có quyền chủ R |
| Sửa hoặc xóa bài của A | 401 | 403 | Có nếu là tác giả | Kiểm duyệt riêng, không sửa thay tác giả |
| Đọc nháp, sở thích, món lưu của A | Không | Không | Có | Không tự có quyền đọc riêng tư |
| Xử lý báo cáo, khóa tài khoản | 401 | 403 | 403 | Có, không tự khóa |

Chủ quán là quan hệ theo quán. Đổi A và B khi kiểm tra S. L không được thực hiện thao tác được bảo vệ, kiểm tra 403 và trạng thái UI. Mỗi ca từ chối ghi cần đối chiếu dữ liệu trước và sau.

## Đối chiếu contract

| Ca | Nguồn chốt | Cần ghi vào bản duyệt |
|---|---|---|
| S01–S04 | KAN-297, FE25, API `GET /api/dishes/categories` và `GET /api/dishes` | Mã loại, khẩu vị, thời gian tính bằng phút, dữ liệu dương tính, phản hồi data và meta |
| S05–S10 | FS01, FS02, BE26 | Trường sở thích, thứ tự ưu tiên, định danh món lưu, tập đã xem, điều kiện bật P1 |
| S11–S23, S37–S41, S49 | DB18, BE20–22, FE18–20 | Route, payload, phân trang, đơn vị và biên giá/khoảng cách, tiêu chí trùng, mã lỗi, quyền chủ quán |
| S24–S36, S42–S48, S50 | BE23–25, FE21, FE22, FE24 | Request, response, trạng thái bài, liên kết quán, quyền, phân trang và lỗi |
| R01–R16 | API Sprint 1–3, QA07, QA08 | Xác nhận lại đường dẫn cũ, dữ liệu chuẩn và thay đổi sau INT04 |

### Đối chiếu danh mục với KAN-297

Theo [contract của Châu ở 8f0f656](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/8f0f656/docs/api.md), kiểm tra `GET /api/dishes/categories` công khai, không phân trang và không có meta. Mỗi mã là tên loại đã bỏ dấu, đổi sang chữ hoa và phân tách bằng dấu gạch dưới. Kiểm tra loại trùng và thứ tự tên theo tiếng Việt.

Trong S01, gửi `category` dài 1, 100 rồi 101 ký tự. Hai giá trị hợp lệ về cú pháp có thể cho danh sách rỗng. Mã dài 101 ký tự, rỗng, chữ thường hoặc chứa dấu gạch ngang phải trả 400. Trong S02, thử thêm vị không hợp lệ và thời gian 0, 1441 phút. Đối chiếu `VALIDATION_ERROR` và trường vi phạm. Đối chiếu kết quả lọc theo các cặp ID món–khẩu vị trong seed. Một món có thể thuộc nhiều vị.

### Dữ liệu và yêu cầu mẫu

Các mẫu sau mô tả kỳ vọng để chạy QA, chưa phải kết quả nghiệm thu. Thay ID bằng bản ghi tương ứng trong môi trường thử. Kiểm tra cả HTTP, mã lỗi, nội dung phản hồi và dữ liệu sau từng thao tác.

| Nhóm | Yêu cầu mẫu | Đối chiếu |
|---|---|---|
| Lọc món (S02) | `GET /api/dishes?search=pho&category=MON_NUOC&flavor=THANH&max_cook_time=60` | Mẫu ngày 16/12 có món 42 ở 60 phút, loại ở 59 phút. Kiểm tra thời gian tối thiểu từ các công thức công khai trước mỗi lần chạy |
| S19–S23, S37–S41 | `POST /api/restaurants` với `{"name":"Quán thử A","address":"12 Đường A","location":{"lat":10.78,"lng":106.69}}` | 201, `data.status=ACTIVE`, owner chỉ có id. PUT cùng cấu trúc đến `/api/restaurants/:id`, DELETE thành công trả 204 |
| S22, S23, S39 | `PUT /api/restaurants/:id/menu/:dishId` với `{"price":65000}` | 200 kèm MenuItem, gửi lại để cập nhật. DELETE cùng đường dẫn trả 204 |
| S24–S26, S42–S43 | `POST /api/posts` với `{"type":"REVIEW","restaurant_id":12,"rating":5,"title":"Trải nghiệm tại quán","content":"Món được phục vụ nóng."}` | 201. Kiểm tra `GET /api/posts?type=REVIEW` và `GET /api/restaurants/12/reviews`. Mặc định chỉ RECIPE. Không dùng type=ALL |
| S27–S30, S44–S46 | `PUT /api/posts/:id` dùng đủ nội dung bài theo kiểu lúc tạo, rồi `DELETE /api/posts/:id` | 200, có edited_at. Xóa mềm trả 204. Kiểm tra lại chi tiết và tương tác |
| S31–S32, S47–S48 | `POST /api/drafts` với `{"data":{"title":"Bún chay"}}` rồi `GET /api/me/drafts` | 201 và 200, sắp theo lần sửa gần nhất. PUT thay toàn bộ data. POST đến `/api/drafts/:id/publish` không gửi body. Dùng ID bài mới từ phản hồi 201 |

### Đầu vào cập nhật ngày 20/12

Các ví dụ dùng ID đọc từ dữ liệu thử. Đối chiếu các thay đổi sau khi ghép nhánh, nhất là thứ tự gợi ý và việc lọc hồ sơ.

| Phạm vi | Thao tác | Kỳ vọng |
|---|---|---|
| S05–06 · FS02 `90a99e4` | GET `/api/dish-attributes` rồi GET và PUT `/api/me/preferences` với `{"attribute_ids":[1,4]}`. Thử ID trùng, ID lạ, danh sách rỗng và hai tài khoản | PUT thay toàn bộ, danh sách rỗng xóa hết. ID sai trả 400, không mất lựa chọn cũ. Gợi ý thông thường của thành viên ưu tiên số thuộc tính khớp sau khi lọc |
| S07 · BE26 `6740fcd` | GET `/api/suggestions/explore?exclude=12,17&the=TROI_MUA&limit=1` với phiên thành viên. Thử khách, chưa lưu sở thích, món vừa khớp vừa khác, món gây dị ứng, dữ liệu chưa rõ và khi hết món | Khách 401. Chưa lưu trả 400 và có đường dẫn hồ sơ. Loại món đã xem, loại xung đột dị ứng, giữ cảnh báo chưa rõ. Ít nhất một loại hoặc khẩu vị ngoài sở thích. Không tự bỏ điều kiện khi hết món |
| S08–10 · FS01 `47304fd` | GET `/api/me/saved-dishes`, PUT và DELETE `/api/me/saved-dishes/:dishId` hai lần | Lưu mới 201, lưu lại 200, xóa 204 kể cả lần sau. Không lưu mới món đã ẩn hoặc xóa (404). Món gỡ vẫn bỏ lưu được |
| S33–34 · BE25 `f3f3338` | GET `/api/posts/search?q=pho&type=REVIEW&page=1&limit=2`. Thử không gửi type, q dài 1, 2, 150, 151 ký tự sau trim và quán ẩn | Mặc định RECIPE. Chỉ nhận 2–150 ký tự, sai trả 400. Không lẫn loại bài hoặc trả đánh giá của quán ẩn |

### Dữ liệu mẫu và biên kiểm tra quán

Mục 10.10 còn ở dạng dự thảo. Kiểm tra S12–S18, S43 và S49 theo BE20, đối chiếu với [BE22](https://github.com/24120025TQGBao/NMCNPM-Lab/tree/d3a9b55) và [DB18](https://github.com/24120025TQGBao/NMCNPM-Lab/tree/81e985d/supabase). Khi kiểm tra trên cơ sở dữ liệu khác, lấy ID Phở bò theo tên từ danh mục, đối chiếu các quán có mã mẫu DB18. Không giả định ID quán cố định.

| Ca | Thao tác trên dữ liệu DB18 | Kỳ vọng |
|---|---|---|
| Dữ liệu (S12) | Nạp hai lần trên DB thử cùng chủ quán | Vẫn có 12 quán demo và 17 mục thực đơn theo mã mẫu. Có nhãn mẫu, giấy phép có thể NULL |
| Phân trang (S13) | GET /api/restaurants theo dish_id của Phở bò, lat=10.78205, lng=106.69845, chuyển sang page=2 và limit=1 | Ba quán mẫu theo khoảng cách là DB18-01, DB18-06, DB18-11. Trang hai chỉ có DB18-06 khi DB chỉ chứa mẫu, meta.total vẫn bằng 3 |
| Lọc kết hợp (S14) | Thêm radius_m=100, price_min=price_max=52000. Đổi cả hai giá thành 54000 | Chỉ còn DB18-01 ở 52.000 đồng. Giá 54.000 thuộc Phở bò viên, nên tìm Phở bò ở mức này trả 200, data rỗng và total=0 |
| Dữ liệu sai (S16) | Thử thiếu một tọa độ, chỉ có bán kính, bán kính 0, giá dưới lớn hơn giá trên, giá ba số lẻ, dish_id=0, limit=51 hoặc page=0 | Mỗi yêu cầu trả 400. Trang 1–1.000.000, giới hạn 1–50. Vĩ độ trong ±90, kinh độ trong ±180 |
| Chi tiết (S18) | GET /api/restaurants/:id, kiểm tra menu và owner. Chuyển quán mẫu sang HIDDEN trên DB thử | Giá đúng món, owner chỉ có id. Quán ẩn trả 404 và biến mất khỏi danh sách công khai |
| Điểm (S43) | Với ba đánh giá công khai 5, 4, 4 và một bài ẩn 1 sao, thêm một REVIEW công khai không có điểm ở tầng DB | meta.total=4, rating.count=summary.count=3, average=4,3. Phân bố từ 1 đến 5 sao là 0, 0, 0, 2, 1. Kiểm tra cả danh sách và chi tiết quán |

**Quy tắc tính điểm.** Theo [DB18, phản hồi của Bảo](https://nmcnpm1661.atlassian.net/browse/KAN-279?focusedCommentId=10088) và BE20 mục 10.6–10.7, DB cho phép `diem_danh_gia` NULL với dữ liệu cũ. Khi tạo hoặc sửa REVIEW, API yêu cầu `rating` nguyên 1–5. Chỉ đếm bài công khai có điểm khi tính sao. Tổng phân trang tính cả bài công khai không có điểm. Đối chiếu lại các nhánh thành phần với INT04 trước khi nghiệm thu. Nếu thiếu đầu vào, ghi BLOCKED cho bước tương ứng. Với thao tác ghi luôn thử K, L và tài khoản thiếu hồ sơ, kỳ vọng lần lượt là 401, 403 FORBIDDEN và 409 PROFILE_NOT_FOUND.

## Danh sách ca Sprint 4

| ID | US | Mức | Điều kiện | Thao tác | Kết quả mong đợi |
|---|---|---|---|---|---|
| S01 | US2 | P0 | K, có danh mục | Mở Tìm món, đối chiếu danh mục API và chọn từng loại | 200, mã và thứ tự đúng, chỉ có món thuộc loại chọn. Kiểm tra các biên và mã lỗi trong phần KAN-297 |
| S02 | US2 | P0 | X có đủ thuộc tính | Tìm tên không dấu kèm loại, khẩu vị, thời gian. Thay riêng từng tiêu chí | Đúng giao bốn tập, có X khi vừa đủ thời gian và loại X khi giảm dưới ngưỡng |
| S03 | US2 | P0 | Có nhiều trang và bộ lọc rỗng | Đổi trang, xem chi tiết, quay lại, chọn tổ hợp không khớp | Giữ trang và bộ lọc khi quay lại, tìm mới về trang đầu, rỗng có hướng dẫn và không tự bỏ điều kiện |
| S04 | US2 | P1 | K, A và B cùng trình duyệt | Tìm nhiều từ, lặp từ, tải lại, chọn từ cũ, đổi phiên và xóa | Danh sách gần đây không trùng, tách phiên theo tài khoản, xóa xong không trở lại khi tải lại |
| S05 | US4 | P0 | A có hồ sơ | Lưu loại món và khẩu vị, tải lại, đối chiếu bằng B | A thấy đúng lựa chọn, B không đọc hay sửa được của A |
| S06 | US4 | P0 | Mẫu có món hợp và trái sở thích | So sánh gợi ý A trước và sau lưu với nhóm khách đối chứng | Ưu tiên món phù hợp cho A, khách giữ quy tắc cũ, vẫn lọc dị ứng |
| S07 | US5 | P1 | A có sở thích và dị ứng | K gọi Khám phá mới, A xem liên tiếp trong một phiên | K nhận 401, mỗi món của A có thuộc tính ngoài sở thích, không lặp và tuân thủ dị ứng |
| S08 | US7 | P0 | K và A, món X | K chọn lưu. A lưu từ thẻ và chi tiết, tải lại /saved | K được mời đăng nhập, danh sách A chỉ có một X |
| S09 | US7 | P0 | A lưu X, B chưa lưu | B xem danh sách và thử bỏ lưu X, A tự bỏ lưu | Danh sách riêng, B không làm mất X của A, A bỏ lưu thành công |
| S10 | US7 | P0 | Món đã lưu bị gỡ | Mở /saved và bỏ lưu món đó | Hiện “Không còn tồn tại”, bỏ lưu được, không còn thẻ sau khi tải lại |
| S11 | US6 | P0 | K ở chi tiết X | Chọn Tự nấu, quay lại rồi chọn Ăn ngoài | Mở đúng công thức hoặc danh sách quán theo X |
| S12 | US10 | P0 | DB18 đã nạp | Kiểm đếm quán mẫu, kiểm tra nhãn, tọa độ và nguồn | Có 10–15 quán demo phân biệt rõ, không nhân đôi, nguồn và giấy phép có thể NULL |
| S13 | US10 | P0 | R bán X, S không bán X, H ẩn | K xem quán theo X và chuyển trang | Chỉ có quán hiển thị bán X qua thực đơn, marker đúng tọa độ, không lặp giữa trang |
| S14 | US10 | P0 | Có quán gần, xa, khác giá | Cho quyền vị trí, lọc X theo khoảng cách và giá, xem chi tiết rồi quay lại | Đúng giao các điều kiện trên món X, giữ danh sách, trang và bộ lọc |
| S15 | US10 | P0 | Chưa cấp quyền vị trí | Từ chối, nhập vị trí tay, thử bỏ khoảng cách | Dùng được vị trí nhập tay và xem được danh sách khi không lọc vị trí |
| S16 | US10 | P0 | Tập rỗng, tham số sai, mạng chậm | Lọc rỗng, gửi tham số sai, ngắt mạng rồi thử lại | Rỗng trả 200 và mảng rỗng, sai trả 400, phân biệt tải, lỗi và rỗng, thử lại được |
| S17 | US10 | P0 | Bản đồ bật | Kiểm tra ghi nguồn, tắt/bật, mô phỏng lỗi bản đồ, dùng phím hoặc chạm | Có © OpenStreetMap contributors, danh sách và chi tiết vẫn dùng được, không kẹt tiêu điểm |
| S18 | US11 | P0 | R có đánh giá công khai và ẩn | Mở R, đối chiếu dữ liệu và mở ID không tồn tại | Địa chỉ, vị trí, giờ mở nếu có, thực đơn, giá, điểm và số đánh giá công khai đúng, ID thiếu trả 404 |
| S19 | US12 | P0 | K ở danh sách | Chọn Thêm quán, kiểm tra API khi chưa đăng nhập, đăng nhập A rồi tạo quán hợp lệ | 401 cho khách, trở lại đúng luồng, A là chủ quán mới và thấy quán trên bản đồ |
| S20 | US12 | P0 | A đang nhập quán | Bỏ lần lượt tên, địa chỉ hoặc tọa độ rồi thử gửi. Thử cặp (0, 106.69) và (10.78, 0), đối chiếu marker và payload | Dữ liệu thiếu bị chặn, API báo 400 và không tạo quán. Tọa độ 0 hợp lệ phải hiển thị và gửi đúng, không thay bằng vị trí mặc định |
| S21 | US12 | P0 | R đang ACTIVE, tên sau chuẩn hóa giống một phần hoặc độ tương đồng trigram từ 0,5 | Thử cách 99, 100 và 101 m. Thử tên chứa nhau, dưới và đúng ngưỡng 0,5. Gửi lại ca nghi trùng với confirm_not_duplicate=true | Trong 100 m và đủ điều kiện tên trả 409 RESTAURANT_DUPLICATE_SUSPECTED kèm ứng viên. Giữ form, mở được quán gợi ý. Xác nhận cho phép tạo khi không trùng hệt. Ngoài bán kính hoặc tên không đạt cả hai tiêu chí thì không báo nghi trùng |
| S22 | US13 | P0 | A sở hữu R | Vào Quán của tôi, mở quản lý thực đơn R, thêm X, đổi giá, kiểm tra từ K, xóa X | Dữ liệu và danh sách quán bán X cập nhật theo từng bước |
| S23 | US13 | P0 | R có X | K, B và Q không sở hữu R thử quản lý X qua UI, API và kiểm tra RLS | Không hiện quyền chủ, K nhận 401, người không sở hữu nhận 403, dữ liệu giữ nguyên |
| S24 | US15 | P0 | A biết tên R | Chọn R, chấm 1 hoặc 5 sao nguyên, nhập tiêu đề và nhận xét. Thử có và không có món, giá đã trả | Bài REVIEW gắn đúng R, hiện ở trang R và tab Quán ăn, bấm bài về đúng R. Món và giá tùy chọn |
| S25 | US15 | P0 | K và A | K gửi đánh giá hợp lệ. A bỏ quán hoặc chọn ID sai | K nhận 401, A được nhắc chọn quán, API trả 400 khi thiếu hoặc sai quán |
| S26 | US15 | P0 | Nhiều đánh giá, có bài ẩn | K chuyển trang đánh giá tại R | Chỉ bài công khai của R, không lộ email, không lặp và không lẫn bài của S |
| S27 | US14 | P0 | Bài A có cảm xúc và bình luận | A sửa nội dung rồi tải lại | Lưu nội dung mới, có thời điểm sửa, giữ số lượt tương tác |
| S28 | US14 | P0 | Bài A có công thức | Gây lỗi ghi trong DB thử khi sửa, sau đó thử xóa thất bại | Dữ liệu gốc còn nguyên, UI báo lỗi và giữ phần đang sửa |
| S29 | US14 | P0 | Bài của A | K và B thử sửa, xóa bài A | Không hiện nút cho người khác, K nhận 401, B nhận 403 |
| S30 | US14 | P0 | Bài thử của A | Hủy xóa, xác nhận xóa, mở liên kết cũ và tương tác lại | Hủy giữ bài, xác nhận xóa mềm, mất trên bảng tin, chi tiết 404, khóa cảm xúc và bình luận |
| S31 | US14 | P0 | A có nháp RECIPE | Mở /me/drafts, B thử đọc, sửa, xóa và đăng nháp A, K thử đọc riêng | A thấy nháp, B nhận 404, K nhận 401, không có trong danh sách bài công khai |
| S32 | US14 | P0 | A có nháp | Sửa nháp, tải lại, đăng rồi mở bài từ kết quả trả về | Nội dung được giữ. Chỉ một bài công khai, ID khác nháp. UI mở đúng ID mới, đọc lại ID nháp trả 404 |
| S33 | US16 | P0 | Hai loại bài, có bài ẩn | Tìm theo tiêu đề, nội dung, tên món và tên quán, đổi hoa thường và dấu | Đúng bài công khai tương ứng từng tab Tự nấu và Quán ăn |
| S34 | US16 | P0 | Đủ nhiều bài | Tìm, chuyển trang, mở bài, quay lại rồi tìm chuỗi không khớp | Giữ từ khóa và tab, phân trang đúng, không khớp trả 200 và mảng rỗng |
| S35 | US16 | P1 | A có bình luận | PUT `/api/posts/:id/comments/:commentId` với content mới, tải lại rồi DELETE cùng đường dẫn | Sửa trả 200 với edited_at, xóa trả 200, nội dung đã xóa không còn công khai |
| S36 | US16 | P1 | Bình luận của A | B thử sửa hoặc xóa bình luận của A. Với REVIEW thử lại bằng A khi quán bị ẩn hoặc xóa | B không thấy nút và nhận 403 trên bài công khai. Khi quán bị ẩn hoặc xóa, A nhận 404. Giữ nguyên bình luận |
| S37 | US12 | P0 | R ACTIVE hoặc HIDDEN | Tạo trùng tên sau trim, viết thường và đúng tọa độ, thử cả hai giá trị xác nhận | 409 RESTAURANT_ALREADY_EXISTS, xác nhận không tạo bản ghi trùng |
| S38 | US13 | P0 | A là chủ R đang ACTIVE | PUT thiếu địa chỉ, sau đó gửi đủ và bỏ trường tùy chọn. Đổi tên hoặc tọa độ gần S | Thiếu trường bắt buộc trả 400. Khi hợp lệ, trường tùy chọn bị bỏ chuyển null. Bỏ qua chính R khi xét trùng, cảnh báo khi nghi trùng S |
| S39 | US13 | P0 | R hoạt động, món có trong danh mục | Thử giá 0, 9999999999.99, -1, 10000000000 và 1.001. Thử món không hoạt động. Gỡ cùng món hai lần | Chấp nhận hai giá đầu. Giá âm, vượt biên, quá hai số lẻ hoặc món không hoạt động trả 400. Gỡ lần lượt 204 và 404 |
| S40 | US13 | P0 | A sở hữu quán ACTIVE, HIDDEN và DELETED | Xem GET /api/me/restaurants rồi sửa, xóa hoặc cập nhật thực đơn quán ẩn bằng A và B | A thấy ACTIVE và HIDDEN mới nhất trước, không có DELETED. Với quán ẩn A nhận 409 RESTAURANT_NOT_EDITABLE, B nhận 404 |
| S41 | US11 | P0 | R có thực đơn và đánh giá | A xóa R rồi xem lại quán, đánh giá, bảng tin và thử xóa lần hai | 204 rồi 404. Không còn quán hoặc đánh giá công khai, bản ghi liên quan vẫn còn trong DB thử |
| S42 | US15 | P0 | R hoạt động | Bỏ rating, thử 0, 6, 2.5, thiếu tiêu đề hoặc nội dung. Thử món ACTIVE ngoài thực đơn và giá âm | Ca sai trả 400, món hợp lệ ngoài thực đơn được chấp nhận khi các trường khác hợp lệ |
| S43 | US11 | P0 | R chưa có đánh giá | Đọc điểm, thêm ba bài công khai 5, 4, 4 sao và một bài ẩn. Bổ sung một bài cũ công khai NULL điểm ở DB thử | Ban đầu average null và count 0. Sau đó 4,3 và 3 ở mọi nơi, tổng 4 bài công khai, mới nhất trước |
| S44 | US14 | P0 | A có bài RECIPE | Thay type, thay dish_id rồi sửa công thức đang được bài khác dùng chung | Hai thay đổi đầu trả 400. Sửa công thức chung trả 409 POST_NOT_EDITABLE, không sinh bản sao hoặc làm thay đổi bài khác |
| S45 | US14 | P0 | Bài A bị HIDDEN hoặc DELETED | A và B thử PUT và DELETE | Bài ẩn trả 409 POST_NOT_EDITABLE cho A, 404 cho B. Bài đã xóa luôn trả 404. Với bài PUBLIC của A, B nhận 403 NOT_POST_OWNER |
| S46 | US14 | P0 | Công thức chỉ liên kết bài thử, có thể gợi ý và đối sánh trước khi ẩn | Ẩn hoặc xóa bài rồi đối sánh nguyên liệu và lấy gợi ý có lọc dị ứng | Công thức đó không xuất hiện. Theo dõi rủi ro đã ghi tại BE20 mục 10.13 dòng 14, tách khỏi kiểm thử sửa bài |
| S47 | US14 | P0 | A soạn nháp | Gửi nháp REVIEW, nháp RECIPE thiếu trường, body vượt 100 KB. Thử publish nháp chưa đủ, sau đó bổ sung đủ và đăng | Lần lượt 400, 201, 413 PAYLOAD_TOO_LARGE. Đăng thiếu trả 400 và giữ nháp, đăng đủ trả 201, sau đó đọc nháp cũ trả 404 |
| S48 | US14 | P0 | A đã lưu nháp | Thử báo cáo, bình luận, cảm xúc. PUT bỏ một trường tùy chọn, DELETE rồi kiểm tra danh sách | Báo cáo trả 404, không nhận tương tác. PUT thay toàn bộ data, DELETE trả 204 và xóa mềm, lần đọc tiếp theo 404 |
| S49 | US10 | P0 | DB18 có Phở Mây Sớm bán Phở bò | GET /api/restaurants với q=`  pHo    mAy SOM  `, dish_id Phở bò và limit=1. Thử món không bán, tên không khớp, khoảng trắng và một ký tự | Không phân biệt dấu, hoa thường, gộp khoảng trắng. Đúng 1 quán, meta.total=1. Sai món hoặc tên trả 200, mảng rỗng, tổng 0. q sau trim ngắn hơn 2 trả 400 VALIDATION_ERROR tại q |
| S50 | US15 | P0 | REVIEW công khai gắn R đang ACTIVE, B biết ID bài | Kiểm tra khi R hoạt động. Trên DB thử lần lượt cho R HIDDEN, DELETED. Kiểm tra bảng tin, danh sách, chi tiết và dùng B thử cảm xúc, bình luận, chia sẻ, báo cáo | Bài biến mất khỏi danh sách. Chi tiết và thao tác trả 404 NOT_FOUND, không phát sinh dữ liệu. Kiểm tra bài RECIPE công khai vẫn hoạt động |

## Hồi quy Sprint 1–3

| ID | US | Mức | Điều kiện | Thao tác | Kết quả mong đợi |
|---|---|---|---|---|---|
| R01 | US1 | P0 | K, có món hoạt động | Mở Gợi ý món, yêu cầu gợi ý | Không cần đăng nhập, có món hợp lệ và mở được chi tiết |
| R02 | US3 | P0 | Phiên còn món khác | Đổi món rồi xem lại món trước | Có lựa chọn tiếp theo và xem lại đúng món trong phiên |
| R03 | US8 | P0 | X có nhiều công thức | Mở danh sách công thức của X | Chỉ công thức công khai đúng món, phân biệt được từng công thức |
| R04 | US9 | P0 | Có công thức hoạt động | Mở chi tiết từ danh sách | Đúng nguyên liệu, định lượng, bước nấu và thông tin đã có, không tự điền dữ liệu thiếu |
| R05 | US14 | P0 | A đăng nhập | Đăng công thức có nguyên liệu chính, phụ và bước nấu | Bài công khai mở được, dữ liệu lưu đúng và không nhân đôi |
| R06 | US16 | P0 | Bài công khai | Gửi like, bỏ thích bằng null, thử dislike rồi trả lời bình luận và chia sẻ | Like và null trả 200, dislike trả 400 và không đổi bộ đếm, trả lời đúng cha, mở link công khai không tăng lượt chia sẻ |
| R07 | US17 | P0 | K tại tab Nguyên liệu | Đối chiếu migration `20261221000100`. Tìm theo từ giữa tên và tên đồng nghĩa, thử thêm trùng, đổi gia vị, ghim và sao chép danh sách thiếu | Theo KAN-298, “chua” ưu tiên Chua rồi Chua me rồi Cà chua trên mẫu thử. “xanh” tìm được Hành lá qua Hành xanh. Không lặp ID. Kết quả cập nhật, giữ nguyên liệu ghim, danh sách thiếu đúng |
| R08 | US18 | P0 | Bộ 15 ca QA07 và mẫu nhiều công thức | Tính tổng trọng số chính 2, phụ 1. So tỷ lệ, phần thiếu, quy tắc hòa và công thức thiếu dữ liệu | Khớp mẫu chuẩn theo D4, tách nhóm chưa đủ dữ liệu |
| R09 | US19 | P0 | Mẫu có dị ứng rõ và chưa rõ | K chọn tạm, A dùng hồ sơ. So gợi ý, tìm món và đối sánh | Loại trường hợp xung đột theo contract, cảnh báo chưa rõ độc lập với thiếu dữ liệu |
| R10 | US20 | P0 | Email thử mới | Đăng ký và xác minh theo cấu hình môi trường | Hướng dẫn xác minh hoặc vào ứng dụng đúng cấu hình, không tạo trùng |
| R11 | US21 | P0 | A đã xác minh | Thử sai, đúng mật khẩu rồi đăng xuất và tải lại /api/me | Có thông báo khi sai, phiên hợp lệ khi đúng, sau đăng xuất trả 401 |
| R12 | US22 | P0 | A có hồ sơ | Sửa display_name và avatar_url, thử thêm trường lạ, lưu nhóm dị ứng riêng, tải lại rồi đổi sang B | Từ chối trường lạ với 400. A lưu đúng, B không nhận lựa chọn riêng của A |
| R13 | US23 | P0 | Bài công khai của B | A báo cáo không lý do, có lý do rồi gửi lại | Kiểm tra lý do, ghi nhận một báo cáo, báo trùng rõ |
| R14 | US24 | P0 | Nhiều báo cáo cùng bài | B thử quản trị, Q xử lý ẩn, thử xử lý lại báo cáo cũ và kiểm tra liên kết công khai | B nhận 403. Đồng bộ các báo cáo liên quan, có lý do và bài không còn công khai. Xử lý lại trả 409 REPORT_ALREADY_PROCESSED, giữ nguyên quyết định trước |
| R15 | US25 | P0 | Q và L trên DB thử | Q thử tự khóa, khóa L, kiểm tra thao tác của L rồi mở khóa | Chặn tự khóa, L nhận 403 khi bị khóa, khôi phục quyền sau mở khóa |
| R16 | US26 | P0 | A và B có dữ liệu riêng | B mở dữ liệu riêng A, K đọc bài công khai và bình luận có cha bị ẩn | Không lộ hồ sơ ăn uống, email, nháp hoặc nội dung cha đã ẩn |

### Các điểm cần xác nhận trên bản tích hợp

- **S46, S50.** Kiểm tra sau khi nạp toàn bộ chuỗi đã duyệt. Thử riêng việc tạo bình luận mới và việc sửa, xóa bình luận cũ. Kiểm tra cả dữ liệu sau yêu cầu bị từ chối.
- **R06, S43.** Dùng migration `20261222000200_be23_reviews.sql` của DB. Với đánh giá công khai, xác minh `my_reaction` đổi từ null sang like rồi về null, `like_count` tăng và giảm tương ứng, không phụ thuộc cột loai_cam_xuc.
- **Luồng đối sánh.** Theo main #94, ưu tiên phần trăm khớp chưa làm tròn giảm dần, món không tính được điểm đứng cuối. Nếu bằng điểm, ưu tiên đủ dữ liệu, ít nguyên liệu thiếu rồi mã món nhỏ hơn. Giao diện giữ thứ tự trong từng nhóm và tách riêng món thiếu dữ liệu. Đối chiếu mẫu đồng điểm trước khi kết luận.
- **R12, R05.** Nếu FS03 được tích hợp, thử ảnh đại diện và tệp đính kèm bằng tài khoản thử được cấp quyền. Kiểm tra từ chối định dạng không hợp lệ, lưu thành công và tải lại. Không đưa tệp cá nhân, token hoặc URL ký riêng vào báo cáo.

## Tiêu chí kết thúc

PASS khi mọi bước đúng và có bằng chứng. FAIL khi có sai khác tái hiện được. BLOCKED khi thiếu điều kiện, NOT_RUN khi chưa chạy. P1 chỉ loại khỏi phạm vi khi PO xác nhận và ghi lý do. QA11 báo số đạt trên tổng, số chặn và chưa chạy theo thiết bị và US. Mỗi lỗi có Bug, ticket liên quan, người sửa và kết quả chạy lại. Trước Review phải hết lỗi P0 mở hoặc có quyết định PO cho từng lỗi. Linh kiểm thử chéo FE25. PO ghi phiên bản kế hoạch, phạm vi P1 và xác nhận duyệt tại KAN-320.
