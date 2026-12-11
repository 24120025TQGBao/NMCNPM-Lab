# QA08 — bản sửa frontend và bàn giao Supabase, 11/12/2026

Nhánh **`hien/QA08-PR49-4eb179f-review`**, base PR49 **`4eb179f28af895cbd0ffc115f2e5536b4093f202`**, commit sửa code **`268d9ab37166851adce24a19d69f51ad74b94d8c`**. Bản sửa không đổi endpoint, body API, SQL migration hoặc backend. Danh tính commit là Git hiện tại của Hiền, không co-author.

Harness API/browser cuối chạy ở **`517530f`**; khác biệt sau commit product chỉ nằm ở test gateway/diagnostic. Full suite đã chạy trên đúng nội dung product `268d9ab`, đối chiếu Git không có thay đổi product sau đó. Probe categories đã đổi sang ghi SHA thực tế thay cho nhãn SHA cũ cố định.

## Vì sao trước đó không phát hiện

Hai lỗi đã tồn tại trên PR49 cũ `09928d5`: cả năm file product liên quan có cùng Git blob với `4eb179f`, không phải lỗi do lần merge QA mới tạo ra. Test trước chủ yếu kiểm tra từng lớp: mapper dùng fixture chưa có `name`; API reaction/detail được gọi trực tiếp bằng JWT hoặc UI dùng response mock. Chúng chưa kiểm tra request GET detail thực tế do browser gửi sau reload và tên nguyên liệu đã lưu từ response mới.

Kết luận trước “chỉ còn DB” vì vậy chưa đủ căn cứ. [Báo cáo baseline](qa08-pr49-4eb179f-nondb-review-2026-12-11.md) và JSON/ảnh FAIL được giữ nguyên; không ghi đè lịch sử thành PASS. Lượt sửa bổ sung regression test và chạy lại cùng luồng trên product thực local.

## Đã sửa

| Finding | Thay đổi | Điều kiện được giữ |
|---|---|---|
| QA08-ND01: tên nguyên liệu đã lưu chỉ hiện ID | Mapper giữ `name` từ GET/PUT; giao diện ưu tiên tên chuẩn server, dùng cache autocomplete/ID khi tên chưa có | Body PUT vẫn chỉ có `ingredient_id` và `type`, không nhận tên từ client |
| QA08-ND02: mất lựa chọn Dislike sau reload | GET detail dùng auth tùy chọn, gửi token session hiện tại khi có; page đợi Auth sẵn sàng, tải lại theo actor và bỏ response cũ | Khách vẫn đọc PUBLIC không token; token có nhưng lỗi giữ401, không retry thành khách; đổi user/đăng xuất không giữ lựa chọn actor cũ |

