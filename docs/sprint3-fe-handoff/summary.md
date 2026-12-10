# Sprint 3 — Kết quả cuối cùng của Frontend

**Người ghi:** Linh Le (FE + SM) | **Ngày:** 07/12/2026 | **Ghi trên nhánh:** `linh/fe14-allergy-filter`
**Phạm vi:** chỉ sửa trong `frontend/` và `docs/sprint3-fe-handoff/`. Không đụng `backend/`, `supabase/`, `docs/api.md`. Không động tới Jira. **Chưa nhánh nào được push**, nhánh `linh/*` nào cũng không có upstream.
**Chi tiết từng task:** `docs/sprint3-fe-handoff.md` (Phase 0 đến 2) và `docs/sprint3-fe-handoff/fe13.md`, `fe14.md`, `fe17.md`.

**FE18 (KAN-274, bản đồ OSM, P1) không làm trong Sprint 3, dời sang Sprint 4.** Không có nhánh, không thêm `leaflet`.

---

## 1. Nhánh, commit, mã task, kết quả kiểm tra

Kết quả chạy lại ngày 07/12/2026 trong `frontend/` (`npm run lint`, `npm test`, `npm run build`) trên từng nhánh, tại commit đầu nhánh.

| Nhánh | Mã task | Tạo từ | Commit của nhánh (mới → cũ) | lint | test | build |
|---|---|---|---|---|---|---|
| `linh/sprint3-base` (không mở PR) | Phase 0 | `origin/huong/sprint3` (`981f562`) | `36f8f11` handoff + kết quả gốc; `50effbe` merge `origin/fix/ui` (không conflict) | 0 lỗi, 4 cảnh báo | 29 file, 238 pass | OK |
| `linh/fe12-fe15-verify` | FE12 (KAN-268), FE15 (KAN-271) | `linh/sprint3-base` | `21d962a` ghi chú tiêu chí "bài nháp" chờ PO; `c699cde` `useRequireMember` + test guard, redirect, menu | 0 lỗi, 4 cảnh báo | 31 file, 264 pass | OK |
| `linh/fe16-admin` | FE16 (KAN-272) | `linh/sprint3-base` | `ebf57b6` giữ dòng khi ẩn nội dung trả 404; `4bdb40f` trang báo cáo quản trị | 0 lỗi, 4 cảnh báo | 30 file, 279 pass | OK |
| `linh/fe13-profile` | FE13 (KAN-269) | `linh/sprint3-base` | `1f163ba` tìm nguyên liệu qua service thật; `30d6702` trang hồ sơ và dị ứng, `refreshProfile`, link menu | 0 lỗi, 4 cảnh báo | 35 file, 299 pass | OK |
| `linh/fe17-interactions` | FE17 (KAN-273) | `linh/fe12-fe15-verify` | `039acf1` cờ `COMMENT_REPLIES_ENABLED`; `1c2c878` cảm xúc, bình luận, chia sẻ, báo cáo | 0 lỗi, 4 cảnh báo | 38 file, 342 pass | OK |
| `linh/fe14-allergy-filter` | FE14 (KAN-270) | `linh/fe13-profile` | `bd7cbc5` xử lý 401; `bdb3da5` docs FE14; `1311094` thanh lọc và cảnh báo trên thẻ; `a52516e` gửi `allergy_group_ids` / Bearer; `6905c5a` chỉ bật mock adapter gợi ý ở dev | 0 lỗi, 4 cảnh báo | 42 file, **361 pass** | OK |

Bốn cảnh báo lint đều có sẵn từ gốc (`useIngredientSearch.js`, `IngredientPicker.jsx`, `useDishSuggestions.js`: set-state-in-effect; `SuggestSessionContext.jsx`: only-export-components), không nhánh nào thêm cảnh báo mới. Build luôn có cảnh báo chunk `index-*.js` lớn hơn 500 kB (có sẵn từ gốc). Chưa nhánh nào có ảnh chụp màn hình: cần backend chạy (`GET /api/me`) và, với FE16, tài khoản `vai_tro = 'ADMIN'`; hoặc chạy `VITE_USE_MOCK=true npm run dev`.

