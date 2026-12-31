# QA08 — kiểm tra PR #49 ngoài DB hosted, 11/12/2026

**Đã xác nhận hai lỗi frontend trên head `4eb179f28af895cbd0ffc115f2e5536b4093f202`.** Cả hai tái hiện khi DB local đã áp đủ tám migration, API/Auth/PostgREST hoạt động thật và frontend tắt mock. Vì vậy, việc triển khai migration lên Supabase không tự sửa được hai lỗi này.

PR #49 vẫn có base `huong/sprint3`, draft. Nhánh kiểm tra riêng `hien/QA08-PR49-4eb179f-review` được tạo từ main rồi fast-forward đến đúng head #49. Production source giữ nguyên; lượt này chỉ thêm script chẩn đoán, báo cáo và ảnh thực local. Không ghi DB chung hoặc đổi Jira/PR.

## Các kiểm tra vừa chạy trên đúng head

| Kiểm tra | Kết quả |
|---|---|
| Backend Vitest | **471/471 PASS** |
| Backend Node | **10/10 PASS** |
| Frontend Vitest toàn bộ | **525/525 PASS** |
| QA09 risk subset | **69/69 PASS**, là tập con, không cộng thêm vào 525 |
| API/Auth/PostgREST/PostgreSQL local thật | **21/21 PASS** |
| API bổ sung cho lượt UI mở rộng | **3/3 nhóm kiểm tra PASS**: GET/PUT trả tên nguyên liệu; guest401/member403 trên admin API; admin thật200 |
| UI reply authenticated và reload | **4/4 PASS**, Chromium/Firefox × 1440/390px |
| UI mở rộng: guard, admin, hồ sơ, tên nguyên liệu, Dislike | **16 PASS / 24**, **8 FAIL**, 0 runtime error; tương ứng hai lỗi dưới đây, mỗi lỗi lặp bốn lần |
| Backend/frontend lint, backend syntax | PASS; frontend còn 4 warning có sẵn, backend 77 file |
| Build cấu hình mặc định và build local Auth/reply | PASS; còn chunk-size warning có sẵn |
| Migration filenames/version và Bash syntax rehearsal | PASS; không chạy lại backup/restore/rehearsal |

