# Bàn giao các phần DB15 còn lại

Ngày 28/11/2026. DB15a đã được người phụ trách chạy trên Supabase và gửi kết quả xác nhận 11 cột đúng kiểu/mặc định. Các phần dưới đây đã viết và kiểm thử local, chưa chạy trên Supabase chung.

## 1. File chạy trên Supabase

Sau DB15a, chạy **một lần** toàn bộ [`supabase/db15_remaining.sql`](../supabase/db15_remaining.sql) trong SQL Editor. Đây là bundle chứa migration 003–005 trong một BEGIN/COMMIT: lỗi ở bất kỳ phần nào sẽ rollback cả đợt. Không chạy thêm từng file 003–005 sau khi bundle thành công. Không chạy lại DB15a hoặc toàn bộ `apply.sql` trên DB đang dùng.

Bundle được sinh bằng `python3 supabase/build_db15_bundle.py` từ các migration nguồn. Trước khi chạy database chung, đối chiếu phạm vi PO03/phần tác động Sprint 2, lưu backup và kiểm tra chưa có các bảng/cột của bundle. Nếu lỗi: chạy `ROLLBACK;`, giữ thông báo để xác định nguyên nhân; không tự xóa constraint khác.

## 2. Hồ sơ và dữ liệu riêng

`ho_so_an_uong.ma_nd` vừa là PK vừa là FK tới `nguoi_dung`, bảo đảm tối đa một hồ sơ/tài khoản. Có `ghi_chu_an_uong` nullable tối đa 2000 ký tự và thời gian tạo/sửa. Migration tạo hàng hồ sơ cho tài khoản hiện có; trigger tạo hồ sơ khi có tài khoản mới. Không thêm trường sức khỏe hoặc nhiều hồ sơ gia đình.

Sở thích tiếp tục dùng `so_thich_nguoi_dung(ma_nd,ma_tt)`, món yêu thích dùng `mon_yeu_thich(ma_nd,ma_mon)`. PK hiện có chống trùng, không tạo bảng sao chép. Hồ sơ ăn uống và dị ứng chỉ thành viên ACTIVE đọc/ghi dữ liệu của mình; admin không tự được cấp quyền xem hồ sơ riêng. Service role là tiến trình backend tin cậy và bỏ qua RLS.

## 3. Nhóm dị ứng và cách nạp cho crawler

| Bảng | Khóa và ý nghĩa |
|---|---|
| `nhom_di_ung` | PK `ma_nhom`, UNIQUE `slug`, `ten_nhom` khác rỗng; danh mục do admin/tiến trình dữ liệu nạp |
| `nguyen_lieu_nhom_di_ung` | PK `ma_anh_xa`; FK `ma_nl` → nguyên liệu, FK nullable `ma_nhom` → nhóm; UNIQUE cặp nguyên liệu/nhóm; cột `chua_ro` |
| `di_ung_ho_so` | PK (`ma_nd`,`ma_nhom`); FK tới hồ sơ ăn uống và nhóm |

Quy ước ánh xạ:

- `ma_nhom IS NULL, chua_ro=true`: chưa phân loại đầy đủ.
- `ma_nhom=<ID>, chua_ro=false`: thuộc nhóm đã biết.
- `ma_nhom IS NULL, chua_ro=false`: đã rà và chưa xác định thuộc nhóm nào trong danh mục hiện hành.
- Không có hàng ánh xạ: vẫn được coi là chưa rõ. Không được suy ra “an toàn”.

Mỗi nguyên liệu tối đa một hàng có nhóm NULL. Có thể giữ marker chưa rõ bên cạnh các nhóm đã biết nếu phân loại chưa hoàn tất. Migration nạp marker chưa rõ cho mọi nguyên liệu hiện có; trigger tạo marker cho nguyên liệu mới. Danh mục thật và các ánh xạ đã xác nhận do TV4/PO cung cấp trong đợt crawl, không được thay bằng dữ liệu y khoa tự suy đoán.

Khi nạp phân loại, dùng transaction và khóa hàng nguyên liệu để hai worker không ghi đè lẫn nhau. Ví dụ dùng tham số bind từ driver, sau khi nguồn/ánh xạ đã được duyệt:

