# Quyết định về sản phẩm và hệ thống (Sprint 3)

**Người ghi:** Nguyễn Lưu Hương (TV1) | **Cập nhật:** 27/11/2026
**Mục đích:** ghi lại các quyết định về chức năng, dữ liệu và phân quyền của web "Hôm nay ăn gì?" để mọi người làm theo cùng một cách hiểu. Ai thấy việc mình đang làm khác file này thì báo lại trước khi code.

| Ký hiệu | Ý nghĩa |
|---|---|
| ✅ | Đã chốt, cứ làm theo |
| 🟡 | Đề xuất, chờ người phụ trách xác nhận, chưa phải quyết định |
| ⛔ | Chưa có quyết định |

**Viết tắt:** RLS = Row Level Security của Supabase (chặn quyền ở tầng database). QĐ = quyết định trong tài liệu yêu cầu dữ liệu.

---

## 1. Role nguyên liệu của công thức người dùng đăng ✅

**Vấn đề.** Mỗi nguyên liệu trong công thức có `role`: PRIMARY (nguyên liệu chính) hoặc SECONDARY (phụ). `role` quyết định cách tính % khớp khi gợi ý món. Hiện công thức người dùng đăng bị gán mặc định SECONDARY, nên % khớp bị lệch.

**Quyết định (phương án B).**
1. Form đăng bài có ô tick **"nguyên liệu chính"** cho từng nguyên liệu. Người đăng tự đánh dấu.
2. Server bắt buộc có **ít nhất 1 nguyên liệu `role = PRIMARY`** khi tạo hoặc sửa bài. Thiếu thì trả HTTP 400 kèm thông báo lỗi rõ ràng.
3. Bài cũ chưa có `role` được đánh dấu **"chưa đủ dữ liệu"** và **không xếp vào nhóm "sẵn sàng nấu"** (QĐ 4.4).
4. Món có nhiều công thức: đối sánh theo từng công thức, lấy công thức khớp nhất. Khi bằng điểm thì ưu tiên công thức của dataset.

**Ảnh hưởng.** Backend kiểm tra và lưu `role`; frontend thêm ô tick và gửi `role` lên API; database cần cột `role` đúng kiểu trong schema v2.

---

## 2. Đăng nhập và phân quyền ✅

### 2.1. Ai được làm gì

| Thao tác | Khách (chưa đăng nhập) | Đã đăng nhập | Quản trị viên |
|---|---|---|---|
| Xem gợi ý, tìm món, công thức, bảng tin, quán | ✅ | ✅ | ✅ |
| Đối sánh nguyên liệu | ✅ | ✅ | ✅ |
| Thả cảm xúc, bình luận, đăng bài, báo cáo vi phạm | ❌ | ✅ | ✅ |
| Hồ sơ, lưu món yêu thích, sở thích | ❌ | ✅ | ✅ |
| Thêm quán, đánh giá quán (nếu làm) | ❌ | ✅ | ✅ |
| Kiểm duyệt, khóa hoặc mở khóa tài khoản | ❌ | ❌ | ✅ |

### 2.2. Lọc dị ứng cho khách
Khách vẫn được lọc dị ứng. Khách chọn dị ứng tạm thời, giao diện lưu trong `sessionStorage` (mất khi đóng tab). Người đã đăng nhập thì lấy danh sách từ hồ sơ.

### 2.3. Quy tắc kỹ thuật
- Xác thực dùng **Supabase Auth**, giữ nguyên như trước. Backend lấy người dùng từ token, **không nhận `user_id` từ client**.
- Chưa đăng nhập trả **401**. Đã đăng nhập nhưng thiếu quyền trả **403**.
- Kiểm tra quyền ở **cả middleware backend và RLS**, không chỉ ẩn nút ở giao diện, vì ai cũng có thể gọi API trực tiếp.
- Khách bấm thao tác cần đăng nhập thì chuyển sang `/login`, đăng nhập xong quay lại đúng chỗ cũ.

---

## 3. Lọc dị ứng và nguyên liệu "chưa rõ" ✅

Khi một món có nguyên liệu mà hệ thống chưa biết thuộc nhóm dị ứng nào:
- Món **vẫn hiển thị** trong kết quả, không bị ẩn.
- Thẻ món có **cảnh báo**: chưa xác định được nguyên liệu này có chứa chất dị ứng người dùng đã chọn hay không.
- **Không bao giờ hiển thị câu khẳng định "an toàn"** (QĐ 4.4). Món đã qua lọc chỉ được ghi là "không thấy nguyên liệu bạn đã chọn".

**Lý do.** Ẩn món có thể làm người dùng mất món vẫn ăn được. Khẳng định an toàn khi chưa đủ dữ liệu có thể gây hại thật. Cảnh báo cân bằng hai rủi ro.

Quy tắc này áp dụng cho cả hai tab gợi ý (QĐ 4.3, 4.4).

---

## 4. Bình luận nhiều cấp ✅

Người dùng có thể trả lời một bình luận, và có thể trả lời tiếp bình luận trả lời đó.