D5 ở [sprint3-decisions.md §9](sprint3-decisions.md#L152), chi tiết `name` ở [api.md §8.1](api.md#L802). D5 chốt API trả tên; finding ND01 là lỗi tích hợp hiển thị, không phải backend vi phạm response. C55/API với JWT đã hoạt động đúng; ND02 khắc phục việc frontend không gửi JWT trên GET detail.

Ảnh product thực sau sửa: [tên nguyên liệu trên mobile](qa08-pr49-fixed-nondb-browser-2026-12-11/chromium-390-D5-profile-restriction-name-after-reload.png), [Dislike được chọn sau reload](qa08-pr49-fixed-nondb-browser-2026-12-11/chromium-390-post-dislike-selected-after-reload.png), [đăng xuất trên cùng trang](qa08-pr49-fixed-nondb-browser-2026-12-11/firefox-390-post-signout-clears-reaction-without-reload.png). [JSON UI đầy đủ](qa08-pr49-fixed-nondb-browser-2026-12-11/results.json) ghi kết quả cả hai browser/hai viewport; [JSON reply](qa08-pr49-fixed-reply-browser-2026-12-11/results.json) giữ riêng bằng chứng reply/reload.

## Kiểm chứng trước khi push

Kết quả đầy đủ và SHA được lưu trong [evidence sau sửa](qa08-pr49-frontend-fixed-evidence-2026-12-11.json). Phần này được chốt theo dữ liệu test thật trước khi push; không lấy CI xanh hoặc test mock thay cho browser.

| Kiểm tra | Kết quả |
|---|---|
| Backend Vitest + Node | **471/471 +10/10 PASS** |
| Frontend toàn bộ | **534/534 PASS**, tăng 9 regression test |
| QA09 risk subset | **69/69 PASS**, không cộng thêm vào 534 |
| API/Auth/PostgREST/PostgreSQL local thật | **22/22 PASS**, gồm kiểm tra gateway browser Auth |
| UI reply authenticated/reload | **4/4 PASS**, 0 runtime error |
| UI mở rộng sau sửa | **25/25 PASS**, 3/3 nhóm API bổ sung PASS, 0 runtime error |
| QA07 hosted GET-only | **15/15 PASS** |
| Lint/syntax/build | PASS; 4 warning frontend và chunk-size warning có sẵn |

Lượt UI mở rộng chạy Chromium/Firefox ở1440/390px, giữ nguyên kiểm tra tên và Dislike từng FAIL. Có thêm chuỗi Dislike→Like→null qua reload và đăng xuất trên cùng trang. Gateway QA local đã sửa CORS header; bộ kiểm tra vẫn báo FAIL khi có runtime error. Chưa có kết quả CI GitHub cho commit báo cáo cuối trước khi push; CI mới sẽ được xác nhận theo SHA đã push khi chuẩn bị PR.

Chín regression test mới kiểm tra: tên chuẩn trong mapper và loại tên khỏi PUT; tải mới hồ sơ và tên chuẩn sau lưu/reload; public detail không session; token mới theo actor; token sai giữ401; đợi Auth; đổi actor/đăng xuất; bỏ qua response trễ của actor cũ. E2E thật bổ sung Like/Dislike/null qua reload và đăng xuất ngay trên cùng trang.

## Supabase còn lại — Bảo/DB owner xử lý

Project cần đối chiếu: **`zccymzcmljwqurdgfvul`**. Lượt này chỉ GET với backend source mới và project thật; không áp SQL, sửa grant, tạo user hoặc ghi dữ liệu hosted. Đây không phải bằng chứng frontend/backend Vercel đã deploy commit mới.

| Luồng | Quan sát mới sau sửa frontend | Phần cần DB owner đối chiếu |
|---|---|---|
| GET `/api/posts?page=1&limit=2` | HTTP200 nhưng thiếu số đếm hợp lệ | Định nghĩa/grant RPC `get_public_posts`, migration004 |
| GET `/api/posts/:id` | HTTP200 nhưng thiếu số đếm hợp lệ | RPC `get_public_post`, migration004; sau rollout kiểm tra cả `my_reaction` với JWT |
| GET `/api/posts/:id/comments` | HTTP500, `INTERNAL_ERROR`, `PGRST202` | Chữ ký/grant reader comments, migration008 và schema cache |
| GET `/api/dishes/categories` | HTTP500, `INTERNAL_ERROR`, PostgreSQL `42501` | Carryover **KAN-297**; backend dùng service-role client đọc `public.thuoc_tinh_mon`, cần kiểm tra ACL/schema usage/quyền đọc; không được coi migration004/008 tự xử lý lỗi này |

Public smoke **6 PASS/9**, hai FAIL về số đếm, một BLOCKED_SCHEMA về comments; categories được probe riêng và còn lỗi. Không có loại FAIL khác trong bộ GET này. Những lỗi DB được báo riêng, không đổi chúng thành PASS để đạt điều kiện push code.

## Các bước bàn giao

1. **PO/người tích hợp:** nhận nhánh/PR chứa bản sửa, đối chiếu commit code `268d9ab` và evidence. Lượt này không tự merge bản sửa mới vào PR49. Tài liệu `api.md` vẫn có nhãn trạng thái “Chưa triển khai” cũ cho comments/reaction khoảng dòng750–751; dùng implementation/migration và evidence để xác nhận trạng thái, không chờ viết lại chức năng đã có.
2. **Bảo:** xác nhận đúng project, history thực tế và drift trước khi chọn bước chưa áp. Theo [migration plan](sprint3-migration-plan.md), baseline001 trên hosted hiện hữu chỉ ghi metadata, **không chạy baseline DDL**. Chuỗi hiện hành là002 →003 →004 →005 →`20261210044605` →`20261210131208` →`202612110001_post_comments_read_reply.sql` (bước008). Không chạy lại mù quáng các bước đã có. Reuse backup/restore/rehearsal còn hợp lệ; chỉ bổ sung kiểm tra khi thay đổi vật chất ảnh hưởng kết quả.
3. **Bảo:** đối chiếu chữ ký/argument/grant reader và writer comments, overload ba tham số yêu cầu parent rõ ràng, reader cho anon/authenticated và writer chỉ authenticated. Migration có `NOTIFY pgrst, 'reload schema'`; nếu vẫn `PGRST202`, kiểm tra expose/cache/chữ ký/grant trước khi kết luận function bị thiếu. Không suy luận object bị DROP chỉ từ OpenAPI.
4. **Bảo + người phụ trách catalog:** xử lý riêng KAN-297. Truy vấn dưới đây chỉ đọc quyền, không tự cấp quyền rộng. Xác định đúng object/role thiếu quyền và áp bản sửa tối thiểu theo quy trình DB owner; không đổi backend sang bỏ kiểm tra quyền hoặc trả danh mục giả.

```sql
SELECT r.rolname,
       has_schema_privilege(r.oid, 'public', 'USAGE') AS schema_usage,
       has_table_privilege(r.oid, 'public.thuoc_tinh_mon', 'SELECT') AS category_select
FROM pg_roles r
WHERE r.rolname IN ('anon', 'authenticated', 'service_role');
```

5. **Bảo:** chạy [postflight snapshot](../supabase/tests/sprint3_postflight.sql) và [contract cuối chuỗi](../supabase/tests/sprint3_post_interactions_contract.sql) với `ON_ERROR_STOP=1`; xác nhận row counts và kiểm tra RPC qua PostgREST thật. Contract chỉ đọc, không tạo fixture chung. Chi tiết metadata/history và thứ tự thao tác ở [hướng dẫn DB hiện có](qa08-post-interactions-hosted-handoff-2026-12-11.md).
6. **QA sau đồng bộ DB:** từ nhánh source đã được nhận, chạy GET-only smoke bằng env hợp lệ ngoài Git. Kỳ vọng **9/9 PASS**, categories200. Lưu report mới, không dùng report lỗi hiện tại làm kết quả sau rollout.

```powershell
$env:QA_ENV_FILE = '<duong-dan-tuyet-doi-den-backend.env>'
$env:NODE_ENV = 'test'
node scripts/qa08-hosted-public-smoke.mjs '<thu-muc-evidence-ngoai-repo>/public-smoke.json'
node scripts/qa08-pr49-categories-probe.mjs '<thu-muc-evidence-ngoai-repo>/categories.json'
```

7. **Người deploy + QA:** deploy frontend/backend đúng phiên bản tương thích. Sau khi nhóm cho phép smoke có ghi, dùng tài khoản/fixture QA được cấp trên hosted để kiểm tra GET/PUT hồ sơ và dị ứng, tên sau reload, Like/Dislike/null, GET detail có JWT đúng actor, guest/invalid JWT401, member/admin403, RLS giữa hai user và reply. Chỉ bật reply flag production khi DB/backend đã tương thích. Không trỏ harness local synthetic vào DB hosted.

Không tự đổi Jira/status/assignee hoặc phê duyệt hosted QA từ kết quả local. License chưa biết có thể NULL theo PO10/12; vẫn giữ cảnh báo dị ứng/chưa rõ. Sau bàn giao cần report hosted có SHA deploy, migration versions và pass/total; phần DB còn lỗi không nằm trong tuyên bố “code/local đã đạt”.

?? d?ng v? x?a ri?ng runtime QA synthetic, x?a file kh?a/session local, kh?i ph?c build m?c ??nh; ch? gi? b?ng ch?ng ?? l?c ?? review.