```sql
BEGIN;
SELECT ma_nl FROM public.nguyen_lieu WHERE ma_nl=$1 FOR UPDATE;
DELETE FROM public.nguyen_lieu_nhom_di_ung WHERE ma_nl=$1;
INSERT INTO public.nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro)
SELECT $1, id, false FROM (SELECT DISTINCT unnest($2::bigint[]) AS id) groups;
-- $3=true khi còn chưa rõ. Với nhóm rỗng và $3=false, lưu kết quả đã rà không có nhóm.
INSERT INTO public.nguyen_lieu_nhom_di_ung(ma_nl,ma_nhom,chua_ro)
SELECT $1,NULL,$3::boolean WHERE $3::boolean OR cardinality($2::bigint[])=0;
COMMIT;
```

Backend phải kiểm tra ID nhóm không NULL và $3 là boolean; FK/constraint vẫn bảo vệ dữ liệu. Chạy bằng admin ACTIVE hoặc tài khoản kỹ thuật tin cậy. Khi gộp nguyên liệu trong một quy trình dữ liệu mới, hợp nhất ánh xạ/marker trước khi xóa ID cũ; không chạy lại migration từ điển để gộp sau khi đã nạp phân loại mới.

### RPC dị ứng

`recipe_allergy_assessment(p_recipe_id bigint, p_group_ids bigint[] DEFAULT '{}')` trả `excluded` và `unknown_ingredient_ids` dưới quyền RLS người gọi. Nhóm tạm của khách kết hợp với nhóm hồ sơ của người đăng nhập; hạn chế ALLERGY/AVOID theo từng nguyên liệu tiếp tục có hiệu lực. Không nhận ID người dùng từ client.

`match_dishes_v2(p_ingredient_ids, p_include_pantry=false, p_limit=100, p_offset=0, p_allergy_group_ids='{}')` giữ các cột matching cũ và thêm `unknown_allergy_ingredients bigint[]`. Lọc công thức xung đột trước khi chọn công thức đại diện, nên món vẫn có thể xuất hiện với công thức khác phù hợp. Khi lọc dị ứng, nguyên liệu chưa rõ giữ kết quả kèm ID cảnh báo.

`match_dishes` và `match_recipes` giữ chữ ký/cột trả về cũ và áp dụng thêm nhóm dị ứng từ hồ sơ. Chúng chưa có cột cảnh báo; màn hình Sprint 3 cần dùng v2 hoặc RPC assessment khi hiển thị cảnh báo và lựa chọn tạm của khách. Thông báo dùng “không thấy nguyên liệu bạn đã chọn”, không khẳng định “an toàn”.

V2 giữ thuật toán xếp hạng hiện hành, đồng thời coi công thức người dùng thiếu PRIMARY là chưa đủ dữ liệu. Quy tắc ưu tiên dataset khi bằng điểm và đổi thứ tự giữa điểm khớp/tính đầy đủ thuộc phần matching cần chốt nguồn dataset; bộ schema này chưa thêm nhãn dataset hoặc đổi quy tắc đó.

## 4. Cộng đồng

### Cảm xúc

Đổi PK từ `(ma_nd,ma_bai)` sang `(ma_nd,ma_bai,loai_cam_xuc)` theo tiêu chí DB15. Một người có thể có nhiều loại cảm xúc trên cùng bài, nhưng không lặp cùng loại. Miền LIKE/DISLIKE giữ nguyên. API upsert/delete cần dùng đủ bộ ba; không dùng ON CONFLICT cặp cũ. Các hàng cũ và timestamp giữ nguyên. Nếu có FK khác phụ thuộc PK cũ, migration dừng để review thay vì CASCADE xóa quan hệ.

### Bình luận

`binh_luan.parent_id` nullable FK tự tham chiếu. Cha phải PUBLIC và cùng bài khi tạo trả lời. Không được đổi ID, bài hoặc cha sau khi tạo; quy tắc này chặn chu trình và việc chuyển cây, kể cả ghi đồng thời. Hỗ trợ nhiều cấp, chưa áp giới hạn 3 cấp vì mới là đề xuất. Ẩn cha không xóa con; frontend/API dùng `parent_id`, có thể giữ nút thay thế cho cha không còn được phép xem, không trả nội dung cha bị ẩn.

### Bản nháp công thức

Giữ `bai_dang.trang_thai=DRAFT`; bỏ đúng CHECK cũ `bai_dang_type_target` đang chặn nháp thiếu liên kết. CHECK `bai_dang_target` của BE07 tiếp tục bắt buộc liên kết đúng khi PUBLIC. Tiêu đề và nội dung vẫn không được rỗng.

`ban_nhap_cong_thuc(ma_bai,du_lieu jsonb,sua_luc)` giữ form chưa hoàn tất, riêng với dữ liệu công thức đã chuẩn hóa. Chỉ tác giả ACTIVE đọc/ghi. Chỉ cho ghi payload khi bài RECIPE vẫn DRAFT. Việc xuất bản phải kiểm tra payload, lưu công thức/nguyên liệu/bước và cập nhật bài trong cùng transaction; không công khai JSON nháp qua feed. Payload cũ có thể được giữ riêng sau xuất bản, không trở thành dữ liệu công khai.