**Ảnh hưởng.**
- Database: bảng bình luận thêm cột trỏ tới bình luận cha (rỗng nếu là bình luận gốc).
- API: dữ liệu bình luận trả về phải có thông tin cha hoặc cấu trúc cây, ghi rõ trong `docs/api.md`.
- Giao diện: hiển thị lồng nhau, cần biết thụt vào tối đa mấy cấp.

⛔ **Còn mở: giới hạn độ sâu.** 🟡 Đề xuất **tối đa 3 cấp**. Từ cấp 3 trở đi, trả lời sẽ gắn vào bình luận cấp 3. Lý do: giao diện không bị thụt quá sâu và truy vấn đơn giản hơn.

---

## 5. Nguồn dữ liệu quán ăn và thực đơn ✅

Giai đoạn này chỉ làm **nền** cho Quán ăn: schema, dữ liệu quán mẫu, bản đồ nền OpenStreetMap. Quán ăn đầy đủ và bản đồ hiển thị quán làm ở giai đoạn sau.

**Nguồn được dùng.**
1. **Dữ liệu mẫu nhóm tự lập** (10–15 quán), ghi rõ là dữ liệu mẫu cho demo.
2. **OpenStreetMap** cho tên, tọa độ, địa chỉ, giờ mở cửa. Giấy phép ODbL: bắt buộc ghi **"© OpenStreetMap contributors"** và chú ý điều khoản chia sẻ tương tự. OpenStreetMap không có thực đơn và giá.
3. **Thực đơn và giá:** do chủ quán nhập qua app, hoặc nhóm thu thập trực tiếp khi quán đồng ý.

**Không được cào:** Google Maps, Foody, các app giao đồ ăn.

**Mọi bản ghi quán phải có 4 trường:** `nguon`, `url_nguon`, `giay_phep`, `ngay_thu_thap`.

**Trước khi lấy dữ liệu từ một nguồn:** đọc điều khoản và `robots.txt` của nguồn đó, và được PO duyệt nguồn.

---

## 6. Phạm vi schema v2 🟡

Schema v2 là database sau khi bổ sung các phần dưới đây. **Cột chi tiết chưa ai xác nhận**; phần "đề xuất" là để người phụ trách database sửa.

| # | Nhóm | Hiện trạng trong repo | Cần thêm hoặc sửa (🟡) |
|---|---|---|---|
| 1 | Hồ sơ cá nhân | Chưa có bảng hồ sơ riêng | Bảng hồ sơ theo người dùng, chứa thông tin ăn uống cơ bản |
| 2 | Dị ứng/kiêng kỵ | Có `han_che_nguyen_lieu` (`ma_nd`, `ma_nl`, `loai_han_che` = ALLERGY hoặc AVOID) | Thêm bảng nhóm dị ứng (ví dụ hải sản, đậu phộng) và bảng ánh xạ nguyên liệu → nhóm dị ứng, để lọc theo nhóm |
| 3 | Bình luận | Đã có bảng bình luận | Thêm cột bình luận cha (mục 4) |
| 4 | Vai trò | `nguoi_dung.vai_tro` đã có USER và ADMIN; hàm `app_private.is_admin()` đã có | Rà lại, chỉ sửa nếu thiếu |
| 5 | Báo cáo, kiểm duyệt | Đã có `bao_cao`, `nhat_ky_kiem_duyet` và các hàm `moderate_content`, `set_account_state`, `resolve_report` | Rà lại xem còn thiếu gì cho API kiểm duyệt rồi mới thêm |
| 6 | Quán ăn | Chưa có | Quán, thực đơn, giá, tọa độ, giờ mở cửa, chủ sở hữu, kèm 4 trường nguồn ở mục 5 |
| 7 | Dữ liệu thô | Chưa có | Xem mục 7 |

---

## 7. Bảng dữ liệu thô ⛔

Chưa có bảng hoặc tên nào được chốt trong repo.

🟡 **Đề xuất:** đặt tên `du_lieu_tho`, mỗi dòng là một lần thu thập.

| Cột (🟡) | Ý nghĩa |
|---|---|
| mã | khóa chính |
| `nguon` | tên nguồn |
| `url_nguon` | địa chỉ trang lấy dữ liệu |
| nội dung gốc | HTML hoặc JSON chưa chỉnh sửa |
| `ngay_thu_thap` | thời điểm lấy |
| `giay_phep` | giấy phép của nguồn |

**Nguyên tắc:** lưu dữ liệu thô **tách riêng** khỏi bước chuẩn hóa, để sửa lỗi chuẩn hóa không phải thu thập lại.

---

## 8. Việc còn mở

| # | Việc | Ai trả lời | Trạng thái |
|---|---|---|---|
| 1 | Cột chi tiết của các nhóm ở mục 6 | Người phụ trách database | ⛔ |
| 2 | Tên bảng dữ liệu thô và cách đang lưu dữ liệu thô (mục 7) | Người thu thập dữ liệu, người phụ trách database | ⛔ |
| 3 | Giới hạn độ sâu bình luận (mục 4) | Cả nhóm | 🟡 |
