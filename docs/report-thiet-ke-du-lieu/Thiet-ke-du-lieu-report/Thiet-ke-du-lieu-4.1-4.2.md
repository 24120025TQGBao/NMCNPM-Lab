# HÔM NAY ĂN GÌ?

**BÁO CÁO THIẾT KẾ — PHẦN 4: THIẾT KẾ DỮ LIỆU**  
**Biên soạn:** Thiều Quới Gia Bảo — 24120025  
**Ngày:** 03/12/2026

**Học phần:** Nhập môn Công nghệ phần mềm  
**Nhóm:** 10 — 24120025, 24120027, 24120046, 24120058, 24120085  

# 4. Thiết kế dữ liệu

Ứng dụng “Hôm nay ăn gì?” sử dụng Supabase PostgreSQL để lưu trữ dữ liệu có cấu trúc.

## 4.1. Sơ đồ dữ liệu

### 4.1.1. Tổ chức và quy ước

Sơ đồ sử dụng ký pháp Crow’s Foot (chân quạ): vòng tròn biểu thị tùy chọn, vạch biểu thị một và đầu ba nhánh biểu thị nhiều.

Sơ đồ tổng thể trình bày bảng vật lý, khóa chính, khóa ngoại và một số thuộc tính nhận diện. Mỗi bảng xuất hiện một lần và được tô màu theo phân hệ quản lý chính. Danh sách đầy đủ mọi thuộc tính được trình bày ở mục 4.2.

- **PK:** khóa chính; các cột cùng nhãn PK trong một bảng hợp thành khóa chính ghép.
- **FK:** khóa ngoại; tên trên đường quan hệ là cột FK ở bảng con. Trong mã Mermaid, bảng cha được viết trước bảng con.
- **`||` / `|o`:** ở phía bảng cha, mỗi hàng con tham chiếu đúng một / không hoặc một hàng cha, tương ứng FK bắt buộc / được phép NULL.
- **`o{` / `o|`:** ở phía bảng con, một hàng cha có thể được không hoặc nhiều / không hoặc một hàng con tham chiếu. Trường hợp `o|` áp dụng khi FK đồng thời là toàn bộ PK của bảng con.
- **`--` / `..`:** quan hệ định danh khi FK thuộc PK của bảng con / quan hệ không định danh khi FK không thuộc PK.
- Quan hệ nhiều–nhiều được triển khai bằng bảng liên kết. Bội số trong hình phản ánh khóa và NULL, không khẳng định mỗi hàng cha luôn phải có hàng con.


**Chú giải màu theo phân hệ:**

| Màu | Phân hệ | Các bảng |
|---|---|---|
| Xanh dương (`#DBEAFE`) | Tài khoản và cá nhân hóa | nguoi_dung, so_thich_nguoi_dung, mon_yeu_thich, han_che_an_uong |
| Xanh lá (`#DCFCE7`) | Món ăn, công thức và danh mục | mon_an, cong_thuc, ct_nguyen_lieu, buoc_cong_thuc, nguyen_lieu, nguyen_lieu_dong_nghia, thuoc_tinh_mon, mon_an_thuoc_tinh, tag, mon_an_tag, nhom_di_ung, nguyen_lieu_nhom_di_ung |
| Cam (`#FFEDD5`) | Quán ăn và thực đơn | quan_an, thuc_don |
| Tím (`#F3E8FF`) | Cộng đồng và tệp đính kèm | bai_dang, binh_luan, cam_xuc, luot_chia_se, tep_dinh_kem, ban_nhap_cong_thuc |
| Đỏ (`#FEE2E2`) | Báo cáo và kiểm duyệt | bao_cao, nhat_ky_kiem_duyet |


### 4.1.2. Sơ đồ dữ liệu tổng thể

Sơ đồ dưới đây hợp nhất 26 bảng public và 41 quan hệ khóa ngoại. Màu của bảng xác định phân hệ quản lý chính; các đường nối giữa các màu thể hiện quan hệ liên phân hệ.

