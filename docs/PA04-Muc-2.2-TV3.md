### 2.2. Đặc tả các test case

**PA04 · Bảo (TV3) · Ràng buộc cơ sở dữ liệu và phân quyền**

Phần này đặc tả và ghi lại kết quả của hai ca kiểm thử thực hiện trực tiếp trên cơ sở dữ liệu Supabase của hệ thống.

Hai ca kiểm tra
- việc bảo vệ dữ liệu hạn chế nguyên liệu khi tài khoản bị khóa
- việc duy trì danh sách nguyên liệu không trùng lặp trong từng công thức.

#### 2.2.3. TC-03 — Tài khoản LOCKED không đọc được hạn chế nguyên liệu

| Trường | Nội dung |
|---|---|
| **Test case** | Kiểm tra quyền đọc trực tiếp trên `public.han_che_an_uong` trước khi khóa, trong khi khóa và sau khi mở khóa tài khoản. |
| **Related Use case** | Xem hạn chế nguyên liệu trong hồ sơ cá nhân và khóa tài khoản. |
| **Context** | Hạn chế nguyên liệu là dữ liệu riêng của thành viên. Trên bảng này, RLS yêu cầu tài khoản ở trạng thái `ACTIVE` và bản ghi thuộc về chính tài khoản đó. |
| **Environment** | PostgreSQL trên Supabase đang triển khai. Các lệnh SQL chạy trong giao dịch với tài khoản và dữ liệu giả lập. Giao dịch được hoàn tác sau kiểm thử. |
| **Input Data** | Tài khoản thử nghiệm `a2b60884-76c4-49e5-96d3-a9058e29b003` bắt đầu ở trạng thái `ACTIVE`. Bản ghi có `ma_han_che = 880000000032`, `ma_nl = 880000000031` và `loai_han_che = AVOID`. |
| **Expected Output** | Truy vấn bản ghi với role `authenticated` của chủ sở hữu trả 1 dòng khi tài khoản `ACTIVE`, 0 dòng khi `LOCKED` và 1 dòng sau khi mở khóa. Role `anon` nhận 0 dòng. |
| **Test steps** | 1. Tạo tài khoản thử nghiệm và nguyên liệu trong giao dịch. Dùng role `authenticated` của tài khoản đó để lưu bản ghi hạn chế và đếm số dòng đọc được theo `ma_han_che`.<br>2. Dùng quyền quản trị cơ sở dữ liệu chuyển `nguoi_dung.trang_thai` của tài khoản thử nghiệm sang `LOCKED`. Lặp lại truy vấn với cùng danh tính thành viên.<br>3. Chuyển trạng thái về `ACTIVE` và lặp lại truy vấn với cùng danh tính thành viên.<br>4. Lặp lại truy vấn với role `anon`, hoàn tác giao dịch và kiểm tra dữ liệu thử nghiệm đã được loại bỏ. |
| **Actual Output** | Truy vấn của chủ sở hữu trả 1 dòng trước khi khóa, 0 dòng khi bị khóa và 1 dòng sau khi mở khóa. Truy vấn của role `anon` trả 0 dòng. Xác nhận tài khoản, nguyên liệu và bản ghi hạn chế thử nghiệm không còn sau khi hoàn tác. |
| **Result** | **Passed** trên Supabase. |

#### 2.2.4. TC-04 — Một nguyên liệu chỉ xuất hiện một lần trong cùng công thức

| Trường | Nội dung |
|---|---|
| **Test case** | Kiểm tra khóa chính ghép `ct_nguyen_lieu_pkey` trên cặp `(ma_ct, ma_nl)` của bảng `public.ct_nguyen_lieu`. |
| **Related Use case** | Lưu danh sách nguyên liệu của công thức. |
| **Context** | Mỗi nguyên liệu chỉ có một bản ghi trong cùng công thức và có thể xuất hiện trong nhiều công thức. Các lệnh `INSERT` chạy với role `authenticated` của tài khoản `ACTIVE` sở hữu cả hai công thức thử nghiệm. Quyền sở hữu đáp ứng điều kiện ghi của RLS để kiểm tra ràng buộc khóa chính. |
| **Environment** | PostgreSQL trên Supabase đang triển khai. Các lệnh SQL chạy trong giao dịch với công thức và nguyên liệu giả lập. Giao dịch được hoàn tác sau kiểm thử. |
| **Input Data** | Công thức A và B có mã lần lượt là `880000000044` và `880000000045`. Nguyên liệu A và B có mã lần lượt là `880000000042` và `880000000043`.<br>Bản ghi ban đầu của công thức A và nguyên liệu A có `100 g`, `PRIMARY`. Thử chèn lại cặp này với `200 g`, `SECONDARY`. Hai cặp đối chứng là công thức B với nguyên liệu A (`150 g`, `SECONDARY`) và công thức A với nguyên liệu B (`10 g`, `SECONDARY`). |
| **Expected Output** | Cặp trùng bị từ chối với SQLSTATE `23505` tại `ct_nguyen_lieu_pkey`. Bản ghi ban đầu vẫn có `100 g`, `PRIMARY`.<br>Cả hai cặp đối chứng được lưu với đúng số lượng, đơn vị và vai trò đã nhập. |
| **Test steps** | 1. Tạo tài khoản, món, công thức và nguyên liệu thử nghiệm trong giao dịch. Dùng role `authenticated` của chủ công thức để chèn bản ghi ban đầu.<br>2. Thử chèn cặp trùng trong một giao dịch con và ghi nhận SQLSTATE cùng tên ràng buộc.<br>3. Chèn hai cặp đối chứng rồi truy vấn cả hai công thức để đối chiếu số dòng, số lượng, đơn vị và vai trò.<br>4. Hoàn tác giao dịch và kiểm tra dữ liệu thử nghiệm đã được loại bỏ. |
| **Actual Output** | Lệnh chèn cặp trùng trả SQLSTATE `23505` tại `ct_nguyen_lieu_pkey`. Truy vấn trả đúng ba dòng. Cặp ban đầu còn `100 g`, `PRIMARY`. Hai cặp đối chứng lần lượt có `150 g`, `SECONDARY` và `10 g`, `SECONDARY`. Xác nhận tài khoản, công thức và nguyên liệu thử nghiệm không còn sau khi hoàn tác. |
| **Result** | **Passed** trên Supabase. |
