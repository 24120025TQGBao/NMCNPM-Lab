# FE25 · Tìm món theo nhiều tiêu chí

KAN-314 · US2 và US5 · Cập nhật 23/12/2026 trên nền `c43683e`. Chờ Linh kiểm thử chéo và Linh hoặc Hương rà mã.

## Kiểm tra ngày 23/12

- Hương đã cập nhật kiểm tra liên kết **Ăn ngoài** tại FE19 `3ac28e4`. Dùng FE21 `c94506e` đã chứa thay đổi này, chép bộ SearchHistory của FE25 vào checkout thử, giữ nguyên CatalogFlow. Đạt 43/43 ca chọn lọc thuộc CatalogFlow, SearchHistory, restaurants, CommunityPage và BaseMap.
- Trên bản build FE25 sau khi đồng bộ main, Chromium 159 và Firefox 159 đều trả bốn món (39–42) cho `pho`, `MON_NUOC`, `THANH`, 120 phút. Khi xem chi tiết rồi quay lại, cả bốn tiêu chí còn nguyên. Đổi thành `CAY`, 60 phút thì giao diện báo rỗng và giữ bộ lọc. Đã kiểm tra gọi lại từ khóa và xóa lịch sử qua lần tải lại.
- Dữ liệu đọc từ Supabase thật qua backend local. Lượt này chạy dưới quyền khách. Cần Linh kiểm thử chéo trên bản tích hợp và xác nhận luồng thành viên bên dưới.

## Khám phá món mới ngày 20/12

BE26 `fd99135` có `GET /api/suggestions/explore`. Nút **Khám phá món mới** trong tab **Khám phá** chỉ hiện khi phiên thành viên đã sẵn sàng. Mỗi lần bấm lấy một món có loại hoặc khẩu vị ngoài sở thích từ BE26. Gửi xác thực, vùng miền, hoàn cảnh và toàn bộ ID đã xem trong phiên gợi ý. Dùng lại lịch sử thẻ, nút quay lại và cảnh báo dị ứng. Gợi ý thường vẫn gọi `/api/suggestions`.

Năm ca trong `src/features/suggest/ExploreDish.test.jsx` đạt, bao gồm khách, lịch sử và cảnh báo, chưa lưu sở thích, kết quả rỗng và đăng nhập lại. Bộ frontend trên nhánh đạt 546/546. Build và lint thành công, còn cảnh báo lint và kích thước bundle. Bộ kiểm tra SQL lọc món đạt 7/7. Đã chạy lại `fe25-catalog-readonly.mjs` với dữ liệu Supabase của nhóm bằng GET.

### Kiểm thử chéo trên INT04

1. Mở **Gợi ý món → Khám phá** khi chưa đăng nhập. Kiểm tra khách vẫn xem được gợi ý thông thường và chưa có nút **Khám phá món mới**.
2. Đăng nhập với tài khoản thử chưa lưu sở thích. Bấm nút mới. Khi BE26 trả 400 yêu cầu sở thích, theo liên kết tới `/me/profile`. Chọn loại món và khẩu vị, lưu rồi quay lại. Lưu một nhóm dị ứng thử riêng.
3. Chọn hoàn cảnh, bấm **Khám phá món mới** liên tiếp. Đối chiếu `exclude`, `the` và `vung_mien` trong Network. Không sao chép token vào báo cáo. So thuộc tính món với sở thích đã lưu. Mỗi món có ít nhất một thuộc tính loại hoặc khẩu vị nằm ngoài lựa chọn, không có nguyên liệu xung đột đã biết. Dữ liệu chưa rõ phải hiện cảnh báo.
4. Kiểm tra **Trước đó**, **Gợi ý khác** và khi hết món. Không tự nới bộ lọc. Đổi tài khoản và xác minh lịch sử gợi ý không chuyển sang tài khoản mới.

## Kiểm tra tìm món và liên kết Ăn ngoài ngày 19/12

Trên FE21 `59f4b94` có FE19, 40/41 ca chọn lọc đạt. `CatalogFlow.test.jsx` dòng 71 vẫn chờ nút **Quán ăn · Sắp có**. Giao diện đã dùng liên kết **Ăn ngoài**. Khi tích hợp FE19, dùng kỳ vọng sau cho món 101 trong bài thử tìm không dấu kết hợp bộ lọc.