```mermaid
erDiagram
    direction TB

    nguoi_dung {
        uuid ma_nd PK
        text ten_hien_thi
    }
    so_thich_nguoi_dung {
        uuid ma_nd PK, FK
        bigint ma_tt PK, FK
    }
    mon_yeu_thich {
        uuid ma_nd PK, FK
        bigint ma_mon PK, FK
        timestamptz tao_luc
    }
    han_che_an_uong {
        bigint ma_han_che PK
        uuid ma_nd FK
        text loai_han_che
        bigint ma_nl FK
        bigint ma_nhom FK
    }
    mon_an {
        bigint ma_mon PK
        text ten_mon
    }
    cong_thuc {
        bigint ma_ct PK
        bigint ma_mon FK
        uuid ma_nguoi_tao FK
        text ten_ct
    }
    ct_nguyen_lieu {
        bigint ma_ct PK, FK
        bigint ma_nl PK, FK
        numeric so_luong
    }
    buoc_cong_thuc {
        bigint ma_ct PK, FK
        integer stt PK
        text noi_dung
    }
    nguyen_lieu {
        bigint ma_nl PK
        text ten_nl
    }
    nguyen_lieu_dong_nghia {
        text ten_goi
        text ten_khong_dau PK
        bigint ma_nl FK
    }
    thuoc_tinh_mon {
        bigint ma_tt PK
        text gia_tri
    }
    mon_an_thuoc_tinh {
        bigint ma_mon PK, FK
        bigint ma_tt PK, FK
    }
    tag {
        bigint ma_tag PK
        text ten_tag
    }
    mon_an_tag {
        bigint ma_mon PK, FK
        bigint ma_tag PK, FK
    }
    nhom_di_ung {
        bigint ma_nhom PK
        text ten_nhom
    }
    nguyen_lieu_nhom_di_ung {
        bigint ma_anh_xa PK
        bigint ma_nl FK
        bigint ma_nhom FK
        boolean chua_ro
    }
    quan_an {
        bigint ma_quan PK
        uuid ma_chu_so_huu FK
        text ten_quan
    }
    thuc_don {
        bigint ma_quan PK, FK
        bigint ma_mon PK, FK
        numeric gia_ban
    }
    bai_dang {
        bigint ma_bai PK
        uuid ma_tac_gia FK
        bigint ma_ct FK
        bigint ma_quan FK
        bigint ma_mon_da_dung FK
        text tieu_de
    }
    binh_luan {
        bigint ma_bl PK
        bigint ma_bai FK
        uuid ma_tac_gia FK
        text noi_dung
        bigint parent_id FK
    }
    cam_xuc {
        uuid ma_nd PK, FK
        bigint ma_bai PK, FK
        timestamptz tao_luc
    }
    luot_chia_se {
        bigint ma_chia_se PK
        bigint ma_bai FK
        uuid ma_nd FK
        timestamptz tao_luc
    }
    tep_dinh_kem {
        bigint ma_tep PK
        bigint ma_bai FK
        bigint ma_bl FK
        text duong_dan_storage
    }
    ban_nhap_cong_thuc {
        bigint ma_bai PK, FK
        jsonb du_lieu
    }
    bao_cao {
        bigint ma_bao_cao PK
        uuid ma_nguoi_bao_cao FK
        bigint ma_bai FK
        bigint ma_bl FK
        text ly_do
        uuid ma_nguoi_xu_ly FK
    }
    nhat_ky_kiem_duyet {
        bigint ma_su_kien PK
        text loai_doi_tuong
        uuid ma_nguoi_thuc_hien FK
    }

    nguoi_dung ||--o{ so_thich_nguoi_dung : ma_nd
    thuoc_tinh_mon ||--o{ so_thich_nguoi_dung : ma_tt
    mon_an ||--o{ mon_yeu_thich : ma_mon
    nguoi_dung ||--o{ mon_yeu_thich : ma_nd
    nguoi_dung ||..o{ han_che_an_uong : ma_nd
    nhom_di_ung |o..o{ han_che_an_uong : ma_nhom
    nguyen_lieu |o..o{ han_che_an_uong : ma_nl
    mon_an ||..o{ cong_thuc : ma_mon
    nguoi_dung |o..o{ cong_thuc : ma_nguoi_tao
    cong_thuc ||--o{ ct_nguyen_lieu : ma_ct
    nguyen_lieu ||--o{ ct_nguyen_lieu : ma_nl
    cong_thuc ||--o{ buoc_cong_thuc : ma_ct
    nguyen_lieu ||..o{ nguyen_lieu_dong_nghia : ma_nl
    mon_an ||--o{ mon_an_thuoc_tinh : ma_mon
    thuoc_tinh_mon ||--o{ mon_an_thuoc_tinh : ma_tt
    mon_an ||--o{ mon_an_tag : ma_mon
    tag ||--o{ mon_an_tag : ma_tag
    nhom_di_ung |o..o{ nguyen_lieu_nhom_di_ung : ma_nhom
    nguyen_lieu ||..o{ nguyen_lieu_nhom_di_ung : ma_nl
    nguoi_dung ||..o{ quan_an : ma_chu_so_huu
    mon_an ||--o{ thuc_don : ma_mon
    quan_an ||--o{ thuc_don : ma_quan
    cong_thuc |o..o{ bai_dang : ma_ct
    mon_an |o..o{ bai_dang : ma_mon_da_dung
    quan_an |o..o{ bai_dang : ma_quan
    nguoi_dung ||..o{ bai_dang : ma_tac_gia
    bai_dang ||..o{ binh_luan : ma_bai
    nguoi_dung ||..o{ binh_luan : ma_tac_gia
    binh_luan |o..o{ binh_luan : parent_id
    bai_dang ||--o{ cam_xuc : ma_bai
    nguoi_dung ||--o{ cam_xuc : ma_nd
    bai_dang ||..o{ luot_chia_se : ma_bai
    nguoi_dung ||..o{ luot_chia_se : ma_nd
    bai_dang |o..o{ tep_dinh_kem : ma_bai
    binh_luan |o..o{ tep_dinh_kem : ma_bl
    bai_dang ||--o| ban_nhap_cong_thuc : ma_bai
    bai_dang |o..o{ bao_cao : ma_bai
    binh_luan |o..o{ bao_cao : ma_bl
    nguoi_dung ||..o{ bao_cao : ma_nguoi_bao_cao
    nguoi_dung |o..o{ bao_cao : ma_nguoi_xu_ly
    nguoi_dung |o..o{ nhat_ky_kiem_duyet : ma_nguoi_thuc_hien
    classDef account fill:#DBEAFE,stroke:#2563EB,color:#111827,stroke-width:2px
    class nguoi_dung,so_thich_nguoi_dung,mon_yeu_thich,han_che_an_uong account
    classDef catalog fill:#DCFCE7,stroke:#16A34A,color:#111827,stroke-width:2px
    class mon_an,cong_thuc,ct_nguyen_lieu,buoc_cong_thuc,nguyen_lieu,nguyen_lieu_dong_nghia,thuoc_tinh_mon,mon_an_thuoc_tinh,tag,mon_an_tag,nhom_di_ung,nguyen_lieu_nhom_di_ung catalog
    classDef restaurant fill:#FFEDD5,stroke:#EA580C,color:#111827,stroke-width:2px
    class quan_an,thuc_don restaurant
    classDef community fill:#F3E8FF,stroke:#9333EA,color:#111827,stroke-width:2px
    class bai_dang,binh_luan,cam_xuc,luot_chia_se,tep_dinh_kem,ban_nhap_cong_thuc community
    classDef moderation fill:#FEE2E2,stroke:#DC2626,color:#111827,stroke-width:2px
    class bao_cao,nhat_ky_kiem_duyet moderation
```

*Hình 4.1. Sơ đồ dữ liệu tổng thể, phân màu theo phân hệ.*

Các quan hệ của từng phân hệ được trình bày trong [phụ lục sơ đồ chi tiết](so-do-chi-tiet.md).

### 4.1.3. Diễn giải các quan hệ chính

- Một món có nhiều công thức; một công thức có nhiều bước và nhiều thành phần. ct_nguyen_lieu triển khai quan hệ nhiều–nhiều giữa công thức và nguyên liệu. Tác giả công thức được phép NULL khi chưa gắn tài khoản.

- Món ăn có nhiều thuộc tính và nhiều nhãn. Các bảng mon_an_thuoc_tinh và mon_an_tag ngăn trùng liên kết bằng PK ghép.

- Sở thích, yêu thích và hạn chế nguyên liệu được lưu ở các bảng liên kết riêng, dùng PK ghép để ngăn trùng.

- Hạn chế theo nguyên liệu và nhóm được lưu chung trong han_che_an_uong; mỗi hàng có đúng một đích nguyên liệu hoặc nhóm. ma_nhom của bảng phân loại nguyên liệu được phép NULL để lưu mức chưa rõ; một nguyên liệu có thể thuộc nhiều nhóm.

