# Kiểm toán schema Sprint 3 (10/12/2026)

Project: `zccymzcmljwqurdgfvul`. Nguồn: Supabase MCP chỉ đọc `pg_catalog`, `information_schema` và [manifest máy đọc được, commit archive cố định](https://github.com/24120025TQGBao/NMCNPM-Lab/blob/fda2058afbd3b0d1f384ce6dd138c7b37d8896c3/docs/sprint3-hosted-schema-manifest.json). Database chung không bị sửa.

| Hạng mục | Database thật | Repo trước đợt tích hợp | Quyết định |
|---|---|---|---|
| Migration history | 0 version dù schema/data đã có | Migration Sprint 1–3 và nhánh `origin/db` trùng `202611300001` | Lưu SQL cũ trong `supabase/legacy-migrations/`; baseline `202612100001` dựng schema hiện tại, chỉ đánh dấu applied trên DB thật sau preflight/PO duyệt. |
| Relations | 47 table/view/sequence `public` + `app_private`; trong đó DB20 `app_private.du_lieu_tho` | Fixture + `apply.sql` + DB15–17 thiếu các API/catalog RPC và `han_che_an_uong` | Baseline từ catalog thật; không tái chạy migration cũ lên DB thật. |
| Cột | 151 cột `public` trong `information_schema`, 19 cột bảng private; 161 cột bảng thực theo `pg_attribute` | Bản ghép fixture/DB15–17 có 156 cột public; thêm `ho_so_an_uong`, `di_ung_ho_so`, `han_che_nguyen_lieu`, `cam_xuc.loai_cam_xuc` nhưng thiếu `han_che_an_uong` | Canonical `han_che_an_uong`; BE13 thêm hồ sơ và RPC, Like/Dislike thêm cột sau. |
| Constraint/index | 161 constraint public (2 là constraint trigger), 9 private; 61 index public, 4 private | Có nhiều check/FK khác với hosted do fixture giản lược | Baseline giữ định nghĩa catalog, gồm FK/check/unique và trigger. |
| RLS | 224 policy public, 2 private; bảng DB20 bật và force RLS | 240 policy trên fixture+DB15–17; chênh chủ yếu ở bảng hồ sơ/hạn chế cũ/mới | Baseline giữ policy thật, BE13 chỉ thêm RLS cho hồ sơ mới. |
| Function/trigger | 49 function, 34 trigger thực qua `pg_get_triggerdef` (32 trong `information_schema`) | Bản ghép chỉ 38 function; thiếu 11 API/catalog RPC; có một helper không còn trên hosted | Baseline giữ toàn bộ function hiện có và ACL; D2, Like/Dislike, D4 là migration delta. |
| BE13 | Không có `ho_so_an_uong` và ba RPC; `han_che_an_uong` có, hiện 0 hàng | BE13 cũ gọi `di_ung_ho_so` và `han_che_nguyen_lieu` vốn không có trên hosted | Migration mới không đụng hàng hạn chế cũ; `replace_own_allergies` dùng canonical table, transaction và khóa hồ sơ. |
| DB20/DA05 | 10 raw rows, 10 URL, 0 `giay_phep` | Tài liệu nhánh crawler ghi 5 URL và `giay_phep: null` | Bảng tồn tại; QA cần kiểm tra nguồn, giấy phép và tiêu chí DA05/DB20 trước nghiệm thu. |

Baseline được thử trên Supabase Postgres local 17.12 với 29 table, 49 function, 168 constraint thông thường, 226 policy và 34 trigger. Hai constraint trigger trong catalog được tạo bằng `CREATE CONSTRAINT TRIGGER` riêng. [Script kiểm toán](../supabase/tests/audit_hosted_baseline.py) so sánh 11 nhóm object/quyền với manifest: **PASS toàn bộ** (47 relation, 161 thuộc tính bảng, 170 constraint, 65 index, 226 policy, 34 trigger, 49 function/định nghĩa/ACL, 17 sequence ACL, 81 nhóm grant public và 6 grant private). Script chuẩn hóa CRLF thân hàm, thứ tự ACL và một cách in ngoặc dư ở PostgreSQL 17.11/17.12; không bỏ qua khác biệt tên, quyền hoặc biểu thức khác. Chuỗi `002`–`006` và E2E JWT/local đã PASS. Diff độc lập bằng `pg_dump --schema-only` của database thật **chưa chạy được** vì thiếu kết nối backup chỉ đọc đầy đủ; kết quả catalog không thay thế gate này.

## Gate theo Jira

- KAN-280 DB19: To Do; cần báo cáo nạp dữ liệu mới, số hàng/lỗi và trường nguồn. Không gộp việc này vào migration schema.
- KAN-295 DB20: In Review; bảng private đã tồn tại nhưng AC ghi crawler, chuẩn hóa và không lộ qua API còn cần test API/JWT.
- KAN-281 DA05: In Review; raw rows có URL và timestamp, nhưng quyền/giấy phép nguồn chưa rõ; không crawl thêm trên DB chung.
- KAN-287 QA07: To Do trên Jira; đã đối chiếu 15 món thật bằng oracle trọng số độc lập qua GET API chỉ đọc, 15/15 PASS. Cần QA owner xác nhận bằng chứng và test tie-break trên migration mới trước khi đổi trạng thái.
- KAN-288 QA08: To Do; chờ QA08a và INT03, chạy regression/auth/report/reaction thật.
- KAN-289 QA09: In Progress; frontend có test adapter, phiên, cảnh báo dị ứng, guard; suite hiện PASS 516/516, CI còn cần xác nhận sau commit mới.

Các URL Jira ở trên chỉ là key tham chiếu; domain chính xác lấy từ kết nối Atlassian khi xem issue. Không chuyển trạng thái ticket chỉ từ kiểm thử local.
