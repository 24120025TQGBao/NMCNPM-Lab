# Nhật ký thay đổi thiết kế cơ sở dữ liệu

**Dự án:** Hôm nay ăn gì?  
**Ngày cập nhật:** 03/12/2026  
**Phạm vi:** Lượt thích, hạn chế ăn uống, hồ sơ ăn uống và tài liệu thiết kế dữ liệu.

## 1. Tổng hợp thay đổi

| Thành phần | Trước thay đổi | Sau thay đổi | Mục đích |
|---|---|---|---|
| Khóa bảng `cam_xuc` | PK `(ma_nd, ma_bai, loai_cam_xuc)` | PK `(ma_nd, ma_bai)` | Mỗi người dùng có tối đa một tương tác trên mỗi bài. |
| Loại cảm xúc | Có LIKE và DISLIKE | Chỉ giữ lượt thích; bỏ `loai_cam_xuc` | Đơn giản hóa thao tác thích/bỏ thích. |
| Khai báo hạn chế | Tách `han_che_nguyen_lieu` và `di_ung_ho_so` | Hợp nhất thành `han_che_an_uong` | Quản lý thống nhất hạn chế theo nguyên liệu hoặc nhóm dị ứng. |
| Ghi chú ăn uống | Có `ho_so_an_uong.ghi_chu_an_uong` | Bỏ cột ghi chú | Loại trường chưa có nhu cầu sử dụng. |
| Bảng hồ sơ ăn uống | Sau khi bỏ ghi chú chỉ còn ID và thời điểm tạo/sửa | Bỏ `ho_so_an_uong` cùng trigger/function khởi tạo | Loại bảng không còn chứa thông tin nghiệp vụ riêng. |
| Đặc tả miền giá trị | Miền giá trị nằm rải rác trong phần quy tắc | Có cột **Miền giá trị** trong đặc tả | Thể hiện rõ tập giá trị hợp lệ và các giới hạn dữ liệu. |
| ERD | Sơ đồ chỉ phục vụ xem trong báo cáo | Có file draw.io sáu trang, Crow’s Foot, connector vuông góc | Cho phép nhóm chỉnh sửa bố cục và quan hệ trong tài liệu. |

Hai thay đổi cuối thuộc **tài liệu và cách trình bày**, không tự thay đổi cấu trúc database.

## 2. Bảng `cam_xuc`: chỉ giữ lượt thích

### 2.1. Thay khóa chính

Khóa ba cột trước đây cho phép một người dùng đồng thời LIKE và DISLIKE cùng bài, vì hai hàng khác nhau ở `loai_cam_xuc`. Khóa được chuyển thành:

```sql
PRIMARY KEY (ma_nd, ma_bai)
```

Bước thay PK không tự chọn hoặc xóa cảm xúc nếu có dữ liệu xung đột. Phải kiểm tra và quyết định rõ hàng cần giữ trước khi áp dụng ràng buộc mới.

### 2.2. Bỏ DISLIKE và cột loại cảm xúc

Sau khi thống nhất chỉ giữ LIKE, mỗi hàng trong `cam_xuc` có nghĩa là một lượt thích. Không cần lưu loại cảm xúc cố định trong một cột riêng.

| Thuộc tính còn lại | Kiểu | Ý nghĩa |
|---|---|---|
| `ma_nd` | `uuid` | PK, FK đến người dùng thực hiện lượt thích. |
| `ma_bai` | `bigint` | PK, FK đến bài đăng được thích. |
| `tao_luc` | `timestamptz` | Thời điểm tạo lượt thích. |

- **Thích:** thêm hàng; có thể dùng upsert theo `ma_nd,ma_bai` để thao tác lặp không tạo bản ghi trùng.
- **Bỏ thích:** xóa hàng theo cặp người dùng/bài đăng.
- **Số lượt thích:** đếm các hàng của bài đăng trong `cam_xuc`.
- Bỏ `loai_cam_xuc`; không chuyển các DISLIKE cũ thành LIKE.

Contract giao diện/API cần đồng bộ sang `like | null`, bỏ `dislike_count` và không sửa thời điểm tạo khi người dùng thích lại một bài đã thích. Kiểm tra quyền theo tài khoản và trạng thái công khai của bài vẫn phải được giữ.

## 3. Hợp nhất khai báo hạn chế ăn uống

### 3.1. Cấu trúc mới

`han_che_an_uong` thay hai bảng khai báo `han_che_nguyen_lieu` và `di_ung_ho_so`.

| Thuộc tính | Kiểu | Cho phép NULL | Khóa / miền giá trị |
|---|---|---|---|
| `ma_han_che` | `bigint` | Không | PK, tự sinh. |
| `ma_nd` | `uuid` | Không | FK → `nguoi_dung.ma_nd`. |
| `loai_han_che` | `text` | Không | `ALLERGY`, `AVOID`. |
| `ma_nl` | `bigint` | Có | FK → `nguyen_lieu.ma_nl`. |
| `ma_nhom` | `bigint` | Có | FK → `nhom_di_ung.ma_nhom`. |