- Một người dùng có thể tạo nhiều bản ghi quán. Quán và món liên kết nhiều–nhiều qua thuc_don, trong đó mỗi cặp lưu giá bán hiện tại. Quyền quản lý gắn với người tạo bản ghi quán.

- Bài đăng liên kết đến công thức hoặc quán tùy loại bài. Bình luận tự tham chiếu để tạo cây trả lời. Payload bản nháp tách khỏi dữ liệu công thức công khai.

- Mỗi người dùng có thể thích hoặc bỏ thích bài đăng; một hàng cam_xuc biểu thị một lượt thích. Mỗi lượt chia sẻ là một sự kiện. Tệp gắn đúng một bài hoặc một bình luận theo quy tắc.

- Báo cáo tham chiếu người gửi, người xử lý và một bài/bình luận. Nhật ký tham chiếu người thực hiện; cặp loai_doi_tuong/ma_doi_tuong mô tả đối tượng kiểm duyệt, không tạo FK đa hình đến tất cả bảng nội dung.

### 4.1.4. Các quan hệ cần lưu ý

nguoi_dung.ma_nd dùng UUID của Supabase Auth để liên kết hồ sơ ứng dụng với tài khoản xác thực. Supabase Auth quản lý email và mật khẩu; sơ đồ tập trung vào các bảng nghiệp vụ public.

ban_nhap_cong_thuc.ma_bai vừa là PK vừa là FK, tạo quan hệ một–không hoặc một với bài đăng. Các bảng liên kết như mon_yeu_thich, ct_nguyen_lieu và thuc_don dùng PK ghép để bảo đảm duy nhất từng cặp nghiệp vụ.

## 4.2. Đặc tả dữ liệu

### 4.2.1. Quy ước đặc tả

Kiểu bigint là số nguyên 64 bit; integer là số nguyên 32 bit; numeric lưu số chính xác; uuid là định danh tài khoản; text là chuỗi; boolean là giá trị đúng/sai; jsonb lưu dữ liệu JSON; timestamptz là timestamp with time zone. Các trường thời gian trao đổi qua API bằng ISO 8601 có múi giờ. Khi xử lý bigint trong JavaScript cần giữ nguyên độ chính xác.

“NULL: Có” biểu thị cột được phép thiếu giá trị. Cột “Miền giá trị” liệt kê tập giá trị hữu hạn và các giới hạn đã quy định; “—” nghĩa không có ràng buộc miền bổ sung ngoài kiểu dữ liệu, khóa và khả năng NULL. “—” ở cột mặc định biểu thị không đặc tả giá trị mặc định; “Tự sinh” là ID tự sinh, “Cột sinh” là giá trị do database tính. Khóa ghép gồm toàn bộ thuộc tính được đánh dấu PK; FK ghi theo đích bảng.cột. Các bảng đặc tả thuộc schema public.

Miền giá trị, cột sinh, hành vi xóa FK và các cơ chế bảo vệ dữ liệu được mô tả theo thiết kế SQL. Ràng buộc giá trị áp dụng khi cột có giá trị nếu cột cho phép NULL. ON DELETE áp dụng khi xóa vật lý; xóa mềm chỉ cập nhật trạng thái và giữ bản ghi.

### 4.2.2. Bảng nguoi_dung

**Chức năng:** Lưu hồ sơ hiển thị, vai trò và trạng thái tài khoản; định danh dùng UUID của Supabase Auth.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_nd|uuid|Không|—|PK|—|Định danh tài khoản.|
|ten_hien_thi|text|Không|Người dùng|—|—|Tên hiển thị của tài khoản.|
|anh_dai_dien|text|Có|—|—|—|Đường dẫn ảnh đại diện.|
|vai_tro|text|Không|USER|—|`USER`, `ADMIN`|Vai trò tài khoản.|
|trang_thai|text|Không|ACTIVE|—|`ACTIVE`, `LOCKED`|Trạng thái hoạt động của tài khoản: ACTIVE hoặc LOCKED.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|

**Quy tắc:** vai_tro ∈ {USER, ADMIN}; trang_thai ∈ {ACTIVE, LOCKED}; tên hiển thị khác trắng. Người dùng không được tự thay đổi vai trò.

### 4.2.3. Bảng so_thich_nguoi_dung

**Chức năng:** Liên kết tài khoản với các thuộc tính món ăn yêu thích để cá nhân hóa gợi ý.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_nd|uuid|Không|—|PK; FK → nguoi_dung.ma_nd|—|Định danh tài khoản.|
|ma_tt|bigint|Không|—|PK; FK → thuoc_tinh_mon.ma_tt|—|Định danh thuộc tính món.|

**Quy tắc:** PK (ma_nd, ma_tt) ngăn lưu trùng sở thích của cùng người dùng.

**ON DELETE:** ma_nd: NO ACTION; ma_tt: NO ACTION.

### 4.2.4. Bảng mon_yeu_thich

**Chức năng:** Lưu danh sách món ăn được từng người dùng đánh dấu yêu thích.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_nd|uuid|Không|—|PK; FK → nguoi_dung.ma_nd|—|Định danh tài khoản.|
|ma_mon|bigint|Không|—|PK; FK → mon_an.ma_mon|—|Định danh món ăn.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|

**Quy tắc:** PK (ma_nd, ma_mon) ngăn lưu trùng món. Chỉ thêm món ACTIVE; cho phép bỏ lưu món không còn khả dụng.

**ON DELETE:** ma_mon: NO ACTION; ma_nd: NO ACTION.

### 4.2.5. Bảng han_che_an_uong

**Chức năng:** Lưu khai báo dị ứng hoặc cần tránh, theo một nguyên liệu hoặc một nhóm dị ứng của người dùng.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_han_che|bigint|Không|Tự sinh|PK|—|Định danh khai báo hạn chế.|
|ma_nd|uuid|Không|—|FK → nguoi_dung.ma_nd|—|Tài khoản khai báo.|
|loai_han_che|text|Không|—|—|`ALLERGY`, `AVOID`|Dị ứng hoặc cần tránh.|
|ma_nl|bigint|Có|—|FK → nguyen_lieu.ma_nl|—|Nguyên liệu đích; NULL khi chọn nhóm.|
|ma_nhom|bigint|Có|—|FK → nhom_di_ung.ma_nhom|—|Nhóm đích; NULL khi chọn nguyên liệu.|