### Chia sẻ

`luot_chia_se(ma_chia_se,ma_bai,ma_nd,tao_luc)` ghi mỗi thao tác chia sẻ của thành viên ACTIVE trên bài PUBLIC. Chia sẻ nhiều lần là các sự kiện riêng. Không cho giả người chia sẻ; người dùng chỉ xem lịch sử của mình, admin ACTIVE có thể xem để quản trị. Đây là sự kiện bấm chia sẻ, không chứng minh bên ngoài đã nhận được nội dung. Khách vẫn có thể copy URL nhưng bộ schema không ghi sự kiện chia sẻ ẩn danh.

## 5. Quản trị và middleware

Dùng lại USER/ADMIN, `bao_cao`, `nhat_ky_kiem_duyet`, `moderate_content`, `resolve_report`, `set_account_state` và trạng thái ACTIVE/LOCKED. Không thêm OWNER hoặc bảng quản trị trùng chức năng.

Migration thêm chặn UPDATE/DELETE/TRUNCATE nhật ký và restrictive policy đọc chỉ admin ACTIVE; thao tác ẩn nội dung vẫn ghi lịch sử mới. Backend thêm `createActiveAccountMiddleware`: sau xác minh token, đọc hồ sơ hiện tại theo chính user ID đã xác minh, chặn LOCKED bằng 403 và thiếu hồ sơ bằng 409, lỗi đọc bằng 500. Áp dụng trên `/api/me` và POST `/api/posts`; trạng thái không được cache theo JWT. Backend phải được restart/deploy để middleware có hiệu lực. Những endpoint bảo vệ mới cần dùng cùng middleware. Khóa DB không tự thu hồi phiên Supabase Auth; tích hợp Auth Admin ban là phần riêng.

## 6. Kiểm chứng và trạng thái nghiệm thu

Đã kiểm thử trên PostgreSQL local:

- Bundle trên dữ liệu cũ, có tái hiện CHECK bản nháp từ Supabase, giữ nguyên hàng và giá trị tài khoản/công thức/cảm xúc/bình luận/sở thích/yêu thích.
- PK/FK/chống trùng, tự tạo hồ sơ/marker, nhóm đã biết/chưa rõ/đã rà không nhóm, lọc nhóm trước khi chọn công thức, giữ hạn chế trực tiếp.
- Riêng tư và chống giả mạo; policy permissive thêm nhầm; quyền khách, thành viên và admin khóa.
- Nhiều cấp bình luận, chặn khác bài/tự trỏ/đổi cha, nháp không lộ, cảm xúc theo bộ ba, chia sẻ bài công khai và nhật ký bất biến.
- Toàn bộ chuỗi migration riêng lẻ cộng bộ hồi quy `supabase/tests/requirements.sql` trên baseline sạch.
- Lỗi PK cảm xúc khác dự kiến giữa bundle rollback toàn bộ bảng mới, cột cha và thay đổi CHECK; kiểm thử riêng tại `supabase/tests/db15_bundle_atomicity.sql`.
- Backend `npm test`: 85 Vitest + 6 Node tests pass; `npm run lint` pass.

Lệnh test trên database trống dùng một lần:

```sh
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/db15_remaining.sql
```

Chưa thể coi phần còn lại của DB15 đã nghiệm thu Supabase cho tới khi chạy bundle, kiểm tra quyền thực tế, triển khai middleware và bàn giao contract. Giao diện/HTTP endpoint mới cho hồ sơ, dị ứng, bình luận, bản nháp và chia sẻ thuộc các task ứng dụng; bộ này cung cấp nền database và RPC, chưa tạo các màn hình hoặc endpoint đó.

## 7. Bảo mật và dictionary sau DB15

Xem [data dictionary v2](data-dictionary-v2.md) và [tham chiếu cột/ràng buộc](data-dictionary-v2-reference.md). Migration tiếp theo `202611290001_schema_v2_security.sql` bật RLS theo danh sách bảng v2 (gồm audit gộp nguyên liệu) và khóa metadata nguồn/rà soát đối với người dùng thường, kể cả tác giả công thức. Chạy sau bundle DB15; migration này không nằm trong bundle 003–005. TV4 chưa xác nhận dictionary dùng được; mẫu ghi nhận và các mục cần kiểm tra nằm cuối dictionary.

