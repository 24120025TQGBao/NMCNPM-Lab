# QA08 — đối chiếu 60 case trên PR49 `09928d5`

Trạng thái theo case, không phải tổng unit test. PASS_AUTO chỉ xác nhận lớp tự động được ghi; REUSED_PASS dẫn bằng chứng owner có sẵn theo chỉ đạo PO. PARTIAL còn biến thể chưa đủ bằng chứng; FAIL_RELEASE là lỗi chuỗi phát hành. Không có mutation hosted.

| Case | Phạm vi | Trạng thái | Actual / phần thiếu |
|---|---|---|---|
| C01 | GET /api/me | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C02 | GET /api/me/profile | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C03 | PUT /api/me/profile | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C04 | PUT /api/me/profile | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C05 | PUT /api/me/profile | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C06 | GET/PUT /api/me/profile | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C07 | GET /api/me/allergies | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C08 | PUT /api/me/allergies | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C09 | PUT /api/me/allergies | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C10 | PUT /api/me/allergies | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C11 | GET/PUT /api/me/allergies | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C12 | Profile routes + direct RLS | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C13 | POST /api/reports | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C14 | POST /api/reports | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C15 | POST /api/reports | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C16 | POST /api/reports | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C17 | POST /api/reports | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C18 | PUT /api/admin/reports/:id/resolution | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C19 | same | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C20 | same | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C21 | same + SQL fixture | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C22 | PUT /api/admin/users/:id/status | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C23 | same | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C24 | same | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C25 | Protected APIs after lock | PARTIAL | Middleware/SQL locked403 and Auth Admin retry mocks PASS. Actual login revocation/token refresh with dedicated QA identities not rerun here; local owner E2E script does not prove this full Auth scenario. |
| C26 | POST /api/posts | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C27 | POST /api/posts | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C28 | Create-post frontend | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C29 | Match legacy recipe | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C30 | Match two recipes | REUSED_PASS | Reused fixed-head D4 local Postgres/API/JWT test recorded by integration owner; multi-recipe/tie fixtures are not claimed hosted. |
| C31 | GET /api/posts/:id/comments | FAIL_RELEASE | QA08-B01: active chain lacks get_public_post_comments and three-argument create_post_comment; legacy-based SQL tests do not certify these RPCs on the release schema. |
| C32 | POST /api/posts/:id/comments | FAIL_RELEASE | QA08-B01: active chain lacks get_public_post_comments and three-argument create_post_comment; legacy-based SQL tests do not certify these RPCs on the release schema. |
| C33 | same | FAIL_RELEASE | QA08-B01: active chain lacks get_public_post_comments and three-argument create_post_comment; legacy-based SQL tests do not certify these RPCs on the release schema. |
| C34 | GET comments after parent hide | FAIL_RELEASE | QA08-B01: active chain lacks get_public_post_comments and three-argument create_post_comment; legacy-based SQL tests do not certify these RPCs on the release schema. |
| C35 | GET /api/dishes | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C36 | same | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C37 | same | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C38 | same + both suggestion tabs | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C39 | Frontend both tabs | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C40 | Public/secured routes | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C41 | Reactions + share | PARTIAL | Repeat/switch/counts and UI double-click guards PASS; genuine concurrent Like/Dislike transactions on two Postgres connections still need evidence (Docker daemon unavailable). |
| C42 | Tái dựng schema từ migration đã commit, đối chiếu catalog môi trường QA | REUSED_PASS | Reused 11-group baseline catalog/ACL audit and hosted-copy chain record in docs/sprint3-schema-audit.md / sprint3-go-nogo-checklist.md. |
| C43 | GET/PUT hồ sơ với contract sửa đổi sau khi bỏ ghi chú | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C44 | Lưu/xóa hạn chế qua bảng hợp nhất; USER A/B, nhóm/ingredient, ALLERGY/AVOID | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C45 | Thích/bỏ thích lặp hoặc đồng thời; đầu vào DISLIKE cũ | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C46 | Tạo tài khoản QA mới sau khi bỏ initializer; đăng nhập, hồ sơ và hạn chế | REUSED_PASS | Reused signup/Auth-role and direct recipe RPC test evidence at 66b00fb/22da322, ancestors of fixed head. |
| C47 | Chuyển đổi/rollback và archive; anon/authenticated/service_role | REUSED_PASS | Reused final restored-copy rollback/recovery/security evidence at fixed head; no new backup/restore. |
| C48 | GET `/api/admin/reports`; guest/USER/ADMIN/locked; status và pagination hợp lệ/sai | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C49 | Danh sách có POST/COMMENT, page2/limit2, hai timestamp bằng nhau | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C50 | DB đổi trạng thái thành công, Auth Admin lỗi; retry; trường hợp DB từ chối | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C51 | PUT reaction body `{value:'like'}`, dislike, null; gửi lặp/đổi; guest/locked/nonpublic | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C52 | Hai tab với group hợp lệ, dish bị loại, recipe thay thế, unknown IDs; query sai/unknown group | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C53 | Token hợp lệ/khóa/sai so với guest trên hai tab | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C54 | Catalog/search có nhóm hợp lệ/sai/không tồn tại, token sai, nhiều công thức và phân trang; lọc trước phân trang, chọn recipe phù hợp thời gian/nguyên liệu, giữ warning | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C55 | Post mapper giữ số đếm thiếu là null và reaction chưa biết là undefined; số 0 thật vẫn hiển thị; chi tiết có token trả reaction đúng người và không cache chung | PARTIAL | Mapper/UI/count SQL assertions PASS; real hosted GET feed/detail still lack counts pending migration004. |
| C56 | GET comments có page/limit/total và `parent_id`; chỉ PUBLIC, sort thời điểm rồi ID; cha bị ẩn không lộ nội dung; reply không sang bài khác | FAIL_RELEASE | QA08-B01: active chain lacks get_public_post_comments and three-argument create_post_comment; legacy-based SQL tests do not certify these RPCs on the release schema. |
| C57 | Reply flag mặc định tắt; chỉ bật `VITE_COMMENT_REPLIES=true` trên bản build có backend/migration đã xác nhận; thử root/reply nhiều cấp, reload giữ quan hệ | PARTIAL | Flag off/on unit tests PASS; current production bundle keeps reply off. Enabling and authenticated browser reload requires DB RPC fix and release config. |
| C58 | Khách sao chép URL công khai không gọi share mutation; member gọi endpoint theo contract đã chốt; mở URL không tự tăng share; hidden/deleted không đọc được | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C59 | API danh sách nhóm lỗi/404: báo lỗi/thử lại, không dùng nhóm giả khi mock tắt; chọn nhóm lưu trong tab, đổi auth không dùng state cũ | PASS_AUTO | Current matching HTTP/component/SQL assertions PASS in the layers listed; no claim of hosted mutation acceptance. |
| C60 | Dựng DB mới bằng manifest rồi áp dụng SQL BE19; phải đáp ứng PK LIKE-only, RPC và grants; không bỏ migration lỗi để tuyên bố deploy đạt | FAIL_RELEASE | QA08-B01: active chain lacks get_public_post_comments and three-argument create_post_comment; legacy-based SQL tests do not certify these RPCs on the release schema. |

Tổng: {'PASS_AUTO': 46, 'PARTIAL': 4, 'REUSED_PASS': 4, 'FAIL_RELEASE': 6}. Chi tiết file/assertion và expected mới: JSON cùng tên. Có 4 test QA08 bổ sung so với fixed head; không cộng lặp 7 test moderation cũ vào tổng mới.