**Quy tắc:** Mỗi hàng có đúng một trong ma_nl, ma_nhom. UNIQUE (ma_nd, ma_nl) và UNIQUE (ma_nd, ma_nhom) ngăn trùng đích; cả ALLERGY và AVOID đều loại công thức xung đột. Chỉ tài khoản ACTIVE đọc/ghi khai báo của mình.

**ON DELETE:** ma_nd: NO ACTION; ma_nhom: NO ACTION; ma_nl: NO ACTION.

### 4.2.6. Bảng mon_an

**Chức năng:** Lưu danh mục món ăn, mô tả, ảnh, vùng miền và thông tin nguồn dữ liệu.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_mon|bigint|Không|Tự sinh|PK|—|Định danh món ăn.|
|ten_mon|text|Không|—|—|—|Tên món ăn.|
|mo_ta_ngan|text|Có|—|—|—|Mô tả tóm tắt món ăn.|
|hinh_anh|text|Có|—|—|—|Đường dẫn hình minh họa món.|
|trang_thai|text|Không|ACTIVE|—|`ACTIVE`, `HIDDEN`, `DELETED`|Trạng thái tồn tại/hiển thị của bản ghi.|
|vung_mien|text|Có|—|—|`BAC`, `TRUNG`, `NAM`, `KHAC`|Thông tin vùng miền của món.|
|nguon|text|Có|—|—|—|Tên hoặc mô tả nguồn dữ liệu.|
|url_nguon|text|Có|—|—|—|URL nguồn gốc; NULL khi chưa biết.|
|giay_phep|text|Có|—|—|—|Thông tin giấy phép; NULL không có nghĩa đã được phép sử dụng.|
|ngay_thu_thap|timestamptz|Có|—|—|—|Thời điểm thực tế thu thập dữ liệu.|
|trang_thai_du_lieu|text|Không|CHUA_RA_SOAT|—|`CHUA_RA_SOAT`, `CAN_BO_SUNG`, `DA_RA_SOAT`|Mức rà soát dữ liệu nguồn; độc lập trạng thái hiển thị.|

**Quy tắc:** Tên khác trắng; trang_thai ∈ {ACTIVE, HIDDEN, DELETED}; vung_mien ∈ {BAC, TRUNG, NAM, KHAC} khi có. Thông tin nguồn tuân theo quy ước tại mục 4.2.29.

### 4.2.7. Bảng cong_thuc

**Chức năng:** Lưu từng cách chế biến của một món, gồm thời gian, số khẩu phần, tác giả và mức đầy đủ dữ liệu.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_ct|bigint|Không|Tự sinh|PK|—|Định danh công thức.|
|ma_mon|bigint|Không|—|FK → mon_an.ma_mon|—|Định danh món ăn.|
|ma_nguoi_tao|uuid|Có|—|FK → nguoi_dung.ma_nd|—|Tài khoản tạo công thức; có thể chưa xác định.|
|ten_ct|text|Không|—|—|—|Tên công thức.|
|thoi_gian_phut|integer|Có|—|—|Số nguyên > 0|Thời gian chế biến, đơn vị phút.|
|trang_thai_thanh_phan|text|Không|INCOMPLETE|—|`COMPLETE`, `INCOMPLETE`|Mức đầy đủ thông tin thành phần, không phải chứng nhận an toàn dị ứng.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|
|trang_thai|text|Không|ACTIVE|—|`ACTIVE`, `HIDDEN`, `DELETED`|Trạng thái tồn tại/hiển thị của bản ghi.|
|nguon|text|Có|—|—|—|Tên hoặc mô tả nguồn dữ liệu.|
|url_nguon|text|Có|—|—|—|URL nguồn gốc; NULL khi chưa biết.|
|giay_phep|text|Có|—|—|—|Thông tin giấy phép; NULL không có nghĩa đã được phép sử dụng.|
|ngay_thu_thap|timestamptz|Có|—|—|—|Thời điểm thực tế thu thập dữ liệu.|
|trang_thai_du_lieu|text|Không|CHUA_RA_SOAT|—|`CHUA_RA_SOAT`, `CAN_BO_SUNG`, `DA_RA_SOAT`|Mức rà soát dữ liệu nguồn; độc lập trạng thái hiển thị.|
|servings|integer|Có|—|—|Số nguyên > 0|Số khẩu phần; NULL khi chưa biết.|

**Quy tắc:** Tên khác trắng; thoi_gian_phut và servings là số nguyên dương khi có. trang_thai ∈ {ACTIVE, HIDDEN, DELETED}; trang_thai_thanh_phan ∈ {COMPLETE, INCOMPLETE}; quy tắc nguồn và độ đầy đủ tại mục 4.2.29.

**ON DELETE:** ma_mon: NO ACTION; ma_nguoi_tao: NO ACTION.

### 4.2.8. Bảng ct_nguyen_lieu

**Chức năng:** Biểu diễn quan hệ nhiều–nhiều giữa công thức và nguyên liệu; lưu định lượng, đơn vị và vai trò trong đối sánh.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_ct|bigint|Không|—|PK; FK → cong_thuc.ma_ct|—|Định danh công thức.|
|ma_nl|bigint|Không|—|PK; FK → nguyen_lieu.ma_nl|—|Định danh nguyên liệu.|
|so_luong|numeric|Có|—|—|Số dương, hữu hạn|Định lượng nguyên liệu; NULL khi chưa biết.|
|don_vi|text|Có|—|—|—|Đơn vị định lượng.|
|vai_tro_nl|text|Không|SECONDARY|—|`PRIMARY`, `SECONDARY`|Vai trò nguyên liệu khi tính độ khớp.|
|ghi_chu|text|Có|—|—|—|Ghi chú bổ sung về thành phần.|

**Quy tắc:** PK (ma_ct, ma_nl) ngăn lặp thành phần; so_luong khi có phải dương, hữu hạn. vai_tro_nl ∈ {PRIMARY, SECONDARY}, độc lập cờ gia vị cơ bản.

**ON DELETE:** ma_ct: NO ACTION; ma_nl: NO ACTION.

### 4.2.9. Bảng buoc_cong_thuc

**Chức năng:** Lưu các bước thực hiện theo thứ tự của từng công thức.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_ct|bigint|Không|—|PK; FK → cong_thuc.ma_ct|—|Định danh công thức.|
|stt|integer|Không|—|PK|Số nguyên > 0|Số thứ tự bước trong một công thức.|
|noi_dung|text|Không|—|—|—|Nội dung văn bản.|

