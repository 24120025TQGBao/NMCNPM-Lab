# Hôm nay ăn gì? · Hướng dẫn sử dụng

Bản rà soát Sprint 4. Ba hình đầu chụp từ bản chạy cục bộ FE25 trên nền main ngày 16/12/2026, với dữ liệu Supabase của nhóm. Các mục ghi “chờ xác nhận” mô tả quy trình dự kiến, cần đối chiếu giao diện bản bàn giao.

## 1. Khách

### Chọn món và tìm công thức

1. Mở **Gợi ý món**, chọn **Khám phá** để xem đề xuất. Dùng **Gợi ý khác** khi muốn đổi món hoặc **Trước đó** để xem lại.
2. Nếu đã biết món muốn nấu, mở trang **Tìm món ăn** (`/search`). Thử nhập `pho`, chọn **Món nước** rồi bấm **Tìm món**. Có thể chọn thêm khẩu vị và giới hạn thời gian. Món phải thỏa đồng thời các điều kiện.
3. Nếu danh sách trống, giảm từng điều kiện rồi tìm lại. Để bắt đầu lại, chọn **Xóa bộ lọc** rồi **Tìm món**. Nếu có thông báo tải lỗi, thử lại sau khi kiểm tra mạng.
4. Mở món từ kết quả và chọn công thức. Đọc nguyên liệu, định lượng và các bước nấu. Quay lại danh sách để tiếp tục tìm với bộ lọc đã áp dụng.

![Biểu mẫu Tìm món ăn với từ khóa pho, loại Món nước và nút Xóa lịch sử](assets/doc02/tim-mon.png)

*Hình 1. Tìm với từ khóa “pho”, loại Món nước, khẩu vị Thanh đạm và thời gian tối đa 120 phút. Nếu có mục Gần đây, chọn một từ khóa để điền lại ô tên rồi bấm Tìm món. Dùng Xóa lịch sử trên máy dùng chung.*

![Trang chi tiết Phở bắp bò bằng nồi áp suất, có định lượng và từng bước thực hiện](assets/doc02/cong-thuc.png)

*Hình 2. Thời gian chế biến của món này là 60 phút. Mục khẩu phần ghi Chưa cập nhật. Chọn Quay lại danh sách công thức để xem các lựa chọn khác của cùng món.*

### Tận dụng nguyên liệu sẵn có

1. Vào **Gợi ý món → Nguyên liệu**. Chọn nhóm dị ứng cần tránh nếu có. Với khách, lựa chọn này chỉ lưu trong tab hiện tại.
2. Nhập vài chữ của tên nguyên liệu và chọn từ danh sách gợi ý. Kiểm tra công tắc **Đã có sẵn gia vị cơ bản** để phản ánh đúng những gì có trong bếp.
3. Bấm **Tìm món**, xem mức khớp và các nguyên liệu còn thiếu. Trọng số nguyên liệu chính cao hơn nguyên liệu phụ nên tỷ lệ có thể khác tỷ lệ đếm đơn thuần.
4. Mở công thức để xem chi tiết. Khi có gợi ý **Mua thêm**, xem nguyên liệu nào giúp nấu thêm món. Ghim nguyên liệu muốn giữ hoặc sao chép danh sách đi chợ khi có nhu cầu.

![Tab Nguyên liệu với các nhóm dị ứng, ô nhập nguyên liệu và công tắc gia vị](assets/doc02/nguyen-lieu.png)

*Hình 3. Chọn nguyên liệu từ danh sách trước khi bấm Tìm món.*

**Khi thấy cảnh báo chưa rõ**, kiểm tra lại nguyên liệu trong công thức. Dữ liệu thiếu và thông tin dị ứng chưa xác định là hai tình huống riêng. Mức khớp cao không bảo đảm món phù hợp với người có dị ứng.

### Xem cộng đồng và tìm quán

- Mở **Cộng đồng**, chọn một bài công khai để đọc nội dung và bình luận. Liên kết đến bài đã ẩn hoặc bị xóa có thể không mở được.
- **Ăn ngoài — chờ xác nhận.** Từ chi tiết món, chọn **Ăn ngoài** để tìm quán bán món đó. Cho phép dùng vị trí hoặc nhập vị trí thủ công. Chọn khoảng cách và mức giá, mở quán từ bản đồ hoặc danh sách. Đối chiếu địa chỉ, giờ mở cửa nếu có, thực đơn và đánh giá. Nếu bản đồ không tải được, tiếp tục từ danh sách. Các quán có nhãn demo chỉ phục vụ minh họa. Ví dụ, Phở Mây Sớm có Phở bò giá 52.000 đồng và Phở bò viên giá 54.000 đồng. Kiểm tra giá tại đúng dòng món đã chọn.

## 2. Thành viên

### Tài khoản và thông tin riêng

