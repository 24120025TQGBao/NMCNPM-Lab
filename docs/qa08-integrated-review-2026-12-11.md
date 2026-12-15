# PR49 + QA08 đã sửa — bản tích hợp để review

Nhánh **`hien/QA08-PR49-integrated`**, tạo từ main rồi ghép PR49 cố định `09928d5`, patch QA08 và regression/evidence. PR49 gốc giữ nguyên. Production JavaScript backend/frontend không khác PR49; thay đổi nghiệp vụ là migration `202612110001_post_comments_read_reply.sql` bổ sung hai RPC bị thiếu, giữ API và frontend contract hiện hữu.

## Kiểm chứng trên cây tích hợp

| Kiểm tra | Kết quả |
|---|---|
| Backend Vitest | **469/469 PASS** |
| Backend Node | **10/10 PASS** |
| Frontend toàn bộ, một lượt | **516/516 PASS**,0TODO,1 worker |
| API/JWT/PostgREST/PostgreSQL local thật | **20/20 PASS** |
| UI reply authenticated thật,2 browser×2 viewport | **4/4 PASS**,0runtime error |
| Lint backend/frontend, syntax | PASS; frontend4 warning hiện có, backend77file |
| Production build dùng cho kiểm tra local | PASS; mockfalse, replyflagtrue; chunk717.05kB còn warning |

Điểm mới so với báo cáo fixed09928d5:

- Sáu case comments/RPC trước đây FAIL nay **PASS_LOCAL**, có so sánh500 trước patch và hoạt động đúng sau patch trên DB thật. Không nạp read/reply legacy.
- **C25**: khóa/mở qua ADMIN API đồng bộ Auth thật; token cũ bị chặn, login/refresh khi bị ban không cấp token, mở lại đăng nhập và đọc hồ sơ được.
- **C41**:4 request Like/Dislike/null đồng thời; trigger quan sát QA ghi **4 PostgreSQL backend PID và4 transaction** riêng. Một phản ứng/người/bài và số đếm cuối đúng; không suy concurrency từ một connection PGlite.
- **C55**: feed/detail trả đủ số đếm sau004, count comments khớp reader, detail private/no-store và Vary Authorization.
- **C57**: dùng session GoTrue thật trong browser, bật flagreply cho bundle QA local; gửi reply qua UI, reload và kiểm tra `parent_id` từ API cùng vị trí cây. Chromium/Firefox ở1440/390px đều đạt,4ảnh thực kèm theo. Không mock response hoặc sửa component để thử.

Matrix60 case mới: **46 PASS_AUTO +10 PASS_LOCAL +4 REUSED_PASS**,0FAIL/PARTIAL trong phạm vi code/local integration. Bốn case bằng chứng owner đã có tiếp tục reuse theo PO; không lặp backup/restore/rehearsal copy. Xem `qa08-integrated-case-results-2026-12-11.md`/JSON và `qa08-integrated-evidence-2026-12-11.json`. Báo cáo fixed09928d5 giữ lịch sử, không bị ghi đè thành PASS.

## Phạm vi review và release

Migration giữ hàm tạo bình luận2 tham số cho client cũ; overload3 tham số bắt buộc truyềnparent (NULL cho root) để không mơ hồ PostgREST. GET chỉ PUBLIC, parent ẩn không lộ nội dung; grants/RLS/locked state và Like/Dislike giữ đúng. Source patch đã kiểm thử lại trên đúng nhánh tích hợp.

Ready for review có nghĩa bản tích hợp/test đã đủ để reviewer đánh giá code. **Không phải GO cho hosted hoặc merge main**: không áp SQL lên DB chung, không sửa history/status Jira, không đổi PR49 gốc. Bảo và PO giữ gate vận hành/cửa sổ/triển khai. Reply flag mặc định sản phẩm không đổi; bật production sau khi DB/backend tương thích và được bàn giao.

**KAN-297 category500/42501 vẫn là carryover riêng**, không được bản sửa comments xử lý và không bị đếm thành PASS của category trên hosted. Không tự cấp quyền để làm xanh. Nếu PO muốn đóng cả carryover này trong release, cần quyết định và kiểm thử riêng.

## Tái lập phần E2E/UI mới

Chỉ dùng runtime mới, local và dữ liệu synthetic; khóa/Auth session nằm ngoài worktree và bị xóa sau test. Không dùng env hosted:

```powershell
python scripts/qa08-comment-e2e-prepare.py
docker compose --env-file ../_qa08-b01-runtime/.env -f ../_qa08-b01-runtime/compose.yaml up -d --wait db
$env:QA08_INTEGRATION='true'
$env:QA08_KEEP_SERVERS='true'
node scripts/qa08-comment-postgrest-e2e.mjs ../_qa08-b01-runtime/integrated-api.json
```

API harness giữ gateway/backend local để kiểm tra browser. Terminal khác:

```powershell
node scripts/qa08-integration-ui-build.cjs
npm.cmd run preview --prefix frontend -- --host 127.0.0.1 --port 55995 --strictPort
$env:QA_PLAYWRIGHT='<module-playwright-core-cai-rieng>'
$env:QA_UI_OUTPUT='<thu-muc-anh-va-JSON-QA>'
node scripts/qa08-integration-reply-browser.cjs
```

Dừng riêng các process QA và Docker project này sau khi lưu evidence, không dừng/xóa project khác. CI của PR mới được xác nhận theo SHA đã push trước khi chuyển Ready for review; CI fixedhead cũ không thay thế.
