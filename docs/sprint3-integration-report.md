# Báo cáo tích hợp và nghiệm thu Sprint 3 — cập nhật 10/12/2026

## Kiểm thử biệt lập bằng Supabase CLI và Docker (10/12/2026)

- Theo yêu cầu PO, **không tạo Supabase branch, không phát sinh tài nguyên có phí, không thay đổi database chung**. Cài Supabase CLI 3.5.0; chạy `supabase db start` từ project tạm `/private/tmp/nmcnpm-s3-local` chưa link hosted project. Runtime local là Supabase Postgres `17.12.0.006`; project thật báo Postgres `17.11.0.003`. Chỉ thử trên database local riêng trong Docker.
- Dựng `supabase/tests/fixture.sql` + `supabase/apply.sql`, sau đó áp `supabase/pending/resolve_reports.sql` trên Supabase Postgres local: **PASS**. Ca [sprint3_d2_postgres.sql](../supabase/tests/sprint3_d2_postgres.sql) kiểm tra admin xử lý mọi báo cáo PENDING cùng đích, giữ quyết định DISMISSED cũ, chấp nhận đích đã HIDDEN, báo cáo đã xử lý trả lỗi `P0001`, DISMISSED chỉ một báo cáo, thành viên không được xử lý, và đủ audit; toàn bộ chạy trong transaction rồi ROLLBACK. Cũng PASS trên PostgreSQL 18.6 độc lập.
- Thử **hai kết nối PostgreSQL thật** trên Supabase local: admin A khóa bài 3 giây rồi RESOLVED báo cáo 201; admin B đồng thời RESOLVED báo cáo 202 cùng bài. A commit; B nhận `ERR_REPORT_ALREADY_PROCESSED` (`P0001`); cả 201/202 cuối cùng là RESOLVED với lý do của A. Ca khác A RESOLVED và B DISMISSED báo cáo riêng cùng đích trước khi A hoàn tất: cả hai giao dịch thành công, không ghi đè quyết định của nhau. Các ca này vẫn dùng fixture local, chưa phải JWT/API thật.
- Dựng fixture BE19 rồi áp `202612070001_post_interactions.sql`, `202612080001_post_interactions_read_reply.sql` và `supabase/pending/like_dislike.sql` trên Supabase Postgres local: **PASS**. Ca [sprint3_reactions_postgres.sql](../supabase/tests/sprint3_reactions_postgres.sql) kiểm tra LIKE lặp không trùng, chuyển sang DISLIKE, bỏ phản ứng bằng null, đếm/my_reaction, anon không có quyền EXECUTE RPC, overload boolean cũ bị thu hồi; ca RLS dùng [sprint3_reactions_rls_fixture.sql](../supabase/tests/sprint3_reactions_rls_fixture.sql) mô phỏng điều kiện member/guest DB17 và chặn ghi phản ứng cho tài khoản khác hoặc bài HIDDEN. Trên database local khác, một dòng cảm xúc cũ được migration đổi thành `LIKE` (`UPDATE 1`).
- **Giới hạn:** fixture là cấu trúc kiểm thử tái dựng, không phải dump/schema đầy đủ của project thật; DB chung vẫn thiếu BE13 và có migration history rỗng. Local PASS không chứng minh có thể áp nguyên chuỗi migration lên DB thật, cũng chưa thay cho smoke/E2E API bằng JWT thật hoặc QA07/QA08 trên bản tích hợp. Không chạy `supabase db push`, `link`, `migration repair` hay SQL ghi lên hosted project.
- Đọc lại Supabase project thật qua MCP read-only: `list_migrations` và `schema_migrations` đều 0; `ho_so_an_uong`, `di_ung_ho_so`, `han_che_nguyen_lieu`, `loai_cam_xuc`, RPC text Like/Dislike và `get_own_allergies()` đều không có; `han_che_an_uong` có. Kết quả này giữ nguyên gate BE13 và Like/Dislike trên production.