**Quy tắc:** PK (ma_ct, stt); stt > 0 và nội dung bước khác trắng.

**ON DELETE:** ma_ct: NO ACTION.

### 4.2.10. Bảng nguyen_lieu

**Chức năng:** Lưu tên nguyên liệu chuẩn, tên tìm kiếm đã chuẩn hóa và cờ gia vị cơ bản.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_nl|bigint|Không|Tự sinh|PK|—|Định danh nguyên liệu.|
|ten_nl|text|Không|—|—|—|Tên nguyên liệu chuẩn.|
|la_gia_vi_co_ban|boolean|Không|`false`|—|`true`, `false`|Cờ nguyên liệu có thể dùng ở chế độ gia vị có sẵn.|
|ten_khong_dau|text|Có|Cột sinh: `normalize_ingredient_name(ten_nl)`|—|—|Tên đã chuẩn hóa phục vụ tìm kiếm, so trùng.|

**Quy tắc:** Tên khác trắng, duy nhất theo giá trị chuẩn hóa. ten_khong_dau do database sinh; la_gia_vi_co_ban không thay thế kiểm tra dị ứng.

### 4.2.11. Bảng nguyen_lieu_dong_nghia

**Chức năng:** Ánh xạ các tên gọi khác nhau về một nguyên liệu chuẩn, tránh tạo nhiều nguyên liệu trùng nghĩa.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ten_goi|text|Không|—|—|—|Tên gọi đồng nghĩa của nguyên liệu.|
|ten_khong_dau|text|Không|Cột sinh: `normalize_ingredient_name(ten_goi)`|PK|—|Tên đã chuẩn hóa phục vụ tìm kiếm, so trùng.|
|ma_nl|bigint|Không|—|FK → nguyen_lieu.ma_nl|—|Định danh nguyên liệu.|

**Quy tắc:** Tên gọi sau chuẩn hóa phải khác rỗng; ten_khong_dau là cột sinh và PK, mỗi tên chuẩn hóa chỉ trỏ về một nguyên liệu.

**ON DELETE:** ma_nl: CASCADE.

### 4.2.12. Bảng thuoc_tinh_mon

**Chức năng:** Danh mục thuộc tính theo nhóm, ví dụ loại món hoặc khẩu vị; được dùng cho lọc và sở thích.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_tt|bigint|Không|Tự sinh|PK|—|Định danh thuộc tính món.|
|nhom_tt|text|Không|—|—|—|Nhóm thuộc tính món.|
|gia_tri|text|Không|—|—|—|Giá trị thuộc tính trong nhóm.|

**Quy tắc:** nhom_tt và gia_tri khác trắng; cặp nhóm/giá trị là duy nhất sau chuẩn hóa chữ thường và khoảng trắng.

### 4.2.13. Bảng mon_an_thuoc_tinh

**Chức năng:** Liên kết món ăn với các thuộc tính thuộc danh mục.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_mon|bigint|Không|—|PK; FK → mon_an.ma_mon|—|Định danh món ăn.|
|ma_tt|bigint|Không|—|PK; FK → thuoc_tinh_mon.ma_tt|—|Định danh thuộc tính món.|

**Quy tắc:** PK (ma_mon, ma_tt) ngăn gắn trùng thuộc tính cho món.

**ON DELETE:** ma_mon: NO ACTION; ma_tt: NO ACTION.

### 4.2.14. Bảng tag

**Chức năng:** Danh mục nhãn dùng để gắn và tìm kiếm món ăn.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_tag|bigint|Không|Tự sinh|PK|—|Định danh nhãn.|
|slug|text|Không|—|—|`^[a-z0-9]+(-[a-z0-9]+)*$`|Tên định danh ngắn dùng để tra cứu.|
|ten_tag|text|Không|—|—|—|Tên hiển thị của nhãn.|

**Quy tắc:** slug duy nhất, theo mẫu `^[a-z0-9]+(-[a-z0-9]+)*$`; tên nhãn khác trắng.

### 4.2.15. Bảng mon_an_tag

**Chức năng:** Liên kết nhiều–nhiều giữa món ăn và nhãn.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_mon|bigint|Không|—|PK; FK → mon_an.ma_mon|—|Định danh món ăn.|
|ma_tag|bigint|Không|—|PK; FK → tag.ma_tag|—|Định danh nhãn.|

**Quy tắc:** PK (ma_mon, ma_tag) ngăn gắn trùng nhãn cho món.

**ON DELETE:** ma_mon: CASCADE; ma_tag: CASCADE.

### 4.2.16. Bảng nhom_di_ung

**Chức năng:** Danh mục nhóm dị ứng phục vụ khai báo hồ sơ và phân loại nguyên liệu.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_nhom|bigint|Không|Tự sinh|PK|—|Định danh nhóm dị ứng.|
|slug|text|Không|—|—|`^[a-z0-9]+(-[a-z0-9]+)*$`|Tên định danh ngắn dùng để tra cứu.|
|ten_nhom|text|Không|—|—|—|Tên nhóm dị ứng.|

**Quy tắc:** slug duy nhất, theo mẫu `^[a-z0-9]+(-[a-z0-9]+)*$`; tên nhóm khác trắng.

### 4.2.17. Bảng nguyen_lieu_nhom_di_ung

**Chức năng:** Lưu phân loại nguyên liệu theo nhóm dị ứng và dấu hiệu dữ liệu phân loại chưa rõ.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_anh_xa|bigint|Không|Tự sinh|PK|—|Định danh hàng phân loại nguyên liệu.|
|ma_nl|bigint|Không|—|FK → nguyen_lieu.ma_nl|—|Định danh nguyên liệu.|
|ma_nhom|bigint|Có|—|FK → nhom_di_ung.ma_nhom|—|Định danh nhóm dị ứng.|
|chua_ro|boolean|Không|`true`|—|`true`, `false`|Cờ chưa hoàn tất phân loại; cần đọc cùng ma_nhom.|

**Quy tắc:** UNIQUE (ma_nl, ma_nhom); mỗi nguyên liệu có tối đa một marker ma_nhom NULL. Quy ước phân loại và cách xử lý dữ liệu chưa rõ được trình bày trong bảng trạng thái bên dưới.

| ma_nhom | chua_ro | Ý nghĩa |
|---|---|---|
| ID nhóm | false | Nguyên liệu thuộc nhóm đã xác định. |
| NULL | true | Phân loại chưa hoàn tất. |
| NULL | false | Đã rà, chưa xác định thuộc nhóm nào trong danh mục hiện hành. |