### Phụ thuộc giữa các nhánh

```
origin/huong/sprint3 ─┐
origin/fix/ui ────────┴─► main
                           │
              linh/sprint3-base (= huong/sprint3 + fix/ui + handoff Phase 0)
                ├── linh/fe12-fe15-verify ──► linh/fe17-interactions   (FE17 cần FE12/FE15: useRequireMember)
                ├── linh/fe16-admin                                     (độc lập, để PR riêng)
                └── linh/fe13-profile ──► linh/fe14-allergy-filter      (FE14 cần FE13: service allergyGroups, AllergySection)
```

- **Tất cả** nhánh cần `huong/sprint3` và `fix/ui` đã vào `main` (contract mục 8, kiểu dữ liệu, giao diện nền).
- **FE17 cần FE12/FE15** (dùng `useRequireMember()`): nhánh FE17 chứa hai commit của nhánh `fe12-fe15-verify`.
- **FE14 cần FE13** (dùng `services/allergyGroups.js`, mapper, `AllergySection`): nhánh FE14 chứa hai commit của FE13.
- FE16 độc lập, tạo từ `linh/sprint3-base`, để PR riêng.
- FE14 phụ thuộc **thêm vào backend BE18** (`origin/be17-allergy-filtering`, chưa merge): không có BE18 thì hai tab gợi ý không có lọc dị ứng ở production (xem mục 4).

### Thứ tự merge

`huong/sprint3` → `fix/ui` → FE12/FE15 → FE16 → FE13 → FE17 → FE14

**Ghi chú rebase:** khi `huong/sprint3` và `fix/ui` đã vào `main`, **rebase từng nhánh lên `main` trước khi mở PR**, theo đúng thứ tự trên, rồi mới rebase nhánh kế tiếp sau khi nhánh trước đã merge.
- Nhánh dựa trên `linh/sprint3-base` (`fe12-fe15-verify`, `fe16-admin`, `fe13-profile`): `git rebase origin/main <nhánh>`. Hai commit `36f8f11` và `50effbe` của nền sẽ được bỏ qua nếu nội dung đã có trên `main` (merge commit tự bị loại; `36f8f11` giữ lại ở PR đầu tiên được merge, vì nó tạo `docs/sprint3-fe-handoff.md`).
- Nếu nhóm merge bằng **squash**, commit sau khi squash khác commit gốc nên rebase thường sẽ trùng lặp: dùng `git rebase --onto origin/main <đầu nhánh trước, trước khi squash> <nhánh>`.
- `linh/fe17-interactions` rebase sau khi FE12/FE15 vào `main`; `linh/fe14-allergy-filter` rebase sau khi FE13 vào `main`.
- Chỗ dễ conflict: `lib/api/mock/server.js`, `lib/api/mock/seed.js`, `lib/api/mappers.js`, `i18n/vi.js`, `app/UserMenu.jsx`, `features/profile/AllergySection.jsx` (FE13 và FE14), `docs/sprint3-fe-handoff.md` (FE12 và FE16 cùng sửa mục 3). `PostDetailPage.jsx` chỉ FE17 sửa; `main.jsx` chỉ FE14 sửa. Các file handoff theo task (`fe13.md`, `fe14.md`, `fe17.md`) và `summary.md` không đụng nhau. `summary.md` chỉ nằm trên nhánh FE14.
- Chạy lại `npm run lint && npm test && npm run build` sau mỗi lần rebase.

---

## 2. Đề xuất trạng thái Jira (Linh tự cập nhật)

Theo DoD, **chưa merge thì chưa Done**: chưa PR nào được mở hay merge, nên không task nào được đề xuất Done.