## Kiểm tra tiếp nối với kết nối đã khôi phục (head `e63bf70`)

- **Kết nối:** Supabase MCP đọc được đúng project `zccymzcmljwqurdgfvul`, trạng thái `ACTIVE_HEALTHY`; Atlassian MCP đọc được KAN-267 (`Done`) và tìm kiếm issue. Các nhận định `Unknown tool`/không truy cập ở phần nhật ký cũ bên dưới đã được thay thế bằng kiểm tra này.
- **GitHub:** PR #49 vẫn `open`/draft, base `huong/sprint3`, head `e63bf705399f3a779a6856ea35ec297acfa336d4`, `mergeable=true`. GitHub Actions CI run `48455482503` kết luận `success`; Vercel frontend/backend status `success`. Lệnh `gh` từ máy làm việc hiện không kết nối `api.github.com`, nhưng GitHub connector đọc được PR và trạng thái commit. CI thành công chưa chứng minh E2E trên database thật.
- **Migration thật:** `supabase.list_migrations` và `SELECT ... FROM supabase_migrations.schema_migrations` đều trả **0 dòng**. Database vẫn có 26 bảng `public`, nhiều policy có tiền tố `db15_`/`db17_` và các RPC tương ứng. Điều này cho thấy schema đã được đưa lên ngoài lịch sử migration do Supabase quản lý; không thể suy ra version/checksum hay áp lại toàn bộ thư mục `supabase/migrations` chỉ dựa trên tên file. Collision version `202611300001` ở hai nhánh vẫn phải giải quyết trong Git trước khi có chuỗi migration chuẩn.
- **Đối chiếu DB đọc thuần:** `bao_cao`, `binh_luan`, `cam_xuc`, `han_che_an_uong`, `nhom_di_ung` đều bật RLS; đã kiểm tra policy và quyền bảng anon/authenticated. DB chung **thiếu `ho_so_an_uong`, `di_ung_ho_so` và các RPC `update_own_profile`, `get_own_allergies`, `replace_own_allergies`** mà BE13 trên nhánh tích hợp đang gọi; vì vậy đường hồ sơ/dị ứng thành viên chưa thể nghiệm thu trên DB hiện tại. SQL BE13 còn tham chiếu `han_che_nguyen_lieu` (không tồn tại trên DB chung; bảng hiện tại là `han_che_an_uong`), nên không thể áp nguyên file `202611300001_profile_allergy_api.sql`. `resolve_report(bigint,text,text)` hiện chỉ khóa/xử lý một báo cáo và gọi `moderate_content`, chưa phải D2 trong `supabase/pending/resolve_reports.sql`. `cam_xuc` chỉ có `ma_nd`, `ma_bai`, `tao_luc`; chưa có `loai_cam_xuc` cho Like/Dislike. `set_post_reaction` vẫn nhận boolean. Không có bảng dữ liệu thô DB20. Chưa có thay đổi database nào trong lượt này.
- **Dữ liệu thật:** 72 món, 90 công thức, 770 dòng nguyên liệu công thức, 12 nhóm dị ứng, 350 ánh xạ nguyên liệu–nhóm; 7 bài đăng, 0 báo cáo, 0 quán. Đây là kiểm kê, không phải bằng chứng QA07 đạt: cần dataset/oracle 10–15 món và kiểm thử phân quyền bằng JWT vai trò thực. Không thể kiểm thử trường hợp nhiều báo cáo D2 bằng dữ liệu hiện tại mà không tạo fixture trên môi trường riêng.
- **Lệch D4 trong RPC đang chạy:** `match_dishes_v2` chọn công thức theo `incomplete` trước `% khớp`, rồi dùng `ma_ct` để phá hòa. Quyết định PO yêu cầu lấy công thức khớp nhất và ưu tiên công thức dataset khi bằng điểm. Cần sửa/thử thứ tự xếp hạng trên branch biệt lập và có ca nhiều công thức trong QA07 trước khi nghiệm thu BE18.
- **Jira:** Board KAN (ID 2) là Kanban, API sprint trả `The board does not support sprints`. Truy vấn `project = KAN AND labels = Sprint3` trả đúng 40 issue, gồm 6 `Done`, 14 `In Review`, 1 `In Progress`, 3 `To Do`, 16 `Idea`; đây là tập được gắn nhãn Sprint3, không có Sprint ID thật. `labels = Sprint4` trả KAN-279/DB18 ở trạng thái `Idea`. Chưa thay đổi trạng thái hay đóng/mở sprint nào.