Không có hàng phân loại cũng được xem là chưa rõ. Nhóm đã biết vẫn có hiệu lực khi còn marker chưa rõ; không diễn giải dữ liệu chưa rõ thành an toàn dị ứng.

**ON DELETE:** ma_nhom: NO ACTION; ma_nl: CASCADE.

### 4.2.18. Bảng quan_an

**Chức năng:** Lưu địa điểm ăn uống, tọa độ và người tạo bản ghi quán.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_quan|bigint|Không|Tự sinh|PK|—|Định danh quán ăn.|
|ma_chu_so_huu|uuid|Không|—|FK → nguoi_dung.ma_nd|—|Tài khoản tạo bản ghi quán; không phải xác nhận sở hữu kinh doanh ngoài đời.|
|ten_quan|text|Không|—|—|—|Tên quán.|
|dia_chi|text|Không|—|—|—|Địa chỉ quán.|
|vi_do|numeric|Không|—|—|[-90, 90]|Vĩ độ vị trí quán.|
|kinh_do|numeric|Không|—|—|[-180, 180]|Kinh độ vị trí quán.|
|trang_thai|text|Không|ACTIVE|—|`ACTIVE`, `HIDDEN`, `DELETED`|Trạng thái tồn tại/hiển thị của bản ghi.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|

**Quy tắc:** Tên và địa chỉ khác trắng; −90 ≤ vi_do ≤ 90, −180 ≤ kinh_do ≤ 180; trang_thai ∈ {ACTIVE, HIDDEN, DELETED}. Tên chuẩn hóa và tọa độ không được trùng giữa các bản ghi chưa DELETED.

**ON DELETE:** ma_chu_so_huu: NO ACTION.

### 4.2.19. Bảng thuc_don

**Chức năng:** Liên kết quán ăn với các món được phục vụ, kèm giá và thời điểm cập nhật.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_quan|bigint|Không|—|PK; FK → quan_an.ma_quan|—|Định danh quán ăn.|
|ma_mon|bigint|Không|—|PK; FK → mon_an.ma_mon|—|Định danh món ăn.|
|gia_ban|numeric|Không|—|—|Số không âm, hữu hạn|Giá món trong thực đơn.|
|cap_nhat_luc|timestamptz|Không|`now()`|—|—|Thời điểm cập nhật giá gần nhất.|

**Quy tắc:** PK (ma_quan, ma_mon) lưu một giá hiện tại cho mỗi cặp quán/món; gia_ban không âm và hữu hạn. Schema chưa đặc tả đơn vị tiền tệ.

**ON DELETE:** ma_mon: NO ACTION; ma_quan: NO ACTION.

### 4.2.20. Bảng bai_dang

**Chức năng:** Lưu bài chia sẻ công thức hoặc đánh giá quán, tác giả và trạng thái công khai.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_bai|bigint|Không|Tự sinh|PK|—|Định danh bài đăng.|
|ma_tac_gia|uuid|Không|—|FK → nguoi_dung.ma_nd|—|Tài khoản tạo nội dung.|
|loai_bai|text|Không|—|—|`RECIPE`, `REVIEW`|Phân biệt bài công thức và bài đánh giá.|
|ma_ct|bigint|Có|—|FK → cong_thuc.ma_ct|—|Định danh công thức.|
|ma_quan|bigint|Có|—|FK → quan_an.ma_quan|—|Định danh quán ăn.|
|ma_mon_da_dung|bigint|Có|—|FK → mon_an.ma_mon|—|Món được nhắc đến trong bài đánh giá quán.|
|tieu_de|text|Không|—|—|—|Tiêu đề bài đăng.|
|noi_dung|text|Không|—|—|—|Nội dung văn bản.|
|gia_da_tra|numeric|Có|—|—|Số không âm, hữu hạn|Giá người viết khai báo trong bài đánh giá.|
|trang_thai|text|Không|DRAFT|—|`DRAFT`, `PUBLIC`, `HIDDEN`, `DELETED`|Trạng thái tồn tại/hiển thị của bản ghi.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|
|sua_luc|timestamptz|Có|—|—|—|Thời điểm chỉnh sửa gần nhất.|

**Quy tắc:** loai_bai ∈ {RECIPE, REVIEW}; trang_thai ∈ {DRAFT, PUBLIC, HIDDEN, DELETED}; tiêu đề/nội dung khác trắng; gia_da_tra khi có không âm, hữu hạn. RECIPE không có trường review và phải có ma_ct khi hết DRAFT; REVIEW không có ma_ct và phải có ma_quan khi hết DRAFT.

**ON DELETE:** ma_ct: NO ACTION; ma_mon_da_dung: NO ACTION; ma_quan: NO ACTION; ma_tac_gia: NO ACTION.

### 4.2.21. Bảng binh_luan

**Chức năng:** Lưu bình luận của bài đăng và quan hệ trả lời nhiều cấp.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_bl|bigint|Không|Tự sinh|PK|—|Định danh bình luận.|
|ma_bai|bigint|Không|—|FK → bai_dang.ma_bai|—|Định danh bài đăng.|
|ma_tac_gia|uuid|Không|—|FK → nguoi_dung.ma_nd|—|Tài khoản tạo nội dung.|
|noi_dung|text|Không|—|—|—|Nội dung văn bản.|
|trang_thai|text|Không|PUBLIC|—|`PUBLIC`, `HIDDEN`, `DELETED`|Trạng thái tồn tại/hiển thị của bản ghi.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|
|sua_luc|timestamptz|Có|—|—|—|Thời điểm chỉnh sửa gần nhất.|
|parent_id|bigint|Có|—|FK → binh_luan.ma_bl|—|Bình luận cha; NULL nếu là bình luận gốc.|

**Quy tắc:** Nội dung khác trắng; trang_thai ∈ {PUBLIC, HIDDEN, DELETED}. parent_id không trỏ chính mình; khi tạo trả lời, cha phải PUBLIC và cùng bài; không đổi cha/bài/tác giả.

**ON DELETE:** ma_bai: NO ACTION; ma_tac_gia: NO ACTION; parent_id: NO ACTION.

### 4.2.22. Bảng cam_xuc

**Chức năng:** Lưu lượt thích của người dùng đối với bài đăng.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_nd|uuid|Không|—|PK; FK → nguoi_dung.ma_nd|—|Định danh tài khoản.|
|ma_bai|bigint|Không|—|PK; FK → bai_dang.ma_bai|—|Định danh bài đăng.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|

