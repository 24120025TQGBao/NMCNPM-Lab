# Quyết định về sản phẩm và hệ thống (Sprint 3)

> **Cập nhật PO 10/12/2026, ưu tiên hơn các mục cũ bên dưới:** `giay_phep` và trường nguồn chưa xác định được phép NULL; không bắt buộc xác minh giấy phép chuyên biệt cho nghiệm thu Sprint 3, không bịa dữ liệu và giữ nguồn đã biết. Bảo nhận toàn bộ vận hành DB/backup/migration/bảo trì; Hiền tiếp tục QA. Sprint 4 khởi động trên nền tạm `integration/sprint4` từ Sprint 3 head `09928d5`, còn PR #49 và hosted vẫn chờ gate riêng. Các câu yêu cầu đủ bốn trường hoặc trì hoãn Sprint 4 bên dưới chỉ là lịch sử quyết định trước cập nhật này.

**Người ghi:** Nguyễn Lưu Hương (TV1) | **Cập nhật:** 09/12/2026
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

Schema v2 gồm các nhóm dưới đây. Cột hiện trạng ghi nhận các đối tượng đã có trong migration trên `main`. Các điểm còn mở cần người phụ trách xác nhận.

| # | Nhóm | Hiện trạng trong repo | Cần thêm hoặc sửa (🟡) |
|---|---|---|---|
| 1 | Hồ sơ cá nhân | API hồ sơ BE13 đọc và cập nhật tên hiển thị, ảnh đại diện trong `nguoi_dung` | Xem contract hồ sơ trong [tài liệu API](api.md#81-hồ-sơ-và-dị-ứngkiêng-kỵ-kan-264) |
| 2 | Dị ứng/kiêng kỵ | Có `han_che_an_uong`, `nhom_di_ung` và `nguyen_lieu_nhom_di_ung` | Hạn chế theo nhóm hoặc theo nguyên liệu |
| 3 | Bình luận | `binh_luan.parent_id` đã hỗ trợ bình luận trả lời | Giới hạn độ sâu còn mở (mục 4) |
| 4 | Vai trò | `nguoi_dung.vai_tro` đã có USER và ADMIN; hàm `app_private.is_admin()` đã có | Rà lại, chỉ sửa nếu thiếu |
| 5 | Báo cáo, kiểm duyệt | Đã có `bao_cao`, `nhat_ky_kiem_duyet` và các hàm `moderate_content`, `set_account_state`, `resolve_report` | Rà lại xem còn thiếu gì cho API kiểm duyệt rồi mới thêm |
| 6 | Quán ăn | Baseline có `quan_an` và `thuc_don`, gồm chủ sở hữu, tọa độ và giá | Quy tắc về nguồn ở mục 5 |
| 7 | Dữ liệu thô | Baseline và Supabase chung có `app_private.du_lieu_tho` | Xem mục 7 |

---

## 7. Bảng dữ liệu thô ⛔

Baseline tạo bảng `app_private.du_lieu_tho`. Bảng này đã có trên Supabase chung. Nhóm thu thập và người phụ trách database vẫn cần xác nhận quy trình lưu dữ liệu thô thực tế.

| Cột | Ý nghĩa |
|---|---|
| `id` | khóa chính |
| `nguon` | tên nguồn |
| `url_nguon` | địa chỉ trang lấy dữ liệu |
| `loai_noi_dung` | HTML hoặc JSON |
| `noi_dung_tho` | nội dung gốc |
| `ngay_thu_thap` | thời điểm lấy |
| `giay_phep` | giấy phép của nguồn |
| `trang_thai_xu_ly` | trạng thái xử lý dữ liệu thô |

**Nguyên tắc:** lưu dữ liệu thô **tách riêng** khỏi bước chuẩn hóa, để sửa lỗi chuẩn hóa không phải thu thập lại.

---

## 8. Việc còn mở

| # | Việc | Ai trả lời | Trạng thái |
|---|---|---|---|
| 1 | Cột chi tiết của các nhóm ở mục 6 | Người phụ trách database | ⛔ |
| 2 | Xác nhận quy trình ghi và lưu dữ liệu thô vào `app_private.du_lieu_tho` (mục 7) | Người thu thập dữ liệu, người phụ trách database | ⛔ |
| 3 | Giới hạn độ sâu bình luận (mục 4) | Cả nhóm | 🟡 |

---

## 9. Quyết định PO03 D1–D5 ngày 09/12/2026 ✅

Các quyết định dưới đây là contract đích. Trạng thái code thực tế được theo dõi ở [API contract mục 8](api.md#8-sprint-3--hồ-sơ-phân-quyền-kiểm-duyệt-đăng-bài-bình-luận-và-lọc-dị-ứng) và báo cáo tích hợp; dấu ✅ chỉ có nghĩa nghiệp vụ đã chốt.

| Quyết định | Nội dung đã chốt |
|---|---|
| D1 | Production gọi API thật. Mock chỉ bật tường minh trong development; API lỗi không fallback mock. Đồng bộ mọi adapter gợi ý, đối sánh, nguyên liệu và lớp API chung. |
| D2 | Admin xác nhận vi phạm thì ẩn nội dung và xử lý mọi báo cáo `PENDING` cùng loại đích và ID trong một giao dịch, lưu người/thời điểm/lý do từng báo cáo. Giữ nguyên quyết định cũ, xử lý được đích đã ẩn; `DISMISSED` chỉ đổi một báo cáo. Hai admin không được ghi đè nhau. Báo cáo đã xử lý trả `409 REPORT_ALREADY_PROCESSED`. Frontend tải lại danh sách, tổng số và phân trang. |
| D3 | Report admin có `target_author_id` là tác giả POST/COMMENT, kể cả nội dung đã ẩn hoặc báo cáo đã xử lý; không xác định được thì `null` và vô hiệu hóa thao tác khóa. Khóa/mở khóa độc lập với xử lý báo cáo, không tự khóa; giữ quyền admin, chống tự khóa và đồng bộ Supabase Auth. |
| D4 | Lọc dị ứng trên suggestions, dishes/match, dishes và dishes/search nếu được dùng. Khách chọn tạm trong `sessionStorage`; thành viên dùng hồ sơ của mình qua token xác minh, không gửi `user_id`. Token sai trả lỗi xác thực. Giữ `allergy_group_ids` và validation contract. Loại công thức xung đột trước xếp hạng/phân trang, đánh giá từng công thức riêng, cảnh báo nguyên liệu chưa rõ, không khẳng định an toàn; giữ PRIMARY, trọng số, quy tắc thiếu dữ liệu và ưu tiên dataset khi bằng điểm. |
| D5 | Không tạo trang danh mục dị ứng riêng. Bộ lọc nằm trên thanh tìm kiếm/bộ lọc hiện có. `GET /api/allergy-groups` đọc danh mục chung từ database. GET/PUT `/api/me/allergies` trả thêm tên nguyên liệu nhưng PUT không nhận tên. Kết quả lọc giữ `unknown_allergy_ingredient_ids` và thêm `unknown_allergy_ingredients` gồm ID và tên từ database. |

Những dòng ở mục 8 về schema, bảng dữ liệu thô và độ sâu bình luận vẫn là việc mở riêng; D1–D5 không tự chốt chúng.
