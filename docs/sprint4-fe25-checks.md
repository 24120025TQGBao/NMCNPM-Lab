# FE25 · Tìm món theo nhiều tiêu chí

KAN-314 · US2 và US5 · Kiểm tra ngày 14/12/2026 trên nền `3187da4`. Chờ Linh kiểm thử chéo và Linh hoặc Hương rà mã.

## Kết quả thực tế

Trang `/search` đã có bộ lọc và lưu điều kiện trong URL. Thay đổi này bổ sung lịch sử P1 trong trình duyệt. Chọn tối đa 5 từ khóa đã gửi, mới nhất trước, chuẩn hóa Unicode và gộp các biến thể hoa thường. Khách và mỗi tài khoản có danh sách riêng trong cùng trình duyệt. Đây là dữ liệu cục bộ trên thiết bị dùng chung, nên xóa trước khi rời máy. Không ghi bộ lọc dị ứng. Chọn một từ chỉ điền lại ô tên, bấm **Tìm món** để áp dụng.

| Kiểm tra | Kết quả |
|---|---|
| Frontend, chạy `npm test`, `npm run lint` và `npm run build` | 521/521 đạt, gồm 5 ca mới. Lint còn 4 cảnh báo cũ ngoài trang tìm kiếm. Build đạt. |
| Backend cục bộ, GET công khai với Supabase dùng chung | Danh mục 200, 10 loại. Có 72 món, 22 món nước. Tìm `pho` trong `MON_NUOC` được 4 món. |
| Chromium 159 và Firefox 159, bản build cục bộ, API thật | Cả hai đạt 4 bước kiểm tra bên dưới. Không chạy với tài khoản thật. |
| GET /api/dishes với PGlite cục bộ | 6/6 tình huống đạt. Gọi qua router và service thật, thay kết nối Supabase bằng DB trong bộ nhớ, dùng hai hàm SQL từ migration nền trên bảng mẫu tối thiểu. |
| Lọc từng mã `MAN`, `CAY`, `NGOT`, `CHUA`, `THANH` | Cả 5 đều 200 và 0 món. Dữ liệu thuộc tính đọc được gồm LOAI_MON, CACH_CHE_BIEN, NGUYEN_LIEU_CHINH và VUNG_MIEN. Chưa thấy nhóm khẩu vị. |

### Tái lập kiểm tra SQL độc lập

Từ thư mục `backend` đã chạy `npm ci`, chạy `node --test tests/fe25-filter-matrix.mjs`. Mẫu Phở gà có công thức công khai 30 phút và công thức ẩn 10 phút. Kết hợp tên không dấu, loại món nước và vị cay, ngưỡng 30 phút trả đúng món, ngưỡng 29 phút trả rỗng. Đổi riêng tên, loại hoặc vị sang điều kiện không khớp đều trả rỗng. Đổi sang vị mặn trả mẫu Phở bò. Dữ liệu này chỉ tồn tại trong tiến trình kiểm thử.

Hàm `search_catalog_dishes` trong `202612100001_hosted_baseline.sql` so nhóm sau chuẩn hóa với `KHAU_VI`, `KHAUVI` hoặc `FLAVOR`. Cần kiểm tra cả giá trị chuẩn hóa lẫn liên kết món trong `mon_an_thuoc_tinh`. Kết quả cục bộ chưa xác nhận phiên bản hàm hoặc dữ liệu trên hosted.

## Cách chạy lại cho Linh

1. Mở `/search` ở phiên khách. Nhập `pho`, chọn **Món nước**, bấm **Tìm món**. Đối chiếu danh sách với GET `/api/dishes?search=pho&category=MON_NUOC`. Số lượng có thể thay đổi theo dữ liệu.
2. Mở một món rồi quay lại. Đối chiếu từ khóa và loại món, danh sách phải tương ứng.
3. Thêm **Cay**, **Tối đa 60 phút**. Với dữ liệu trên, trang báo không có món và gợi ý giảm điều kiện. Kiểm tra URL vẫn giữ cả 4 tiêu chí và GET gửi `flavor=CAY`, `max_cook_time=60`.
4. Tải lại, xóa chữ trong ô, bấm từ khóa gần đây. Kiểm tra tìm kiếm chưa tự gửi và các tiêu chí còn nguyên. Bấm **Xóa lịch sử**, tải lại, kiểm tra danh sách gần đây đã biến mất.
5. Khi Châu xác nhận KAN-297, lấy một món có tên, loại, khẩu vị và thời gian công thức đã biết. Ghi ID và giá trị gốc. Lọc đúng cả bốn điều kiện rồi thay riêng từng điều kiện để loại món đó. Kiểm tra biên thời gian bằng API tại số phút nấu và ít hơn một phút. Ghi cả trường hợp phân trang, đổi tài khoản và quay lại từ chi tiết. Đính kèm kết quả và SHA vào KAN-314.

## Chưa nghiệm thu

- KAN-297 cần đối chiếu nguồn và ánh xạ khẩu vị với RPC. Không còn tái hiện lỗi quyền ở danh mục. Ca rỗng chưa chứng minh ca dương tính với đủ bốn tiêu chí.
- Khám phá món ngoài sở thích cần FS02, BE26 và quyết định giữ P1. Tab **Khám phá** hiện tại trong Gợi ý món chưa chứng minh US5. Không tự đặt đường dẫn API hoặc nới bộ lọc để có kết quả.