| Task | Đề xuất | Lý do (một dòng) |
|---|---|---|
| FE12 KAN-268 | In Review (mở PR); **chờ PO** | Đã kiểm tra đạt theo tiêu chí, nhưng cách hiểu "bài nháp cũ không mất dữ liệu" đang chờ PO xác nhận. |
| FE13 KAN-269 | In Review | Code và test xong; nhóm dị ứng chạy mock cho tới khi có `GET /api/allergy-groups`, chưa merge. |
| FE14 KAN-270 | In Review, **ghi chú bị chặn bởi BE18** | FE xong; production chưa lọc được cho tới khi BE18 merge, và chưa có API danh sách nhóm dị ứng. |
| FE15 KAN-271 | In Review | `useRequireMember` và test guard xong, nằm cùng PR với FE12. |
| FE16 KAN-272 | In Review | Trang quản trị xong theo contract 8.3; còn thiếu `target_author_id` để khóa tác giả bình luận. |
| FE17 KAN-273 | In Review, **ghi chú bị chặn bởi BE19** | Giao diện xong; production thiếu `GET comments`, số đếm, `my_reaction`, `parent_id`, nên một phần chạy tạm. |
| FE18 KAN-274 | To Do, chuyển Sprint 4 | P1, quyết định không làm trong Sprint 3. |
| SM03 KAN-275 | Linh tự quyết | Việc điều phối của SM, ngoài phạm vi code. |

Khi từng PR được merge vào `main` và CI xanh thì chuyển task tương ứng sang Done.

---

## 3. Việc cần backend làm, theo người

### 3.1 Châu (BE18, BE19)

| # | Cần gì | Vì sao | FE đang tạm xử lý thế nào |
|---|---|---|---|
| 1 | **Merge BE18** (`origin/be17-allergy-filtering`, `f5dda49`) và rebase lên `huong/sprint3`; nhánh hiện tách từ `b253f63`, cũ hơn `huong/sprint3` | FE14 cần `allergy_group_ids`, `unknown_allergy_ingredient_ids`, `is_incomplete` ở `/api/suggestions` và `/api/dishes/match`. Chưa merge thì production không lọc dị ứng | FE gửi tham số và đọc trường; nếu response thiếu trường thì **không** hiện "Không thấy nguyên liệu bạn đã chọn" mà hiện cảnh báo "chưa xác định" |
| 2 | Đưa vào repo migration của `recipe_allergy_assessment` và `match_dishes_v2(p_allergy_group_ids)` | Không có trong `supabase/` của `huong/sprint3` lẫn BE18, nên không đối chiếu được SQL | Không ảnh hưởng FE |
| 3 | **Mã lỗi khi thành viên chưa có hồ sơ** gọi `/suggestions` hoặc `/dishes/match` (do `getCurrentProfile` trong `getAllergyClient`): xác nhận mã và nội dung | FE chưa biết trả về 409 hay lỗi khác | FE hiện thông báo lỗi chung kèm "Thử lại". 401 mở `ReloginDialog`, chạy lại đúng một lần |
| 4 | Ghi vào contract chỗ BE18 lệch mục 8.6: lọc làm ở `/suggestions` và `/dishes/match`, không phải `/api/dishes`; `/suggestions` chỉ thêm `recipe_id`, `is_incomplete` khi có lọc | Contract và code đang lệch | FE coi món là "đã đánh giá" chỉ khi có cả `unknown_allergy_ingredient_ids` (mảng) và `is_incomplete` (boolean) |
| 5 | **BE19 — số đếm:** `GET /api/posts` và `GET /api/posts/:id` trả thêm `like_count`, `comment_count`, `share_count` | Hai route GET không đổi trong BE19, nên danh sách và chi tiết bài không có số đếm | FE **ẩn** số đếm khi thiếu (không hiện 0); số 0 thật vẫn hiện |
| 6 | **BE19 — `my_reaction`:** `GET /api/posts/:id` đọc Bearer **tùy chọn** để trả `my_reaction` (hiện dùng client ẩn danh) | Giao diện không biết người dùng đã thích bài chưa | Nút Thích bắt đầu ở trạng thái chưa bật; bấm lần đầu vẫn gửi `like` (idempotent), phản hồi cho biết trạng thái thật; người đã thích trước đó phải bấm hai lần để bỏ thích |
| 7 | **BE19 — `GET /api/posts/:id/comments`** (contract 8.5) | Chưa có endpoint | Production: khung bình luận báo "Chưa tải được danh sách bình luận" kèm thử lại; bình luận vừa gửi trong phiên vẫn hiện. Dev: chạy mock |
| 8 | **BE19 — `parent_id`:** `POST /api/posts/:id/comments` nhận và trả `parent_id` | BE19 bỏ qua `parent_id` (lưu thành bình luận gốc) | FE **ẩn nút "Trả lời"** bằng cờ `COMMENT_REPLIES_ENABLED` (mặc định tắt). **Khi Châu nhận `parent_id` thì bật bằng `VITE_COMMENT_REPLIES=true`** (xem `fe17.md`). Bình luận cũ có `parentId` vẫn hiển thị lồng nhau |
| 9 | **BE19 — `dislike`:** `PUT /reaction` đang chỉ nhận `like \| null`; contract 8.7 có `dislike` và `dislike_count` | Lệch contract | FE chỉ làm nút Thích |
| 10 | **BE19 — route share:** đưa `POST /api/posts/:id/share` (`share_count`, `share_url`) vào `docs/api.md` (cùng Hương); cân nhắc chống trùng | Route không có trong contract; mỗi lần gọi ghi thêm một lượt, nên một người bấm nhiều lần sẽ tăng số đếm | FE gọi khi đã đăng nhập, lỗi bị bỏ qua; khách chỉ sao chép |
| 11 | **BE19 — migration** đặt sai thư mục `supabase/migrations/supabase/legacy-migrations/202612070001_post_interactions.sql` | Sai đường dẫn | Không ảnh hưởng FE |

