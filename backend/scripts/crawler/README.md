
# DA05 — Crawler dữ liệu công thức nấu ăn

> Review tích hợp 15/12/2026: xem [kết quả review và gate còn lại](../../../docs/da05-integration-review-2026-12-15.md).
> Chỉ Bảo thao tác database hosted. Không chạy các lệnh crawl/check-db bên dưới trên hosted
> trước khi owner xác nhận DB20, dependency schema và PO duyệt nguồn/điều khoản.
> Giấy phép chưa xác định được phép NULL; đây không phải blocker độc lập.
> CI chạy toàn bộ Node tests của crawler qua `npm test`, tách khỏi Vitest.

**Dự án:** Hôm nay ăn gì? (NMCNPM-Lab)  
**Nguồn:** Điện Máy Xanh — https://www.dienmayxanh.com/vao-bep  
**Đích lưu trữ:** PostgreSQL/Supabase, `app_private.du_lieu_tho` (DB20)

## 1. Phạm vi

DA05 triển khai crawler thu thập dữ liệu HTML thô từ chuyên mục Vào bếp của Điện Máy Xanh.

Các chức năng:

- Đọc URL ban đầu từ `urls.txt`.
- Kiểm tra `robots.txt` trước khi crawl.
- Tải HTML của các bài viết.
- Tự động khám phá thêm URL công thức.
- Lưu HTML thô vào DB20.
- Bỏ qua URL đã tồn tại trong DB20.
- Xuất báo cáo số lượng và lỗi.

DA05 chỉ thu thập dữ liệu thô, không phân tích nguyên liệu, định lượng hoặc các bước chế biến.

Việc chuẩn hóa dữ liệu thuộc công đoạn DA08.

## 2. Cấu trúc thư mục

```text
backend/
├── .env
├── package.json
├── package-lock.json
└── scripts/
    └── crawler/
        ├── README.md
        ├── crawl.mjs
        ├── check-db.mjs
        ├── sources.json
        ├── urls.txt
        ├── tests/
        │   └── crawl.test.mjs
        └── reports/
            └── da05-report.json
```

Chức năng các file:

| File | Chức năng |
|---|---|
| `crawl.mjs` | Chương trình crawler chính |
| `check-db.mjs` | Kiểm tra kết nối và quyền DB20 |
| `sources.json` | Cấu hình nguồn thu thập |
| `urls.txt` | Danh sách URL ban đầu |
| `crawl.test.mjs` | Bộ test tự động bằng mock |
| `da05-report.json` | Báo cáo mỗi lượt chạy |

## 3. Cài đặt và cấu hình

Yêu cầu:

- Node.js 20 trở lên, khuyến nghị Node.js 22.
- npm.
- PostgreSQL/Supabase đã triển khai DB20.
- Quyền SELECT và INSERT vào `app_private.du_lieu_tho`.

Tất cả lệnh được chạy từ thư mục `backend`.

### 3.1. Cài đặt dependencies

```powershell
npm install
```

Các thư viện crawler sử dụng:

- `pg`
- `robots-parser`
- `cheerio`
- `dotenv`

Nếu project chưa có các thư viện này:

```powershell
npm install pg robots-parser cheerio dotenv
```

### 3.2. Cấu hình môi trường

Trong `backend/.env`, khai báo:

```dotenv
CRAWLER_DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
CRAWLER_SOURCES_FILE=./scripts/crawler/sources.json
CRAWLER_REPORT_FILE=./scripts/crawler/reports/da05-report.json
CRAWLER_USER_AGENT=HomNayAnGi-Crawler/1.0
CRAWLER_TIMEOUT_MS=20000
CRAWLER_MAX_BYTES=5000000
CRAWLER_MIN_DELAY_MS=3000
```

Giải thích:

| Biến | Ý nghĩa |
|---|---|
| `CRAWLER_DATABASE_URL` | Chuỗi kết nối PostgreSQL |
| `CRAWLER_SOURCES_FILE` | Đường dẫn file cấu hình nguồn |
| `CRAWLER_REPORT_FILE` | Đường dẫn báo cáo JSON |
| `CRAWLER_USER_AGENT` | User-Agent của crawler |
| `CRAWLER_TIMEOUT_MS` | Thời gian chờ HTTP tối đa |
| `CRAWLER_MAX_BYTES` | Kích thước phản hồi tối đa |
| `CRAWLER_MIN_DELAY_MS` | Khoảng cách tối thiểu giữa các request |