### Đối chiếu Jira theo nhóm việc

| Nhóm | Issue và trạng thái Jira ngày 10/12 | Kết luận tích hợp hiện tại |
|---|---|---|
| PO/BE của Hương | KAN-262–267: cả 6 `Done` | Code/contract trên nhánh tích hợp; D2 và Like/Dislike chưa lên DB chung, nên `Done` của Jira không thay thế nghiệm thu tích hợp. |
| FE của Linh | KAN-268–275: cả 8 `Idea` | FE12–17 có code ở các nhánh/PR đã mô tả; cần QA trên build tích hợp, FE18 và SM03 chưa có bằng chứng hoàn tất. |
| DB của Bảo | KAN-276–278, KAN-290–295: 9 `In Review`; KAN-280: `To Do` | Schema một phần có trên DB chung nhưng migration history rỗng; DB19 chưa nghiệm thu, DB20 chưa thấy bảng trên DB chung. |
| DA/BE của Châu | KAN-281–285: 5 `In Review`; KAN-286/BE19, KAN-300/DA08b: `Idea` | BE18 có code trên nhánh tích hợp; dữ liệu crawl, giấy phép và Like/Dislike vẫn thiếu gate thật. |
| QA của Hiền | KAN-287–288: `To Do`; KAN-289: `In Progress`; KAN-301: `Idea` | Test candidate trước đó không phải execution trên PR #49 và DB thật. |
| Điều phối/carryover | KAN-261, KAN-296–299: 5 `Idea` | Chưa hoàn tất INT03/các việc chuyển từ Sprint 2. |

**Gate hiện tại:** giữ PR #49 draft và không merge `main`. Cần baseline migration có kiểm toán từ schema hiện tại, giải quyết version trùng trên Git, hoàn thiện phần schema/RPC BE13 còn thiếu, thử D2/Like-Dislike cùng RLS/grant trên database biệt lập, rồi chạy smoke/E2E bằng API/JWT thật và QA theo AC. Việc tạo Supabase branch có chi phí riêng và cần xác nhận chi phí trước khi tạo. Quyết định PO D1–D5 và Like/Dislike/null giữ nguyên; không tự chuyển Jira hoặc khởi động Sprint 4. Đã ghi phát hiện/gate lên comment KAN-264, KAN-266, KAN-285, KAN-286 và KAN-296; chưa chuyển trạng thái issue.

## Kết luận

**NOT READY FOR SPRINT 4.** Chưa có bản tích hợp trên `main`; đã đọc được database và 40 issue gắn nhãn Sprint3 trên Jira, nhưng migration history rỗng và D2/Like-Dislike chưa có trên DB chung. D2–D5 mới được kiểm thử bằng fixture/loopback, chưa nghiệm thu với API, JWT và database thật. Board KAN không hỗ trợ sprint API. Không bấm Complete/Start Sprint; PO quyết định sau khi có bằng chứng nghiệm thu.

## Nhật ký kiểm tra trước khi khôi phục kết nối (head `1338cdb`, đã lỗi thời)

