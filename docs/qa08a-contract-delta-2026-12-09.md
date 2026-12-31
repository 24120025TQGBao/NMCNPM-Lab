# QA08a — bổ sung theo FE13–FE17/BE19 ngày 09/12/2026

Revision này cập nhật C01–C53 bằng code đã fetch, đồng thời thêm C54–C60, tổng **60 case**. Chưa có xác nhận official AC → case và phê duyệt revision của PO; số case không phải số AC đã nghiệm thu.

## Đầu vào hiện tại

- main `b253f63`; PR45 BE18 `8d3f73c`: lọc dị ứng thêm cho catalog/search.
- PR46 BE19 `5fc7802`: đã có reaction LIKE/null, GET/POST comments có `parent_id`, share, counts và optional Bearer cho chi tiết bài. Không tiếp tục ghi thiếu implementation các phần này chỉ dựa handoff cũ `c4e85fa`.
- FE12/15 `21d962a`, FE16 `ebf57b6`, FE13 `1f163ba`, FE17 `039acf1`, FE14 `be1d00a`. QA09 đã kiểm chứng component/state FE14 thật; 3 TODO cũ được thay bằng test trên nhánh verification.
- DB `1c7ddc4` chỉ thêm tài liệu so với `29ca825`; không có migration đồng bộ schema live bị thiếu.

## Các case cũ đổi trạng thái phụ thuộc

- C35–C39/C52–C53: FE14 đã có UI hai tab/guest session/401. Unit và RTL có thể chạy; kiểm thử live còn cần API nhóm dị ứng, hồ sơ và fixture known/unknown được duyệt.
- C41/C45/C51: BE19 đã có code LIKE/null, comments/share. `docs/api.md` §8.7 còn `dislike`/`dislike_count`, §8.5 còn câu chưa triển khai, §8.1 vẫn ghi hồ sơ/ghi chú cũ. Đây là lệch contract/schema, cần PO/BE/DB chốt; không tự xóa expected dislike để đóng case.
- C42–C44: metadata GET hôm nay vẫn không expose bảng/RPC hồ sơ cũ dưới credential được đọc. Đây không phải bằng chứng DROP vật lý hay kết quả kiểm thử RLS.
- C48–C50: FE16 đã có màn hình admin; vẫn cần ADMIN/USER QA và reset để kiểm tra xử lý report/khóa Auth thật.

## Case mới

| Case | Bước và expected | Nguồn/trạng thái |
|---|---|---|
| C54 | Catalog/search có nhóm hợp lệ/sai/không tồn tại, token sai, nhiều công thức và phân trang; lọc trước phân trang, chọn recipe phù hợp thời gian/nguyên liệu, giữ warning | BE18 `8d3f73c`; 22 test của thành viên và boundary GET có thể chạy. Cần fixture live để nghiệm thu kết quả lọc |
| C55 | Post mapper giữ số đếm thiếu là null và reaction chưa biết là undefined; số 0 thật vẫn hiển thị; chi tiết có token trả reaction đúng người và không cache chung | FE17 + BE19 mới; GET live đang thiếu counts, không đổi expected về 0 |
| C56 | GET comments có page/limit/total và `parent_id`; chỉ PUBLIC, sort thời điểm rồi ID; cha bị ẩn không lộ nội dung; reply không sang bài khác | Contract §8.5 + BE19 `5fc7802`; có test SQL/HTTP local. RPC live hiện trả PGRST202 |
| C57 | Reply flag mặc định tắt; chỉ bật `VITE_COMMENT_REPLIES=true` trên bản build có backend/migration đã xác nhận; thử root/reply nhiều cấp, reload giữ quan hệ | FE17 config + contract §8.5; chưa tự bật production khi DB chưa đồng bộ |
| C58 | Khách sao chép URL công khai không gọi share mutation; member gọi endpoint theo contract đã chốt; mở URL không tự tăng share; hidden/deleted không đọc được | FE17/BE19 + PO03; share route/body/response cần cập nhật docs chính thức |
| C59 | API danh sách nhóm lỗi/404: báo lỗi/thử lại, không dùng nhóm giả khi mock tắt; chọn nhóm lưu trong tab, đổi auth không dùng state cũ | FE13/14; GET `/api/allergy-groups` hiện 404. RTL không thay thế endpoint thật |
| C60 | Dựng DB mới bằng manifest rồi áp dụng SQL BE19; phải đáp ứng PK LIKE-only, RPC và grants; không bỏ migration lỗi để tuyên bố deploy đạt | Replay PGlite dừng đúng ở prerequisite LIKE-only. BLOCKED_SCHEMA chờ TV3 |

## Điểm cần PO/chủ phần phụ thuộc xác nhận

1. AC canonical và revision plan 60 case; reaction LIKE-only hay bao gồm dislike, contract share/counts/comments sau cập nhật.
2. Chính sách ghi chú hồ sơ và bảng hạn chế hợp nhất; chủ DB cung cấp migration đã áp dụng, thứ tự và grants, không yêu cầu chạy lại SQL trên DB chung vì Git thiếu file.
3. Chủ endpoint danh sách nhóm dị ứng và bản tích hợp cuối. Reply flag chỉ có thể bật khi source/backend/schema bàn giao tương thích.
4. QA07 dataset và tài khoản USER A/B, ADMIN QA, ADMIN dự phòng + reset cho mutation/Auth/RLS.

Bằng chứng thực thi nằm trong QA08; không đánh dấu tất cả 60 case PASS từ tổng unit test. PR39 giữ draft chờ review plan/AC. Không tự gửi tin nhắn hay cập nhật Jira; commit local, chưa push.