## 8. DB17: RLS cộng đồng và khóa/mở khóa (30/11/2026)

Chạy một lần `supabase/migrations/202611300001_db17_community_security.sql` sau các migration hiện có, gồm DB15d/DB15e và `202611290001_schema_v2_security.sql`. Script chạy trong transaction, dùng lại bốn bảng `bao_cao`, `nhat_ky_kiem_duyet`, `cam_xuc`, `binh_luan`. `apply.sql` dành cho baseline sạch đã bao gồm cả hai migration bảo mật; không chạy lại toàn bộ trên database đã nâng cấp.

| Đối tượng | Quyền |
|---|---|
| Báo cáo | Thành viên ACTIVE tạo dưới danh tính của mình, xem báo cáo của mình chưa ẩn. Admin ACTIVE xem tất cả, xử lý và ẩn; không xóa vật lý. |
| Nhật ký | Chỉ admin ACTIVE đọc qua JWT. Không cho client ghi; trigger ghi từ thao tác kiểm duyệt. UPDATE/DELETE/TRUNCATE bị chặn, kể cả SQL tin cậy. |
| Cảm xúc | Khách đọc trên bài PUBLIC. Thành viên ACTIVE ghi trên bài PUBLIC và chỉ sửa/xóa cảm xúc của mình; có thể bỏ cảm xúc của mình sau khi bài bị ẩn. |
| Bình luận | Khách đọc bình luận PUBLIC trên bài PUBLIC. Thành viên ACTIVE tạo/sửa bình luận của mình; admin chỉ ẩn nội dung người khác theo RPC hiện có. Xóa bằng trạng thái DELETED, không DELETE. |

Các policy restrictive giới hạn cả khi tồn tại policy permissive cũ mở rộng quyền. Tài khoản LOCKED chỉ còn quyền đọc công khai. `service_role` bỏ qua RLS; trigger giữ báo cáo và nhật ký vẫn áp dụng.

`hide_report(report_id bigint, reason text)` dành cho admin ACTIVE, yêu cầu lý do khác rỗng. RPC đặt `bao_cao.an_luc` bằng giờ database; giữ nguyên `trang_thai` PENDING/RESOLVED/DISMISSED và toàn bộ thông tin xử lý. Báo cáo đã ẩn biến mất khỏi kết quả của người báo cáo, admin vẫn xem được. Mỗi lần ẩn ghi sự kiện `bao_cao` với `trang_thai_sau='HIDDEN'`; HIDDEN ở đây là trạng thái hiển thị trong nhật ký, không phải giá trị của `bao_cao.trang_thai`. Không mở lại hoặc ẩn lặp; không tìm thấy/chỉ còn bản đã ẩn trả SQLSTATE P0002. Admin vẫn có thể xử lý báo cáo PENDING đã ẩn.

Backend dùng `createUserClient` hiện có với JWT quản trị viên đã xác minh, rồi gọi RPC; không nhận mã người thực hiện từ request:

```js
const client = createUserClient(verifiedAdminAccessToken);
const { error } = await client.rpc('set_account_state', {
  user_id: targetUserId,
  new_state: 'LOCKED', // 'ACTIVE' để mở khóa
  reason: moderationReason,
});
if (error) throw error;
// Ẩn báo cáo: client.rpc('hide_report', { report_id: reportId, reason });
```

`set_account_state(user_id uuid, new_state text, reason text)` giữ nguyên chữ ký, SECURITY INVOKER; chỉ admin ACTIVE gọi được. Chặn tự khóa, trạng thái sai/lý do rỗng (22023), tài khoản không tồn tại (P0002), thiếu quyền (42501). Khóa/mở khóa thực sự đổi trạng thái sẽ ghi người thực hiện, vai trò, trước/sau và lý do vào nhật ký; gọi lại cùng trạng thái không tạo sự kiện đổi trạng thái. RPC không cấp quyền quản trị chỉ dựa trên service key không có JWT admin. Đây là khóa tài khoản ứng dụng; không gọi Supabase Auth Admin ban. DB17 chưa thêm HTTP endpoint hoặc giao diện quản trị.

Kiểm thử local: `cd backend && npx vitest run tests/db17-community-security.test.js` hoặc trên PostgreSQL trống dùng một lần: `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/db17_community_security.sql`. Bộ này chạy lại DB15 và schema-v2, rồi kiểm tra phân quyền, chống giả mạo, ẩn báo cáo giữ quyết định/nhật ký, chặn xóa/truncate và khóa/mở khóa qua role authenticated với JWT admin. Chưa áp dụng migration lên Supabase hosted.