- Working tree sạch trên `huong/integration-sprint3-20261209`; PR #49 vẫn OPEN/draft, base `huong/sprint3`, merge status CLEAN. Tại head `1338cdb`, hai GitHub Actions `checks`, GitGuardian và hai Vercel deployment PASS; Supabase Preview SKIPPING. `main` trên GitHub vẫn là `b253f63522732e272ed6f059c64077a156dc0fe1`.
- Kiểm kê GitHub hiện tại: #37–#49 đều OPEN; #38–#41 và #49 là draft. #42 có merge status UNSTABLE; các PR còn lại CLEAN theo API GitHub. CLEAN chỉ là khả năng merge kỹ thuật, không thay cho nghiệm thu. Không merge PR nào trong lượt kiểm tra này.
- Atlassian plugin báo ENABLED/installed và kết nối Primary có `read:jira:agent-interface`, `search:jira:agent-interface`; tuy nhiên phiên này vẫn không cung cấp lệnh Atlassian trong `ALL_TOOLS`. Vì vậy chưa đọc được KAN-267, danh sách issue/subtask Sprint 3 hoặc backlog Sprint 4. Việc mở chat mới đã được thử và không giải quyết lỗi nạp công cụ; không yêu cầu người dùng cài lại plugin chỉ dựa trên triệu chứng này.
- Supabase plugin báo ENABLED/installed; kết nối Primary có `projects:read`, `database:read`. Nhưng lời gọi `supabase.list_projects` trả MCP `-32001 Unknown tool`, trước cả bước kiểm tra project. Do đó chưa thể xác nhận quyền Administrator mới trên ref `zccymzcmljwqurdgfvul`, chưa thể đọc schema hay migration history qua MCP. Đây là lỗi công cụ khác với lỗi permission denied trước đó; tuyệt đối không dùng project khác. Các kết quả REST chỉ đọc ngày 09/12 phía dưới vẫn là bằng chứng cuối cùng về ref đúng, không suy diễn từ đó rằng migration đã được áp dụng.
- So sánh nhánh `origin/db` với tích hợp: có bảy migration riêng trong `supabase/migrations`, bao gồm DB15/16/17; `202611300001_db17_community_security.sql` trên `origin/db` trùng version với `202611300001_profile_allergy_api.sql` trên nhánh tích hợp. Không đổi tên hay áp dụng migration khi chưa biết version nào đã được ghi vào `supabase_migrations.schema_migrations` của project thật. Hai SQL D2 và Like/Dislike tiếp tục ở `supabase/pending`; kiểm thử fixture đã có, chưa có kiểm thử trên PostgreSQL kết nối thật/preview. Cần lấy lịch sử remote, đối chiếu checksum/nội dung và thứ tự dependency, rồi mới tạo migration kế tiếp trên môi trường riêng.

**Gate còn thiếu để merge `main`:** truy cập Supabase MCP hoặc kênh PostgreSQL chỉ đọc đến đúng ref, kiểm tra schema/migration/RLS/grants; chạy migration trên môi trường riêng và smoke/E2E với API thật; đọc toàn bộ Jira Sprint 3 để đối chiếu AC từng issue/subtask. PR #49 giữ draft cho đến khi có bằng chứng đó. Không tự đóng Sprint 3 hay bắt đầu Sprint 4.

## Tiếp tục tích hợp ngày 09/12/2026

