# QA08 — đồng bộ DB để hoàn tất kiểm tra tương tác

Bản tích hợp gốc `f7ea081`; phần khép kín script/test và tài liệu ở `hien/QA08-head-f7ea081`, commit code `402a64d`. Local đã đạt API/Auth/PostgREST 21/21 và UI 4/4. Hosted còn feed/detail thiếu số đếm và GET comments `500/PGRST202`. SQL sửa đã có trong migration **004** và **008**; cần **Bảo, DB owner**, đối chiếu và triển khai đúng DB chung theo cửa sổ nhóm đã thống nhất. Hiền không cần tự merge main để làm phần QA này.

## 1. Xác nhận phiên bản và project

Fetch nhánh đã được nhóm nhận, ghi SHA source dùng để thử và SHA backend/frontend được deploy. Chọn đúng project `zccymzcmljwqurdgfvul`. Không đưa connection string, token, Auth session hoặc nội dung người dùng vào Git/Jira/report.

Trong Supabase SQL Editor, chạy truy vấn metadata chỉ đọc:

```sql
SELECT to_regclass('supabase_migrations.schema_migrations') AS history_table;
SELECT p.oid::regprocedure AS signature, p.proargnames AS argument_names,
       p.prosecdef AS security_definer, p.proacl AS acl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('get_public_posts', 'get_public_post',
                   'get_public_post_comments', 'create_post_comment')
ORDER BY p.proname, pg_get_function_identity_arguments(p.oid);
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'cam_xuc'
ORDER BY ordinal_position;
```

Nếu `history_table` tồn tại, tiếp tục:

```sql
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;
```

Đối chiếu source function nếu history khác thực tế. Với hàm tồn tại, `pg_get_functiondef(oid)` cho biết thân hàm; chỉ lưu kết luận, không cần xuất toàn bộ schema. Không coi endpoint OpenAPI không hiện là đủ chứng minh object đã bị DROP.

Các chữ ký/argument đang được backend gọi:

| RPC | Tham số |
|---|---|
| `get_public_posts(integer,integer)` | `p_page`, `p_limit` |
| `get_public_post(bigint)` | `p_id` |
| `get_public_post_comments(bigint,integer,integer)` | `p_post_id`, `p_page`, `p_limit` |
| `create_post_comment(bigint,text,bigint)` | `p_post_id`, `p_content`, `p_parent_id`; NULL rõ ràng cho root |

Reader cho anon/authenticated; writer chỉ authenticated. Giữ overload `create_post_comment(bigint,text)` cho client cũ, không đặt DEFAULT cho tham số thứ ba để tránh RPC mơ hồ.

## 2. Áp phần DB còn thiếu theo kế hoạch nhóm

DB owner dùng [migration plan](sprint3-migration-plan.md), xác nhận drift/quyền/cửa sổ và writer stop. Bằng chứng backup/restore đã có được reuse nếu còn hợp lệ; Bảo đánh giá ảnh hưởng của migration thêm vào và thay đổi thực tế để quyết định kiểm tra bổ sung cần thiết.

Chuỗi hiện hành:

1. `202612100001_hosted_baseline`: với hosted hiện hữu, ghi nhận **metadata only** theo kế hoạch, **không chạy DDL baseline**.
2. `202612100002_be13_profile_allergy.sql`.
3. `202612100003_resolve_reports.sql`.
4. `202612100004_like_dislike.sql`: cột loại reaction và RPC feed/detail có số đếm.
5. `202612100005_match_recipe_priority.sql`.
6. `20261210044605_secure_recipe_view.sql`.
7. `20261210131208_secure_post_recipe_rpc.sql`.
8. `202612110001_post_comments_read_reply.sql`: reader bình luận, writer reply, grant, index, schema reload.

Đối chiếu lịch sử và schema trước khi chọn bước chưa áp; không chạy lại mù quáng các bước đã áp, không tự thêm migration trùng body để che history lệch. Dùng `ON_ERROR_STOP=1`, timeout và kiểm tra số hàng theo kế hoạch. Step 008 đã được hỗ trợ trong `compare_sprint3_counts.py`. Script `sprint3-rehearse-copy.sh` chỉ dùng trên bản sao local đúng tên, không trỏ nó vào DB hosted.

Sau phần thay đổi, chạy [snapshot postflight](../supabase/tests/sprint3_postflight.sql) và [contract cuối chuỗi](../supabase/tests/sprint3_post_interactions_contract.sql) bằng SQL Editor hoặc `psql -X -v ON_ERROR_STOP=1`. Contract chỉ đọc, không tạo user/bài/bình luận. Nếu không có bài RECIPE công khai, kết quả ghi rõ phần số đếm theo hàng bị bỏ qua; chọn fixture công khai có thật cho API smoke sau đó.

Migration có `NOTIFY pgrst, 'reload schema'`. Nếu vẫn `PGRST202` sau khi chữ ký/grant đúng, DB owner kiểm tra schema được expose và cache PostgREST rồi reload theo cơ chế Supabase; không bỏ qua lỗi bằng response rỗng, không nới quyền toàn schema.

## 3. Chạy lại GET smoke trên source tương thích

Máy đã cài dependency backend, có file env hợp lệ được giữ ngoài Git. Từ root nhánh chứa bản sửa:

```powershell
$env:QA_ENV_FILE = '<duong-dan-tuyet-doi-den-backend.env>'
$env:NODE_ENV = 'test'
node scripts/qa08-hosted-public-smoke.mjs '<duong-dan-report-ngoai-repo>/qa08-hosted-smoke.json'
```

Script dùng source của chính nhánh đang chạy, chỉ gọi API GET; các RPC đọc phía DB không tạo dữ liệu. Nếu có lỗi, exit code khác 0 và JSON ghi mã lỗi đã lọc; không in khóa hoặc response row. Không dùng report cũ làm kết quả sau triển khai.

Kỳ vọng có fixture công khai: **9/9 PASS**. Feed/detail đủ bốn số đếm nguyên không âm `like_count`, `dislike_count`, `comment_count`, `share_count`; detail giữ private/no-store; GET comments 200 có `parent_id`; guest profile/allergy và invalid JWT vẫn 401. Nếu chưa đạt, giữ kết quả lỗi thật và chuyển diagnostic cho DB owner.

## 4. Kiểm tra có đăng nhập sau triển khai

Sau khi nhóm cho phép smoke ghi, dùng tài khoản QA được cấp và bài thử do nhóm chỉ định: tạo root, tạo reply, tải lại và kiểm tra parent; thử guest/khóa/member/admin, parent ẩn và chéo bài, RLS hồ sơ/dị ứng giữa hai người, Like/Dislike/null và số đếm. Chỉ bật reply flag trên bản triển khai khi DB/backend tương thích; local QA đã bật riêng, không đổi mặc định production trong nhánh này.

Các script `qa08-comment-postgrest-e2e.mjs` và `qa08-integration-reply-browser.cjs` là harness **local synthetic**, không đổi URL để dùng chúng làm bài test ghi hosted. QA hosted dùng tài khoản/fixture được nhóm cho phép và quy trình hiện có.

Ghi report mới gồm source/deploy SHA, migration versions đã đối chiếu, pass/total, diagnostic còn lại và nguồn bằng chứng. `KAN-297` danh mục `500/42501` vẫn riêng; bộ smoke này không coi query danh mục hợp lệ đã đạt. Trường `giay_phep` NULL được chấp nhận khi chưa biết; cảnh báo dị ứng/chưa rõ vẫn phải đúng.
