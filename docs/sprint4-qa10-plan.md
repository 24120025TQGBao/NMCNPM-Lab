# QA10 · Kế hoạch kiểm thử Sprint 4

KAN-320 · Bản dự thảo 14/12/2026 · Chờ contract BE20 và PO duyệt trước khi dùng để nghiệm thu. Mục tiêu là kiểm tra tính đúng đắn của từng luồng, quyền trên từng bản ghi và hồi quy Sprint 1–3. Mốc rà kế hoạch 17/12, đóng tính năng 21/12 lúc 22:00 giờ Việt Nam.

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
| S11–S23 | DB18, BE20–22, FE18–20 | Route, payload, phân trang, đơn vị và biên giá/khoảng cách, tiêu chí trùng, mã lỗi, quyền chủ quán |
| S24–S36 | BE23–25, FE21, FE22, FE24 | Request, response, trạng thái bài, liên kết quán, quyền, phân trang và lỗi |
| R01–R16 | API Sprint 1–3, QA07, QA08 | Xác nhận lại đường dẫn cũ, dữ liệu chuẩn và thay đổi sau INT04 |

Khi KAN-302 được duyệt, Linh và Bảo đối chiếu schema, Châu xác nhận bộ lọc. Gắn ví dụ request/response thành công và lỗi cho mỗi nhóm vào phiên bản contract tương ứng. Với ngưỡng số, thử ngay dưới, đúng bằng và ngay trên theo đơn vị đã chốt. Chưa có ngưỡng thì ghi BLOCKED cho bước liên quan.

## Danh sách ca Sprint 4

| ID | US | Mức | Điều kiện | Thao tác | Kết quả mong đợi |
|---|---|---|---|---|---|
| S01 | US2 | P0 | K, có danh mục | Mở Tìm món, đối chiếu danh mục API và chọn từng loại | 200, mã và tên đúng, chỉ có món thuộc loại chọn |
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
| S20 | US12 | P0 | A đang nhập quán | Lần lượt bỏ tên, địa chỉ, tọa độ rồi thử gửi | Chặn dữ liệu thiếu, API báo 400, giữ trường hợp lệ và không tạo quán |
| S21 | US12 | P0 | Có quán R | Thử tạo trùng gần vị trí R rồi thử vị trí hợp lệ khác | Trùng trả 409, thông báo rõ, giữ dữ liệu, không tạo trùng. Ca hợp lệ tạo được |
| S22 | US13 | P0 | A sở hữu R | Thêm X vào thực đơn, đổi giá, kiểm tra từ K, xóa X | Dữ liệu và danh sách quán bán X cập nhật theo từng bước |
| S23 | US13 | P0 | R có X | K, B và Q không sở hữu R thử quản lý X qua UI, API và kiểm tra RLS | Không hiện quyền chủ, K nhận 401, người không sở hữu nhận 403, dữ liệu giữ nguyên |
| S24 | US15 | P0 | A biết tên R | Tìm chọn R, nhập món, giá, nhận xét và đăng đánh giá | Bài REVIEW gắn đúng R, hiện ở trang R và tab Quán ăn, bấm bài về đúng R |
| S25 | US15 | P0 | K và A | K gửi đánh giá hợp lệ. A bỏ quán hoặc chọn ID sai | K nhận 401, A được nhắc chọn quán, API trả 400 khi thiếu hoặc sai quán |
| S26 | US15 | P0 | Nhiều đánh giá, có bài ẩn | K chuyển trang đánh giá tại R | Chỉ bài công khai của R, không lộ email, không lặp và không lẫn bài của S |
| S27 | US14 | P0 | Bài A có cảm xúc và bình luận | A sửa nội dung rồi tải lại | Lưu nội dung mới, có thời điểm sửa, giữ số lượt tương tác |
| S28 | US14 | P0 | Bài A có công thức | Gây lỗi ghi trong DB thử khi sửa, sau đó thử xóa thất bại | Dữ liệu gốc còn nguyên, UI báo lỗi và giữ phần đang sửa |
| S29 | US14 | P0 | Bài của A | K và B thử sửa, xóa bài A | Không hiện nút cho người khác, K nhận 401, B nhận 403 |
| S30 | US14 | P0 | Bài thử của A | Hủy xóa, xác nhận xóa, mở liên kết cũ và tương tác lại | Hủy giữ bài, xác nhận xóa mềm, mất trên bảng tin, chi tiết 404, khóa cảm xúc và bình luận |
| S31 | US14 | P0 | A có nội dung chưa đăng | Lưu nháp, mở /me/drafts, thử xem bằng B và K | A thấy nháp, không công khai, B và K không đọc được |
| S32 | US14 | P0 | A có nháp | Sửa nháp, tải lại rồi đăng | Nội dung được giữ, có một bài công khai đúng nội dung và không còn nháp đã đăng |
| S33 | US16 | P0 | Hai loại bài, có bài ẩn | Tìm theo tiêu đề, nội dung, tên món và tên quán, đổi hoa thường và dấu | Đúng bài công khai tương ứng từng tab Tự nấu và Quán ăn |
| S34 | US16 | P0 | Đủ nhiều bài | Tìm, chuyển trang, mở bài, quay lại rồi tìm chuỗi không khớp | Giữ từ khóa và tab, phân trang đúng, không khớp trả 200 và mảng rỗng |
| S35 | US16 | P1 | A có bình luận | A sửa, tải lại và xóa | Hiện dấu đã chỉnh sửa, nội dung đã xóa không còn công khai |
| S36 | US16 | P1 | Bình luận của A | B thử sửa hoặc xóa bình luận của A | Không thấy nút, API trả 403, bình luận giữ nguyên |