- Đã dùng `gh` với tài khoản GitHub đang xác thực để đổi base PR #37 sang `huong/sprint3`, đổi tiêu đề và cập nhật body. PR #37 ở head `385e2ab`, trạng thái OPEN. GitHub connector từng trả 403, nhưng `gh` thực hiện được.
- Tạo nhánh `huong/integration-sprint3-20261209` từ `385e2ab`; merge cục bộ #47, #45, `linh/fe14-allergy-filter` (đã gồm FE13), `linh/fe16-admin`, `linh/fe17-interactions` và #46. Merge commit gần nhất trước sửa tích hợp: `dd55c0c`. Các sửa tích hợp đã commit `7d6ede9`, push và mở draft PR #49 vào `huong/sprint3`. Giải quyết conflict ở mock gate, router/i18n, PRIMARY khi đăng bài, tương tác bài viết và test. #44 đã nằm trong #47 theo ancestry, không merge lặp.
- Trên nhánh tích hợp, D2 đã có bản nháp `supabase/pending/resolve_reports.sql`: xác nhận vi phạm ẩn đích và giải quyết mọi báo cáo PENDING cùng loại/ID trong giao dịch; khóa dòng đích để tuần tự hóa admin; đích đã HIDDEN được chấp nhận; DISMISSED chỉ xử lý một báo cáo; báo cáo đã xử lý trả 409. Frontend tải lại list/total/phân trang từ API. PGlite kiểm thử nhiều báo cáo và quyết định cũ, nhưng chưa kiểm thử cạnh tranh hai kết nối thật.
- D3 frontend dùng `target_author_id` từ API cho cả POST và COMMENT, kể cả khi bài đã ẩn; thiếu tác giả thì vô hiệu hóa nút khóa. Không còn phụ thuộc GET bài công khai.
- D5 backend trả thêm `unknown_allergy_ingredients` với ID/tên đọc từ `nguyen_lieu` trên suggestions, dishes/match và catalog. FE hiển thị tên trong cảnh báo nhưng không khẳng định món an toàn. Adapter mock cập nhật tương ứng.
- Quyết định Like/Dislike đã được tích hợp ở API, mock, FE và bản nháp `supabase/pending/like_dislike.sql` sau BE19. Mỗi người chỉ có một phản ứng trên một bài, chuyển đổi hoặc xóa, đếm riêng; migration giữ phản ứng LIKE cũ. Hai bản nháp SQL **chưa áp dụng lên Supabase chung** và chưa cấp version migration vì chưa đọc được lịch sử remote.
- Gate trên code tích hợp đến `76dd1a1`: backend `npm test` 457 Vitest + 10 Node PASS, `npm run lint` PASS; frontend `npm test` 516 PASS, `npm run lint` PASS (4 warning cũ), `npm run build` PASS. Database test là PGlite fixture; API test dùng mock client/loopback. Chưa có smoke/E2E với API và database thật.
- Đọc Supabase REST đúng ref bằng cấu hình local ở chế độ chỉ đọc: `nhom_di_ung` và `nguyen_lieu_nhom_di_ung` trả 200; OpenAPI expose `bao_cao`, `binh_luan`, `cam_xuc` (chưa có cột loại phản ứng), các RPC kiểm duyệt và dị ứng. `ho_so_an_uong` trả 404 PGRST205 qua Data API (không chứng minh bảng vật lý thiếu); `bao_cao` trả 403. Supabase MCP vẫn từ chối ref `zccymzcmljwqurdgfvul` và chỉ liệt kê project khác, nên chưa kiểm tra được migration history, RLS, grants và schema đầy đủ.
- D4 trang `/search` nay dùng cùng nguồn bộ lọc dị ứng với hai tab gợi ý: khách gửi nhóm từ phiên tạm, thành viên gửi token để backend đọc hồ sơ, cảnh báo hiện tên nguyên liệu chưa rõ. Test guest/member và client request PASS. Commit `7192306`.
- PR #48 chỉ có commit mới `ee94da1` so với merge base. Đã cherry-pick thành `64f878e`, giải quyết conflict giữ bộ lọc dị ứng và cảnh báo trên `/search`; test CatalogFlow PASS. PR #48 gốc vẫn OPEN và không cần merge riêng sau khi PR #49 được nghiệm thu.
- CI PR #49 sau push `76dd1a1`: Vercel backend/frontend và GitGuardian PASS; hai GitHub Actions checks đang PENDING khi kiểm tra, Supabase Preview SKIPPING. Chưa xem đây là gate E2E.
- Review #42: `sources.json` ghi `giay_phep: null`, báo cáo trong branch ghi 5 URL đã lưu nhưng không kiểm chứng được trên DB20 hiện tại; không merge crawler hoặc chạy crawl vào dữ liệu chung trước khi xác nhận nguồn/giấy phép và DB20.
- Review QA draft: #38 có risk suite và ba TODO dị ứng từ nền cũ, cần cập nhật lên nhánh tích hợp; #39 là test plan/tài liệu, chưa có execution trên build mới; #40 có oracle `node --test` 6 PASS trên bản trích đọc từ branch nhưng chưa có dataset 10–15 món và DB19 để chạy live; #41 là chứng cứ một phần trên các candidate cũ, không phải nghiệm thu PR #49.
- BE19: PGlite và route test xác nhận `parent_id` bình luận gốc/trả lời hợp lệ, trả danh sách phẳng và link chia sẻ từ `FRONTEND_URL`. FE dựng cây đến ba cấp, nhưng nút trả lời đang tắt mặc định ở production do migration chưa được xác minh; độ sâu tối đa vẫn là quyết định PO mở. Chưa có smoke test chia sẻ trên URL triển khai thật.
- Atlassian plugin đã cài và tài khoản Primary đã cấp scope đọc Jira; bộ công cụ của cuộc chat ngày 09/12 chưa nạp lệnh Atlassian (kiểm tra `ALL_TOOLS`), nên chưa đọc KAN-267, Sprint 3 hay backlog Sprint 4. Kết quả kiểm tra lại ngày 10/12 ở phần đầu báo cáo; không cập nhật Jira khi chưa có dữ liệu.