Không commit `.env`, mật khẩu database hoặc Supabase service role key lên GitHub.

## 4. Cấu hình nguồn

File: `scripts/crawler/sources.json`

```json
{
  "nguon": "DIENMAYXANH_VAO_BEP",
  "base_url": "https://www.dienmayxanh.com",
  "seed_file": "./scripts/crawler/urls.txt",
  "max_pages": 10,
  "giay_phep": null
}
```

Ý nghĩa:

- `nguon`: mã nguồn dữ liệu.
- `base_url`: tên miền được phép crawl.
- `seed_file`: file chứa URL ban đầu.
- `max_pages`: số URL tối đa xử lý trong một lượt, từ 1 đến 200.
- `giay_phep`: thông tin giấy phép nếu có; `null` khi chưa có giá trị cụ thể.

`giay_phep: null` không đồng nghĩa với việc được tự do tái sử dụng nội dung.

### Danh sách URL ban đầu

File: `scripts/crawler/urls.txt`

Mỗi dòng chứa một URL:

```text
https://www.dienmayxanh.com/vao-bep/cach-lam-ga-rang-gung-ngon-chuan-vi-don-gian-de-lam-12209
https://www.dienmayxanh.com/vao-bep/cach-lam-suon-rim-nuoc-mam-dam-da-ngon-mieng-de-lam-tai-nha-10314
```

Crawler chỉ nhận các URL bài viết thuộc tên miền Điện Máy Xanh, đường dẫn `/vao-bep/` và có mã bài viết 4–6 chữ số.

Các dòng trống hoặc dòng bắt đầu bằng `#` sẽ được bỏ qua.

## 5. Hướng dẫn chạy crawler

### 5.1. Kiểm tra cú pháp

```powershell
node --check scripts/crawler/crawl.mjs
```

### 5.2. Kiểm tra kết nối DB20

```powershell
node scripts/crawler/check-db.mjs
```

Lệnh này kiểm tra khả năng kết nối và quyền truy cập DB20, không thực hiện crawl.

### 5.3. Dry-run

```powershell
node scripts/crawler/crawl.mjs --dry-run
```

Chương trình tải HTML và ghi báo cáo nhưng không ghi DB20.

### 5.4. Khám phá URL, không ghi DB

```powershell
node scripts/crawler/crawl.mjs --discover-only
```

Crawler tìm thêm URL từ HTML và lưu danh sách vào báo cáo.

### 5.5. Khám phá và tải thử

```powershell
node scripts/crawler/crawl.mjs --discover --dry-run
```

Crawler tải các URL ban đầu và tiếp tục truy cập URL mới được phát hiện trong giới hạn `max_pages`.

Không INSERT dữ liệu.

### 5.6. Crawl và lưu dữ liệu thật

Chỉ crawl URL ban đầu:

```powershell
node scripts/crawler/crawl.mjs
```

Vừa crawl vừa khám phá URL mới:

```powershell
node scripts/crawler/crawl.mjs --discover
```

Hai lệnh trên thực sự ghi dữ liệu vào database được cấu hình trong `CRAWLER_DATABASE_URL`.

## 6. Quy trình hoạt động

Crawler thực hiện tuần tự:

1. Đọc và kiểm tra cấu hình nguồn.
2. Đọc URL từ `urls.txt` và loại bỏ URL trùng trong hàng đợi.
3. Tải và kiểm tra `robots.txt`.
4. Kiểm tra quyền truy cập từng URL theo robots.
5. Gửi HTTP GET với giới hạn tốc độ.
6. Kiểm tra HTTP status, content-type, kích thước HTML và trang chặn.
7. Kiểm tra URL đã có trong DB20 hay chưa.
8. INSERT HTML thô nếu URL chưa tồn tại.
9. Nếu bật `--discover`, tìm các URL bài viết mới.
10. Xuất báo cáo JSON.

