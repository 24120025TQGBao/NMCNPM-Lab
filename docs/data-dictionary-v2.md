# Data dictionary v2 và quyền truy cập

Các điều chỉnh thiết kế ngày 02–03/12/2026 được ghi riêng trong [nhật ký thay đổi CSDL](thay-doi-csdl-2026-12-03.md), kèm trạng thái triển khai đã xác nhận. Nội dung bên dưới là bản tham chiếu v2 trước các điều chỉnh đó.

Cập nhật 29/11/2026 cho nhóm backend, frontend và TV4. Phụ thuộc DB15. Trạng thái: bản bàn giao để TV4 kiểm tra; **chưa có xác nhận dùng được của TV4**. Schema tham chiếu gồm fixture Sprint 2 và các migration đến `202611290001_schema_v2_security.sql`; DB15a đã có xác nhận triển khai theo [bàn giao DB15](db15-remaining-handoff.md), các phần tiếp theo vẫn cần đối chiếu database chung.

[Tham chiếu đầy đủ 30 bảng](data-dictionary-v2-reference.md) ghi từng cột, kiểu PostgreSQL, NULL, mặc định, cột sinh tự động, PK/FK, CHECK, UNIQUE và index. File này được sinh từ schema local để tránh chép sai tên cột; chạy lại bằng `node supabase/tools/export_v2_dictionary.mjs` sau khi đã cài backend dev dependencies. [Đề xuất DB15](db15-schema-v2-proposal.md) chỉ là lịch sử thiết kế; contract bên dưới phản ánh migration hiện có.

## Quy ước dữ liệu

ID tài khoản là UUID của Supabase Auth; các ID nghiệp vụ là bigint. Client JavaScript cần giữ nguyên độ chính xác bigint khi vượt `Number.MAX_SAFE_INTEGER`. Timestamp dùng `timestamptz`; trao đổi qua API bằng ISO 8601 có múi giờ. NULL diễn đạt chưa biết hoặc không áp dụng theo từng cột, không thay bằng chuỗi rỗng, số 0, URL hay giấy phép giả. ID identity thường để database sinh; các bảng BY DEFAULT vẫn cho đường nạp tin cậy cung cấp ID sau khi kiểm tra xung đột và đồng bộ sequence.

RLS giới hạn theo hàng, trigger bảo vệ tác giả/khóa và metadata nguồn. JWT xác định người dùng qua `auth.uid()`; không lấy `ma_nd` do client gửi làm danh tính. USER và ADMIN phải có `trang_thai=ACTIVE` để ghi. LOCKED không được ghi hay xem dữ liệu riêng; vẫn có thể đọc dữ liệu công khai theo policy. `service_role` bỏ qua RLS, chỉ dùng phía server và phải tự kiểm tra quyền của người gọi. Không đặt khóa này trong frontend và không đưa `app_private` vào PostgREST Exposed schemas.

## Các bảng và ý nghĩa nghiệp vụ