## Phạm vi đã làm và bằng chứng

- Fetch tất cả branch ngày 09/12/2026; working tree ban đầu sạch. `origin/main` là `b253f63`, `huong/sprint3` là `981f562`, PR #37 cũ `7ec77b1` đứng trước Sprint 3 đúng 12 commit. Đã fast-forward nhánh PO03 đến `981f562`, không có conflict. Commit PO03 `091404f` đã push lên remote.
- Cập nhật `docs/api.md` mục 8.1, 8.3, 8.6, bảng lỗi và lịch sử; chốt D1–D5 trong `docs/sprint3-decisions.md`. Phần chưa triển khai được đánh dấu. Sửa bốn adapter frontend để mock chỉ bật khi `DEV` và cờ tường minh `VITE_USE_MOCK_API=true`; `.env.example` mặc định `false`. Thêm `GET /api/allergy-groups` đọc công khai `nhom_di_ung`, chỉ trả ID/slug/tên; test route gồm dữ liệu, rỗng và lỗi database. Danh sách báo cáo đọc tác giả từ đúng bảng POST/COMMENT theo nhóm ID; unit test kiểm tra hai loại cùng ID và báo cáo đã xử lý. GET/PUT dị ứng đọc tên nguyên liệu từ database và trả cùng từng hạn chế, không nhận tên từ body PUT.
- Gate trên nền PO03: backend `npm test` 341 Vitest + 10 Node PASS sau khi thêm route danh mục, tác giả báo cáo và tên nguyên liệu, với quyền loopback; backend `npm run lint` PASS. Frontend sau sửa adapter: `npm test` 237/237 PASS, `npm run lint` PASS (4 warning hiện có), `npm run build` PASS. Lần chạy backend đầu trong sandbox FAIL 298 ca do `listen EPERM 127.0.0.1`; lần chạy lại với loopback PASS. Đây là test mock/fixture, không phải E2E trên Supabase thật.
- GitHub status tại `091404f`: Vercel backend và frontend báo success; không thấy GitHub Actions run qua connector. Chưa smoke test các deployment này.
- Commit sửa bổ sung trên nhánh PO03: `091404f` (D1 và contract), `b872d81` (API danh mục nhóm dị ứng), `747243a` (tác giả đích báo cáo và tên nguyên liệu trong hồ sơ). Không PR nào được merge vào `main` trong lần kiểm kê này.

## PR và dependency