Mỗi hàng chỉ nhắm đến một nguyên liệu hoặc một nhóm:

```sql
CHECK (num_nonnulls(ma_nl, ma_nhom) = 1),
UNIQUE (ma_nd, ma_nl),
UNIQUE (ma_nd, ma_nhom)
```

Hai ràng buộc UNIQUE ngăn khai báo lặp cùng đích cho một người dùng. PostgreSQL cho phép nhiều hàng có giá trị NULL trong từng ràng buộc UNIQUE này; điều kiện CHECK bảo đảm mỗi hàng luôn có một đích thực sự.

### 3.2. Chuyển dữ liệu

| Nguồn cũ | Cách chuyển |
|---|---|
| `han_che_nguyen_lieu` | Giữ `ma_nd`, `ma_nl`, `loai_han_che`; đặt `ma_nhom = NULL`. |
| `di_ung_ho_so` | Giữ `ma_nd`, `ma_nhom`; đặt `loai_han_che = 'ALLERGY'`, `ma_nl = NULL`. |

Đối chiếu số lượng và nội dung khai báo sau khi sao chép, rồi mới bỏ hai bảng cũ. Các danh mục `nhom_di_ung` và `nguyen_lieu_nhom_di_ung` tiếp tục được giữ: chúng mô tả việc phân loại nguyên liệu, không phải khai báo riêng của người dùng.

### 3.3. Truy vấn và phân quyền

- Cập nhật `recipe_allergy_assessment` để đọc khai báo từ bảng mới. Các RPC matching đang gọi hàm này phải tiếp tục hoạt động.
- Cả ALLERGY và AVOID đều loại công thức chứa nguyên liệu xung đột, trực tiếp hoặc qua nhóm.
- Giữ cảnh báo khi dữ liệu phân loại nguyên liệu chưa rõ; không suy ra an toàn dị ứng từ việc thiếu ánh xạ.
- RLS giới hạn khai báo theo chính người dùng ACTIVE; không tự cấp quyền xem dữ liệu riêng cho người dùng khác hoặc quản trị viên.
- Trigger bảo vệ danh tính và quyền ghi phải tiếp tục ngăn giả mạo tài khoản, kể cả qua đường gọi hàm có đặc quyền.

## 4. Bỏ ghi chú và bảng hồ sơ ăn uống

Thực hiện theo hai bước:

1. Bỏ `ghi_chu_an_uong`. Khi đó `ho_so_an_uong` chỉ còn `ma_nd`, `tao_luc`, `sua_luc`.
2. Bỏ bảng `ho_so_an_uong`, trigger `initialize_eating_profile` trên `nguoi_dung` và function `app_private.initialize_eating_profile()`.

Policy, index và trigger chỉ thuộc bảng hồ sơ được PostgreSQL gỡ cùng bảng. Việc xóa bảng này không xóa tài khoản, sở thích hoặc khai báo hạn chế đã chuyển sang bảng mới. Tạo tài khoản mới phải được kiểm thử lại để bảo đảm không còn trigger cố ghi vào bảng đã bỏ.

Trước khi bỏ bảng, kiểm tra nó chỉ còn ba cột dự kiến. Nếu phát sinh trường hoặc dependency khác, dừng để rà soát; không dùng CASCADE để bỏ qua lỗi.

## 5. Giữ dữ liệu cũ và xử lý lỗi

Phương án migration đã chuẩn bị sử dụng `app_private.schema_change_archive` để lưu:

- Các hàng DISLIKE trước khi loại khỏi bảng tương tác đang sử dụng.
- Ghi chú ăn uống có giá trị trước khi bỏ cột.
- Các hàng ID/thời gian của hồ sơ trước khi bỏ bảng rỗng.

Archive thuộc phạm vi nội bộ, có RLS và không cấp quyền cho `anon`, `authenticated`, `service_role`; không expose schema `app_private` qua API. Có thể chứa dữ liệu riêng, nên chỉ truy cập qua kết nối quản trị được phép.

Mỗi migration thực hiện trong transaction, có giới hạn thời gian chờ khóa, không dùng DROP CASCADE và dừng nếu phát hiện function chưa cập nhật đang dùng bảng/cột cũ. Nếu thất bại phải rollback; không chấp nhận trạng thái chỉ áp dụng được một phần.

## 6. Cập nhật báo cáo và ERD

Thiết kế cuối cùng trong bộ báo cáo gồm **26 bảng public, 142 thuộc tính và 41 quan hệ FK nội bộ public**. Con số này không bao gồm bảng Auth, view hoặc archive riêng.

