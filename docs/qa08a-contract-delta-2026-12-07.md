# QA08a — contract mới và C48–C53, 07/12/2026

Đọc cùng C01–C41 ngày 01/12 và C42–C47 ngày 06/12. Plan hiện có **53 case**, chưa tự coi bao phủ đủ AC Sprint 3 vì PO chưa cung cấp/xác nhận official AC mapping và duyệt revision.

## Đầu vào đã thay đổi

- PR43 `981f562`: contract `GET /api/admin/reports`, Auth ban/unban và `PUT /api/posts/:id/reaction` mới. Danh sách admin/Auth ban đã có code; reaction vẫn ghi **chưa triển khai**.
- PR45 `f5dda49`: đã có code lọc dị ứng trên `/api/suggestions` và `/api/dishes/match`, nhận `allergy_group_ids`, dùng RPC v2 và trả `unknown_allergy_ingredient_ids`. Đây là snapshot implementation; docs mục 7/8 chưa cập nhật đủ cho hai tab, cần BE17 xác nhận, không tự gọi toàn bộ mô tả code là contract đã duyệt.
- Schema đọc 07/12 vẫn expose `han_che_an_uong`, `cam_xuc` không còn loại cảm xúc; không expose bảng/RPC hồ sơ cũ dưới credential được kiểm tra. Metadata không tự chứng minh đã DROP hoặc thiếu function vật lý. Xem JSON schema kèm theo.

## Điều chỉnh trạng thái các case cũ

**C25:** code đã gọi Auth Admin, nên bỏ blocker “chưa có implementation ban”. Vẫn kiểm thử login/session thật bằng tài khoản QA; không coi mock PASS là live Auth đã được nghiệm thu.

**C35–C39:** BE18 backend đã xuất hiện. GET thật và test backend nay có bằng chứng ở QA08, nhưng UI cảnh báo/guest selection chưa có. C39 không được đánh dấu PASS theo test API.

**C41/C45:** path/body reaction đã được nêu trong docs mới, không còn “chưa biết URL/body”. Tuy nhiên `value:like|dislike|null`, `dislike_count` mâu thuẫn DB live chỉ LIKE; chưa có implementation, và share contract vẫn thiếu. Giữ BLOCKED chờ BE17/BE19/TV3/PO thống nhất. Không tự xóa `dislike` khỏi expected theo suy đoán.

## Case bổ sung

| Case | Input/steps | Expected và nguồn | Trạng thái bằng chứng |
|---|---|---|---|
| C48 | GET `/api/admin/reports`; guest/USER/ADMIN/locked; status và pagination hợp lệ/sai | Role401/403/200; status PENDING/RESOLVED/DISMISSED; lỗi query400; thiếu hồ sơ409. Contract PR43 §8.3 | Unit/HTTP member + guest GET thật đã có; ADMIN live còn cần QA identity |
| C49 | Danh sách có POST/COMMENT, page2/limit2, hai timestamp bằng nhau | Đúng target_type/target_id, total sau filter, range đúng; sort created_at rồi ID giảm dần. PR43 §8.3 | Test QA08 mới đã chạy local; chưa xác nhận RLS/data live |
| C50 | DB đổi trạng thái thành công, Auth Admin lỗi; retry; trường hợp DB từ chối | Lỗi500 không báo thành công; retry đồng bộ được; DB lỗi không gọi Auth Admin. Contract PR43 §8.3 | Test QA08 mới đạt; không gọi Auth Admin thật |
| C51 | PUT reaction body `{value:'like'}`, dislike, null; gửi lặp/đổi; guest/locked/nonpublic | Theo PR43 §8.7 nếu được chốt; cần giải quyết schema chỉ LIKE trước khi chạy hoặc sửa expected | BLOCKED_CONTRACT/IMPLEMENTATION |
| C52 | Hai tab với group hợp lệ, dish bị loại, recipe thay thế, unknown IDs; query sai/unknown group | Lọc trước random/limit; giữ recipe/time đúng; giữ warning IDs; match giữ thứ tự/tỷ lệ. Nguồn PO03 + code PR45, chờ docs BE17 đồng bộ | 10 test boundary + 11 GET smoke có bằng chứng; dataset safety/integrated UI chưa nghiệm thu |
| C53 | Token hợp lệ/khóa/sai so với guest trên hai tab | Member dùng JWT/RLS client; locked403; sai401 không fallback guest; CSV sai400 trước query. Nguồn PR45 implementation + PO03 | Mocks và GET token sai đã chạy; session/login member live còn cần QA identity |

Việc case có bằng chứng backend không tự ghi cả case PASS. QA08 lưu actual theo từng lớp; risk QA09 vẫn 3 TODO ở frontend. Chuỗi SQL đã commit replay được trong PGlite, nhưng C42/C43/C44 chưa hoàn tất parity với schema live.

## Cần người quyết định

PO duyệt plan/AC mapping; BE17 xác nhận docs query/auth/warning hai tab; BE19 chốt reaction/share/comments; TV3 commit migration đang chạy và xác nhận RPC/quyền; BE13 cập nhật hồ sơ/hạn chế theo contract đã thống nhất. Agent chưa gửi tin nhắn, đổi Jira hoặc push trong lượt này. PR39 giữ draft.