**Quy tắc:** PK (ma_nd, ma_bai) ngăn thích trùng. INSERT để thích, DELETE để bỏ thích; chỉ tương tác trên bài PUBLIC bằng tài khoản ACTIVE.

**ON DELETE:** ma_bai: NO ACTION; ma_nd: NO ACTION.

### 4.2.23. Bảng luot_chia_se

**Chức năng:** Lưu từng sự kiện người dùng đã đăng nhập bấm chia sẻ bài đăng.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_chia_se|bigint|Không|Tự sinh|PK|—|Định danh sự kiện chia sẻ.|
|ma_bai|bigint|Không|—|FK → bai_dang.ma_bai|—|Định danh bài đăng.|
|ma_nd|uuid|Không|—|FK → nguoi_dung.ma_nd|—|Định danh tài khoản.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|

**Quy tắc:** Mỗi lần người dùng đã đăng nhập bấm chia sẻ bài PUBLIC tạo một sự kiện riêng; không đồng nghĩa liên kết đã đến người nhận.

**ON DELETE:** ma_bai: NO ACTION; ma_nd: NO ACTION.

### 4.2.24. Bảng tep_dinh_kem

**Chức năng:** Lưu đường dẫn tệp trong Storage và thứ tự hiển thị, gắn với bài đăng hoặc bình luận.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_tep|bigint|Không|Tự sinh|PK|—|Định danh tệp đính kèm.|
|ma_bai|bigint|Có|—|FK → bai_dang.ma_bai|—|Định danh bài đăng.|
|ma_bl|bigint|Có|—|FK → binh_luan.ma_bl|—|Định danh bình luận.|
|duong_dan_storage|text|Không|—|—|—|Đường dẫn đối tượng tệp trên Storage.|
|loai_tep|text|Không|—|—|`IMAGE`, `VIDEO`|Loại tệp hình ảnh hoặc video.|
|thu_tu|integer|Không|`0`|—|Số nguyên ≥ 0|Thứ tự hiển thị tệp.|

**Quy tắc:** Đúng một trong ma_bai và ma_bl có giá trị; loai_tep ∈ {IMAGE, VIDEO}; thu_tu ≥ 0; đường dẫn khác trắng. Tệp nhị phân và quyền truy cập được quản lý tại Storage.

**ON DELETE:** ma_bai: NO ACTION; ma_bl: NO ACTION.

### 4.2.25. Bảng ban_nhap_cong_thuc

**Chức năng:** Lưu dữ liệu biểu mẫu công thức dạng JSON trước khi chuẩn hóa thành dữ liệu công thức.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_bai|bigint|Không|—|PK; FK → bai_dang.ma_bai|—|Định danh bài đăng.|
|du_lieu|jsonb|Không|`'{}'::jsonb`|—|JSON object|Đối tượng JSON chứa dữ liệu biểu mẫu chưa chuẩn hóa.|
|sua_luc|timestamptz|Không|`now()`|—|—|Thời điểm chỉnh sửa gần nhất.|

**Quy tắc:** Mỗi bài có tối đa một payload, du_lieu phải là JSON object. Bản nháp chỉ thuộc phạm vi truy cập của tác giả ACTIVE và không xuất hiện trong feed.

**ON DELETE:** ma_bai: NO ACTION.

### 4.2.26. Bảng bao_cao

**Chức năng:** Lưu báo cáo vi phạm, đối tượng bị báo cáo, kết quả xử lý và thời điểm ẩn báo cáo.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_bao_cao|bigint|Không|Tự sinh|PK|—|Định danh báo cáo.|
|ma_nguoi_bao_cao|uuid|Không|—|FK → nguoi_dung.ma_nd|—|Tài khoản gửi báo cáo.|
|ma_bai|bigint|Có|—|FK → bai_dang.ma_bai|—|Định danh bài đăng.|
|ma_bl|bigint|Có|—|FK → binh_luan.ma_bl|—|Định danh bình luận.|
|ly_do|text|Không|—|—|—|Lý do người gửi báo cáo nội dung vi phạm.|
|trang_thai|text|Không|PENDING|—|`PENDING`, `RESOLVED`, `DISMISSED`|Trạng thái xử lý báo cáo: PENDING, RESOLVED hoặc DISMISSED.|
|ma_nguoi_xu_ly|uuid|Có|—|FK → nguoi_dung.ma_nd|—|Tài khoản xử lý báo cáo.|
|thoi_diem_xu_ly|timestamptz|Có|—|—|—|Thời điểm quyết định xử lý báo cáo.|
|ly_do_xu_ly|text|Có|—|—|—|Lý do quyết định xử lý.|
|tao_luc|timestamptz|Không|`now()`|—|—|Thời điểm tạo bản ghi.|
|an_luc|timestamptz|Có|—|—|—|Thời điểm ẩn mềm báo cáo; không xóa kết quả xử lý.|

**Quy tắc:** trang_thai ∈ {PENDING, RESOLVED, DISMISSED}; lý do báo cáo khác trắng; đúng một đối tượng bài/bình luận; mỗi người báo cáo một lần cho mỗi đối tượng. PENDING không có thông tin xử lý; hai trạng thái kết thúc phải có người, thời điểm và lý do xử lý khác trắng. an_luc dùng để ẩn mềm, giữ quyết định.

**ON DELETE:** ma_bai: NO ACTION; ma_bl: NO ACTION; ma_nguoi_bao_cao: NO ACTION; ma_nguoi_xu_ly: NO ACTION.

### 4.2.27. Bảng nhat_ky_kiem_duyet

**Chức năng:** Lưu lịch sử thay đổi do kiểm duyệt, người thực hiện và trạng thái trước/sau.

|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|
|---|---|---|---|---|---|---|
|ma_su_kien|bigint|Không|Tự sinh|PK|—|Định danh sự kiện kiểm duyệt.|
|loai_doi_tuong|text|Không|—|—|`bai_dang`, `binh_luan`, `nguoi_dung`, `bao_cao`|Loại nội dung/tài khoản được kiểm duyệt.|
|ma_doi_tuong|text|Không|—|—|—|Mã đối tượng dạng text, diễn giải theo loai_doi_tuong; không phải FK đa hình.|
|ma_nguoi_thuc_hien|uuid|Có|—|FK → nguoi_dung.ma_nd|—|Tài khoản thực hiện kiểm duyệt; có thể NULL ở đường xử lý kỹ thuật.|
|vai_tro_luc_xu_ly|text|Có|—|—|—|Vai trò của người thực hiện tại thời điểm xử lý.|
|trang_thai_truoc|text|Có|—|—|—|Trạng thái trước thao tác.|
|trang_thai_sau|text|Không|—|—|—|Trạng thái sau thao tác.|
|ly_do|text|Có|—|—|—|Lý do thực hiện thao tác kiểm duyệt.|
|thoi_diem|timestamptz|Không|`clock_timestamp()`|—|—|Thời điểm sự kiện kiểm duyệt.|