- Bổ sung miền giá trị cho các thuộc tính có tập giá trị quy định sẵn: vai trò, trạng thái, loại hạn chế, vai trò nguyên liệu, vùng miền và loại tệp.
- Bổ sung miền boolean, JSON object, khoảng tọa độ, điều kiện số dương/không âm và mẫu slug ở các cột liên quan.
- Giữ mẫu SQL/regex trong code để không bị Pandoc biến đổi dấu nháy hoặc hiểu thành footnote.
- Đồng bộ bảng đặc tả, Mermaid tổng thể, năm sơ đồ phân hệ, HTML offline và draw.io Crow’s Foot.
- Bảng ngữ cảnh màu xám chỉ hiển thị PK và một thuộc tính nhận diện nhất quán.
- Chỉnh quan hệ trong draw.io chỉ thay đổi tài liệu; muốn thay FK thật phải có migration riêng.

Bộ nguồn đang có trong workspace: [báo cáo Markdown](report-thiet-ke-du-lieu/Thiet-ke-du-lieu-report/Thiet-ke-du-lieu-4.1-4.2.md), [báo cáo HTML](report-thiet-ke-du-lieu/Thiet-ke-du-lieu-report/report.html), [ERD draw.io](report-thiet-ke-du-lieu/Thiet-ke-du-lieu-report/Thiet-ke-du-lieu.drawio).

## 7. Trạng thái xác nhận và repository

| Hạng mục | Bằng chứng hiện có |
|---|---|
| Chuyển `cam_xuc` sang PK hai cột | Người dùng đã xác nhận chạy thành công; lần đọc OpenAPI sau đó cũng xác nhận PK `(ma_nd, ma_bai)`. |
| Chỉ LIKE, hợp nhất hạn chế, bỏ ghi chú | Người dùng xác nhận ngày 03/12/2026: đã áp dụng trên Supabase; chưa commit vào nhánh `db`. |
| Bỏ `ho_so_an_uong` và initializer | Người dùng xác nhận thay đổi đã lên Supabase; chưa commit vào nhánh `db`. |
| Miền giá trị và sơ đồ | Có trong bộ nguồn báo cáo hiện tại. |

Tên các migration đã chuẩn bị trong quá trình làm việc, theo thứ tự:

1. `202612020001_single_reaction.sql` — chuyển PK về cặp người dùng/bài đăng.
2. `202612030001_simplify_likes_restrictions.sql` — chỉ LIKE, hợp nhất hạn chế, bỏ ghi chú.
3. `202612030002_remove_empty_eating_profile.sql` — bỏ bảng hồ sơ rỗng và initializer.

**Triển khai và Git là hai trạng thái riêng:** người dùng xác nhận các thay đổi đã được áp dụng trên Supabase, nhưng chưa commit vào nhánh `db`. Lần đọc checkout ngày 03/12/2026 cho thấy nhánh `db` vẫn ở commit `3b8fbf6` (DB17), chưa có ba file migration mới và các test tương ứng trong cây làm việc đang được kiểm tra. Việc thiếu file trong checkout không có nghĩa database chưa thay đổi.

Cần bổ sung các migration/test đã sử dụng vào nhánh `db` để lưu lịch sử, tái dựng schema và đồng bộ với database đang chạy. Không chạy lại migration chỉ vì chúng chưa được commit. Xác nhận triển khai mới nhất dựa trên thông tin người dùng cung cấp; chưa thực hiện lại kiểm kê toàn bộ catalog trong lần cập nhật tài liệu này.

Bộ báo cáo đang ở `docs/report-thiet-ke-du-lieu/Thiet-ke-du-lieu-report/`; trạng thái triển khai trong JSON và README đã được cập nhật theo xác nhận của người dùng.

Các kiểm thử local đã được thực hiện ở phiên làm việc trước cho việc chuyển dữ liệu, RLS, matching, lượt thích và rollback. Chúng không thay thế việc kiểm tra Supabase đang triển khai, và chưa được chạy lại cho các file đang thiếu trong checkout này.

## 8. Checklist bàn giao

- [x] Người dùng xác nhận các thay đổi đã được áp dụng trên Supabase.
- [ ] Bổ sung và commit các migration/test tương ứng vào nhánh `db`.
- [ ] Đối chiếu lại lịch sử thay đổi và catalog để xác nhận độc lập với thông báo triển khai.
- [ ] `cam_xuc` có PK `(ma_nd, ma_bai)`, không còn `loai_cam_xuc`; thích/bỏ thích hoạt động.
- [ ] `han_che_an_uong` giữ đủ các khai báo cũ, có điều kiện một đích và hai UNIQUE.
- [ ] Không còn hai bảng khai báo cũ và bảng `ho_so_an_uong`.
- [ ] Không còn trigger/function tự tạo hồ sơ ăn uống; tạo tài khoản mới vẫn thành công.
- [ ] Loại trừ nguyên liệu/nhóm và cảnh báo dữ liệu dị ứng chưa rõ vẫn đúng.
- [ ] RLS, CHECK, FK, UNIQUE và trigger khớp tài liệu; người dùng chỉ truy cập dữ liệu riêng của mình.
- [ ] Archive riêng được giữ kín và PostgREST đã tải lại schema.