| PR | Head / base lúc kiểm kê | Kết luận |
|---|---|---|
| #37 PO03 | `385e2ab` / `huong/sprint3` | Đã đổi base sang `huong/sprint3`, title/body bằng `gh`; OPEN. Chưa merge. |
| #43 KAN-266/267 | `981f562` / `main` | Chứa chuỗi PO03 → BE17 → BE14 → BE16 → BE13 → BE15. Chưa merge: D2/D3 và migration triển khai chưa đạt. |
| #44 QA08 UI | `287a223` / `main` | Toàn bộ head là tổ tiên của #47; tránh merge hai lần, xác nhận #47 là PR thay thế khi đạt gate. |
| #47 V7 + QA08 | `44f7339` / `huong/sprint3` | Chứa `fix/ui` và #44 theo ancestry; chờ backend/FE Sprint 3 tích hợp và QA retest. |
| #45 BE18 | `8d3f73c` / `main` | Có thêm lọc `/dishes` và search, nhưng chưa chứng minh D4 trên database thật và tên nguyên liệu cảnh báo D5. Cần review logic món nhiều công thức, auth và phân trang sau tích hợp. |
| #46 BE19 | `5fc7802` / `main` | Đã chốt đầy đủ Like/Dislike/null; sửa trên nhánh tích hợp và bản nháp SQL, chưa đưa ngược vào head PR #46 hoặc merge main. |
| #42 DA05 | `0782c74` / `main` | Crawler phụ thuộc DB20; `sources.json` để `giay_phep: null`; báo cáo lưu 5 URL trên branch chưa được xác minh trên DB chung/QA07. |
| #48 tìm kiếm | `ee94da1` / `main` | Đã cherry-pick commit đơn `ee94da1` thành `64f878e` trên nhánh tích hợp và giữ D4; không merge PR cũ riêng. |
| #49 tích hợp | `huong/integration-sprint3-20261209` / `huong/sprint3` | Draft PR; gồm #37, #47, #45, FE14/16/17, #46 và cherry-pick #48 cùng sửa D2–D5/Like-Dislike. Chưa merge main vì gate DB/Jira/E2E. |
| #38 QA09, #39 QA08a, #40 QA07, #41 QA08 | Draft | Giữ draft. Bằng chứng hiện có chạy trên các candidate riêng, chưa nghiệm thu bản tích hợp. |

Branch FE `linh/sprint3-base`, `linh/fe13-profile`, `linh/fe14-allergy-filter`, `linh/fe16-admin`, `linh/fe17-interactions` đã có trên remote nhưng chưa có PR riêng trong danh sách #37–#48. FE14 (gồm FE13), FE16, FE17 đã được merge trên nhánh tích hợp; cần PR và nghiệm thu trước khi vào main. `linh/fe14-allergy-filter` đã có gate mock DEV ở commit `6905c5a`; bản sửa PO03 đồng bộ bốn adapter còn lại ở mức gate. Không tự merge các branch FE vào `main` khi contract/backend chưa đạt.

## Database

`origin/db` có DB15/16/17 và các migration `202611280003_profiles_allergies.sql`, `202611280004_community_foundation.sql`, `202611280005_allergy_queries.sql`, `202611300001_db17_community_security.sql`. Nền `huong/sprint3` có `202611300001_profile_allergy_api.sql`. Hai file cuối trùng version `202611300001`; chưa được giải quyết và không đổi tên file đã áp dụng khi chưa có lịch sử migration thật. Ngày 09/12, Supabase MCP chỉ liệt kê project không thuộc dự án và trả permission denied với ref đúng; ngày 10/12, sau khi người dùng nâng quyền Administrator và mở chat mới, lời gọi MCP trả `Unknown tool` trước khi có thể kiểm tra quyền project. Chưa xác nhận schema v2, RPC, RLS, grant, DB19/20 hoặc migration đã áp dụng trên môi trường triển khai. Không reset hay ghi database chung.

## Khoảng cách contract và blocker

