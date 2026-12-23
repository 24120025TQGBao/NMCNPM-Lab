# DO05 · Triển khai và kiểm tra bản bàn giao

KAN-322 · Hạn 23/12/2026. Main hiện ở `c43683e`. Chờ xác nhận chuyển nhánh INT04, QA11 và SHA Sprint 4 được duyệt trên main. Chưa triển khai bản cuối. Hiền có thể chạy kiểm tra qua URL công khai mà không cần quyền Vercel.

## Phân công và điều kiện

1. Hiền gửi người phụ trách Vercel SHA main được PO duyệt, báo cáo QA11 và danh sách lỗi còn mở kèm quyết định PO. Nếu SHA khác bản QA11, đối chiếu thay đổi và kiểm thử lại phần bị ảnh hưởng trước khi phát hành.
2. Người có quyền Vercel ghi lại hai deployment đang chạy tốt, URL, commit, cấu hình môi trường và phương án quay lui. Xác định preview và production có tách môi trường đúng không. Trao đổi khóa qua nơi lưu bí mật của nhóm.
3. Bảo đối chiếu phiên bản DB đích với bản phát hành, sao lưu trước khi áp migration, ghi thời điểm, mã tham chiếu bản sao lưu và cách phục hồi đã kiểm chứng. Chỉ Bảo thao tác DB hosted theo phê duyệt. Xác nhận tương thích giữa schema và cả hai phiên bản ứng dụng khi chuyển đổi.
4. Nếu Hiền không có quyền Vercel, PO chỉ định người triển khai FE và BE. Người triển khai trả về hai URL HTTPS, SHA, mã deployment, kết quả build và xác nhận CORS. Không cần gửi giá trị khóa cho QA.

## Cấu hình cho người triển khai

| Thành phần | Cấu hình cần đối chiếu |
|---|---|
| Backend | Root `backend`, đối chiếu cấu hình dự án đã chạy với bản main. `NODE_ENV=production`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` chỉ ở backend. `CORS_ORIGINS` gồm đúng origin FE được duyệt, phân cách bằng dấu phẩy, không kèm đường dẫn |
| Frontend | Root `frontend`, build `npm run build`, đầu ra `dist`, giữ quy tắc SPA trong `vercel.json`. `VITE_API_URL` là origin backend, client tự thêm `/api`. `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` trỏ đúng dự án. `VITE_USE_MOCK=false`, `VITE_USE_MOCK_API=false` |
| Xác thực | Đối chiếu URL chuyển hướng đăng nhập với origin production, kiểm tra callback và phiên khi tải lại. Không đưa service role vào biến VITE |
| Dữ liệu | Bảo xác nhận backup, trạng thái migration, RPC, quyền, tập quán demo và kiểm tra sau triển khai. Không chạy reset hoặc seed trên DB đang phục vụ người dùng |

Triển khai BE đúng SHA, kiểm tra `/api/health`, sau đó build FE với origin BE đã xác nhận. Rà lại origin FE thực tế trong CORS. Nếu thay đổi biến frontend thì build lại. Mở trực tiếp `/search` và tải lại để xác minh điều hướng SPA.

### Đối chiếu quyền danh mục trước khi phát hành

Trên main `44a2d6d`, migration `202612130001_categories_service_role_read.sql` cấp SELECT cho hai cột `nhom_tt` và `gia_tri`. Backend hiện chỉ đọc hai cột đó khi tải danh mục. Trên nhánh KAN-297 `8f0f656`, migration `202612160001_dish_category_grants.sql` mở rộng SELECT cho cả bảng `thuoc_tinh_mon`. Kiểm tra PGlite xác nhận khác biệt này. Nhờ Bảo và Châu đối chiếu nhu cầu và lịch sử migration trước khi áp. Không tự chạy GRANT hoặc nạp lại seed trên hosted chỉ vì danh mục trả lỗi.

## Kiểm tra tự động cho Hiền

Tại gốc repo có script DO05, dùng Node có fetch tích hợp. Nhập origin dạng `https://ten-mien`, không kèm đường dẫn, token hoặc tham số.

```powershell
node --test scripts/do05-smoke.test.mjs
$fe = Read-Host 'Origin HTTPS frontend'
$be = Read-Host 'Origin HTTPS backend'
node scripts/do05-smoke.mjs $fe $be
```

Đối chiếu từng đường dẫn và mã trả về trong JSON. Mã thoát 0 khi tất cả kiểm tra đã chạy đạt, 1 khi có lỗi, 2 khi sai đầu vào. Yêu cầu đủ 12/12. Nếu danh sách món, công thức hoặc bài trống, kiểm tra sẽ báo lỗi thiếu dữ liệu và bỏ qua bước cần ID. Chuẩn bị bộ dữ liệu công khai có món đầu tiên kèm công thức và ít nhất một bài trước khi chạy. Khi thiếu mẫu cần đối chiếu lại dữ liệu với Bảo trước khi kết luận lỗi API.

Công cụ chỉ GET, từ chối chuyển hướng và chỉ cho HTTP ở loopback. Kiểm tra HTML ứng dụng, CORS, health, 401 khi thiếu phiên, danh mục, danh sách món, chi tiết món, danh sách công thức, chi tiết công thức thuộc đúng món, số đếm bài viết và khả năng đọc bình luận. Việc tải HTML chưa chứng minh tương tác trên trình duyệt.

Ngày 16/12, kiểm tra script đạt 5/5. Chạy thử với frontend build FE25, backend cục bộ nền `44a2d6d` và dữ liệu Supabase thật đạt 12/12. Món 51 liên kết đúng công thức 49, bình luận bài 8 trả 200. Chưa xác nhận HTTPS production, đăng nhập, quán hoặc thao tác đăng bài.

