# DA05 / PR #42 — review tích hợp 15/12/2026

Nền: main `e15d0b61eae2ed474a1a7c05001f19c853657573` (#43, chứa tích hợp #49).
Nhánh crawler được merge main, không rebase/force push. Không chạy crawler, check-db,
migration hoặc ghi dữ liệu lên hosted; không thay cấu hình Vercel.

## Nguyên nhân CI và bản sửa

Log run `46402298969`: 13 ca Node test đã chạy nhưng Vitest báo
`No test suite found in file scripts/crawler/tests/crawl.test.mjs`.
File import `node:test`, không đăng ký suite Vitest. `npm test` nay loại thư mục này
khỏi bước Vitest và chạy **tất cả** `scripts/crawler/tests/*.test.mjs` bằng Node,
cùng `src/dishes.test.js`; glob exclude được quote để shell không mở rộng nhầm.
Không bỏ test, không làm yếu assertion. Lint và syntax check nay bao gồm crawler scripts.

Crawler có guard khi import để test trực tiếp parser/URL/body bằng thư viện thật;
đường dẫn entrypoint dùng realpath để hỗ trợ symlink `/tmp` trên macOS.
Lỗi robots/connect được tính vào `failed`; request đầu tiên cũng chờ sau robots.txt.
Check-db xác nhận cả SELECT vì chống trùng cần quyền này, bên cạnh USAGE/INSERT.

## Review toàn bộ phạm vi #42

| Thành phần | Kết quả |
|---|---|
| crawl.mjs | Nguồn cố định, URL canonical bỏ query/hash, không nhận domain khác hoặc credentials. Giữ HTML nguyên bản và URL/time; normalization tách riêng. |
| HTTP | Đọc robots trước, giữ crawl-delay; không theo redirect; dừng 401/403/429/5xx hoặc challenge title; giới hạn timeout/body; 404 được báo và bỏ qua. Không retry để vượt chặn. |
| sources.json / urls.txt | Nguồn Điện Máy Xanh, 10 trang tối đa, giấy phép NULL hợp lệ. Cấu hình này không phải chứng cứ PO duyệt nguồn/điều khoản. |
| DB20 | Chỉ SELECT/INSERT `app_private.du_lieu_tho`, không sửa bảng món/công thức. SQL parameterized; lỗi DB dừng crawler. |
| Chống trùng | Canonical Set trong lượt chạy; SELECT theo `(nguon,url_nguon)` trước INSERT. Chạy lại tuần tự giữ record cũ, không ghi đè nguồn/giấy phép đã biết. |
| check-db.mjs | Chỉ kiểm tra quyền/kết nối; không gọi trong review vì không được phép thao tác hosted. |
| mock-server.mjs | Server fixture localhost độc lập; không được crawler production dùng vì domain cố định. |
| reports/da05-report.json | Bằng chứng lịch sử của tác giả, không coi là báo cáo chạy mới hay xác nhận nghiệm thu hiện tại. |
| README / dependencies | Hướng dẫn cũ giữ lại với gate hiện tại ở đầu; pg/robots-parser/cheerio từ lockfile. |

## Tương thích schema và kiểm thử

Chuỗi migration đang hoạt động có 9 file. DB20 thuộc baseline `202612100001_hosted_baseline.sql`;
8 migration sau không thay bảng raw. Giữ nguyên 9 migration, không tạo migration mới.
Kiểm thử PGlite lấy DDL/check/RLS/grant DB20 trực tiếp từ baseline và câu SELECT/INSERT
từ crawler: HTML/nguồn/URL/time giữ nguyên, `CHUA_CHUAN_HOA` mặc định, NULL license,
service-role ghi/đọc, normalization đổi trạng thái, guest bị từ chối, non-admin không
đọc/ghi, admin đọc được. Đây là test projection DB20 với identity admin giả lập,
không phải rehearsal toàn bộ migration trên hosted hoặc chứng cứ PostgREST hosted.

Giữ 13 ca ban đầu và thêm 8 ca CLI: redirect, non-HTML, rỗng, challenge, network,
DB connect, body quá lớn, seed canonical trùng. Thêm 4 ca dùng thư viện thật:
URL/HTML discovery, robots/crawl-delay, giấy phép, stream/UTF-8/size limit.
Các subprocess dùng HTTP/PG mocks và URL DB giả; không truy cập nguồn thật/hosted.

Kết quả local trên bản sửa: backend **475 Vitest + 35 Node PASS, 0 skip**
(35 gồm 10 ca dishes và 25 ca crawler); frontend **536 PASS**. Lint backend/frontend,
build frontend và backend syntax **83 file PASS**. Frontend còn 4 cảnh báo lint
cũ và cảnh báo kích thước bundle. CI remote phải được đối chiếu theo SHA bản sửa,
không dùng kết quả local thay cho CI hoặc nghiệm thu hosted.

## Gate còn lại trước merge/nghiệm thu

- [DA05 KAN-281](https://nmcnpm1661.atlassian.net/browse/KAN-281): Châu cung cấp
  bằng chứng đã đọc robots/điều khoản và PO duyệt nguồn. NULL giấy phép không cản nghiệm thu.
- [DB20 KAN-295](https://nmcnpm1661.atlassian.net/browse/KAN-295): Bảo xác nhận
  tài khoản kỹ thuật có quyền thực tế, crawler ghi raw, bước chuẩn hóa đọc/đổi trạng thái,
  bảng không lộ qua API công khai. DB15a–e và DB16 vẫn In Review trên Jira tại lúc kiểm tra.
- Chỉ một crawler writer được phép chạy tại một thời điểm. Baseline không có UNIQUE
  `(nguon,url_nguon)`: SELECT→INSERT chưa bảo đảm chống trùng giữa nhiều process.
  Nếu cần nhiều writer, phải có thiết kế/owner DB review; không tự sửa schema hosted.
- Báo cáo mặc định bị ghi đè: Bảo/Châu đặt `CRAWLER_REPORT_FILE` riêng cho từng lượt và
  giữ báo cáo số lượng/lỗi; không coi lượt dry-run là dữ liệu đã lưu.

Giữ #42 mở đến khi có các xác nhận nghiệp vụ/database trên. Không thay status Jira.