```jsx
expect(screen.getByRole('link', { name: 'Ăn ngoài' })).toHaveAttribute('href', '/restaurants?dish_id=101')
```

Tái lập trong checkout thử của FE21 bằng cách thay đúng kỳ vọng cũ, dùng `frontend/src/pages/SearchHistory.test.jsx` từ FE25 `b50da74`, chạy `npm ci`, `npm test` và `npm run build` trong frontend. Bản thử đạt 556/556, build thành công với cảnh báo bundle trên 500 kB. Hương đã sửa tại FE19. Kết quả kiểm tra lại ở đầu tài liệu.

## Hồi quy ngày 17/12

Đối chiếu giao diện tìm món với FE20 `4ad0447` và cập nhật bố cục `fix/ui@75031a0` trong bản sao tách rời. Trước khi thêm ca mới, cả 553 kiểm thử frontend của bản kết hợp đều đạt. Sau khi thêm ca, hai bộ `SearchHistory` và `CatalogFlow` đạt 19/19 trên cả nhánh này lẫn bản kết hợp. Build bản kết hợp đạt. Không cộng các lượt chạy lặp vào tổng.

Ca mới đổi lựa chọn dị ứng từ Trứng sang Sữa rồi dùng lại từ khóa cũ. Lệnh tìm giữ nhóm hiện tại và vị Cay. Lịch sử chỉ lưu từ khóa, không lưu mã nhóm dị ứng. Kiểm thử dùng API giả lập để kiểm tra đối số request. Vẫn cần Linh thử chéo trên bản tích hợp.

## Kết quả thực tế

Trang `/search` đã có bộ lọc và lưu điều kiện trong URL. Thay đổi này bổ sung lịch sử P1 trong trình duyệt. Chọn tối đa 5 từ khóa đã gửi, mới nhất trước, chuẩn hóa Unicode và gộp các biến thể hoa thường. Khách và mỗi tài khoản có danh sách riêng trong cùng trình duyệt. Đây là dữ liệu cục bộ trên thiết bị dùng chung, nên xóa trước khi rời máy. Không ghi bộ lọc dị ứng. Chọn một từ chỉ điền lại ô tên, bấm **Tìm món** để áp dụng.

| Kiểm tra | Kết quả |
|---|---|
| Frontend, chạy `npm test`, `npm run lint` và `npm run build` | 541/541 đạt, gồm 5 ca mới. Lint còn 4 cảnh báo cũ ngoài trang tìm kiếm. Build đạt. |
| Backend cục bộ, GET công khai với Supabase dùng chung | Danh mục 200, 10 loại. Có 72 món, 22 món nước. Tìm `pho` trong `MON_NUOC` được 4 món. |
| Chromium 159 và Firefox 159, bản build cục bộ, API thật | Mỗi trình duyệt đạt 5 nhóm kiểm tra gồm tìm theo loại, lọc đủ 4 tiêu chí, quay lại, kết quả rỗng và lưu/xóa lịch sử. Không chạy với tài khoản thật. |
| GET /api/dishes với PGlite cục bộ | 6/6 tình huống đạt. Gọi qua router và service thật, thay kết nối Supabase bằng DB trong bộ nhớ, dùng hai hàm SQL từ migration nền trên bảng mẫu tối thiểu. |
| Lọc từng mã `MAN`, `CAY`, `NGOT`, `CHUA`, `THANH` | Đã có nhóm KHAU_VI. Số món trả về lần lượt là 43, 5, 13, 13, 25. Một món có thể có nhiều vị. |

### Tái lập trên dữ liệu thật

Từ `backend` đã cấu hình đúng môi trường thử, chạy `node --env-file=.env tests/fe25-catalog-readonly.mjs`. Script chỉ gọi GET qua backend cục bộ. Kiểm tra ID, thời gian công thức và nhãn nếu bộ dữ liệu thay đổi. Đã thấy seed của Châu tại `feat/search-by-categories@8f0f656`. Không cần nạp lại seed.

Ngày 16/12, đủ 6/6 tình huống với mẫu 42, Phở bắp bò bằng nồi áp suất.