### Khi bản tích hợp đã có DB18 và BE21–23

1. Đối chiếu `db@81e985d` với lịch sử migration của môi trường. Nhánh này đã có 18 tệp đánh số, gồm KAN-298 `20261221000100`, BE21 `20261222000100` và BE23 `20261222000200`. Không nạp thêm tệp PENDING cũ cho các phiên bản đã có. Đối chiếu hai tệp BE25 `20261221000200` và `20261221000300` tại `f3f3338` trước khi áp theo thứ tự. Nếu môi trường đã áp bản muộn hơn, nhờ Bảo xác nhận cách xử lý phiên bản còn thiếu.
2. Lỗi BE23 42703 đã được xử lý trong migration Like-only. QA11 ghép thử 20 migration trong bộ nhớ, nạp seed hai lần vẫn có 12 quán và 17 mục thực đơn. Kiểm tra trạng thái duyệt của SQL nháp BE24 và migration Storage FS03 nếu nằm trong bản phát hành. Trước khi triển khai, cần kết quả chạy lại S46, S50 hoặc quyết định của PO cho từng lỗi P0 còn mở.
3. Chọn ID thật của một món đang được bán, ví dụ Phở bò trên bộ mẫu. Không lấy ID tự sinh trong môi trường thử cục bộ làm ID production. Từ gốc repo chạy thêm ba bước kiểm tra quán và đánh giá bằng lệnh sau.

```powershell
$dishId = Read-Host 'ID món đã có trong thực đơn'
node scripts/do05-smoke.mjs $fe $be $dishId
```

Khi truyền ID món, yêu cầu 15/15. Kiểm tra tọa độ, giá món và điểm của quán đầu tiên giữa danh sách, chi tiết và `GET /api/restaurants/:id/reviews?limit=1`. Tổng số bài có thể lớn hơn số bài có điểm. Đối chiếu số lượt và trung bình một chữ số thập phân với phân bố sao. Nếu có bài mới giữa các lần đọc, chạy lại trên dữ liệu ổn định trước khi ghi lỗi. Không truyền ID thì chỉ chạy 12 bước cơ bản.

Ngày 23/12, `node --test scripts/do05-smoke.test.mjs` đạt 9/9. Theo main `c43683e`, bài viết trả like_count, comment_count và share_count. Không còn yêu cầu dislike_count. Bản build FE25 và backend main chạy cục bộ với Supabase thật đạt 12/12 GET, kể cả 401 khi thiếu phiên. Chờ PO cung cấp URL đã triển khai và ID món có bán sau INT04 để nghiệm thu 15 bước trên Vercel.

Ngày 23/12, đã thử thêm bằng cách dùng backend FE25 `30066f7` cho các luồng cơ bản, chuyển các GET quán đến BE22 `d3a9b55` và GET đánh giá đến BE23 `c6ee57a` trong tiến trình local. Tổng 15/15 GET đạt trên Supabase thật với món 39, quán 1. Kiểm tra chi tiết khớp giá thực đơn và thống kê khi chưa có bài đánh giá. Không dùng kết quả ghép router này để thay thế lần chạy trên URL triển khai cuối. Sau khi có dữ liệu, chạy thêm với quán có bài công khai đã chấm sao.

Sau khi đổi khóa Supabase, người có quyền triển khai kiểm tra lại biến môi trường phía backend đúng dự án, triển khai lại backend và chạy smoke test. Không đưa khóa đặc quyền vào biến frontend, log hoặc bằng chứng QA.

## Kiểm tra thủ công sau triển khai

1. Dùng cửa sổ riêng tư trên máy tính và điện thoại thật, mở URL FE, kiểm tra HTTPS và không có lỗi CORS, tải JS hay nội dung HTTP xen lẫn. Xác nhận các request thực tế đi tới BE production.
2. Đăng nhập bằng tài khoản kiểm thử đã được duyệt, tải lại và kiểm tra phiên. Tìm món mẫu đã xác nhận có công thức và quán, thử bộ lọc và quay lại từ chi tiết.
3. Chọn Tự nấu, mở một công thức, đối chiếu tên, thành phần và bước nấu. Quay lại chọn Ăn ngoài, thử từ chối định vị rồi nhập tay, đối chiếu marker, vị trí, thực đơn và giá với quán mẫu.
4. Chỉ dùng dữ liệu và tài khoản được phép ghi. Đăng bài công thức và đánh giá gắn quán, kiểm tra bài ở Cộng đồng và đánh giá tại đúng quán. Kiểm tra khi đăng xuất và dọn dữ liệu theo hướng dẫn của nhóm. Thiếu quyền ghi thì ghi BLOCKED và nhờ người được phép chạy.
5. Ghi SHA, URL FE/BE, deployment, giờ, thiết bị, kết quả từng bước, ảnh đã che dữ liệu, mã lỗi và người xử lý. Đối chiếu kết quả với PO trước khi bàn giao.

## Khi gặp lỗi

Dừng phát hành nếu sai phiên bản, sai dự án DB hoặc gián đoạn luồng chính. Lưu request ID, trạng thái HTTP và thời điểm. Người triển khai khôi phục deployment FE và BE tương thích gần nhất, kiểm tra lại biến, origin và HTTPS. Nếu lỗi liên quan schema hoặc dữ liệu, phối hợp Bảo đánh giá thay đổi phát sinh sau backup và phương án phục hồi trước khi quyết định với PO. Quay lui ứng dụng không hoàn tác DB. Chạy lại đủ kiểm tra tự động và thủ công, ghi phiên bản khôi phục và thông báo kết quả cho PO.
