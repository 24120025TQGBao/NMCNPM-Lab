# QA08a — bổ sung lệch schema và điều kiện duyệt, 06/12/2026

Nhánh đã nhận main `b253f63`. Contract BE17 vẫn `8969979`; không tự sửa expected của C01–C41 theo code hoặc theo một thiết kế chưa có contract API mới.

## Đầu vào mới có ảnh hưởng nghiệm thu

`origin/db@29ca825`, `docs/thay-doi-csdl-2026-12-03.md`, ghi người dùng xác nhận Supabase đã đổi: chỉ LIKE; hợp nhất hạn chế vào `han_che_an_uong`; bỏ ghi chú và `ho_so_an_uong`. Ba migration được nêu tên nhưng chưa có trên Git. Không chạy lại chúng vì thiếu file.

Đã kiểm tra GET `/rest/v1/` OpenAPI, HTTP 200, chỉ đọc metadata. Có `han_che_an_uong(ma_han_che,ma_nd,loai_han_che,ma_nl,ma_nhom)`; `cam_xuc` còn `ma_nd,ma_bai,tao_luc`. Không thấy ba bảng cũ trong metadata expose. Kết quả phù hợp nhật ký DB nhưng việc không expose không tự chứng minh đã DROP vật lý hoặc RLS đúng. Bằng chứng: `qa08a-schema-read-2026-12-06.json`.

BE13 tại `4389256`, `backend/src/services/profile.service.js`, vẫn select `ho_so_an_uong(ghi_chu_an_uong)` và nhận/trả `dietary_notes`. Vì vậy không dùng các unit test cũ để tuyên bố API hồ sơ đã tương thích schema đang chạy. Chưa gửi PUT/POST lên tài khoản thật để tái hiện.

## Case bổ sung vào C01–C41

Các case sau ở trạng thái **NOT RUN/BLOCKED**, không phải official AC ID mới. Tổng bản kế hoạch gồm **47 case**; việc bao phủ đủ AC Sprint 3 vẫn cần danh sách và duyệt của PO.

| Case | Phạm vi/đầu vào | Expected/điều kiện thực hiện |
|---|---|---|
| C42 | Tái dựng schema từ migration đã commit, đối chiếu catalog môi trường QA | Đủ ba migration 02–03/12 hoặc revision thay thế được TV3 xác nhận; schema tái dựng khớp DB. Hiện chờ file/test, không coi checkout cũ tương đương DB mới. |
| C43 | GET/PUT hồ sơ với contract sửa đổi sau khi bỏ ghi chú | BE17/BE13 chốt request/response và chính sách field cũ; không join bảng đã bỏ, không lỗi 500 vì dependency cũ. Không tự giả định bỏ field sẽ trả 400 hay bị ignore. |
| C44 | Lưu/xóa hạn chế qua bảng hợp nhất; USER A/B, nhóm/ingredient, ALLERGY/AVOID | Danh sách được lưu nguyên tử, một đích hợp lệ, không trùng; chỉ chủ tài khoản đọc/sửa; kết quả lọc hai tab theo contract cập nhật. Không suy luận RLS từ schema metadata. |
| C45 | Thích/bỏ thích lặp hoặc đồng thời; đầu vào DISLIKE cũ | Tối đa một lượt thích cho cặp người/bài, không tạo hàng DISLIKE. Method/path/body/error và cách xử lý client cũ cần BE19/BE17 chốt trước khi chạy. |
| C46 | Tạo tài khoản QA mới sau khi bỏ initializer; đăng nhập, hồ sơ và hạn chế | Không có trigger ghi vào bảng cũ; tài khoản tạo được và API đúng contract. Dùng tài khoản QA, không tạo hàng loạt tài khoản thật. |
| C47 | Chuyển đổi/rollback và archive; anon/authenticated/service_role | Giữ khai báo cũ, transaction không dở dang; archive nội bộ không đọc được qua các role đã nêu trong nhật ký. Chạy local SQL sau khi có migration; kiểm tra live cần TV3, không dùng service key ở frontend. |

## Các việc cần người quyết định hoặc thành viên bàn giao

1. TV3 commit migration/test thực sự đã dùng và xác nhận catalog; không yêu cầu Hiền đoán SQL chuyển đổi dữ liệu riêng.
2. Hương/BE17, BE13 và BE19 thống nhất API với schema mới; cập nhật contract trước khi đổi expected C03–C11/C41/C43–C45.
3. BE18 chốt query/response của cả `/api/suggestions` và `/api/dishes/match`, gồm warning unknown; FE cung cấp component thật. “Thiếu dữ liệu công thức” khác với “chưa rõ dị ứng”.
4. PO cung cấp AC Sprint 3 chính thức, quyết định độ sâu bình luận và duyệt C01–C47 cùng các hạng mục được defer. Không tự coi ngày hạn là duyệt.
5. Chuyển các case đã chốt sang QA08 khi có SHA tích hợp KAN-296; QA08 ghi actual/evidence. Không đánh dấu PASS chỉ vì có kế hoạch.

PR39 vẫn draft. Không tạo Jira hoặc gửi tin nhắn cho thành viên trong lượt này; commit bổ sung chưa push.