CI trên **chính head `4eb179f`**: [48726684329](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/48726684329) và [48726680317](https://github.com/24120025TQGBao/NMCNPM-Lab/actions/runs/48726680317) success. GitGuardian, Vercel frontend/backend success; Supabase Preview skipped. CI xanh chưa bao phủ được hai lỗi tích hợp UI phát hiện trong lượt này.

Các luồng UI mở rộng đạt trên cả bốn cấu hình: khách vào profile/tạo bài/admin được dẫn sang login với đúng redirect; member bị chặn trang admin; admin tải danh sách qua API thật; ghi chú hồ sơ lưu và giữ đúng sau reload. Bản build local bật reply flag riêng để kiểm thử; không thay flag mặc định production.

## QA08-ND01 — tên nguyên liệu đã lưu bị thay bằng mã ID

**Phân loại:** frontend hồ sơ, đề xuất P2. Đây là mã theo dõi cục bộ, chưa phải Jira issue hoặc official AC mới.

**Tái hiện:** dùng member có hạn chế nguyên liệu đã lưu. Trong fixture local, nguyên liệu tên `Tôm QA08 D5` có ID 1. Mở `/me/profile`, bấm lưu dị ứng, rồi tải lại. API GET và PUT `/api/me/allergies` đều trả HTTP200 với `name: "Tôm QA08 D5"`, nhưng danh sách hiển thị **`Nguyên liệu #1`**. Body PUT vẫn đúng, không gửi tên từ client.

**Bằng chứng tách khỏi DB:** API trả tên chuẩn thành công trước và sau PUT trên DB đủ migration. Chỉ nhãn frontend bị mất; ID/type vẫn được lưu. Không có bằng chứng lượt này rằng bộ lọc lưu sai nguyên liệu.

**Nguyên nhân:** [mappers.js:194](../frontend/src/lib/api/mappers.js#L194) bỏ `row.name`. [AllergySection.jsx:34](../frontend/src/features/profile/AllergySection.jsx#L34) giữ một cache tên ban đầu rỗng; [nameOf ở dòng74](../frontend/src/features/profile/AllergySection.jsx#L74) chỉ đọc cache của nguyên liệu vừa chọn trong phiên rồi fallback ID. Response GET/PUT không được dùng để khôi phục tên.

**Căn cứ cần diễn đạt chính xác:** [PO03 D5](sprint3-decisions.md#L152) và [API §8.1, dòng802](api.md#L802) yêu cầu API trả tên từ `nguyen_lieu.ten_nl`, PUT không nhận tên. Hai yêu cầu API này **đã đạt**. D5 không ghi nguyên văn một AC riêng “reload phải hiện tên”; lỗi được ghi là thiếu tích hợp/hiển thị ở frontend vì tên server đã cung cấp bị bỏ đi, khiến danh sách đã lưu khó nhận biết.

**Hướng sửa:** giữ tên chuẩn trong View Model và dùng nó khi render/load/save. Chỉ fallback ID khi response không có tên; giữ nguyên serializer PUT chỉ gửi `ingredient_id` và `type`. Bổ sung test mapper nhận tên từ API và UI sau reload/lưu; không chỉ thử nguyên liệu vừa chọn từ autocomplete.

Ảnh product thực: [Chromium desktop](qa08-pr49-4eb179f-nondb-browser-2026-12-11/chromium-1440-D5-profile-restriction-name-after-reload.png), [Chromium mobile](qa08-pr49-4eb179f-nondb-browser-2026-12-11/chromium-390-D5-profile-restriction-name-after-reload.png), [Firefox desktop](qa08-pr49-4eb179f-nondb-browser-2026-12-11/firefox-1440-D5-profile-restriction-name-after-reload.png), [Firefox mobile](qa08-pr49-4eb179f-nondb-browser-2026-12-11/firefox-390-D5-profile-restriction-name-after-reload.png).

## QA08-ND02 — Dislike đã lưu mất trạng thái chọn sau reload

**Phân loại:** frontend tương tác bài viết/xác thực tùy chọn, đề xuất P2. Tái hiện trực tiếp Dislike; không ghi thêm kết quả UI riêng cho Like dù cùng đường mã.

**Tái hiện:** member mở bài PUBLIC, chọn `Không thích`. PUT `/api/posts/:id/reaction` trả200 và `my_reaction: "dislike"`. Tải lại trang: số Dislike vẫn là1 nhưng nút không còn được chọn (`aria-pressed="false"`).

**Bằng chứng tách khỏi DB:** sau reload, gọi GET detail bằng cùng JWT trả `my_reaction: "dislike"`. GET detail do browser thực hiện **không có Bearer**, nên API đúng quy tắc khách và trả `my_reaction: null`. Kết quả này giống nhau ở Chromium/Firefox, 1440/390px; không có runtime error.

**Nguyên nhân:** [posts.js:12](../frontend/src/lib/api/services/posts.js#L12) gọi detail với `mockable: true` nhưng không yêu cầu gắn session tùy chọn. [client.js](../frontend/src/lib/api/client.js) chỉ đặt Authorization khi `auth` là true; việc lấy session cho mock không tự gắn token lên request thật. [PostInteractions.jsx:25](../frontend/src/features/posts/PostInteractions.jsx#L25) khởi tạo lựa chọn từ response ẩn danh nên mất trạng thái. Backend [posts.service.js:39](../backend/src/services/posts.service.js#L39) đã chọn đúng user client nếu nhận access token.

**Hướng sửa:** hỗ trợ auth tùy chọn cho GET detail: member có session thì gửi Bearer mới nhất, khách vẫn được đọc không token. Không đổi route công khai thành bắt buộc đăng nhập; token có nhưng sai/hết hạn phải giữ xử lý401, không tự hạ xuống khách. Kiểm tra lại sau reload, đổi user và đăng nhập/đăng xuất trên trang để tránh giữ trạng thái của actor cũ.

**Đối chiếu QA:** C55 của plan yêu cầu chi tiết có token trả phản ứng đúng người. Nhánh API/JWT đạt; luồng UI hiện không gửi token nên phần tích hợp UI chưa đạt. Không tiếp tục dùng số tổng suite hoặc bằng chứng API đơn lẻ để kết luận toàn bộ C55/UI PASS.

Ảnh product thực: [Chromium desktop](qa08-pr49-4eb179f-nondb-browser-2026-12-11/chromium-1440-post-dislike-save-reload.png), [Chromium mobile](qa08-pr49-4eb179f-nondb-browser-2026-12-11/chromium-390-post-dislike-save-reload.png), [Firefox desktop](qa08-pr49-4eb179f-nondb-browser-2026-12-11/firefox-1440-post-dislike-save-reload.png), [Firefox mobile](qa08-pr49-4eb179f-nondb-browser-2026-12-11/firefox-390-post-dislike-save-reload.png).

## Ghi chú tài liệu và trạng thái QA

`docs/api.md` bảng trạng thái khoảng dòng750–751 còn ghi comments/reaction “Chưa triển khai” dù backend/frontend và migration đã có trong head này. Đây là ghi chú trạng thái cũ cần đồng bộ khi người phụ trách cập nhật contract, không dùng làm lý do chờ implementation mới hoặc thay đổi nội dung nghiệp vụ đã chốt.

Kết quả này bổ sung và giới hạn kết luận báo cáo cũ: các suite kỹ thuật vẫn xanh, nhưng **chưa thể kết luận chỉ còn vướng DB** hoặc toàn bộ QA08 UI đã đạt. Không tự đổi 60 case sang một tổng pass mới khi lượt này không thực thi lại toàn bộ 60 AC theo từng bước; giữ kết quả API đạt và ghi rõ hai finding UI. Không ghi đè bằng chứng fixed head cũ.

Lượt này không kiểm tra lại hosted migration hoặc cấp quyền danh mục `KAN-297`; các vấn đề đó vẫn riêng. Không lặp backup/restore đã có. Không dùng license NULL làm lỗi QA. Không push hoặc sửa product trong PR #49 trong lượt chẩn đoán này.

## Tái lập và bằng chứng

[Evidence tổng hợp](qa08-pr49-4eb179f-review-evidence-2026-12-11.json), [UI mở rộng](qa08-pr49-4eb179f-nondb-browser-2026-12-11/results.json), [UI reply](qa08-pr49-4eb179f-reply-browser-2026-12-11/results.json). JSON chỉ lưu boolean có/không Bearer, không lưu token/header thật, Auth session, mật khẩu hoặc nội dung người dùng thật.

Sau khi khởi động runtime local bằng `qa08-comment-e2e-prepare.py` và `qa08-comment-postgrest-e2e.mjs` với `QA08_INTEGRATION=true`, `QA08_KEEP_SERVERS=true`, build bằng `qa08-integration-ui-build.cjs` rồi chạy preview localhost55995. Cấu hình Playwright đã cài và thư mục evidence:

```powershell
$env:QA_PLAYWRIGHT = '<duong-dan-module-playwright-core>'
$env:QA_UI_OUTPUT = '<thu-muc-evidence-local>'
node scripts/qa08-pr49-nondb-browser.cjs
```

Script chẩn đoán yêu cầu marker runtime local synthetic, tự chuẩn bị dữ liệu QA và không dùng DB hosted. Trên product source của head này, exit code1 và tám FAIL ở hai nhóm trên là kết quả tái hiện lỗi, không phải test suite đã sửa cho xanh. Các nhóm khác phải tiếp tục đạt. Dừng riêng runtime QA và xóa file khóa/session sau khi lưu evidence.

Đã hoàn tất cleanup của lượt kiểm tra: dừng riêng API/preview/Docker project QA, xóa file khóa và Auth session local, build lại frontend cấu hình mặc định. Fetch cuối lượt vẫn xác nhận PR49 head `4eb179f`.
