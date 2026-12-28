# Đề xuất thiết kế schema v2 cho DB15

Ngày lập: 28/11/2026. Trạng thái: bản nháp để review, chưa phải schema đóng băng hay migration đã triển khai.

DB15 bổ sung cấu trúc còn thiếu cho món, công thức, hồ sơ ăn uống, nhóm dị ứng, bình luận và nguồn quán. Thiết kế dùng lại các bảng hiện có trên Supabase, giữ ID và dữ liệu Sprint 2. Phạm vi và ngày đóng băng mới cần PO xác nhận trước khi triển khai lên database chung, theo tiêu chí DB15.

## 1. Cơ sở và phạm vi

Nguồn yêu cầu là task DB15, file `sprint3-decisions.md` do TV1 cập nhật ngày 27/11/2026 và kết quả truy vấn cột/constraint Supabase người phụ trách cung cấp ngày 28/11/2026. Các kiểu, tên cột và miền giá trị dưới đây là đề xuất kỹ thuật, trừ nơi ghi rõ quyết định đã chốt.

| Phần | Hiện trạng và hướng xử lý |
|---|---|
| Món và công thức | Có `mon_an`, `cong_thuc`, `ct_nguyen_lieu`, `buoc_cong_thuc`; bổ sung metadata nguồn |
| Vai trò nguyên liệu | Có `ct_nguyen_lieu.vai_tro_nl`; dùng lại PRIMARY/SECONDARY, không thêm cột `role` trùng nghĩa |
| Hồ sơ tài khoản | Có `nguoi_dung`; giữ Supabase Auth và vai trò USER/ADMIN |
| Sở thích và yêu thích | Có `so_thich_nguoi_dung`, `mon_yeu_thich`; giữ các quan hệ hiện có |
| Hạn chế nguyên liệu | Có `han_che_nguyen_lieu`, loại ALLERGY/AVOID; giữ và kết hợp với nhóm dị ứng mới |
| Cộng đồng | Có bài đăng, cảm xúc và bình luận; bổ sung cha của bình luận |
| Quản trị | Có `bao_cao`, `nhat_ky_kiem_duyet`; rà quyền/RPC trước khi đề xuất cấu trúc mới |
| Quán | Có `quan_an`, `thuc_don`; dữ liệu quán chưa có theo xác nhận của người phụ trách; không tạo lại bảng |
| DB20 | Có `app_private.du_lieu_tho`; giữ tách biệt với dữ liệu chuẩn hóa, không tạo FK trực tiếp tới món công khai |

DB15 không tạo lại bảng dữ liệu thô, không nạp dữ liệu quán, không triển khai crawler hoặc giao diện. Các thay đổi API ở mục 7 là yêu cầu phối hợp khi triển khai, chưa phải contract đã áp dụng.

## 2. Metadata nguồn của món và công thức

Đề xuất thêm cùng bộ cột vào `mon_an` và `cong_thuc` để đáp ứng task gốc. Metadata trên món mô tả nguồn của bản ghi món; metadata trên công thức mô tả chính công thức đó. Không tự sao chép nguồn món sang mọi công thức vì một món có thể có nhiều công thức từ nhiều nguồn.

| Cột đề xuất | Kiểu | Quy tắc |
|---|---|---|
| `nguon` | text, nullable | Tên/mã nguồn; nếu có phải khác rỗng |
| `url_nguon` | text, nullable | URL HTTP/HTTPS; không bịa URL cho dữ liệu nhập tay |
| `giay_phep` | text, nullable | Tên, nội dung hoặc URL giấy phép; NULL nghĩa là chưa biết |
| `ngay_thu_thap` | timestamptz, nullable | Thời điểm thu thập thực tế; không mặc định thời điểm migration cho dữ liệu cũ |
| `trang_thai_du_lieu` | text, NOT NULL, DEFAULT `CHUA_RA_SOAT` | Đề xuất CHECK: CHUA_RA_SOAT, CAN_BO_SUNG, DA_RA_SOAT |
| `loai_nguon` | text, nullable | Đề xuất CHECK: DATASET, NGUOI_DUNG, NHAP_TAY; phục vụ ưu tiên dataset khi bằng điểm |

`trang_thai_du_lieu` biểu diễn mức rà soát dữ liệu, độc lập với trạng thái hiển thị ACTIVE/HIDDEN/DELETED và độ đầy đủ nguyên liệu COMPLETE/INCOMPLETE. DA08 vẫn dùng trạng thái xử lý của DB20; không thay hai trạng thái bằng một cột chung.