### 3.2 Hương (contract, FE09, BE13, BE16)

| # | Cần gì | Vì sao | FE đang tạm xử lý thế nào |
|---|---|---|---|
| 1 | **Merge `huong/sprint3` và `fix/ui` vào `main`** (hỏi Hương có merge cả hai không) | Mọi nhánh FE cần hai nhánh này làm nền; thứ tự merge FE bắt đầu từ đây | `linh/sprint3-base` đã gộp hai nhánh, không conflict |
| 2 | **`GET /api/allergy-groups`** công khai, trả `[{ id, slug, name }]` (bảng `nhom_di_ung`) | Chưa có endpoint liệt kê nhóm dị ứng | FE13 và FE14 chạy mock ở dev; production báo "Chưa tải được danh sách nhóm dị ứng" kèm thử lại, **khách chưa chọn được nhóm** ở thanh lọc; nhóm đã lưu vẫn giữ và gửi lại đủ khi lưu hồ sơ |
| 3 | **`target_author_id`** trong `GET /api/admin/reports` | Báo cáo không trả ID tác giả; với `POST` FE lấy qua `GET /api/posts/:id` → `author.id`, với `COMMENT` không có cách; sau khi báo cáo `RESOLVED` bài bị ẩn nên cũng không tra được tác giả | Nút "Khóa tác giả" bị vô hiệu với báo cáo `COMMENT`, kèm chú thích |
| 4 | **Hành vi khi một đích có nhiều báo cáo** (handoff chung #12): xử lý một báo cáo `RESOLVED` thì các báo cáo còn lại của cùng đích ra sao | Hiện FE gặp 404 khi `RESOLVED` lần hai vì nội dung đã ẩn | FE hiện "Nội dung có thể đã bị ẩn bởi báo cáo khác. Hãy chọn Bỏ qua." và giữ dòng đó |
| 5 | **Tên nguyên liệu** ở `GET /api/me/allergies` (trả thêm `name`, hoặc cho `GET /api/ingredients?ids=`) và ở `unknown_allergy_ingredient_ids` (BE18) | API chỉ trả ID nên không có tên để hiển thị | Danh sách đã lưu hiện "Nguyên liệu #100", tên đúng chỉ với nguyên liệu vừa chọn trong phiên; cảnh báo dị ứng trên thẻ món không nêu tên nguyên liệu |
| 6 | **Lọc dị ứng ở `GET /api/dishes`** (contract 8.6 nói có, BE18 không làm) hoặc sửa contract cho khớp | `/search` không lọc dị ứng | FE14 chỉ nối hai tab gợi ý; `/search` không gửi tham số lọc và không có cảnh báo |
| 7 | **Review commit `6905c5a`** `[FE14] chỉ bật mock adapter gợi ý ở dev` (FE09) | `suggestionsApi.js` và `dishMatchApi.js` từng bật mock mặc định cả ở production | Mock chỉ bật khi `import.meta.env.DEV` và `VITE_USE_MOCK_API !== 'false'`; production gọi API thật; có test |
| 8 | **Mock mặc định của `ingredientsApi.js` và `ingredientEnhancementsApi.js`** (`VITE_USE_MOCK_API !== 'false'`, kể cả production) | Nếu quên đặt `VITE_USE_MOCK_API=false`, người dùng thật nhận dữ liệu nguyên liệu giả (bản build vẫn chứa chunk `ingredientEnhancements.mock`). Cùng cách sửa như `6905c5a` | Không sửa trong Sprint 3 (ngoài phạm vi); **trang hồ sơ không dùng adapter đó** (dùng `services/ingredients.js`, production luôn gọi API thật, có test chống import) |
| 9 | **API liệt kê tài khoản bị khóa** (handoff chung #9) | Không có cách tìm tài khoản bị khóa để mở khóa | FE16 thêm ô "Mở khóa tài khoản theo mã" (nhập UUID + lý do) |
| 10 | Bổ sung contract: `POST /api/posts/:id/share` (cùng Châu), `dislike` (mục 8.7), `parent_id` (8.5) cho khớp thực tế BE19 | Contract và BE19 lệch | Xem bảng Châu mục 5 đến 10 |

> **Sửa nhỏ so với `fe13.md` mục 3:** `fe13.md` ghi `suggestionsApi.js` và `dishMatchApi.js` còn mock mặc định ở production. Hai adapter này đã được sửa ở commit `6905c5a` (FE14); chỉ còn `ingredientsApi.js` và `ingredientEnhancementsApi.js`. Khi merge FE13 trước FE14, đọc ghi chú này.

---

## 4. Câu hỏi còn mở cho PO

1. **FE12 — tiêu chí "bài nháp cũ không mất dữ liệu":** hiện chưa có tính năng nháp (form không gửi `status`, `/me/drafts` vẫn là trang "Đang xây dựng"). FE tạm hiểu là (a) dữ liệu form không mất khi gửi lỗi, và (b) bài đã đăng cũ thiếu `role` vẫn hiển thị; cả hai đạt. **Không làm lưu nháp.** PO xác nhận cách hiểu này, hay muốn có bản nháp lưu lại (việc mới, cần contract và backend trước).
2. **Giới hạn độ sâu bình luận** (PO03 mục 4): FE giả định hiển thị tối đa 3 cấp; cấp 4 trở đi cùng mức thụt với cấp 3 và "Trả lời" ở đó gắn vào bình luận cấp 3. Cả nhóm cần chốt (có giữ 3 cấp không, có giới hạn ở backend không).

---

## 5. Nội dung PR (tiếng Việt)

Gợi ý người review: Hương cho FE12/FE15, FE16, FE13; Châu cho FE17, FE14. Không PR nào cần thêm dòng ghi công cụ.

### PR 1 — `linh/fe12-fe15-verify` → `main` (FE12 KAN-268, FE15 KAN-271)

**Tiêu đề:** `[FE12][FE15] Kiểm tra form đăng bài theo AC, thêm useRequireMember và test guard`

**Tóm tắt**
- FE12: chỉ kiểm tra theo tiêu chí nghiệm thu, **không sửa code**. Kết quả ghi trong `docs/sprint3-fe-handoff.md`.
- FE15: thêm `useRequireMember()` và bổ sung test guard còn thiếu.

**Thay đổi**
- `features/auth/useRequireMember.js` (+ test): trả `true` nếu là thành viên; khách hoặc tài khoản bị chặn thì chuyển sang `/login?redirectTo=<đường dẫn + query>` và trả `false`; khi phiên đang kiểm tra (`loading`) trả `false` **mà không chuyển trang**.
- `guards.test.jsx`, `lib/redirect.test.js`: `redirectTo` giữ nguyên query string; sau đăng nhập quay lại đúng trang kèm query; URL ngoài (`https://`, `//`, `/\`, `javascript:`, `data:`) bị `safeRedirect` chặn.
- `app/UserMenu.test.jsx`: link `/admin/reports` hiện với `ADMIN`, không hiện với `USER`, thành viên chưa tải hồ sơ hay khách. Menu "Quản trị" đã có sẵn nên không sửa.
- `docs/sprint3-fe-handoff.md`: kết quả kiểm tra FE12 và FE15; ghi chú tiêu chí "bài nháp" đang chờ PO.

**Kiểm thử**: lint 0 lỗi, 4 cảnh báo có sẵn; test 31 file, 264 pass (gốc 29 file, 238); build OK.

**Cần PO**: xác nhận cách hiểu tiêu chí "bài nháp cũ không mất dữ liệu" (xem `summary.md` mục 4).

**Phụ thuộc / merge**: cần `huong/sprint3` và `fix/ui` đã vào `main`; rebase lên `main` trước khi mở PR. Merge **trước** FE16, FE13, FE17.

### PR 2 — `linh/fe16-admin` → `main` (FE16 KAN-272)

**Tiêu đề:** `[FE16] Trang quản trị báo cáo: xử lý, bỏ qua, khóa và mở khóa tài khoản`

**Tóm tắt**: trang `/admin/reports` (trong `RequireRole`) theo contract 8.3, không phụ thuộc nhánh nào khác ngoài nền.

**Thay đổi**
- `services/admin.js`: bỏ `hideContent`; thêm `resolveReport` (`PUT /api/admin/reports/:id/resolution`) và `setUserStatus` (`PUT /api/admin/users/:id/status`). `mapReport` theo contract (không còn `excerpt`, `reportCount`, `resolution`).
- `features/admin/`: `AdminReportsPage`, `ReasonDialog`, `UnlockAccountForm`, `adminErrors`; chuỗi trong `i18n/vi.js`.
- Mock: seed theo shape contract, ba route đúng contract, `409 REPORT_ALREADY_EXISTS`.
- Hành vi: bộ lọc Chờ xử lý (mặc định) / Tất cả / Đã xử lý / Đã bỏ qua; đang lọc "Chờ xử lý" thì xử lý xong bỏ dòng và giảm `meta.total`; báo cáo không có excerpt nên chỉ hiện link `/posts/:id` hoặc mã bình luận; hộp thoại bắt buộc lý do, hai nút bị vô hiệu khi đang gửi; khóa hoặc mở khóa bị 500 hiện "Chưa đồng bộ xong, hãy gửi lại." và **không tự thử lại**; `RESOLVED` trả 404 hiện "Nội dung có thể đã bị ẩn bởi báo cáo khác. Hãy chọn Bỏ qua." và giữ dòng; 401 chuyển đăng nhập, 403 "không có quyền".

**Kiểm thử**: lint 0 lỗi, 4 cảnh báo có sẵn; test 30 file, 279 pass; build OK, bản production không chứa mock.

**Cần backend (Hương)**: `target_author_id` trong `GET /api/admin/reports` (nút "Khóa tác giả" đang bị vô hiệu với báo cáo `COMMENT`); hành vi khi một đích có nhiều báo cáo; API liệt kê tài khoản bị khóa (đang dùng ô mở khóa theo UUID).

**Phụ thuộc / merge**: độc lập; cần `huong/sprint3` và `fix/ui` trong `main`. Conflict có thể ở `mock/server.js`, `mock/seed.js`, `mappers.js`, `i18n/vi.js` và mục 3 của `docs/sprint3-fe-handoff.md`.

### PR 3 — `linh/fe13-profile` → `main` (FE13 KAN-269)

**Tiêu đề:** `[FE13] Trang hồ sơ cá nhân và dị ứng/kiêng kỵ`

**Tóm tắt**: trang `/me/profile` (trong `RequireAuth`) theo contract 8.1, link "Hồ sơ" trong menu người dùng.

**Thay đổi**
- `ProfileForm` (tên hiển thị, ảnh đại diện, ghi chú ăn uống) và `AllergySection` (nhóm dị ứng, nguyên liệu hạn chế Dị ứng/Kiêng) lưu riêng, mỗi phần có loading, lỗi và thử lại.
- `PUT` hồ sơ luôn gửi đủ 3 trường; `PUT` dị ứng luôn gửi đủ cả hai mảng (rỗng là `[]`); **không bao giờ gửi `user_id`**.
- `AuthProvider.refreshProfile()`: header đổi tên ngay sau khi lưu; không sửa luồng đăng nhập.
- Service mới: `me` (hồ sơ, dị ứng), `allergyGroups`, `ingredients` (`GET /api/ingredients`). Trang hồ sơ **không dùng** `api/ingredientsApi.js` (adapter đó bật mock mặc định ở production, có thể lưu ID nguyên liệu giả vào hồ sơ dị ứng); có test chống import.
- 400, 401, 403, 409, 5xx xử lý riêng; dữ liệu đã nhập được giữ nguyên.

**Kiểm thử**: lint 0 lỗi, 4 cảnh báo có sẵn; test 35 file, 299 pass; build OK.

**Cần backend**: `GET /api/allergy-groups` (chạy mock ở dev, production báo "Chưa tải được danh sách nhóm dị ứng" kèm thử lại; nhóm đã lưu vẫn được giữ và gửi lại đủ); `GET /api/me/allergies` trả thêm tên nguyên liệu.

**Phụ thuộc / merge**: cần `huong/sprint3` và `fix/ui` trong `main`; merge **sau** FE16, **trước** FE14. Conflict có thể ở `mock/*`, `mappers.js`, `i18n/vi.js`, `UserMenu.jsx`.

### PR 4 — `linh/fe17-interactions` → `main` (FE17 KAN-273)

**Tiêu đề:** `[FE17] Tương tác bài viết: thích, bình luận, sao chép liên kết, báo cáo`

**Tóm tắt**: trang chi tiết bài có nút Thích, khung bình luận, sao chép liên kết và báo cáo. Gọi BE19 thật ở phần đã có, phần còn thiếu chạy mock theo contract 8.5 và 8.7. **Nhánh này chứa hai commit của FE12/FE15 (cần `useRequireMember`): merge PR 1 trước.**

**Thay đổi**
- Service `reactions` (chỉ `like | null`), `comments`, `shares`, `reports` (bình luận), mapper số đếm có thể `null`; mock theo BE19 và contract 8.5.
- Nút **Thích** có số đếm, cập nhật lạc quan, lỗi thì hoàn tác. **Sao chép liên kết** có dự phòng; thành viên gọi thêm `POST /share` để đếm. **Báo cáo** bài và bình luận bắt buộc lý do, 409 hiện "Bạn đã báo cáo nội dung này."
- Bình luận hiển thị **dạng text thuần**, tối đa 2000 ký tự, thụt tối đa 3 cấp (cấp 4 trở đi cùng mức thụt với cấp 3).
- Khách đọc được; bấm Thích, Viết bình luận, Báo cáo thì `useRequireMember()` chuyển sang đăng nhập và quay lại đúng bài.
- Số đếm hiển thị chỉ khi API trả (không hiện 0 giả).
- **Cờ `COMMENT_REPLIES_ENABLED`** (mặc định tắt; bật khi `DEV && VITE_USE_MOCK=true` hoặc `VITE_COMMENT_REPLIES=true`): tắt thì ẩn nút "Trả lời", vì BE19 bỏ qua `parent_id` (trả lời sẽ bị lưu thành bình luận gốc). **Bật cờ khi Châu nhận `parent_id`.**

**Kiểm thử**: lint 0 lỗi, 4 cảnh báo có sẵn; test 38 file, 342 pass; build OK, bản production không chứa mock.

**Cần backend (Châu)**: số đếm ở hai route GET; `my_reaction` (Bearer tùy chọn ở `GET /posts/:id`); `GET /posts/:id/comments`; `parent_id` ở comment POST; `dislike`; ghi route share vào contract.

**Giới hạn hiện biết ở production**: khung bình luận báo "Chưa tải được danh sách bình luận" (kèm thử lại) cho tới khi có `GET comments`; người đã thích trước đó phải bấm hai lần để bỏ thích.

**Cần cả nhóm**: chốt giới hạn 3 cấp bình luận.

**Phụ thuộc / merge**: cần FE12/FE15 đã merge. Conflict có thể ở `mock/*`, `mappers.js`, `i18n/vi.js`; `PostDetailPage.jsx` chỉ nhánh này sửa. `ReportDialog` (FE17) và `ReasonDialog` (FE16) giống khoảng 80%, có thể gộp sau.

### PR 5 — `linh/fe14-allergy-filter` → `main` (FE14 KAN-270 + `summary.md`)

**Tiêu đề:** `[FE14] Lọc dị ứng cho khách và cảnh báo trên thẻ món ở hai tab gợi ý`

**Tóm tắt**: khách chọn nhóm dị ứng (lưu trong `sessionStorage`), thành viên được lọc theo hồ sơ; thẻ món cảnh báo khi chưa rõ nguyên liệu. **Nhánh này chứa hai commit của FE13: merge PR 3 trước. Cần backend BE18 (`origin/be17-allergy-filtering`) để lọc thật ở production.**

**Thay đổi**
- Commit riêng `6905c5a` **chỉ bật mock adapter gợi ý ở dev**: `suggestionsApi.js` và `dishMatchApi.js` từng bật mock mặc định cả ở production. **Cần Hương (FE09) review.** Không sửa `ingredientsApi.js` và `ingredientEnhancementsApi.js` (còn mock mặc định).
- `features/allergy/`: `AllergyFilterProvider` (khách gửi `allergy_group_ids` dạng CSV; thành viên chỉ gửi Bearer, **không gửi lựa chọn tạm của khách**; không gọi API khi phiên đăng nhập chưa khôi phục xong), `AllergyFilterBar` trên `/goi-y`, `AllergyNote` trên thẻ món, lưu trữ `hnag.guestAllergyGroups` chịu được `sessionStorage` bị chặn.
- Kết quả đã lấy theo bộ lọc khác bị xóa khi bộ lọc đổi (chọn nhóm, đăng nhập/đăng xuất, đổi tài khoản, lưu hồ sơ dị ứng); phản hồi tới muộn bị bỏ.
- **Quy tắc PO03 mục 3**: không có chữ "an toàn" ở bất kỳ đâu; món có nguyên liệu chưa rõ vẫn hiện kèm "Chưa xác định được nguyên liệu này có chứa chất dị ứng bạn đã chọn hay không"; tối đa chỉ nói "Không thấy nguyên liệu bạn đã chọn". Có test cho cả hai điều này.
- **401** ở hai tab: dùng lại `ReloginDialog` có sẵn, đăng nhập xong chạy lại đúng một lần; lần chạy lại vẫn 401 thì chỉ hiện lỗi, không lặp.
- `docs/sprint3-fe-handoff/fe14.md` (chỗ BE18 lệch contract 8.6), `summary.md` (kết quả cuối).

**Kiểm thử**: lint 0 lỗi, 4 cảnh báo có sẵn; test 42 file, 361 pass; build OK, bản production không còn dữ liệu mock của hai tab gợi ý.

**Cần backend**: BE18 merge; `GET /api/allergy-groups` (khách chưa chọn được nhóm ở production nếu chưa có); mã lỗi khi thành viên chưa có hồ sơ; quyết định lọc ở `/api/dishes` (FE14 không nối `/search`); tên nguyên liệu cho `unknown_allergy_ingredient_ids`.

**Phụ thuộc / merge**: cần FE13 đã merge. Conflict có thể ở `i18n/vi.js`, `features/profile/AllergySection.jsx`; `main.jsx` chỉ nhánh này sửa.