- Mở biểu tượng tài khoản, chọn **Đăng ký** nếu chưa có tài khoản. Làm theo hướng dẫn xác minh nếu được yêu cầu, sau đó đăng nhập. Đăng xuất khi dùng xong trên máy chung.
- Mở hồ sơ (`/me/profile`). Lưu thay đổi thông tin cá nhân và nhóm dị ứng ở từng phần riêng. Tải lại trang để kiểm tra lựa chọn đã lưu. Nếu có nút **Chọn ảnh đại diện**, chọn tệp từ máy, đợi tải xong rồi nhấn **Lưu thông tin** để áp dụng.
- **Món đã lưu.** Chọn **Lưu món** trên thẻ hoặc trang chi tiết. Mở `/saved` để xem lại. Dùng **Bỏ lưu** để gỡ món khỏi danh sách, kể cả mục “Không còn tồn tại”.
- **Sở thích ăn uống.** Trong hồ sơ, chọn loại món và khẩu vị rồi bấm **Lưu sở thích**. Muốn xóa các lựa chọn, bấm **Bỏ chọn tất cả** rồi lưu lại. Đặt nhóm dị ứng ở phần riêng.

![Chọn Món nước và Thanh trong Sở thích ăn uống](assets/doc02/so-thich.png)

*Hình 4. Phần chọn sở thích trên FS02 tại `90a99e4`, chụp cục bộ với dữ liệu minh họa.*

### Thử món ngoài sở thích

1. Sau khi lưu sở thích, mở **Gợi ý món → Khám phá**. Chọn hoàn cảnh hoặc vùng miền nếu muốn.
2. Bấm **Khám phá món mới** để tìm một món có loại hoặc khẩu vị khác với sở thích của bạn. Đọc kỹ cảnh báo nếu món thiếu dữ liệu về dị ứng.
3. Nếu chưa có món phù hợp, bạn có thể giữ nguyên thẻ đang xem hoặc tự đổi lựa chọn. Dùng **Trước đó** để xem lại món đã gợi ý.

![Khám phá món mới khi đang chọn Trời mưa và không còn kết quả phù hợp](assets/doc02/kham-pha.png)

*Hình 5. FE25 giữ lựa chọn Trời mưa khi tìm món mới. Ảnh chụp giao diện cục bộ với phản hồi rỗng minh họa.*

### Chia sẻ và phản hồi

1. Vào **Cộng đồng** và mở biểu mẫu đăng công thức. Chọn món, điền nội dung, nguyên liệu chính và phụ, định lượng và các bước nấu. Kiểm tra dữ liệu trước khi đăng.
2. Mở một bài để thích hoặc bỏ thích, bình luận hoặc trả lời. Khi chia sẻ, người nhận có thể xem bài còn công khai. Nếu nội dung vi phạm, chọn báo cáo, nhập lý do và kiểm tra phản hồi trước khi gửi lại.
3. **Nháp, sửa và xóa.** Khi soạn công thức, chọn **Lưu nháp**. Trong **Bản nháp của tôi** (`/me/drafts`), chọn **Mở để sửa**, **Đăng bài** hoặc **Xóa nháp**. Khi đăng thành công, mở bài mới trong bảng tin. Bản nháp cũ không còn trong danh sách. Nếu thiếu thông tin, bổ sung vào bản nháp rồi thử lại. Với bài đã đăng của mình, mở chức năng chỉnh sửa hoặc chọn xóa và đọc kỹ hộp xác nhận.
4. **Đánh giá quán.** Từ trang chi tiết quán, chọn **Viết đánh giá**. Kiểm tra tên quán đã chọn, nhập tiêu đề, nhận xét và chọn từ 1 đến 5 sao. Có thể chọn món đã dùng và nhập giá đã trả. Nhấn **Đăng đánh giá**. Nếu biểu mẫu báo chưa chọn quán, quay lại trang quán và mở lại từ đó.

![Biểu mẫu viết đánh giá Phở Mây Sớm với 4 sao và giá đã trả 52.000 đồng](assets/doc02/danh-gia.png)

*Hình 6. Biểu mẫu FE21 tại `59f4b94` với dữ liệu minh họa trước khi gửi. Ảnh chụp cục bộ, chưa xác nhận lưu qua API.*

## 3. Chủ quán

1. Sau khi đăng nhập, mở **Thêm quán ăn** tại `/restaurants/new`. Nhập tên, địa chỉ, giờ mở cửa và mô tả nếu có. Chọn vị trí trên bản đồ hoặc nhập vĩ độ và kinh độ. Kiểm tra lại hai tọa độ trước khi bấm **Thêm quán**. Nếu có quán gần tên tương tự, hãy kiểm tra quán được gợi ý. Chỉ xác nhận thêm mới khi đó là quán khác. Quán trùng hệt tên và tọa độ sẽ bị từ chối.
2. Mở **Quán của tôi** tại `/me/restaurants`. Chọn **Quản lý thực đơn** của đúng quán. Nhập tên món trong **Tìm món ăn**, chọn món từ danh sách, nhập **Giá bán (₫)** và bấm **Lưu giá**.
3. Để đổi giá, chọn **Sửa giá** cạnh món, sửa số tiền và bấm **Lưu giá**. Dùng **Xóa món** khi ngừng bán. Mở lại chi tiết quán để kiểm tra thực đơn. Nếu quán bị ẩn, danh sách riêng vẫn hiển thị quán và thông báo chưa thể sửa thực đơn.