Với bản ghi crawler mới, tiến trình chuẩn hóa phải cung cấp nguồn, URL và ngày thu thập; giấy phép chưa biết được giữ NULL và cần review trước công bố. Không tự coi `DA_RA_SOAT` là được phép công bố. Với công thức người dùng, server đặt `loai_nguon=NGUOI_DUNG`, không nhận khai báo DATASET từ client. Backend/tiến trình tin cậy quản lý nguồn và trạng thái rà soát; quyền UPDATE cả hàng không được vô tình cho người dùng đổi các cột này.

Dữ liệu cũ nhận NULL cho metadata chưa biết và CHUA_RA_SOAT cho trạng thái mới; không tự đánh dấu DATASET dựa vào việc thiếu tác giả. Thiết kế này lưu một nguồn chính trên mỗi bản ghi. Nếu cần giữ nhiều nguồn hoặc nhiều phiên bản sau khi gộp công thức, phải chốt thêm bảng nguồn riêng trước migration.

Giữ `cong_thuc.thoi_gian_phut` đang có (NULL hoặc số nguyên > 0). Theo task DB15a được cung cấp sau bản thiết kế ban đầu, PO đã chốt `servings integer` ngày 28/11: NULL cho bản ghi cũ, > 0 khi có giá trị. Không thêm cột `khau_phan` trùng nghĩa. `do_kho text` vẫn chờ PO03. Migration và kết quả kiểm thử DB15a: [bàn giao nguồn dữ liệu và khẩu phần](db15a-provenance-handoff.md).

## 3. Hồ sơ và nhóm dị ứng

### 3.1. Hồ sơ ăn uống

Đề xuất một hồ sơ ăn uống cho mỗi tài khoản, chưa hỗ trợ nhiều hồ sơ gia đình. Không sao chép tên, ảnh, vai trò hoặc mật khẩu sang bảng mới.

| Bảng đề xuất | Cột và ràng buộc |
|---|---|
| `ho_so_an_uong` | `ma_nd uuid` PK, FK → `nguoi_dung.ma_nd` ON DELETE CASCADE; `tao_luc timestamptz NOT NULL DEFAULT now()`; `sua_luc timestamptz NOT NULL DEFAULT now()` do server cập nhật |

Hồ sơ là nơi liên kết nhóm dị ứng. Các trường ăn uống khác chỉ thêm khi có yêu cầu cụ thể; không tự thêm tuổi, cân nặng, bệnh lý hoặc taxonomy chế độ ăn. Sở thích tiếp tục dùng `so_thich_nguoi_dung`. Tạo hồ sơ khi người dùng thiết lập lần đầu; thao tác lưu hồ sơ và nhóm dị ứng chạy cùng transaction.

### 3.2. Danh mục và ánh xạ

| Bảng hoặc cột đề xuất | Cột và ràng buộc |
|---|---|
| `nhom_di_ung` | `ma_nhom bigint` identity PK; `slug text NOT NULL UNIQUE` dạng chữ thường ASCII/số/gạch nối; `ten_nhom text NOT NULL` khác rỗng |
| `nguyen_lieu_nhom_di_ung` | `ma_nl bigint` FK → `nguyen_lieu`; `ma_nhom bigint` FK → `nhom_di_ung`; PK (`ma_nl`, `ma_nhom`) |
| `di_ung_ho_so` | `ma_nd uuid` FK → `ho_so_an_uong.ma_nd` ON DELETE CASCADE; `ma_nhom bigint` FK → `nhom_di_ung`; PK (`ma_nd`, `ma_nhom`) |
| `nguyen_lieu.da_ra_soat_di_ung` | boolean NOT NULL DEFAULT false; true chỉ khi người biên tập đã rà danh sách nhóm của nguyên liệu |

Một nguyên liệu có thể thuộc nhiều nhóm. Giữ FK mặc định RESTRICT/NO ACTION khi xóa nguyên liệu hoặc nhóm còn được tham chiếu để tránh âm thầm mất hạn chế. Index bổ sung (`ma_nhom`, `ma_nl`) cho ánh xạ; (`ma_nhom`, `ma_nd`) cho liên kết hồ sơ nếu cần tra ngược. PK đã phục vụ lấy nhóm theo nguyên liệu/hồ sơ.

