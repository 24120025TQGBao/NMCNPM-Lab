# Bàn giao backend Sprint 4 của Linh

## Lệch giữa contract và schema thật

Đối chiếu [contract chiều 15/12/2026, mục 10.13](api.md#1013-các-câu-hỏi-đã-chốt-1512-bảo) với [baseline SQL](../supabase/migrations/202612100001_hosted_baseline.sql) và các migration tiếp theo. Các số dòng trong bảng thuộc baseline, giống nhau ở `e5b51a3` và `3ed901e`. Chưa kiểm tra Supabase hosted.

### Trạng thái các dòng 4–12 trong mục 10.13 — đã xử lý bằng cách sửa contract

Các quyết định dưới đây giữ nguyên trigger và RLS. Riêng dòng 8 cần Bảo nới CHECK `bai_dang_target` trong DB18. Phase 1 chỉ cập nhật tài liệu. BE21, BE23 và BE24 sẽ triển khai hành vi tương ứng.

| Dòng | Phát hiện ở Phase 0 | Quyết định trong contract |
|---|---|---|
| 4 | `quan_an_exact_unique` chặn trùng hệt tên sau trim, viết thường và tọa độ với quán ACTIVE hoặc HIDDEN (dòng 2131). | Giữ index. Trùng hệt luôn trả `409 RESTAURANT_ALREADY_EXISTS`. Chỉ cảnh báo nghi trùng theo S4-D2 mới được bỏ qua bằng `confirm_not_duplicate: true`. |
| 5 | `guard_write` chặn tác giả thường chuyển bài HIDDEN sang DELETED (dòng 484–548). | Với bài và quán HIDDEN, chủ sửa hoặc xóa nhận `409 POST_NOT_EDITABLE` hoặc `409 RESTAURANT_NOT_EDITABLE`. Người khác nhận 404. Quy tắc này cũng áp dụng cho thực đơn. |
| 6 | `guard_write` cấm thay đổi `cong_thuc.ma_mon` (dòng 484–548). | Khi sửa RECIPE, đổi món trả `400 VALIDATION_ERROR` tại `dish_id`. |
| 7 | `guard_community_payload` chỉ nhận nháp RECIPE (dòng 353–371). | Chỉ lưu nháp RECIPE. Gửi loại khác trả 400. |
| 8 | `guard_write` và RLS chặn xóa cứng bài, RLS ẩn nháp của người khác (dòng 491–493, 2269–2281). | Xóa mềm nháp bằng trạng thái DELETED, trả 204 và loại khỏi danh sách. Nháp của người khác trả 404. DB18 cần cho phép RECIPE thiếu `ma_ct` ở cả DRAFT và DELETED (10.12 mục 6). |
| 9 | [get_public_posts và get_public_post](../supabase/migrations/202612100004_like_dislike.sql#L62) chỉ đọc RECIPE PUBLIC. | Giữ nguyên hai RPC và mặc định RECIPE. BE23 thêm `get_public_reviews` và `get_public_review` cho REVIEW PUBLIC của quán ACTIVE. `type=ALL` trả 400. |
| 10 | RLS `nguoi_dung` giới hạn quyền đọc hồ sơ (dòng 2549, 2557). | `Restaurant.owner` chỉ có `id`. RPC REVIEW dùng `SECURITY DEFINER` để trả `display_name` tác giả, giữ kín email. |
| 11 | [express.json](../backend/src/app.js) giới hạn toàn bộ body ở 100 KB. | Áp dụng giới hạn này cho cả body chứa nháp. BE24 xử lý `entity.too.large` trong [errorHandler](../backend/src/middleware/errorHandler.js) để trả `413 PAYLOAD_TOO_LARGE`. |
| 12 | `gia_da_tra` và `gia_ban` có kiểu `numeric(12,2)` (dòng 67, 272). | `price` và `price_paid` dạng số phải từ 0 đến dưới 10 tỷ đồng, tối đa hai chữ số thập phân. Giá sai trả 400. Có thể bỏ qua `price_paid` hoặc gửi `null`. |

**Phần đã có.** `thuc_don` đã có khóa chính `(ma_quan, ma_mon)`, hai khóa ngoại tới `mon_an` và `quan_an`, giá `numeric(12,2)` và trigger cập nhật `cap_nhat_luc` (dòng 1971, 2079–2081, 2207). RLS cho phép chủ đọc quán HIDDEN và quản lý quán, thực đơn (dòng 2645–2659, 2709–2727). Hàm `owns_restaurant` chỉ xét chủ sở hữu nên BE21 vẫn cần kiểm tra trạng thái quán.

### Việc còn lại ở backend

- Mọi route ghi cần kiểm tra hồ sơ như [getCurrentProfile](../backend/src/services/me.service.js). Tài khoản LOCKED nhận 403, thiếu hồ sơ nhận `409 PROFILE_NOT_FOUND`.
- BE23 (nhánh `linh/be23-reviews`) đã xử lý yêu cầu `type` và `edited_at` ở mục 10.6 mà không sửa RPC: danh sách và chi tiết RECIPE được backend gắn `type: "RECIPE"`; chi tiết RECIPE đọc thêm `bai_dang.sua_luc` để trả `edited_at` (lỗi đọc trả 500, bài không còn đọc được trả 404). Phản hồi tạo bài RECIPE (`POST /api/posts`) giữ nguyên, chưa có hai trường này.

### Điểm 3 của BE23 — tương tác trên bài REVIEW của quán không ACTIVE — chuyển cho Châu

- **Hiện tượng.** Bài REVIEW của quán `HIDDEN` hoặc `DELETED` không còn xuất hiện ở bảng tin, chi tiết bài và danh sách đánh giá (RPC mới lọc theo quán `ACTIVE`). Nhưng ai biết `id` bài vẫn gọi được `PUT /api/posts/:id/reaction`, `POST /api/posts/:id/comments` và `POST /api/posts/:id/share`.
- **Đã tái hiện bằng PGlite** (baseline, DB18 tạm, `202612100004_like_dislike.sql`, `202612110001_post_comments_read_reply.sql`): quán `HIDDEN`, bài REVIEW `PUBLIC`, người dùng khác gọi `set_post_reaction(1, true)`, `create_post_comment(1, 'hi', null)` và `share_public_post(1)`. Cả ba thành công. Chưa kiểm tra `createReport` và chưa kiểm tra Supabase hosted.
- **Nguyên nhân.** Các RPC tương tác chỉ kiểm tra `bai_dang.trang_thai = 'PUBLIC'`, không xét `loai_bai` và không xét trạng thái quán.
- **Hướng sửa gợi ý.** Với bài REVIEW, thêm điều kiện quán `ACTIVE` vào các RPC tương tác (lỗi `ERR_POST_NOT_FOUND`, đã ánh xạ thành `404`). Cần Bảo duyệt và đánh số SQL. BE23 không sửa các RPC này vì thuộc module tương tác, giống cách xử lý lỗi gợi ý bên dưới.
- **Trạng thái.** Chưa sửa. Chuyển cho Châu, cùng nhóm với lỗi đối sánh và gợi ý dưới đây (đều là bài đã ẩn mà luồng khác vẫn dùng).
- BE24 phần A đã bổ sung kiểm tra trong [createReport](../backend/src/services/moderation.service.js) để báo cáo nháp trả 404. Sửa REVIEW mới kiểm thử HTTP bằng mock, chờ DB18 thêm `bai_dang.diem_danh_gia`. Phần API nháp: xem BE24 phần B bên dưới.

### BE24 phần A — Sửa công thức dùng chung

- `bai_dang.ma_ct` là khóa ngoại, không có ràng buộc duy nhất. `create_post_with_recipe` tạo công thức mới cho mỗi bài. Hai bài cùng món có thể có `ma_ct` khác nhau.
- Dữ liệu kiểm thử có [hai bài PUBLIC cùng tác giả](../backend/tests/qa08-comment-rpc-migration.test.js#L32) và [hai bài PUBLIC khác tác giả cùng một bài HIDDEN](../backend/tests/post-interactions-database.test.js#L171) dùng chung công thức. Chưa kiểm tra số lượng trên Supabase hosted.
- **Phương án A** áp dụng cho `PUT /api/posts/:id`. RPC `update_post_with_recipe` khóa bài và công thức. Khi chỉ bài này tham chiếu công thức, tác giả bài đồng thời là người tạo công thức được sửa trực tiếp trong một giao dịch. Giữ nguyên `ma_ct`, nguồn và trạng thái dữ liệu. Không tạo bản sao để đưa vào gợi ý, đối sánh hay danh mục công thức.
- Nếu có bài khác trỏ cùng `ma_ct`, kể cả `HIDDEN`, `DELETED` hoặc `DRAFT`, RPC báo `ERR_RECIPE_SHARED` trước khi ghi. API trả `409 POST_NOT_EDITABLE` với thông báo “Công thức này đang được bài viết khác sử dụng, không sửa được”. Tất cả bài vẫn trỏ tới công thức gốc. Tên, nguyên liệu và bước nấu giữ nguyên. Quy tắc này chỉ áp dụng khi sửa.

### BE24 phần B — API bản nháp (xong, đã duyệt 21/12/2026)

Nhánh `linh/be24-post-edit-drafts`, theo mục 10.9. Gồm `POST /api/drafts`, `GET`, `PUT`, `DELETE /api/drafts/:id`, `POST /api/drafts/:id/publish` và `GET /api/me/drafts`. Chỉ nháp RECIPE; nháp của người khác, bài đã đăng, đã xóa và bài REVIEW đều trả 404.

- **Migration.** Commit `[DB18 tạm]` sao chép nguyên văn `202612200001_draft_post_constraints.sql` từ `db@6840cf1` vào `supabase/migrations/`. Bỏ commit này khi DB18 vào nhánh tích hợp. Sáu RPC mới (`get_recipe_draft`, `list_recipe_drafts`, `create_recipe_draft`, `update_recipe_draft`, `delete_recipe_draft`, `publish_recipe_draft`) nằm trong `PENDING_be24_post_edit_drafts.sql`, chờ Bảo duyệt và đánh số.
- **Đăng nháp.** `publish_recipe_draft` kiểm tra lại `du_lieu` đã khóa theo quy tắc của `POST /api/posts`, tạo bài qua `create_post_with_recipe`, rồi xóa mềm nháp trong một giao dịch. Bài đăng là dòng mới với id khác id nháp, vì `guard_write` cấm đổi `tao_luc` (đã ghi vào mục 10.9).
- **Kiểm thử.** `backend/tests/drafts-database.test.js` chạy HTTP, service và RPC trên schema thật cộng migration DB18 bằng PGlite (69 test). Có ca xóa mềm nháp chưa có `ma_ct` (không có migration thì `bai_dang_target` chặn, có thì qua), nháp không vào bảng tin, chi tiết, bình luận, cảm xúc, chia sẻ, không báo cáo được nháp, đăng nháp thiếu trường trả 400.

**Hai giới hạn đã biết** (không sửa trong BE24, cần Bảo nếu muốn xử lý):

1. **DB chưa chặn báo cáo nháp.** `bao_cao` không có ràng buộc hay trigger kiểm tra trạng thái bài. Chỉ [createReport](../backend/src/services/moderation.service.js) chặn (404). Ai gọi PostgREST thẳng vào `bao_cao` vẫn báo cáo được nháp của chính mình; nháp của người khác không thấy được nên không có `ma_bai` hợp lệ để báo cáo qua RLS. Muốn chặn ở DB cần thêm trigger hoặc kiểm tra trong `validate_relations`.
2. **Tác giả ghi thẳng `ban_nhap_cong_thuc` được.** Policy `db15_draft_allow` cho tác giả ghi `du_lieu` qua PostgREST, bỏ qua kiểm tra kiểu và làm sạch HTML ở backend. Khi đăng, RPC kiểm tra lại dữ liệu nên dữ liệu sai vẫn bị chặn (ERR_VALIDATION), nhưng việc strip HTML chỉ có ở đường API. `create_post_with_recipe` cũng không strip HTML khi gọi thẳng.

### Lỗi có sẵn trong đối sánh và gợi ý — đã chuyển cho Châu

Đã tái hiện trên nền `3ed901e` chỉ với migration Sprint 3. BE24 không sửa luồng này. Khi bài RECIPE duy nhất của công thức chuyển sang `HIDDEN` hoặc `DELETED`, [get_catalog_recipe](../supabase/migrations/202612100001_hosted_baseline.sql#L1101) kiểm tra `catalog_recipe_is_public` và trả `NULL`. [match_dishes_v2](../supabase/migrations/202612100005_match_recipe_priority.sql) vẫn chọn công thức ACTIVE của món ACTIVE.

| Luồng đã kiểm tra qua service với PGlite | Kết quả khi bài bị ẩn hoặc xóa mềm |
|---|---|
| `GET /api/recipes/1` | Không tìm thấy công thức (404). |
| `GET /api/dishes/match` chọn đậu | Vẫn chọn `recipe_id = 1`, `match_ratio = 1`. |
| `GET /api/suggestions` lọc dị ứng gạo | Vẫn chọn `recipe_id = 1` vì công thức chỉ có đậu. |
| Gợi ý không lọc | Không trả ID công thức. Thời gian nấu của món vẫn lấy từ công thức này (20 phút). |

**Cách tái hiện** — Trong thư mục `backend/` đã cài phụ thuộc, chạy đoạn sau bằng Bash. PGlite tạo DB trong bộ nhớ. Hai truy vấn đối sánh lần lượt dùng nguyên liệu đậu và bộ lọc dị ứng gạo.

```bash
node --input-type=module <<'JS'
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';

const db = await PGlite.create({ extensions: { unaccent } });
const sql = path => readFileSync('../supabase/' + path, 'utf8');
await db.exec(sql('tests/fixture.sql').split('CREATE TABLE public.bai_dang')[0]);
await db.exec('GRANT USAGE ON SCHEMA auth TO anon, authenticated');
for (const f of readdirSync('../supabase/migrations').sort()) {
  if (/^\d+_.*\.sql$/.test(f) && f <= '202612130001_categories_service_role_read.sql') {
    await db.exec(sql('migrations/' + f));
  }
}
const id = '11111111-1111-4111-8111-111111111111';
await db.exec(`
  INSERT INTO auth.users(id) VALUES ('${id}');
  INSERT INTO nguoi_dung(ma_nd,ten_hien_thi) VALUES ('${id}','Minh');
  INSERT INTO mon_an(ten_mon,mo_ta_ngan,hinh_anh) VALUES ('Đậu luộc','Món thử','image');
  INSERT INTO cong_thuc(ma_mon,ma_nguoi_tao,ten_ct,thoi_gian_phut)
    VALUES (1,'${id}','Đậu luộc',20);
  INSERT INTO nguyen_lieu(ten_nl) VALUES ('Đậu');
  INSERT INTO ct_nguyen_lieu(ma_ct,ma_nl,vai_tro_nl) VALUES (1,1,'PRIMARY');
  INSERT INTO buoc_cong_thuc(ma_ct,stt,noi_dung) VALUES (1,1,'Luộc đậu');
  INSERT INTO bai_dang(ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai)
    VALUES ('${id}','RECIPE',1,'Đậu luộc','Món thử','PUBLIC');
  INSERT INTO nhom_di_ung(ma_nhom,slug,ten_nhom)
    VALUES (990,'gao-test','Gạo'), (991,'dau-test','Đậu');
  UPDATE nguyen_lieu_nhom_di_ung SET ma_nhom=991,chua_ro=false WHERE ma_nl=1;
`);
for (const status of ['PUBLIC', 'HIDDEN', 'DELETED']) {
  await db.query('UPDATE bai_dang SET trang_thai=$1 WHERE ma_bai=1', [status]);
  const { rows } = await db.query(`
    SELECT get_catalog_recipe(1) IS NULL AS hidden_detail,
      (SELECT ma_ct FROM match_dishes_v2('{1}',false,100,0,'{}')) AS matched,
      (SELECT ma_ct FROM match_dishes_v2('{}',false,100,0,'{990}')) AS suggested
  `);
  console.log(status, rows[0]);
}
await db.close();
JS
```

Với `PUBLIC`, `hidden_detail = false`. Với `HIDDEN` và `DELETED`, `hidden_detail = true` nhưng `matched` và `suggested` vẫn bằng 1. Mong đợi cả hai giá trị này là `NULL` khi chi tiết bị ẩn vì trong dữ liệu thử không còn công thức công khai nào khác.

## Phần đang chờ người khác

- **Xóa mềm nháp (BE24) — đã chuyển cho Bảo qua DB18.** Theo mục 10.12 dòng 6 và 10.13 dòng 8, Bảo cần nới [CHECK bai_dang_target](../supabase/migrations/202612100001_hosted_baseline.sql#L1757) để RECIPE có `ma_ct IS NULL` được ở trạng thái DRAFT hoặc DELETED. PGlite đã xác nhận CHECK hiện tại trả `23514` khi xóa mềm nháp chưa có công thức dù đủ tiêu đề và nội dung. Đã kiểm tra lại với migration `db@6840cf1` (commit `[DB18 tạm]` ở nhánh BE24 phần B): xóa mềm qua; bỏ migration thì `bai_dang_target` chặn. Còn chờ Bảo đưa migration vào nhánh tích hợp.
- **Bảo (DB18)** — Phase 0 chưa thấy nhánh DB18 trên remote. Chờ các cột `quan_an.gio_mo_cua`, `mo_ta`, `la_du_lieu_mau`, `bai_dang.diem_danh_gia`, ràng buộc sao 1–5 và cách tính điểm từ REVIEW PUBLIC. Hàm `nearby_restaurants` (dòng 1312) mới lọc theo khoảng cách. Chờ `find_duplicate_restaurants` hỗ trợ so tên, trả khoảng cách, độ tương đồng và loại trừ chính quán đang sửa. [Fixture hiện tại](../supabase/tests/fixture.sql) chưa có cột DB18.
- **Bảo (nháp và migration)** — Dòng 1 mục 10.13 (nới NOT NULL và CHECK của `bai_dang.tieu_de`, `noi_dung` cho RECIPE DRAFT) đã có ở `db@6840cf1`, chờ vào nhánh tích hợp. Backend không ghi tiêu đề giả. Bảo sẽ duyệt và đánh số SQL tạm của BE23, BE24 khi có.
- **Châu và Bảo** — Bổ sung lần lượt mục 10.10 và 10.11. BE21 và BE22 dùng chung cấu trúc quán, thực đơn ở mục 10.0.
- **Linh** — Phase 1 và 2 đã duyệt. Chờ xác nhận DB18 trước khi bắt đầu Phase 3.

## Kết quả kiểm tra từng Phase

Nền Phase 0 ngày 15/12/2026 là `origin/integration/sprint4` tại `e5b51a3c055ee3fbdb60a089bba668676143d317`. Head PR #49 `90d74ff` đã vào nền qua merge `f14eacc` (PR #60). So với `3187da4`, hai migration mới là `202612110001_post_comments_read_reply.sql` và `202612130001_categories_service_role_read.sql`.

Nền chính thức của Phase 1 sau rebase là `origin/integration/sprint4-main-20261215` tại `3ed901eeea9e2f808906bc216181242dcb561267`. Commit handoff `77604a4` sau cherry-pick và rebase là `6e6f37b`. Đã chạy lại `npm run lint && npm test` trên bản sao sạch sau khi xác minh `backend/` và `supabase/` trùng với nền mới.

Theo [INT04](sprint3-closeout-2026-12-15.md#int04-và-các-nhánh), các nhánh Sprint 4 mới của Linh xuất phát từ `integration/sprint4-main-20261215` và mở PR vào nhánh này.

| Phase | Nhánh local | Lint | Vitest | Node test | Tổng |
|---|---|---|---|---|---|
| 0 · Đo nền | `linh/sprint4-be-phase0` | Đạt | 474/474, 24 tệp | 10/10 | 484 đạt, 0 lỗi, 0 bỏ qua |
| 1 · BE20 | `linh/be20-contract` | Đạt | 474/474, 24 tệp | 10/10 | 484 đạt, 0 lỗi, 0 bỏ qua |
| 5A · BE24 | `linh/be24-post-edit-drafts` | Đạt | 545/545, 26 tệp | 10/10 | 555 đạt, 0 lỗi, 0 bỏ qua |
| 5B · BE24 | `linh/be24-post-edit-drafts` | Đạt | 622/622, 27 tệp | 10/10 | 632 đạt, 0 lỗi, 0 bỏ qua |

Phase 0 chạy `npm ci` rồi `npm run lint && npm test` trong `backend/` của bản sao sạch, với Node.js 22.23.4, npm 10.9.9 và fixture SQL cục bộ. Mỗi lần chạy đều gồm 53 test `posts.test.js` và 12 test `post-interactions-database.test.js`. npm báo 5 lỗ hổng phụ thuộc (1 trung bình, 1 cao, 3 nghiêm trọng). Giữ nguyên lockfile để so sánh các Phase tiếp theo.
