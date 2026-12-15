# QA08a — revision cho PR49 cố định `09928d5`

Kế hoạch vẫn gồm **60 case C01–C60**, đối chiếu `docs/api.md` §8 và PO03 D1–D5 trên `09928d5743652f72e5b5cc3cf164ba9e07357d0c`. JSON `qa08a-pr49-plan-2026-12-11.json` hợp nhất case, nguồn lịch sử và expected mới; đây là revision chờ PO review, không tự coi local case ID là official AC ID.

## Các quyết định thay expected cũ

| Nguồn | Case liên quan | Expected hiện hành |
|---|---|---|
| D1 | C39, C54, C59 | Production API thật, development mock bật tường minh, lỗi không fallback mock |
| D2 | C18–C21, C49 | RESOLVED xử lý mọi PENDING cùng đích nguyên tử; không ghi đè quyết định cũ; report đã xử lý409; DISMISSED chỉ một report |
| D3 | C22–C25, C48–C50 | `target_author_id` từ POST/COMMENT, kể cả ẩn/đã xử lý; khóa độc lập, null thì vô hiệu; giữ self-lock/role/Auth sync |
| D4 | C29–C30, C35–C39, C52–C54 | Bốn route, JWT chính chủ, lọc từng công thức trước xếp hạng/phân trang, trọng số/PRIMARY/dataset tie và warning |
| D5 | C07–C11, C38–C39, C52, C59 | Nhóm đọc từ DB, tên nguyên liệu trong response; PUT không nhận tên client; không tạo trang danh mục riêng |
| BE13 migration002 | C02–C12, C43–C44 | Giữ `han_che_an_uong` canonical, bổ sung hồ sơ/ghi chú theo contract mới; không còn expected bỏ ghi chú theo snapshot03/12 |
| Like/Dislike migration004 | C41, C45, C51, C55 | like/dislike/null; tương thích wrapper boolean, giữ đúng từng số đếm |
| PO comment10066 | C42, C46–C47, C60; QA07 | Reuse DB rehearsal đã PASS; license chưa biết được NULL, không là lỗi QA; không ghi hosted, đổi trạng thái/assignee |

Case C05 làm rõ `user_id` bị bỏ qua theo contract, còn role/status và trường ngoài cấu trúc bị từ chối. C57 giữ riêng điều kiện flag reply/deployment; test bật mock không chứng minh production có reply.

## Bàn giao thực thi

QA08 đã đối chiếu từng case trên fixed head: **46 PASS_AUTO, 4 REUSED_PASS, 4 PARTIAL, 6 FAIL_RELEASE**. Đây là kết quả thực thi có giới hạn theo lớp, không là phê duyệt plan/official AC. Sáu FAIL_RELEASE cùng nguyên nhân QA08-B01: RPC GET comments và create reply ba tham số thiếu trong chuỗi migration hiện hành; SQL test cũ nạp legacy nên vẫn xanh. Bản sửa nằm nhánh riêng, chưa làm thay đổi kết quả của `09928d5`.

PO cần review revision/AC mapping, xác nhận phạm vi release và xử lý bug. Không tiếp tục chờ FE14/BE19 xuất hiện: code đã có; cần phân biệt khả năng của code với đủ RPC trong release chain và hosted đã triển khai hay chưa.