| Bảng | Ý nghĩa và quan hệ chính |
|---|---|
| `nguoi_dung` | Hồ sơ tài khoản nối `auth.users`; tên, ảnh, USER/ADMIN, ACTIVE/LOCKED. Auth tạo tài khoản; người dùng không được tự tăng vai trò hoặc đổi trạng thái. |
| `ho_so_an_uong` | Tối đa một hồ sơ cho mỗi tài khoản qua PK/FK `ma_nd`. `ghi_chu_an_uong` nullable, khác trắng khi có, tối đa 2000 ký tự. Trigger tạo hồ sơ cho tài khoản mới; migration nạp hồ sơ cho tài khoản cũ. |
| `so_thich_nguoi_dung` | Tập thuộc tính món người dùng chọn, PK (`ma_nd`,`ma_tt`). |
| `han_che_nguyen_lieu` | Hạn chế nguyên liệu riêng theo ALLERGY/AVOID; cả hai đều loại công thức xung đột khi matching. |
| `mon_yeu_thich` | Mỗi người lưu một lần mỗi món, PK (`ma_nd`,`ma_mon`); chỉ thêm món ACTIVE. |
| `nhom_di_ung` | Danh mục có `slug` duy nhất dạng chữ thường ASCII/số/gạch nối và tên khác trắng. TV4/PO xác nhận taxonomy trước khi nạp. |
| `nguyen_lieu_nhom_di_ung` | Ánh xạ nguyên liệu và nhóm, PK `ma_anh_xa`, cặp nguyên liệu/nhóm duy nhất; có marker nhóm NULL để lưu mức chưa rõ. |
| `di_ung_ho_so` | Nhóm dị ứng riêng của hồ sơ; PK (`ma_nd`,`ma_nhom`), FK tới hồ sơ và danh mục nhóm. |
| `mon_an` | Danh mục món ACTIVE/HIDDEN/DELETED, tên, mô tả, hình và metadata nguồn của bản ghi món. |
| `cong_thuc` | Nhiều công thức cho một món; tác giả nullable với dữ liệu không có tác giả tài khoản. Trạng thái hiển thị tách khỏi COMPLETE/INCOMPLETE và trạng thái rà soát. `thoi_gian_phut` > 0 khi có, đơn vị phút; `servings` integer > 0 hoặc NULL. |
| `ct_nguyen_lieu` | Thành phần công thức: số lượng, đơn vị, ghi chú, `vai_tro_nl` PRIMARY/SECONDARY. PK (`ma_ct`,`ma_nl`) chống lặp nguyên liệu; JSON API dùng `role` để ánh xạ cột này. |
| `buoc_cong_thuc` | Bước thực hiện, PK (`ma_ct`,`stt`), số thứ tự dương. |
| `nguyen_lieu` | Nguyên liệu chuẩn; `ten_khong_dau` do database sinh, `la_gia_vi_co_ban` dùng khi bật nguyên liệu có sẵn. Không ghi trực tiếp cột sinh. |
| `nguyen_lieu_dong_nghia` | Tên đồng nghĩa ánh xạ về ID nguyên liệu chuẩn; dùng `resolve_ingredient`/`search_ingredients` trước khi tạo tên mới. |
| `thuoc_tinh_mon`, `mon_an_thuoc_tinh` | Danh mục nhóm/giá trị và liên kết món với thuộc tính; cũng là đích của sở thích người dùng. |
| `tag`, `mon_an_tag` | Nhãn tìm kiếm và liên kết nhiều nhãn cho món; slug duy nhất. |
| `quan_an` | Quán, địa chỉ, tọa độ và người tạo được lưu ở `ma_chu_so_huu`; cột này không chứng minh quyền sở hữu doanh nghiệp. Metadata nguồn/giờ mở cửa đề xuất trong DB15 chưa được thêm vào migration hiện tại. |
| `thuc_don` | Cặp quán/món và giá bán không âm, thời điểm cập nhật; không tự suy luận tiền tệ khi contract chưa có cột tiền tệ. |
| `bai_dang` | Bài RECIPE/REVIEW, DRAFT/PUBLIC/HIDDEN/DELETED. Nháp có thể thiếu liên kết; PUBLIC phải liên kết đúng công thức hoặc quán theo CHECK. Tiêu đề và nội dung vẫn bắt buộc. |
| `binh_luan` | Bình luận nhiều cấp qua `parent_id`; cha phải PUBLIC và cùng bài khi tạo. Không đổi cha/bài/ID, không xóa cây khi ẩn cha. |
| `ban_nhap_cong_thuc` | Form JSON object chưa chuẩn hóa gắn bài RECIPE DRAFT. Chỉ tác giả ACTIVE đọc/ghi; payload giữ riêng nếu còn sau xuất bản. Không đưa vào feed. |
| `cam_xuc` | LIKE/DISLIKE, PK (`ma_nd`,`ma_bai`,`loai_cam_xuc`). Có thể có hai loại trên một bài; upsert/delete phải dùng đủ ba cột. |
| `luot_chia_se` | Mỗi lần bấm chia sẻ là một sự kiện riêng trên bài PUBLIC, không chứng minh người nhận đã nhận được. Không ghi sự kiện khách trong schema hiện tại. |
| `tep_dinh_kem` | Đường dẫn storage và thứ tự hiển thị; gắn đúng một bài hoặc bình luận. Quyền storage bucket cần cấu hình riêng. |
| `bao_cao` | Báo cáo của người dùng, PENDING → RESOLVED/DISMISSED; giữ người và thời điểm xử lý. DB17 thêm `an_luc timestamptz` nullable để ẩn bằng `hide_report`, giữ nguyên quyết định và nhật ký; admin vẫn xem được. Không xóa cứng. |
| `nhat_ky_kiem_duyet` | Lịch sử kiểm duyệt nối người thực hiện và lưu vai trò tại thời điểm xử lý. Chỉ thêm qua đường tin cậy, chặn UPDATE/DELETE/TRUNCATE. |
| `app_private.du_lieu_tho` | Snapshot crawler HTML/JSON giữ nguyên text; trạng thái CHUA_CHUAN_HOA/DA_CHUAN_HOA/LOI. Không FK trực tiếp tới món công khai. |
| `app_private.ingredient_merge_audit` | Dấu vết gộp ID nguyên liệu, giữ dữ liệu gốc và các hàng phụ thuộc. Bật RLS, không cấp policy truy cập cho khách/thành viên/admin qua client. |