| Phạm vi | Hiện trạng / việc cần hoàn thành | Phụ trách theo PR |
|---|---|---|
| D1 | Gate production đã sửa trên PO03; cần test production bundle và API thật sau tích hợp. | PO03, FE14 |
| D2 | Đã có bản nháp SQL/PGlite và refresh frontend cho nhiều báo cáo; chưa kiểm thử concurrency trên Postgres thật hoặc áp migration. | #43, DB17, FE16 |
| D3 | Backend trả `target_author_id`; FE16 đã dùng cho cả POST/COMMENT. Cần thử đích ẩn và khóa/mở trên database/Auth thật. | #43, FE16 |
| D4 | #45 và frontend tìm kiếm đã ở nền tích hợp; test mock/loopback PASS cho bốn route, phân trang và request khách/thành viên. Cần kiểm chứng RLS, token và dữ liệu thật, đối chiếu QA. | #45, FE14, DB15/16 |
| D5 | `GET /api/allergy-groups` và tên trong restrictions đã có trên nhánh PO03, chưa thử với database dự án. Đã thêm `unknown_allergy_ingredients` và cảnh báo FE trên nền tích hợp, chưa kiểm thử DB thật; UI không được tạo trang danh mục mới. | BE13/BE18, FE14 |
| BE19 | PO đã chốt Like/Dislike/null; nhánh tích hợp đã sửa API/FE, SQL ở dạng nháp chờ migration history. | PO, #46 |
| Jira | Plugin đã cài/kết nối với scope đọc Jira nhưng tool vẫn không có sau khi mở chat mới; web không đọc được KAN-267. Chưa xác định Sprint ID, issue, assignee, AC hay workflow. | Cần khôi phục khả năng gọi Atlassian MCP hoặc cung cấp bản xuất Jira chính thức. |
| GitHub PR metadata | Đã cập nhật PR #37 bằng `gh`; connector 403 không còn chặn công việc GitHub. | PO03 |

## Ma trận Jira Sprint 3 (chưa đủ dữ liệu)

Các key sau xuất hiện trong PR hoặc contract, **không phải danh sách toàn bộ Sprint 3**. Status Jira, assignee và AC chưa xác minh; không cập nhật Jira hay tự đánh dấu DONE.

| Jira key | Task theo PR/contract | Assignee | Status Jira | PR/commit | Code thực tế | Test | Kết luận |
|---|---|---|---|---|---|---|---|
| KAN-263 | PRIMARY khi đăng bài | Chưa xác minh | Chưa truy cập | #43 / `68f4155` | Có backend + RPC trên nhánh | Fixture PASS, DB thật chưa kiểm | IMPLEMENTED NOT MERGED |
| KAN-264 | Hồ sơ và dị ứng | Chưa xác minh | Chưa truy cập | #43 / `325dd77` | Có API trên nhánh, thiếu D5 | Fixture PASS, DB thật chưa kiểm | PARTIAL |
| KAN-265 | Vai trò và quyền | Chưa xác minh | Chưa truy cập | #43 | Có middleware, RLS phụ thuộc migration | Fixture PASS, DB thật chưa kiểm | IMPLEMENTED NOT MERGED |
| KAN-266 | Kiểm duyệt và khóa tài khoản | Chưa xác minh | Chưa truy cập | #43 | Có route, thiếu D2/D3 | Unit PASS, E2E chưa chạy | PARTIAL |
| KAN-267 | API contract Sprint 3 | Chưa xác minh | Chưa truy cập | #37, #43 | PO03 đã cập nhật D1–D5 trên nhánh | Review tài liệu, chưa ký nhận | IMPLEMENTED NOT MERGED |

## Sprint 4

Chưa lập kế hoạch task/phân công Sprint 4 vì chưa đọc được backlog, epic và Sprint 4 thật trên Jira, cũng chưa đối chiếu hết Sprint 3. Sau khi có quyền Jira: lấy đúng sprint và toàn bộ issue/subtask, đối chiếu AC với commit/test, comment nghiệm thu từng task, trình PO phần chuyển tiếp; chỉ sau đó sắp thứ tự dependency, phân công và gate integration/QA Sprint 4. Không tự chuyển task hoặc bấm Complete/Start Sprint.