Ý nghĩa phân loại:

- `da_ra_soat_di_ung=false`: nhóm còn chưa được xác định đầy đủ, kể cả khi đã có một số ánh xạ.
- `da_ra_soat_di_ung=true` và không có ánh xạ: đã rà và chưa xác định thuộc nhóm nào trong danh mục hiện hành; không có nghĩa an toàn tuyệt đối.
- Ánh xạ đã biết luôn được áp dụng, kể cả khi cờ rà soát còn false.

Khi sửa thành phần/ánh xạ hoặc cập nhật taxonomy ảnh hưởng kết luận cũ, người biên tập phải đặt lại trạng thái rà soát phù hợp trong cùng transaction. Mặc định dữ liệu cũ là chưa rà; không suy ra nhóm từ tên, không seed danh mục y khoa từ ví dụ trong tài liệu quyết định. Danh mục và ánh xạ do người phụ trách dữ liệu xác nhận.

### 3.3. Quy tắc lọc đã chốt và cách áp dụng

Loại công thức chứa nguyên liệu bị hạn chế trực tiếp hoặc thuộc nhóm dị ứng đã chọn, trước khi xếp hạng. Kiểm tra toàn bộ nguyên liệu công thức, gồm cả gia vị và nguyên liệu phụ. Giữ nguyên ALLERGY/AVOID trong `han_che_nguyen_lieu`; không chuyển đổi hoặc xóa các lựa chọn cũ.

Nếu đang lọc dị ứng và còn nguyên liệu chưa rà, giữ công thức trong kết quả nếu không có xung đột đã biết, đồng thời trả danh sách nguyên liệu chưa rõ để cảnh báo. Không ghi “an toàn”; dùng “không thấy nguyên liệu bạn đã chọn” theo quyết định Sprint 3. Áp dụng cho cả hai tab gợi ý.

Khách truyền ID nhóm chọn tạm từ sessionStorage, không ghi hồ sơ. Thành viên lấy nhóm từ hồ sơ theo token; nếu API cho thêm lựa chọn tạm, kết hợp bằng hợp của hai tập để không bỏ qua hạn chế đã lưu. Không nhận `ma_nd` từ client làm căn cứ truy cập hồ sơ.

## 4. Bình luận và bản nháp

### 4.1. Bình luận cha

Thêm `binh_luan.ma_bl_cha bigint NULL`; NULL là bình luận gốc. FK tự tham chiếu tới `binh_luan.ma_bl`, không CASCADE xóa cây. Index (`ma_bai`, `ma_bl_cha`, `tao_luc`, `ma_bl`) phục vụ lấy luồng bình luận.

Constraint/trigger phải bảo đảm cha thuộc cùng bài, không tự trỏ và không tạo chu trình. Đề xuất cha và bài của bình luận không đổi sau khi tạo; quy tắc này cũng tránh việc hai cập nhật đồng thời tạo chu trình. Việc tạo trả lời cần kiểm tra cha còn được phép tương tác, tương tự kiểm tra bài PUBLIC. Bình luận bị ẩn/xóa mềm không làm mất quan hệ của con; API có thể trả nút thay thế cho cha mà không lộ nội dung đã ẩn.

Đã chốt bình luận nhiều cấp; chưa chốt tối đa 3 cấp. Không đưa giới hạn 3 cấp hoặc quy tắc tự đổi cha vào migration khi chưa xác nhận. API trả `parent_id` và frontend xử lý cây; cập nhật contract khi triển khai.

### 4.2. Bản nháp thiếu liên kết

Supabase có cả `bai_dang_target` (cho DRAFT thiếu liên kết) và `bai_dang_type_target` (luôn bắt buộc liên kết). Hai CHECK cùng áp dụng nên hiện không lưu được bản nháp RECIPE thiếu `ma_ct` hoặc REVIEW thiếu `ma_quan`.

Nếu PO xác nhận cần bản nháp thiếu liên kết, đề xuất thay đúng CHECK `bai_dang_type_target` bằng quy tắc nhất quán với `bai_dang_target`. Không xóa hàng loạt CHECK trùng tên/ý nghĩa. Bài PUBLIC vẫn phải có đúng liên kết theo loại. Việc cho phép tiêu đề/nội dung trống là quyết định riêng; thiết kế này giữ ràng buộc nội dung hiện tại.