## Hồi quy Sprint 1–3

| ID | US | Mức | Điều kiện | Thao tác | Kết quả mong đợi |
|---|---|---|---|---|---|
| R01 | US1 | P0 | K, có món hoạt động | Mở Gợi ý món, yêu cầu gợi ý | Không cần đăng nhập, có món hợp lệ và mở được chi tiết |
| R02 | US3 | P0 | Phiên còn món khác | Đổi món rồi xem lại món trước | Có lựa chọn tiếp theo và xem lại đúng món trong phiên |
| R03 | US8 | P0 | X có nhiều công thức | Mở danh sách công thức của X | Chỉ công thức công khai đúng món, phân biệt được từng công thức |
| R04 | US9 | P0 | Có công thức hoạt động | Mở chi tiết từ danh sách | Đúng nguyên liệu, định lượng, bước nấu và thông tin đã có, không tự điền dữ liệu thiếu |
| R05 | US14 | P0 | A đăng nhập | Đăng công thức có nguyên liệu chính, phụ và bước nấu | Bài công khai mở được, dữ liệu lưu đúng và không nhân đôi |
| R06 | US16 | P0 | Bài công khai | Thích, đổi sang không thích, bỏ chọn, trả lời bình luận rồi chia sẻ | Bộ đếm đúng, trả lời đúng cha, mở link công khai không tăng lượt chia sẻ |
| R07 | US17 | P0 | K tại tab Nguyên liệu | Chọn nguyên liệu, thử thêm trùng, đổi gia vị, ghim và sao chép danh sách thiếu | Không nhân đôi, kết quả cập nhật, giữ nguyên liệu ghim, danh sách thiếu đúng |
| R08 | US18 | P0 | Bộ 15 ca QA07 và mẫu nhiều công thức | Tính tổng trọng số chính 2, phụ 1. So tỷ lệ, phần thiếu, quy tắc hòa và công thức thiếu dữ liệu | Khớp mẫu chuẩn theo D4, tách nhóm chưa đủ dữ liệu |
| R09 | US19 | P0 | Mẫu có dị ứng rõ và chưa rõ | K chọn tạm, A dùng hồ sơ. So gợi ý, tìm món và đối sánh | Loại trường hợp xung đột theo contract, cảnh báo chưa rõ độc lập với thiếu dữ liệu |
| R10 | US20 | P0 | Email thử mới | Đăng ký và xác minh theo cấu hình môi trường | Hướng dẫn xác minh hoặc vào ứng dụng đúng cấu hình, không tạo trùng |
| R11 | US21 | P0 | A đã xác minh | Thử sai, đúng mật khẩu rồi đăng xuất và tải lại /api/me | Có thông báo khi sai, phiên hợp lệ khi đúng, sau đăng xuất trả 401 |
| R12 | US22 | P0 | A có hồ sơ | Đổi tên và nhóm dị ứng, tải lại rồi đổi sang B | A lưu đúng, B không nhận lựa chọn riêng của A |
| R13 | US23 | P0 | Bài công khai của B | A báo cáo không lý do, có lý do rồi gửi lại | Kiểm tra lý do, ghi nhận một báo cáo, báo trùng rõ |
| R14 | US24 | P0 | Nhiều báo cáo cùng bài | B thử quản trị, Q xử lý ẩn và kiểm tra liên kết công khai | B nhận 403, xử lý đồng bộ các báo cáo liên quan, có lý do và bài không còn công khai |
| R15 | US25 | P0 | Q và L trên DB thử | Q thử tự khóa, khóa L, kiểm tra thao tác của L rồi mở khóa | Chặn tự khóa, L nhận 403 khi bị khóa, khôi phục quyền sau mở khóa |
| R16 | US26 | P0 | A và B có dữ liệu riêng | B mở dữ liệu riêng A, K đọc bài công khai và bình luận có cha bị ẩn | Không lộ hồ sơ ăn uống, email, nháp hoặc nội dung cha đã ẩn |

## Tiêu chí kết thúc

PASS khi mọi bước đúng và có bằng chứng. FAIL khi có sai khác tái hiện được. BLOCKED khi thiếu điều kiện, NOT_RUN khi chưa chạy. P1 chỉ loại khỏi phạm vi khi PO xác nhận và ghi lý do. QA11 báo số đạt trên tổng, số chặn và chưa chạy theo thiết bị và US. Mỗi lỗi có Bug, ticket liên quan, người sửa và kết quả chạy lại. Trước Review phải hết lỗi P0 mở hoặc có quyết định PO cho từng lỗi. Linh kiểm thử chéo FE25. PO ghi phiên bản kế hoạch, phạm vi P1 và xác nhận duyệt tại KAN-320.