![Form Thêm quán ăn với dữ liệu mẫu Phở Mây Sớm, nhập vĩ độ và kinh độ khi tắt bản đồ](assets/doc02/them-quan.png)

*Hình 7. Form FE20 chụp ngày 17/12 từ component tại `4ad0447` với dữ liệu minh họa DB18, trước khi gửi. Có thể chọn Bật bản đồ để chuyển về chế độ chọn vị trí trực quan.*

![Chủ quán chọn Sửa giá cho Phở bò và nhập giá mới 55.000 đồng](assets/doc02/thuc-don.png)

*Hình 8. Quản lý thực đơn FE20 tại `d21e91f`. Giá cũ là 52.000 đồng, ô nhập chứa giá mới trước khi lưu. Ảnh chụp cục bộ với dữ liệu minh họa.*

## 4. Quản trị viên

1. Mở trình đơn tài khoản và vào khu vực báo cáo (`/admin/reports`). Chọn báo cáo chờ xử lý, đối chiếu lý do và nội dung bị báo cáo.
2. Chọn hướng xử lý phù hợp, nhập lý do và xác nhận. Kiểm tra trạng thái sau xử lý, nhất là khi nhiều báo cáo cùng trỏ đến một bài. Ẩn nội dung vẫn giữ bản ghi để đối chiếu.
3. Khi cần khóa hoặc mở khóa tài khoản, kiểm tra đúng người dùng, nhập lý do và xác nhận thao tác. Không tự khóa tài khoản đang sử dụng. Nếu phiên hết hạn, đăng nhập lại trước khi tiếp tục.

## 5. Tổng hợp kiểm thử và bàn giao

KAN-323 · Hạn 23/12. Nhóm rà soát trước Sprint Review. Kết quả ngày 23/12 ghi theo từng bản thử. Cần cập nhật lại sau khi chốt INT04.

| Nội dung | Trạng thái |
|---|---|
| SHA, phiên bản dữ liệu và URL bàn giao | Chờ INT04 và xác nhận bản triển khai |
| Số lượt đạt/tổng, kết quả từng user story và thiết bị | Chromium và Firefox cùng đạt 9/9 bước công khai trên FE25. Chưa có lượt nghiệm thu trên bản INT04 cuối và điện thoại thật |
| Lỗi mở, người phụ trách, quyết định với mỗi lỗi P0 | S46 và S50 vẫn tái hiện trong DB cục bộ. Cần Châu và Bảo phối hợp xử lý, PO xác nhận quyết định |
| P1 không đưa vào bản cuối | Chưa có quyết định cắt. Cần đối chiếu lịch sử tìm kiếm, Khám phá ngoài sở thích và sửa/xóa bình luận |

**Kết quả đối chiếu.** Bộ lọc và lịch sử tìm món, đổi gợi ý, mở món, danh sách công thức, nguyên liệu và bước nấu đã được kiểm tra trên hai trình duyệt với dữ liệu thật. Bộ mẫu đối sánh đạt 15/15. Kiểm tra bằng GET đạt 12/12 bước cơ bản, mở rộng lên 15/15 khi ghép thêm các API quán và đánh giá trên máy cục bộ. Cần thử lại trên bản triển khai với quán có đánh giá công khai.

**Vấn đề cần theo dõi.** Công thức của bài bị ẩn hoặc xóa vẫn xuất hiện ở kết quả đối sánh và gợi ý có lọc dị ứng. Một số thao tác tương tác với đánh giá của quán đã ẩn hoặc xóa vẫn được chấp nhận. Hai vấn đề được tái hiện trên cơ sở dữ liệu thử. Phần đánh giá đã tương thích Like-only khi dùng migration mới của nhóm.

**Vị trí quán.** FE20 tại `d21e91f` đã hiển thị đúng tọa độ bằng 0 trong cả ba tình huống kiểm thử thành phần. Chờ kiểm tra lại cùng API thật trên bản bàn giao.

**Hướng phát triển.** Ưu tiên minh bạch nguồn dữ liệu quán và kiểm tra trải nghiệm khi bản đồ không khả dụng. Đưa các mục P1 còn lại vào kế hoạch sau khi PO chốt phạm vi.

### Các bước hoàn thiện của nhóm

1. Hiền đối chiếu nhãn và đường dẫn theo bản nghiệm thu, thay hình nếu giao diện thay đổi, bỏ các mục không phát hành khỏi hướng dẫn sử dụng và ghi lý do ở bảng tổng hợp.
2. Dùng tài khoản thử để chụp hồ sơ, bài viết, bản đồ, kết quả Khám phá và thực đơn đã lưu của chủ quán và màn hình xử lý báo cáo. Ẩn email, địa chỉ cá nhân, thông tin sức khỏe và định danh riêng tư trước khi đưa vào repo.
3. Gắn bản QA11, điền số liệu và vấn đề còn tồn tại. Nhờ người phụ trách từng luồng thử lại theo tài liệu. Cả nhóm xác nhận phiên bản đã rà soát trước Review.