## 5. Quán và các bảng dùng lại

Thêm `nguon text`, `url_nguon text`, `giay_phep text`, `ngay_thu_thap timestamptz` vào `quan_an`. Kiểm tra chuỗi khác rỗng, URL HTTP/HTTPS, thời gian có múi giờ. Mục 5 của quyết định Sprint 3 yêu cầu mọi bản ghi quán có cả bốn giá trị; cần chốt cách biểu diễn URL/giấy phép cho quán mẫu và quán do người dùng nhập trước khi đặt NOT NULL. Không tạo URL hoặc giấy phép giả để vượt constraint. Nếu thực tế đã có hàng cũ khi triển khai, dừng để biên tập hoặc chốt cách chuyển tiếp, không tự điền metadata.

Đề xuất `quan_an.gio_mo_cua text NULL` để giữ mô tả giờ mở cửa khi có nguồn; chưa hỗ trợ truy vấn “đang mở cửa”. Giữ tọa độ, người tạo và giá trong cấu trúc hiện tại. Không tạo thêm vai trò OWNER; không coi người tạo bản ghi là chủ doanh nghiệp đã được xác minh.

Giữ bảng cảm xúc, sở thích, yêu thích, thực đơn, báo cáo và nhật ký kiểm duyệt. “Chia sẻ” chưa có hành vi được chốt: chia sẻ URL qua trình duyệt chưa cần bảng; chỉ đề xuất bảng khi có yêu cầu đăng lại hoặc lưu thống kê cụ thể.

## 6. Quyền truy cập đề xuất

| Dữ liệu | Khách | Thành viên ACTIVE | Admin ACTIVE và tiến trình tin cậy |
|---|---|---|---|
| Danh mục nhóm và ánh xạ nguyên liệu | Đọc | Đọc | Biên tập |
| Hồ sơ ăn uống và nhóm dị ứng đã lưu | Không truy cập | Chỉ đọc/ghi hồ sơ của mình | Không cấp thêm quyền đọc hồ sơ riêng cho admin trong bản đề xuất này; service role chỉ dùng cho tác vụ backend đã xác thực quyền |
| Trạng thái rà soát, nguồn và loại nguồn | Đọc theo quyền hiển thị của món/công thức | Không tự đổi nhãn rà soát/dataset | Biên tập theo quyền nghiệp vụ |
| Bình luận | Chỉ nội dung được phép công khai | Tạo/sửa nội dung theo quyền hiện tại; không đổi tác giả, bài hoặc cha | Kiểm duyệt theo RPC hiện tại |
| Dữ liệu thô DB20 | Không truy cập | Không truy cập đối với thành viên thường | Giữ quyền nội bộ theo DB20 |

Bật RLS trên bảng mới; áp dụng kiểm tra sở hữu và ACTIVE ở backend lẫn database. Giữ mô hình policy permissive/restrictive của repo. Kiểm soát cột nguồn/nhãn bằng grant cột, trigger hoặc đường ghi tin cậy; RLS theo hàng không tự bảo vệ từng cột. Backend dùng service role phải tự kiểm tra quyền vì role này bỏ qua RLS. Không đưa `app_private` vào Exposed schemas.

## 7. Phối hợp backend và truy vấn

- Dùng `role` trong JSON ánh xạ tới `vai_tro_nl`. Server kiểm tra ít nhất một PRIMARY khi tạo/sửa công thức người dùng, trả HTTP 400 khi thiếu theo quyết định mục 1. Không tự gán PRIMARY cho dữ liệu cũ.
- Với công thức người dùng cũ không có PRIMARY, truy vấn trả chưa đủ dữ liệu và không xếp COOK_NOW. Kiểm tra trong truy vấn tránh cập nhật hàng loạt dữ liệu cũ khi chưa duyệt.
- Cập nhật `match_recipes`, `match_dishes` và đường gợi ý/tìm kiếm có lọc dị ứng để áp dụng nhóm và cảnh báo nhất quán. Bổ sung tham số nhóm tạm cho khách và các trường kết quả cảnh báo; giữ contract cũ hoặc cung cấp phiên bản mới có kế hoạch chuyển đổi rõ ràng.
- Đối sánh theo từng công thức, chọn công thức khớp nhất; bằng điểm ưu tiên `loai_nguon=DATASET`, sau đó khóa ổn định. Hiện `match_dishes` ưu tiên tính đầy đủ trước điểm, cần đổi hoặc xác nhận lại cách hiểu “khớp nhất” với PO trước khi sửa. Chỉ loại công thức bị dị ứng, không loại cả món nếu còn công thức hợp lệ khác.
- API bình luận thêm `parent_id`; giữ kiểm tra JWT, 401/403 và quyền tương tác. Khi triển khai, cập nhật `docs/api.md` cùng backend/frontend theo quy trình thay contract hiện có.

