# QA09 — kiểm chứng FE14 ngày 09/12/2026

Nhánh kiểm chứng: `hien/QA09-fe14-verification`, tạo từ `origin/main@b253f63`, ghép `origin/linh/fe14-allergy-filter@be1d00a` và bộ QA09. Không sửa nhánh của thành viên. Kết quả này thay thế nhận định FE14 chưa có trong báo cáo 07/12 **đối với nhánh kiểm chứng này**; main và PR QA09 cũ chưa tự có các phụ thuộc đó.

## Kết quả tự động

| Kiểm tra | Kết quả |
|---|---|
| `npm run test:qa09 --prefix frontend` | 27 PASS, 0 FAIL, 0 TODO |
| `npm test --prefix frontend` | 370 PASS, 0 FAIL, 0 TODO |
| `npm run lint --prefix frontend` | 0 lỗi, 4 cảnh báo kế thừa |
| `npm run build --prefix frontend` | PASS |

Ba TODO được thay bằng test chạy trên component/provider thật của FE14:

1. DTO qua mapper của hai loại thẻ: món có nguyên liệu chưa xác định dị ứng vẫn hiển thị kèm cảnh báo.
2. Hai loại thẻ không dùng câu khẳng định an toàn; dữ liệu unknown, incomplete hoặc chưa đánh giá không hiện dòng trấn an dành cho kết quả đã đánh giá.
3. Chọn nhóm bằng bộ lọc thật, chuyển đường dẫn trong tab rồi tháo/lắp lại provider: lựa chọn khách vẫn được phục hồi từ sessionStorage.

Chỉ danh sách nhóm từ HTTP được thay bằng fixture trong RTL; component cảnh báo, bộ lọc, auth/session provider và DTO mapper đều là mã sản phẩm. Đây là kiểm thử tự động ở mức giao diện/component, chưa phải kết quả E2E trên Supabase/deployment thật.

## Phần còn cần xác nhận trước khi đóng task

- Chốt bản tích hợp được PO chọn và chạy CI trên commit đã push. Nhánh này hiện chỉ có local; không có kết quả CI cho commit mới.
- Xác nhận contract cảnh báo và phạm vi hai tab; không tự coi ghi chú handoff là phê duyệt AC.
- Chạy smoke trình duyệt trên bản tích hợp với API thật theo hướng dẫn QA08 ngày 09/12: guest/member, đổi tab, reload, hết phiên, nhóm không tải được. Không bật mock để tính là kiểm thử thật.
- `GET /api/allergy-groups` và API hồ sơ cần đối chiếu backend/schema tích hợp; FE14 có test không chứng minh các endpoint đó đang chạy trên môi trường chung.

Phần code kiểm thử QA09 đã sẵn sàng review local. Không đánh dấu task Done hoặc PR cũ đã đủ phụ thuộc chỉ từ kết quả này.