### Cơ chế chống trùng

Crawler truy vấn:

```sql
SELECT id
FROM app_private.du_lieu_tho
WHERE nguon = $1
  AND url_nguon = $2
LIMIT 1;
```

Nếu URL đã tồn tại:

```text
SKIPPED_EXISTING
```

Nếu URL chưa tồn tại:

```text
SAVED
```

Crawler không tạo thêm bản ghi cho URL đã có.

Cơ chế SELECT rồi INSERT phù hợp với một crawler chạy tuần tự. Nó chưa bảo đảm chống trùng khi nhiều crawler chạy đồng thời.

## 7. Lưu dữ liệu vào DB20

Bảng đích:

```sql
app_private.du_lieu_tho
```

Các trường:

| Trường | Giá trị |
|---|---|
| `nguon` | `DIENMAYXANH_VAO_BEP` |
| `url_nguon` | URL của bài viết |
| `loai_noi_dung` | `HTML` |
| `noi_dung_tho` | HTML nguyên bản |
| `ngay_thu_thap` | Thời gian thu thập |
| `trang_thai_xu_ly` | `CHUA_CHUAN_HOA` |
| `giay_phep` | Thông tin giấy phép hoặc NULL |

DA05 không ghi vào bảng `mon_an`, `cong_thuc`, `nguyen_lieu` hoặc `buoc_cong_thuc`.

### Kiểm tra dữ liệu

Chạy trong Supabase SQL Editor:

```sql
SELECT
  COUNT(*) AS tong_ban_ghi,
  COUNT(DISTINCT url_nguon) AS so_url_khac_nhau,
  COUNT(*) FILTER (
    WHERE loai_noi_dung = 'HTML'
      AND length(noi_dung_tho) > 0
      AND ngay_thu_thap IS NOT NULL
      AND trang_thai_xu_ly = 'CHUA_CHUAN_HOA'
  ) AS so_ban_ghi_hop_le
FROM app_private.du_lieu_tho
WHERE nguon = 'DIENMAYXANH_VAO_BEP';
```

Kết quả thực tế đã kiểm tra ngày 30/11/2026:

| tong_ban_ghi | so_url_khac_nhau | so_ban_ghi_hop_le |
|---:|---:|---:|
| 10 | 10 | 10 |

## 8. Báo cáo

File mặc định:

```text
scripts/crawler/reports/da05-report.json
```

Báo cáo có các trường:

- `started_at`: thời gian bắt đầu.
- `finished_at`: thời gian kết thúc.
- `source`: mã nguồn.
- `dry_run`: có chạy thử hay không.
- `discover`: có khám phá URL hay không.
- `counts`: số liệu thống kê.
- `saved_urls`: URL đã lưu và ID bản ghi.
- `discovered_urls`: các URL mới phát hiện.
- `errors`: danh sách lỗi.
- `stop_reason`: nguyên nhân dừng nếu có.

Các trường trong `counts`:

| Trường | Ý nghĩa |
|---|---|
| `seed_urls` | Số URL ban đầu |
| `discovered_new` | Số URL mới tìm được |
| `attempted` | Số request bài viết |
| `saved` | Số bản ghi INSERT thành công |
| `preview_ok` | Số trang tải thành công trong dry-run |
| `skipped_existing` | Số URL đã tồn tại |
| `skipped_robots` | Số URL bị robots từ chối |
| `skipped_404` | Số URL trả về 404 |
| `blocked` | Số lần bị chặn |
| `failed` | Số lỗi |

`discovered_new` không phải số lượng bản ghi đã lưu.

Báo cáo mặc định bị ghi đè ở lần chạy tiếp theo.

## 9. Xử lý lỗi

| Trường hợp | Hành vi |
|---|---|
| Robots từ chối | Không truy cập URL bị cấm |
| Không đọc được robots.txt | Dừng crawler |
| HTTP 401/403/429 | Dừng crawler |
| HTTP 5xx | Dừng crawler |
| HTTP 404 | Bỏ qua URL |
| Redirect ngoài dự kiến | Dừng |
| Content-type không phải HTML | Dừng |
| HTML rỗng hoặc quá lớn | Dừng |
| Trang CAPTCHA/chặn được nhận diện | Dừng |
| Lỗi ghi DB20 | Dừng |
| URL đã tồn tại | Không INSERT lại |