## 8. Các điểm cần chốt

| Điểm cần review | Đề xuất để chốt |
|---|---|
| Nguồn món/công thức | Bộ cột ở mục 2, một nguồn chính mỗi bản ghi; chốt có cần nhiều nguồn không |
| Trạng thái dữ liệu | CHUA_RA_SOAT/CAN_BO_SUNG/DA_RA_SOAT; tách trạng thái hiển thị và xử lý crawler |
| Phân biệt dataset | Thêm `loai_nguon`, chỉ đường ghi tin cậy được gán |
| Hồ sơ | Một hồ sơ ăn uống/tài khoản; thông tin bổ sung chỉ thêm khi có yêu cầu |
| Danh mục dị ứng | Người phụ trách dữ liệu chốt taxonomy và ánh xạ, có trạng thái chưa rà |
| Quán | Chốt URL/giấy phép hợp lệ cho quán mẫu và nhập tay, cùng định dạng giờ mở cửa |
| Bản nháp | Chốt có được thiếu liên kết không; giữ yêu cầu nội dung hiện tại |
| Độ sâu bình luận | Nhiều cấp đã chốt; 3 cấp chưa được duyệt |
| Khẩu phần và độ khó | `servings` đã chốt theo DB15a; độ khó chờ PO03 |
| Chia sẻ | Chốt chia sẻ link, đăng lại hay thống kê; chưa thêm bảng |
| Thứ tự chọn công thức | Chốt quan hệ giữa điểm khớp và tính đầy đủ; bằng điểm ưu tiên dataset |
| Phê duyệt và lịch | Xác nhận phần tác động Sprint 2 và mốc đóng băng mới; không tự ghi PO03/DB15 đã hoàn tất |

## 9. Kế hoạch migration và nghiệm thu

1. Chốt các dòng ở mục 8 và ghi lại phạm vi PO duyệt. Đối chiếu cột, CHECK, FK, index, trigger, RLS, grant và RPC thực tế trước khi viết SQL cuối.
2. Tạo migration mới theo thứ tự phụ thuộc: metadata và taxonomy; hồ sơ và liên kết; bình luận; thay đổi CHECK bản nháp nếu được duyệt; quyền và RPC. Không sửa lại migration đã triển khai để áp dụng thay đổi mới.
3. Chạy trên database thử nghiệm có dữ liệu nền Sprint 2 và toàn bộ migration hiện tại. Giữ số hàng, ID, số lượng nguyên liệu, vai trò, hạn chế và tương tác cũ; cột mới chỉ nhận mặc định đã chốt. Không chạy lại toàn bộ `apply.sql` trên Supabase đang dùng.
4. Kiểm tra FK/chống trùng, quyền khách/thành viên/admin khóa, riêng tư hồ sơ, giả mạo tác giả/nhãn DATASET, lọc dị ứng trực tiếp và theo nhóm, cảnh báo chưa rõ, không bỏ qua gia vị, bình luận khác bài/tự trỏ, và hành vi DRAFT/PUBLIC. Kiểm tra xóa mềm cha không lộ nội dung; so sánh xếp hạng nhiều công thức và ưu tiên dataset khi bằng điểm.
5. Lưu backup và bản kiểm tra trước triển khai. Áp dụng riêng migration được duyệt trên Supabase, kiểm tra lại API/RLS và bàn giao contract cho TV4. Lỗi migration phải rollback transaction; sau khi đã commit không rollback bằng cách tùy tiện xóa bảng chứa dữ liệu mới.

DB15 nghiệm thu bằng migration chạy được trên Supabase, bằng chứng hồi quy và xác nhận phạm vi đóng băng. DB20 nghiệm thu riêng bằng DA05 ghi được, DA08 đọc/đổi trạng thái được và dữ liệu thô không lộ qua API công khai. Bảng dữ liệu thô đã tồn tại không đồng nghĩa hai task đã được nghiệm thu.