## Nguồn và mức rà soát

`mon_an` và `cong_thuc` có `nguon`, `url_nguon`, `giay_phep`, `ngay_thu_thap`, `trang_thai_du_lieu`. Nguồn công thức độc lập với nguồn món. Bốn trường đầu nullable cho dữ liệu chưa biết; URL khi có phải HTTP/HTTPS. `trang_thai_du_lieu` mặc định CHUA_RA_SOAT và chỉ nhận CHUA_RA_SOAT/CAN_BO_SUNG/DA_RA_SOAT. DA_RA_SOAT không tự cấp phép xuất bản và không khẳng định an toàn dị ứng.

Migration bảo mật ngày 29/11 chỉ cho admin ACTIVE hoặc tiến trình tin cậy ghi các cột nguồn/rà soát. Người dùng vẫn sửa được trường công thức thông thường của mình, gồm `servings`; khi tạo công thức dùng metadata mặc định. Kiểm tra bằng trigger cả trong RPC SECURITY DEFINER. Chưa có cột `loai_nguon`, `do_kho` hoặc `khau_phan`; dùng `servings`, không gửi tên cột đề xuất chưa triển khai.

## Quy ước dị ứng và RPC cho TV4

| `ma_nhom` | `chua_ro` | Ý nghĩa |
|---|---|---|
| NULL | true | Chưa phân loại đầy đủ |
| ID nhóm | false | Ánh xạ đã biết |
| NULL | false | Đã rà, chưa xác định nhóm nào trong taxonomy hiện tại |
| Không có hàng | — | Vẫn chưa rõ |

Mỗi nguyên liệu tối đa một marker NULL; nhóm đã biết vẫn loại công thức ngay cả khi còn marker chưa rõ. Khi nạp phân loại, khóa hàng nguyên liệu và thay tập ánh xạ trong cùng transaction theo [ví dụ DB15](db15-remaining-handoff.md). Nhóm thật và ánh xạ phải do TV4/PO cung cấp.

`recipe_allergy_assessment(p_recipe_id,p_group_ids)` trả `excluded` và `unknown_ingredient_ids`. `match_dishes_v2(p_ingredient_ids,p_include_pantry,p_limit,p_offset,p_allergy_group_ids)` trả thêm `unknown_allergy_ingredients`. Nhóm tạm của khách hợp với nhóm đã lưu của chính người gọi; ALLERGY/AVOID vẫn có hiệu lực. Loại công thức xung đột trước khi chọn đại diện món, kiểm tra cả nguyên liệu phụ và gia vị. Khi lọc dị ứng, thành phần chưa rõ tạo cảnh báo; giao diện dùng “không thấy nguyên liệu bạn đã chọn”, không ghi “an toàn”.

`match_dishes` và `match_recipes` giữ contract cũ, áp dụng nhóm đã lưu nhưng chưa có cột cảnh báo. `public.thong_tin_cong_thuc` là view dùng cho đọc công thức, không phải bảng; đối chiếu quyền view khi triển khai. Contract HTTP hiện có tại [API](api.md); schema mới không tự tạo endpoint hoặc giao diện mới.

## Ma trận quyền