| Bộ lọc | Kết quả GET |
|---|---|
| `pho` + `MON_NUOC` + `THANH` + tối đa 120 phút | 4 món, ID 39, 40, 41 và 42 |
| Hạ xuống 60 phút | Còn món 42, đúng thời gian tối thiểu trong các công thức công khai |
| Hạ xuống 59 phút | 0 món |
| Từ mẫu 120 phút, thay riêng từ khóa bằng chuỗi không khớp, loại thành MON_AN_VAT hoặc vị thành MAN | Cả ba lần đều trả 0 món |

### Đối chiếu KAN-297 sau cập nhật nhánh Châu

Đã kiểm tra [mục 7.4 và 7.9](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/8f0f656/docs/api.md) ngày 16/12. GET danh mục trả 10 mã duy nhất, không phân trang, tên sắp theo tiếng Việt, mã chuẩn hóa đúng. Hai độ dài hợp lệ 1 và 100 đều trả 200. Bảy đầu vào sai trả 400 VALIDATION_ERROR và đúng tên trường gồm mã loại rỗng, dài 101, chữ thường, dấu gạch ngang, vị lạ và thời gian 0 hoặc 1441 phút.

Kiểm tra riêng bằng PGlite với 9 migration main và migration KAN-297, tạo 72 món ACTIVE giả lập theo ID 17–88. Nạp `supabase/seed_dish_flavors.sql` hai lần cho cùng 99 cặp món–khẩu vị. Đối chiếu tập ID của từng mã với các GET công khai trên dữ liệu thật, khớp 99/99. Không suy ra trường flavor trong phản hồi gợi ý hoặc chi tiết món từ kết quả lọc này.

### Tái lập kiểm tra SQL độc lập

Từ thư mục `backend` đã chạy `npm ci`, chạy `node --test tests/fe25-filter-matrix.mjs`. Mẫu Phở gà có công thức công khai 30 phút và công thức ẩn 10 phút. Kết hợp tên không dấu, loại món nước và vị cay, ngưỡng 30 phút trả đúng món, ngưỡng 29 phút trả rỗng. Đổi riêng tên, loại hoặc vị sang điều kiện không khớp đều trả rỗng. Đổi sang vị mặn trả mẫu Phở bò. Dữ liệu này chỉ tồn tại trong tiến trình kiểm thử.

Hàm `search_catalog_dishes` trong `202612100001_hosted_baseline.sql` so nhóm sau chuẩn hóa với `KHAU_VI`, `KHAUVI` hoặc `FLAVOR`. Cần kiểm tra cả giá trị chuẩn hóa lẫn liên kết món trong `mon_an_thuoc_tinh`. Kết quả cục bộ chưa xác nhận phiên bản hàm hoặc dữ liệu trên hosted.

## Cách chạy lại cho Linh

1. Mở `/search` ở phiên khách. Nhập `pho`, chọn **Món nước**, bấm **Tìm món**. Đối chiếu danh sách với GET `/api/dishes?search=pho&category=MON_NUOC`. Số lượng có thể thay đổi theo dữ liệu.
2. Chọn **Thanh đạm** và **Tối đa 120 phút**. Tìm lại, mở một món rồi quay lại. Đối chiếu đủ bốn điều kiện với danh sách trên.
3. Đổi sang **Cay**, **Tối đa 60 phút**. Với dữ liệu trên, trang báo không có món và gợi ý giảm điều kiện. Kiểm tra URL vẫn giữ cả 4 tiêu chí và GET gửi `flavor=CAY`, `max_cook_time=60`.
4. Tải lại, xóa chữ trong ô, bấm từ khóa gần đây. Kiểm tra tìm kiếm chưa tự gửi và các tiêu chí còn nguyên. Bấm **Xóa lịch sử**, tải lại, kiểm tra danh sách gần đây đã biến mất.
5. Chạy script GET trên bản tích hợp, kiểm tra thêm phân trang và đổi tài khoản. Đính kèm kết quả và SHA vào KAN-314.

## Chưa nghiệm thu

- Dữ liệu KAN-297 đã đủ để kiểm tra tổ hợp dương và âm. Đã có contract trên nhánh Châu. Chờ tích hợp và kiểm thử chéo của Linh.
- Khám phá ngoài sở thích đã nối BE26. Cần PO xác nhận giữ P1, nhóm tích hợp xử lý xung đột tham số giữa FS02 và BE26 trong `suggestions.service.js`, sau đó Linh kiểm thử chéo bằng phiên thật.