**Quy tắc:** loai_doi_tuong ∈ {bai_dang, binh_luan, nguoi_dung, bao_cao}; ma_doi_tuong là mã text theo loại đối tượng. Nhật ký chỉ thêm qua đường tin cậy, không sửa/xóa; giữ người và vai trò tại thời điểm xử lý.

**ON DELETE:** ma_nguoi_thuc_hien: NO ACTION.

### 4.2.28. View thong_tin_cong_thuc

View tổng hợp thông tin hướng dẫn từ công thức và các bước thực hiện; không lưu dữ liệu độc lập.


|Cột|Kiểu|Miền giá trị|Diễn giải|
|---|---|---|---|
|ma_ct|bigint|—|Định danh công thức.|
|ma_mon|bigint|—|Định danh món ăn.|
|ma_nguoi_tao|uuid|—|Tài khoản tạo công thức; có thể chưa xác định.|
|ten_ct|text|—|Tên công thức.|
|thoi_gian_phut|integer|Số nguyên > 0|Thời gian chế biến, đơn vị phút.|
|trang_thai_thanh_phan|text|`COMPLETE`, `INCOMPLETE`|Mức đầy đủ thông tin thành phần, không phải chứng nhận an toàn dị ứng.|
|tao_luc|timestamptz|—|Thời điểm tạo bản ghi.|
|trang_thai|text|`ACTIVE`, `HIDDEN`, `DELETED`|Trạng thái tồn tại/hiển thị của bản ghi.|
|du_thong_tin_huong_dan|boolean|`true`, `false`|Cờ tổng hợp mức đầy đủ hướng dẫn theo thiết kế view.|

Theo định nghĩa SQL, du_thong_tin_huong_dan phụ thuộc trạng thái thành phần, thời gian chế biến và sự tồn tại bước thực hiện; cờ này không chứng minh an toàn dị ứng.

### 4.2.29. Ràng buộc liên bảng và bảo vệ dữ liệu

- **Nguồn và độ đầy đủ:** nguồn công thức độc lập nguồn món; trang_thai_du_lieu ∈ {CHUA_RA_SOAT, CAN_BO_SUNG, DA_RA_SOAT}; URL nguồn dùng HTTP/HTTPS, nguồn và giấy phép khác trắng khi có. Trigger hạ COMPLETE xuống INCOMPLETE khi thành phần thiếu dữ liệu; cờ đầy đủ không chứng minh an toàn dị ứng.
- **Phân quyền:** RLS bảo vệ dữ liệu riêng theo chủ thể; người tạo quản lý quán/thực đơn do mình tạo. Chỉ tác giả được sửa nội dung của mình; thao tác kiểm duyệt yêu cầu quản trị viên ACTIVE và ghi lý do vào nhật ký. Metadata nguồn được cập nhật qua đường quản trị hoặc tiến trình tin cậy.
- **Tích hợp:** Supabase Auth quản lý xác thực và phiên; trạng thái LOCKED cần đồng bộ với cơ chế chặn đăng nhập. Storage quản lý tệp, quyền bucket và kiểm tra upload; bảng tep_dinh_kem chỉ lưu metadata.

### 4.2.30. Đối chiếu với yêu cầu

Các nhóm dữ liệu đáp ứng yêu cầu F01–F26 của Báo cáo 2 và quy định QĐ 1.1–5.8 của Báo cáo 1 như sau:

| Yêu cầu | Dữ liệu và cơ chế thiết kế chính | Quy định |
|---|---|---|
| F01–F06, F08–F09 — Khám phá món, công thức | mon_an, cong_thuc, ct_nguyen_lieu, buoc_cong_thuc, thuộc tính món, so_thich_nguoi_dung, tag, mon_an_tag | QĐ 1.1–1.5 |
| F07 — Lưu món | mon_yeu_thich, khóa ghép chống lưu trùng | QĐ 1.6 |
| F10–F13 — Tra cứu quán, quản lý thực đơn | quan_an, thuc_don; quyền quản lý theo người tạo | QĐ 2.1–2.3 |
| F14–F16 — Nội dung cộng đồng | bai_dang, ban_nhap_cong_thuc, binh_luan, cam_xuc, luot_chia_se, tep_dinh_kem | QĐ 3.1–3.3 |
| F17–F19 — Đối sánh và loại trừ nguyên liệu | ct_nguyen_lieu, nguyen_lieu, nguyen_lieu_dong_nghia, han_che_an_uong; nhóm dị ứng và phân loại nguyên liệu | QĐ 4.1–4.4 |
| F20–F22 — Tài khoản, hồ sơ | Supabase Auth, nguoi_dung, so_thich_nguoi_dung, han_che_an_uong | QĐ 5.1–5.3 |
| F23–F25 — Báo cáo, kiểm duyệt, khóa tài khoản | bao_cao, nhat_ky_kiem_duyet, nguoi_dung; đồng bộ trạng thái khóa với Auth | QĐ 5.4–5.6 |
| F26 — Bảo mật xuyên suốt | RLS, kiểm tra quyền, trigger bảo vệ dữ liệu, Auth và Storage | QĐ 5.7–5.8 |

### 4.2.31. Giới hạn của thiết kế hiện tại

| Điểm thiết kế | Giới hạn và hướng cải tiến |
|---|---|
| Phân loại dị ứng | Mức phân loại đang kết hợp chua_ro và marker NULL. Có thể tách trạng thái rà soát của nguyên liệu khỏi các liên kết nhóm để giảm trường hợp đặc biệt khi truy vấn. |
| Tên thuộc tính | Giữ tên schema hiện tại: parent_id là mã bình luận cha; servings là số khẩu phần; ma_chu_so_huu là mã người tạo bản ghi quán. Các tên ma_binh_luan_cha, so_khau_phan, ma_nguoi_tao phù hợp nghĩa và quy ước tiếng Việt hơn nếu có đợt chuẩn hóa schema. |