| Dữ liệu | Khách | USER ACTIVE | ADMIN ACTIVE |
|---|---|---|---|
| Danh mục nguyên liệu, thuộc tính, tag, nhóm và ánh xạ | Đọc (liên kết tag theo món ACTIVE) | Đọc | Biên tập |
| Món/công thức/quán | Đọc theo trạng thái công khai | Đọc công khai và dữ liệu sở hữu; sửa công thức/quán do mình tạo | Biên tập món/công thức; quán vẫn theo người tạo |
| Tên/ảnh tài khoản | Không đọc bảng trực tiếp | Chỉ hồ sơ mình | Đọc tài khoản để quản trị; không sửa tên/ảnh người khác |
| Hồ sơ ăn uống, sở thích, hạn chế, yêu thích, dị ứng | Không truy cập | Chỉ dữ liệu mình | Chỉ dữ liệu mình |
| Bài, bình luận | Đọc PUBLIC theo quyền bài | Tạo/sửa nội dung mình, xóa mềm; không đổi tác giả | Đọc để kiểm duyệt; chỉ ẩn nội dung người khác bằng RPC có lý do |
| Bản nháp JSON | Không truy cập | Chỉ tác giả ACTIVE | Chỉ bản nháp mình |
| Cảm xúc | Đọc theo quyền bài | Ghi/xóa cảm xúc mình trên bài PUBLIC | Cùng quy tắc người dùng |
| Chia sẻ | Không truy cập bảng | Tạo trên bài PUBLIC, đọc lịch sử mình; không sửa/xóa sự kiện | Đọc lịch sử để quản trị; tạo dưới danh tính mình |
| Báo cáo | Không truy cập | Gửi/đọc báo cáo mình | Đọc và xử lý qua RPC |
| Nhật ký kiểm duyệt | Không truy cập | Không truy cập | Đọc |
| Dữ liệu thô | Không truy cập | Không truy cập | Đọc/nạp/cập nhật qua SQL nội bộ; không xóa |
| Audit gộp nguyên liệu | Không truy cập | Không truy cập | Không truy cập qua client |

Quyền ghi của bảng con công thức, thực đơn và tệp đính kèm kế thừa điều kiện sở hữu của đối tượng liên quan. Chính sách permissive đi cùng restrictive để policy mở thêm nhầm không nới được giới hạn. Chủ bảng/superuser và BYPASSRLS vẫn là các đường tin cậy; kiểm thử phải `SET ROLE anon/authenticated`, không chạy CRUD dưới postgres rồi kết luận RLS đã đúng.

## Triển khai và kiểm chứng

Trên database chung, áp dụng phần DB15 còn thiếu trước, sau đó chạy một lần `supabase/migrations/202611290001_schema_v2_security.sql`. Migration mới không thay migration cũ/bundle, không xóa dữ liệu và lỗi sẽ rollback cả đợt. Không chạy lại fixture, `apply.sql` hoặc bộ test trên database chung. Chạy `supabase/verify_schema_v2_security.sql` để kiểm kê RLS/policy/trigger; đối chiếu với các file nguồn trước khi xác nhận triển khai.

Trên database trống dùng một lần:

```sh
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/schema_v2_security.sql
npm test --prefix backend
npm run lint --prefix backend
```

Ngày 29/11/2026, bộ SQL đã pass trên PostgreSQL local trong database dùng riêng `schema_v2_security_20261129`; backend pass 86 Vitest và 6 Node tests, lint pass. Chưa áp dụng migration mới lên Supabase chung.

Bộ kiểm thử SQL bao gồm hồi quy DB15, khách/thành viên/admin/admin LOCKED, sửa bài và hồ sơ của chính mình, chặn sửa người khác, chặn tăng quyền/đổi tác giả, metadata nguồn, RPC tạo bài và kiểm duyệt hợp lệ. Có thêm policy permissive mở để xác minh restrictive policy vẫn chặn. Vitest chạy bộ SQL này bằng PGlite trong CI; kết quả local không thay nghiệm thu Supabase.

## Xác nhận dùng được từ TV4

Trạng thái: **CHỜ TV4**. Chỉ đánh dấu hoàn tất tiêu chí tài liệu sau khi TV4 cung cấp người xác nhận, ngày và bằng chứng review/chạy thử. Phần này là mẫu ghi nhận bàn giao, chưa phải xác nhận.

| Hạng mục TV4 cần kiểm tra | Kết quả hiện tại |
|---|---|
| Đọc được tên cột, kiểu, NULL, mặc định, PK/FK/CHECK và index trong tham chiếu | Chờ TV4 |
| Nạp thử nguồn món/công thức, giữ NULL khi chưa biết giấy phép/ngày; `servings` đúng kiểu | Chờ TV4 |
| Xác nhận taxonomy và cách nạp nhóm đã biết/chưa rõ/đã rà không nhóm | Chờ TV4 |
| Dùng đúng quyền admin ACTIVE/server; raw data giữ trong `app_private` | Chờ TV4 |
| Đọc được kết quả assessment/matching và cảnh báo chưa rõ | Chờ TV4 |
| Đối chiếu schema Supabase sau DB15 và migration bảo mật | Chờ triển khai và TV4 |

Người xác nhận: … · Ngày: … · Phiên bản/commit: … · Link bằng chứng hoặc nội dung xác nhận: … · Vướng mắc còn lại: …