Crawler không vượt CAPTCHA hoặc cố tình lách cơ chế chống bot.

## 10. Kiểm thử tự động

File:

```text
scripts/crawler/tests/crawl.test.mjs
```

Chạy:

```powershell
node --test scripts/crawler/tests/crawl.test.mjs
```

Các trường hợp kiểm thử:

1. Dry-run không kết nối hoặc ghi DB20.
2. Robots chặn URL.
3. HTTP 403.
4. HTTP 429.
5. HTTP 500.
6. Lỗi INSERT DB20.
7. URL đã tồn tại.
8. URL mới được INSERT một lần.
9. URL seed đã lưu vẫn khám phá thêm URL mới.
10. HTTP 404.
11. Không đọc được robots.txt.
12. HTTP 429 dừng trước URL tiếp theo.
13. Discover-only không ghi DB.

Bộ test sử dụng HTTP và database mock, không truy cập Điện Máy Xanh hoặc Supabase thật.

### Kết quả kiểm thử

Đã chạy trên Windows ngày 30/11/2026:

```text
tests 13
pass 13
fail 0
cancelled 0
skipped 0
```

## 11. Bằng chứng nghiệm thu DA05

### 11.1. Crawl ban đầu

Crawler tải thành công 5 URL và lưu 5 bản HTML thô đầu tiên vào DB20.

### 11.2. Khám phá URL

Với `max_pages = 10`:

```json
{
  "seed_urls": 5,
  "discovered_new": 30,
  "attempted": 10,
  "saved": 0,
  "preview_ok": 10,
  "blocked": 0,
  "failed": 0
}
```

Đây là lượt `--discover --dry-run`, nên không ghi DB.

### 11.3. Crawl thật và chống trùng

Kết quả thực tế:

```json
{
  "seed_urls": 5,
  "discovered_new": 30,
  "attempted": 10,
  "saved": 5,
  "skipped_existing": 5,
  "blocked": 0,
  "failed": 0
}
```

Crawler đã bỏ qua 5 URL cũ và lưu thêm 5 URL mới.

### 11.4. Xác minh DB20

- Tổng bản ghi: 10.
- URL khác nhau: 10.
- Bản ghi đạt kiểm tra kỹ thuật: 10.

### 11.5. Test tự động

- Tổng số test: 13.
- PASS: 13.
- FAIL: 0.

## 12. Hạn chế

- Bộ lọc URL dựa vào slug nên có thể bỏ sót công thức hoặc nhận bài tổng hợp.
- Crawler chưa phân tích nội dung HTML thành nguyên liệu, bước chế biến.
- Chưa hỗ trợ thu thập lại snapshot của URL đã tồn tại.
- Báo cáo JSON bị ghi đè sau mỗi lượt chạy.
- Chưa chống trùng khi có nhiều crawler chạy đồng thời.

Các nội dung chuẩn hóa thuộc công đoạn DA08.

## 13. Bàn giao

Các file thuộc DA05:

```text
scripts/crawler/crawl.mjs
scripts/crawler/check-db.mjs
scripts/crawler/sources.json
scripts/crawler/urls.txt
scripts/crawler/tests/crawl.test.mjs
scripts/crawler/README.md
package.json
package-lock.json
```


## 14. Kết luận

DA05 đã triển khai các chức năng chính:

- Thu thập HTML thô.
- Kiểm tra robots.txt.
- Tự khám phá URL.
- Lưu dữ liệu vào DB20.
- Bỏ qua URL trùng.
- Dừng khi nguồn chặn.
- Xuất báo cáo số lượng và lỗi.

Kết quả đã xác minh:

- 10 bản ghi HTML trong DB20.
- 10 URL khác nhau.
- 13/13 bài test tự động PASS.

Dữ liệu được giữ ở trạng thái `CHUA_CHUAN_HOA`, sẵn sàng cho công đoạn chuẩn hóa DA08.

Việc nghiệm thu và merge Pull Request được thực hiện sau quá trình review của nhóm và PO.
