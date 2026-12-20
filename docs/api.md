# API Contract - "Hôm nay ăn gì?" (Sprint 1–3)

> **Trạng thái:** Mục 1–6: bản chốt Sprint 1 (v1.0), khớp schema Supabase thực tế (đối chiếu ngày 11/11/2026). **Mục 7: bản nháp Sprint 2 (v2.0), chờ TV2, TV3, TV4 xác nhận.** **Mục 10: bản nháp Sprint 4 (BE20).**
> **Sprint 3:** Mục 8 ghi contract KAN-267, gồm hành vi hiện tại và các phần **chưa triển khai**.
> **Áp dụng cho:** Frontend (TV2), Backend (TV1, TV4), Database (TV3), QA/DevOps (TV5).

---

## 1. Quy ước chung

- **Base URL (dev):** `http://localhost:3000`. Frontend gọi qua Vite proxy `/api`.
- Mọi endpoint nghiệp vụ nằm dưới tiền tố `/api`.
- **Định dạng dữ liệu:** JSON, UTF-8, header `Content-Type: application/json`.
- **Thời gian:** ISO 8601 UTC, ví dụ `2026-11-11T09:30:00.000Z`.
- **ID:**
  - `post.id`, `dish.id`, `ingredient_id` là **số nguyên** (khớp `bigint` trong DB), ví dụ `17`.
  - `author.id` là **UUID** (khớp `nguoi_dung.ma_nd`).
- **Xác thực:** header `Authorization: Bearer <access_token>` (token do Supabase Auth cấp).
- **Tên trường JSON** dùng `snake_case` tiếng Anh. Backend chịu trách nhiệm ánh xạ sang cột DB (xem mục 5).

### 1.1. Response thành công

Đối tượng đơn lẻ:
```json
{ "data": { } }
```

Danh sách có phân trang:
```json
{ "data": [ ], "meta": { "page": 1, "limit": 20, "total": 37 } }
```

### 1.2. Response lỗi

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu không hợp lệ",
    "details": [
      { "field": "ingredients[0].quantity", "message": "Định lượng phải là số lớn hơn 0" }
    ]
  }
}
```
Mảng `details` chỉ có khi `code` là `VALIDATION_ERROR`.

| HTTP | `code` | Khi nào trả về |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Thiếu trường, sai kiểu, sai giá trị, ID không phải số nguyên dương, nguyên liệu trùng trong cùng công thức, JSON sai cú pháp. |
| 401 | `UNAUTHORIZED` | Thiếu token, token sai hoặc hết hạn. |
| 403 | `FORBIDDEN` | Tài khoản bị khóa hoặc không được phép truy cập. |
| 409 | `PROFILE_NOT_FOUND` | Tài khoản đã xác thực nhưng chưa có hồ sơ trong `nguoi_dung`. |
| 404 | `NOT_FOUND` | Không tìm thấy tài nguyên hoặc endpoint không tồn tại. |
| 500 | `INTERNAL_ERROR` | Lỗi máy chủ. Message chung chung, không lộ stack trace hay SQL. |
| 409 | `REPORT_ALREADY_PROCESSED` | Báo cáo đã được xử lý; yêu cầu xử lý tiếp không ghi đè quyết định trước. Chưa triển khai. |

### 1.3. Phân trang

- `page`: mặc định `1`, tối thiểu `1`.
- `limit`: mặc định `20`, tối thiểu `1`, tối đa `50`.
- Sai kiểu hoặc vượt giới hạn trả `400 VALIDATION_ERROR`.

---

## 2. Endpoints

### 2.1. `GET /api/health`
- Quyền: công khai.
- Response `200`: `{ "status": "ok" }`

---

### 2.2. `POST /api/posts` — Tạo bài viết công thức

- Quyền: **cần đăng nhập**.
- `author` luôn lấy từ token. Mọi trường `author_id`, `user_id` trong body bị bỏ qua.
- Backend luôn ghi `loai_bai = 'RECIPE'` và `trang_thai = 'PUBLIC'`.
- Một request tạo đồng thời `cong_thuc`, `ct_nguyen_lieu`, `buoc_cong_thuc`, `bai_dang` trong một transaction.

#### Request body
```json
{
  "dish_id": 17,
  "title": "Phở bò nhà làm, nước dùng trong",
  "content": "Công thức nấu phở bò nước trong, ngọt xương.",
  "ingredients": [
    { "ingredient_id": 100, "quantity": 500, "unit": "g", "role": "PRIMARY" },
    { "name": "hành tây", "quantity": 1, "unit": "củ" },
    { "name": "muối", "quantity": null, "unit": null }
  ],
  "steps": [
    { "content": "Chần xương với nước sôi 5 phút rồi rửa sạch." },
    { "content": "Hầm xương 3 tiếng với hành, gừng nướng." }
  ]
}
```

#### Validation

| Trường | Bắt buộc | Quy tắc | Cột DB |
|---|---|---|---|
| `dish_id` | Có | Số nguyên dương, món phải tồn tại và `ACTIVE`. | `cong_thuc.ma_mon` |
| `title` | Có | 3–150 ký tự sau khi trim. | `bai_dang.tieu_de`, `cong_thuc.ten_ct` |
| `content` | Không | 1–2000 ký tự sau khi trim. Nếu không gửi, backend dùng `title`. | `bai_dang.noi_dung` |
| `ingredients` | Có | Mảng 1–50 phần tử. | `ct_nguyen_lieu` |
| `ingredients[].ingredient_id` / `.name` | Có ít nhất 1 trong 2 | Có cả hai thì ưu tiên `ingredient_id`. `name` 1–100 ký tự. Nguyên liệu không được trùng trong cùng công thức. | `ct_nguyen_lieu.ma_nl`, `nguyen_lieu.ten_nl` |
| `ingredients[].quantity` | Không | Số `> 0` hoặc `null`. Không nhận chuỗi. | `ct_nguyen_lieu.so_luong` |
| `ingredients[].unit` | Không | Chuỗi 1–30 ký tự hoặc `null`. | `ct_nguyen_lieu.don_vi` |
| `ingredients[].role` | Không | `PRIMARY` hoặc `SECONDARY`. Mặc định `SECONDARY`. | `ct_nguyen_lieu.vai_tro_nl` |
| `steps` | Có | Mảng 1–50 phần tử. | `buoc_cong_thuc` |
| `steps[].content` | Có | 1–1000 ký tự sau khi trim. Thứ tự (`order`) do backend tự đánh số 1, 2, 3... theo thứ tự mảng. | `buoc_cong_thuc.noi_dung`, `stt` |

**Xử lý nguyên liệu gõ tay (`name`):** backend so khớp `ten_nl` không phân biệt hoa thường sau khi trim. Có thì dùng nguyên liệu đó, chưa có thì tự tạo mới trong `nguyen_lieu`.

Mỗi công thức phải có ít nhất một phần tử gửi `"role": "PRIMARY"`. Các nguyên liệu khác có thể bỏ `role` để dùng mặc định `SECONDARY` (mục 8.4).

#### Response `201 Created`
Trả cùng cấu trúc với `GET /api/posts/:id`:
```json
{
  "data": {
    "id": 51,
    "title": "Phở bò nhà làm, nước dùng trong",
    "content": "Công thức nấu phở bò nước trong, ngọt xương.",
    "created_at": "2026-11-11T09:30:00.000Z",
    "dish": { "id": 17, "name": "Chả trứng" },
    "author": { "id": "44444444-4444-4444-4444-444444444444", "display_name": "Minh" },
    "ingredients": [
      { "ingredient_id": 100, "name": "Gầu bò", "quantity": 500, "unit": "g", "role": "PRIMARY" },
      { "ingredient_id": 210, "name": "hành tây", "quantity": 1, "unit": "củ", "role": "SECONDARY" },
      { "ingredient_id": 211, "name": "muối", "quantity": null, "unit": null, "role": "SECONDARY" }
    ],
    "steps": [
      { "order": 1, "content": "Chần xương với nước sôi 5 phút rồi rửa sạch." },
      { "order": 2, "content": "Hầm xương 3 tiếng với hành, gừng nướng." }
    ]
  }
}
```

#### Lỗi
- `400 VALIDATION_ERROR`: dữ liệu sai (xem bảng validation), `dish_id` không tồn tại, nguyên liệu trùng hoặc thiếu nguyên liệu `PRIMARY`. Khi thiếu `PRIMARY`, lỗi chỉ rõ trường `ingredients` theo ví dụ ở mục 8.4.
- `401`: thiếu hoặc sai token.
- `403`: tài khoản `LOCKED`.
- `500`: lỗi máy chủ.

---

### 2.3. `GET /api/posts` — Danh sách bài viết

- Quyền: công khai.
- Chỉ trả bài có `loai_bai = 'RECIPE'` và `trang_thai = 'PUBLIC'`, sắp xếp mới nhất trước (`tao_luc` giảm dần).
- Query: `page`, `limit` (xem mục 1.3).

#### Response `200`
```json
{
  "data": [
    {
      "id": 51,
      "title": "Phở bò nhà làm, nước dùng trong",
      "created_at": "2026-11-11T09:30:00.000Z",
      "dish": { "id": 17, "name": "Chả trứng" },
      "author": { "id": "44444444-4444-4444-4444-444444444444", "display_name": "Minh" }
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 37 }
}
```
Không có bài nào thì trả `"data": []` với mã `200`.

Lỗi: `400` (page/limit sai), `500`.

---

### 2.4. `GET /api/posts/:id` — Chi tiết bài viết

- Quyền: công khai.
- `:id` là số nguyên dương.
- Chỉ trả bài `RECIPE` + `PUBLIC`. Bài ở trạng thái khác hoặc loại `REVIEW` trả `404`.
- Từ Sprint 4, xem 10.6: route trả cả bài REVIEW.

#### Response `200`
Cấu trúc giống response `201` của `POST /api/posts` (mục 2.2).

Lỗi:
- `400`: `:id` không phải số nguyên dương.
- `404`: không tìm thấy bài viết.
- `500`: lỗi máy chủ.

---

### 2.5. `GET /api/dishes` — Tra cứu món ăn (TV4)

- Quyền: công khai.
- Chỉ trả món có `trang_thai = 'ACTIVE'`, sắp xếp theo `name` tăng dần.

#### Query
| Tham số | Mô tả |
|---|---|
| `search` | Tùy chọn. Tìm theo tên món, không phân biệt hoa thường. |
| `ingredients` | Tùy chọn (P1, API-02). Danh sách `ingredient_id` cách nhau bằng dấu phẩy, ví dụ `ingredients=1,5,9`. Trả các món có công thức chứa **tất cả** nguyên liệu đó. Kết hợp được với `search`. Giá trị không phải số nguyên dương trả `400`. Tối đa 20 ID. |
| `page`, `limit` | Xem mục 1.3. |

#### Response `200`
```json
{
  "data": [
    {
      "id": 17,
      "name": "Chả trứng",
      "description": "Mô tả ngắn hoặc null",
      "image_url": null
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

Lỗi: `400`, `500`.

---

### 2.6. `GET /api/me` — Hồ sơ người dùng hiện tại

- Quyền: cần đăng nhập; backend lấy `ma_nd` từ access token đã xác thực, không nhận user ID từ query/body.
- Response `200`: trả trực tiếp hồ sơ theo các cột DB để tương thích với Frontend hiện tại; không trả email hoặc dữ liệu nhạy cảm.

```json
{
  "ma_nd": "44444444-4444-4444-4444-444444444444",
  "ten_hien_thi": "Minh",
  "anh_dai_dien": null,
  "vai_tro": "USER",
  "trang_thai": "ACTIVE"
}
```

Lỗi:
- `401 UNAUTHORIZED`: thiếu token, token sai hoặc hết hạn.
- `403 FORBIDDEN`: hồ sơ không ở trạng thái `ACTIVE`.
- `409 PROFILE_NOT_FOUND`: tài khoản đã xác thực nhưng chưa có hồ sơ.
- `500 INTERNAL_ERROR`: lỗi khi đọc hồ sơ.

Hồ sơ cá nhân mở rộng và dị ứng/kiêng kỵ xem mục 8.1.

---

## 3. Quy tắc thay đổi contract

1. Contract không được tự ý thay đổi tên trường, cấu trúc response hoặc mã lỗi.
2. Muốn thay đổi: báo trước cho TV1 (PO/Backend Lead) và TV2 (Frontend Lead), ghi lý do vào mục "Lịch sử thay đổi", rồi thông báo cho cả nhóm.

---

## 4. Lịch sử thay đổi

| Ngày | Phiên bản | Người đổi | Nội dung |
|---|---|---|---|
| 11/11/2026 | 1.0 | TV1 | Chốt bản Sprint 1 theo schema Supabase thực tế (ID bigint, bảng `bai_dang`/`cong_thuc`, thêm `content`, `role`, tham số `ingredients`). |
| 22/11/2026 | 2.0 | TV1 | Thêm endpoint Sprint 2 (mục 7). Bản nháp, chờ TV2/TV3/TV4 xác nhận. Mục 1–2 giữ nguyên. |
| 22/11/2026 | 2.0 (nháp) | TV1 | PO chốt: `servings` nullable và hiện luôn `null`; quy tắc `cook_time_minutes` của món; công thức công khai (đề xuất, chờ TV3); BE12 `suggest-next` và FE11 dời Sprint 3. Bổ sung cột trả về của `search_ingredients`, `match_dishes` quan sát từ Supabase. |
| 22/11/2026 | 2.0 (nháp) | TV1 | Đối chiếu với migration DB10–DB12 trên nhánh `origin/db` (`23b78ef`): chốt trọng số 2:1 và ngưỡng `readiness`; quy tắc BE10 ánh xạ `COOK_NOW`/`INCOMPLETE`, luôn truyền `p_include_pantry`, lỗi `22023` → 400; BE12 trở lại P1 (làm từ `match_dishes`); mã tag API ↔ `tag.slug` kebab-case. |
| 22/11/2026 | 2.0 (nháp) | TV1 | PO duyệt: Q15 (mã tag API in hoa ↔ slug kebab-case, hai chiều), Q16 (chỉ gợi ý món `ACTIVE` có ảnh và mô tả), Q4 (BE10 chỉ trả món có công thức chứa ≥ 1 nguyên liệu người dùng chọn, tủ bếp không tính), Q17 (`incomplete = NOT du_thong_tin_huong_dan`), Q3 (backend kiểm tra bài đăng gắn kèm phải `PUBLIC`), `flavor = null` ở Sprint 2, BE12 có `pantry` và tối đa 10 phần tử. Backlog Sprint 3: tìm nguyên liệu theo từ ở giữa tên. |
| 23/11/2026 | 2.0 (nháp) | TV1 | Đóng Q14: `service_role` đã gọi được `match_dishes` và đọc được `thong_tin_cong_thuc` sau khi TV3 chạy GRANT. |

---

## 5. Ánh xạ JSON ↔ Database

| JSON | Bảng.cột DB |
|---|---|
| `dish.id`, `dish.name`, `description`, `image_url` | `mon_an.ma_mon`, `ten_mon`, `mo_ta_ngan`, `hinh_anh` |
| `author.id`, `author.display_name` | `nguoi_dung.ma_nd`, `ten_hien_thi` |
| `post.id`, `title`, `content`, `created_at` | `bai_dang.ma_bai`, `tieu_de`, `noi_dung`, `tao_luc` |
| `post.dish` | `bai_dang.ma_ct` → `cong_thuc.ma_mon` → `mon_an` |
| `ingredients[]` | `ct_nguyen_lieu` (`so_luong`, `don_vi`, `vai_tro_nl`) + `nguyen_lieu` (`ma_nl`, `ten_nl`) |
| `steps[]` | `buoc_cong_thuc` (`stt` → `order`, `noi_dung` → `content`) |

Không trả email, số điện thoại hoặc dữ liệu nhạy cảm của người dùng qua API công khai.

---

## 6. Việc còn mở

| # | Nội dung | Người phụ trách |
|---|---|---|
| 1 | Áp dụng và kiểm thử `create_post_with_recipe` trên staging; SQL đã có trong repo nhưng chưa xác nhận trạng thái DB. | TV3 |
| 2 | Chạy `supabase/grant_service_role_profile_read.sql` trên staging; xác nhận quyền `service_role` đọc `nguoi_dung` và quyền RPC cho các luồng bài viết. | TV3 |

---

## 7. Sprint 2 — Gợi ý, đối sánh nguyên liệu, tìm món, công thức (v2.0, bản nháp)

> Mục 7 được thêm sau mục 1–6 để không đổi số mục của bản v1.0 (các tài liệu khác đang tham chiếu "mục 5"). Mục 1–2 không đổi và vẫn áp dụng.
> **Nguồn schema (ưu tiên từ trên xuống):** migration DB10–DB12 trong `supabase/migrations/` trên nhánh `origin/db` (commit `23b78ef`, TV3), rồi `docs/schema-notes.md` và SQL khác trong `supabase/`, rồi [snapshot đọc từ Supabase ngày 22/11/2026](schema-snapshot-2026-11-22.md) (không phải migration; đối chiếu với migration ở mục 6 của snapshot).
> Chỗ ghi `TODO` là phần các nguồn trên chưa trả lời được; không suy đoán tên bảng, cột, RPC.
> Quy tắc xếp mức sẵn sàng đã đối chiếu với SQL của RPC `match_dishes` và khớp (mục 7.3). Nếu migration đổi thì mục này sửa theo migration.

### 7.0. Quy ước chung Sprint 2

- **Mọi endpoint mục 7 đều công khai**, không cần đăng nhập. Header `Authorization` nếu có thì bị bỏ qua.
- Key JSON **tiếng Anh `snake_case`**. Envelope và format lỗi như mục 1.1 và 1.2 (`VALIDATION_ERROR` kèm `details`, `NOT_FOUND`, `INTERNAL_ERROR`).
- Chỉ trả món có `trang_thai = 'ACTIVE'`. Món `HIDDEN`/`DELETED` luôn như không tồn tại (404 khi truy cập theo ID).
- **Tham số dạng CSV** (`exclude`, `the`, `ingredients`): các phần tử cách nhau bằng dấu phẩy, không có khoảng trắng. Chuỗi rỗng (`exclude=`) coi như không gửi, **không** trả 400. Phần tử rỗng ở giữa (`1,,2`) trả 400.
- **Danh sách ID** trong CSV: số nguyên dương, loại trùng trước khi xử lý.
- **Mã (code):** chữ in hoa, số và `_` (ví dụ `TROI_MUA`, `MAN`, `BAC`). Mã không nằm trong tập cho phép trả 400.
- **Mã tag hoàn cảnh** (chip tab Gợi ý): `TROI_MUA`, `LUOI_NAU`, `CUOI_THANG`, `NAU_CHO_4`, `AN_NHE`. API **luôn dùng mã viết hoa**. Trong DB, `tag.slug` bắt buộc dạng chữ thường kebab-case (`CHECK slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`). **Đã chốt (PO 22/11/2026, Q15):** backend ánh xạ hai chiều, mã API = slug in hoa với `-` thành `_` (`troi-mua` ↔ `TROI_MUA`, `nau-cho-4` ↔ `NAU_CHO_4`), áp dụng cho cả `the` (vào) lẫn `tags[]` (ra). DA04 phải nạp slug theo đúng quy tắc này; bảng `tag` hiện còn rỗng.
- **Mã khẩu vị:** `MAN`, `CAY`, `NGOT`, `CHUA`, `THANH` (theo frontend). `mon_an` không có cột khẩu vị, chưa biết lưu ở đâu nên `flavor` hiện luôn `null` (xem 7.9).
- **Mã vùng miền:** DB (`mon_an.vung_mien`) lưu `BAC`, `TRUNG`, `NAM`, `KHAC`; `NULL` nghĩa là chưa phân loại. Bộ lọc `vung_mien` nhận cả bốn mã; frontend hiện chỉ có chip `BAC`/`TRUNG`/`NAM`.
- Endpoint trả danh sách **không phân trang** (`suggestions`, `ingredients`, `dishes/match`) dùng envelope `{ "data": [ ] }`, không có `meta`. `GET /api/dishes` và `GET /api/dishes/:id/recipes` giữ phân trang mục 1.3.
- **Thứ tự đăng ký route (backend):** `GET /api/dishes/match` phải đăng ký trước các route có `:id` cùng tiền tố, nếu không `match` bị hiểu là ID và trả 400.

**Quyết định của PO (22/11/2026):**

- `servings`: nullable, **hiện luôn `null`**; frontend hiện "chưa có thông tin" (AC S2-04.6). Thêm cột khẩu phần vào DB ở Sprint 3.
- `cook_time_minutes` của món = `thoi_gian_phut` của **công thức đại diện**: công thức `ACTIVE` mà `match_dishes` chọn; nếu không có thì `MIN(thoi_gian_phut)` của các công thức `ACTIVE`; món không có công thức (hoặc không công thức nào có thời gian) thì `null`. Với các endpoint không có đầu vào nguyên liệu (`suggestions`, `dishes`, `dishes/:id`) dùng quy tắc `MIN`.
- `flavor`: **`null` trong Sprint 2** (PO chốt): chưa có nguồn dữ liệu (xem 7.9). Bộ lọc `flavor` ở 7.4 chưa hoạt động trong Sprint 2.
- Gợi ý (Q16, PO chốt): chỉ gợi ý món `ACTIVE` có **ảnh và mô tả không rỗng**, giống `search_dishes`.
- Đối sánh (Q4, PO chốt): BE10 chỉ trả món có công thức chứa **ít nhất một nguyên liệu người dùng chọn** (nguyên liệu tủ bếp cơ bản không tính); `match_percent` `null` thì `match_ratio = 0`.
- Công thức: `incomplete = NOT du_thong_tin_huong_dan` (Q17, PO chốt).
- BE12: duyệt tham số `pantry` (mặc định `true`) và tối đa 10 phần tử.
- **Backlog Sprint 3:** `search_ingredients` tìm theo từ ở giữa tên (gõ `chua` ra `Cà chua`); hiện chỉ tìm theo tiền tố.
- Công thức công khai (**PO chốt, Q3; ghi cho BE09**): `cong_thuc.trang_thai = 'ACTIVE'` **và** mọi bài đăng gắn với công thức (`bai_dang.ma_ct`) đều có `trang_thai = 'PUBLIC'` (bài `DRAFT`/`HIDDEN`/`DELETED` làm công thức không công khai). RLS của DB chỉ kiểm tra `ACTIVE`, nên **backend tự kiểm tra** điều kiện bài đăng. Công thức không có bài đăng nào gắn kèm thì chỉ cần `ACTIVE`. Áp dụng cho `GET /api/dishes/:id` (`recipes[]`), `GET /api/dishes/:id/recipes`, `GET /api/recipes/:id`.
- BE12 `GET /api/ingredients/suggest-next`: **không dời Sprint 3 nữa, vẫn P1**; làm từ một lần gọi `match_dishes` (7.8). FE11 vẫn P1, tùy TV5.

Bảng endpoint:

| Endpoint | Ưu tiên | Task |
|---|---|---|
| `GET /api/suggestions` (7.1) | P0 | BE08 |
| `GET /api/ingredients` (7.2) | P0 | BE11 |
| `GET /api/dishes/match` (7.3) | P0 | BE10 |
| `GET /api/dishes` mở rộng (7.4) | P0 | BE09 |
| `GET /api/dishes/:id` (7.5) | P0 | BE09 |
| `GET /api/dishes/:id/recipes` (7.6) | P0 | BE09 |
| `GET /api/recipes/:id` (7.7) | P0 | BE09 |
| `GET /api/ingredients/suggest-next` (7.8) | P1 | BE12 |

---

### 7.1. `GET /api/suggestions` — Gợi ý món (tab Gợi ý món)

- Không bắt buộc nhập nguyên liệu hay sở thích.
- Chỉ lấy món `ACTIVE`. Lọc theo **tất cả** mã trong `the` (điều kiện AND). **Không bao giờ tự bỏ hay nới điều kiện** khi hết món (QĐ 1.2).
- Loại các món có ID trong `exclude` (QĐ 1.1).
- Chỉ gợi ý món có **ảnh và mô tả không rỗng** (`hinh_anh` và `mo_ta_ngan` có ít nhất một ký tự không phải khoảng trắng), giống `search_dishes` (PO chốt, Q16). Điều kiện này áp dụng trước khi lọc `the`, `exclude`, `vung_mien`.
- `random=true`: chọn ngẫu nhiên trong tập món thỏa điều kiện (vẫn áp dụng `the`, `vung_mien`, `exclude`). Ngược lại sắp xếp ổn định theo `id` tăng dần.
- Mỗi lần gọi trả tối đa `limit` món khác nhau.

#### Query

| Tham số | Bắt buộc | Quy tắc |
|---|---|---|
| `exclude` | Không | CSV ID món đã xuất hiện trong phiên. Tối đa 200 ID. |
| `the` | Không | CSV mã tag hoàn cảnh. Tối đa 5 mã. Mã lạ → 400. |
| `random` | Không | `true` hoặc `false`. Mặc định `false`. Giá trị khác → 400. |
| `limit` | Không | Số nguyên 1–10. Mặc định `1`. Ngoài khoảng → 400. |
| `vung_mien` | Không | (P1) `BAC`, `TRUNG`, `NAM` hoặc `KHAC`. Mã lạ → 400. Kết hợp AND với `the`. Món chưa phân loại (`NULL`) không khớp giá trị nào. |

#### Response `200`
```json
{
  "data": [
    {
      "id": 12,
      "name": "Canh chua cá lóc",
      "short_description": "Canh chua thanh mát, hợp ngày nóng.",
      "image_url": null,
      "cook_time_minutes": 30,
      "flavor": "CHUA",
      "tags": ["TROI_MUA", "NAU_CHO_4"],
      "region": "NAM"
    }
  ]
}
```

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | integer | Mã món. |
| `name` | string | |
| `short_description` | string \| null | Cùng nguồn với `description` ở `GET /api/dishes`; tên khác nhau là có chủ đích (frontend đang đọc `short_description` cho gợi ý). |
| `image_url` | string \| null | |
| `cook_time_minutes` | integer \| null | Quy tắc `MIN` thời gian các công thức `ACTIVE` của món (xem quyết định PO ở 7.0); `null` nếu không có. |
| `flavor` | string \| null | Một mã khẩu vị. **Hiện luôn `null`** (chưa chốt nguồn, xem 7.9). |
| `tags` | string[] | Mã tag của món (qua `mon_an_tag`), đổi từ `tag.slug` sang mã API theo quy tắc ở 7.0 (`troi-mua` → `TROI_MUA`); mảng rỗng nếu không có. |
| `region` | string \| null | `BAC`/`TRUNG`/`NAM`/`KHAC`; `null` = chưa phân loại. Nguồn `mon_an.vung_mien`. |

Hết món thỏa điều kiện: **`200` + `"data": []`**.

Lỗi: `400` (tham số sai), `500`.

---

### 7.2. `GET /api/ingredients` — Tìm nguyên liệu (autocomplete)

- Tìm **không phân biệt hoa thường, không phân biệt dấu** (`ca chua` → `Cà chua`) và **qua từ đồng nghĩa** (`hành xanh` → `Hành lá`). Dùng RPC `search_ingredients(p_search, p_limit)` của DB11 (migration `202611210002_ingredient_dictionary.sql`): so khớp **tiền tố** (prefix) trên tên đã chuẩn hóa không dấu của tên chuẩn và các từ đồng nghĩa (`nguyen_lieu_dong_nghia`), không tự bỏ dấu trong Node. Vì là tiền tố, `chua` không tìm ra `Cà chua`. RPC chỉ trả `ma_nl` và `ten_nl` (quan sát 22/11/2026), **không** có cờ gia vị: backend lấy `is_basic_pantry` bằng truy vấn thứ hai `nguyen_lieu.la_gia_vi_co_ban` theo các `ma_nl` trả về. RPC không từ chối chuỗi rỗng (trả nguyên liệu bất kỳ), nên backend tự kiểm tra `search` không rỗng trước khi gọi.
- Kết quả trả về là nguyên liệu **chuẩn** (id và tên chuẩn), không lặp nguyên liệu khi khớp nhiều cách.
- Chỉ trả nguyên liệu có trong từ điển hệ thống.
- Cột trả về của RPC: `ma_nl`, `ten_nl` (đã xác nhận bằng SQL); thứ tự RPC giữ nguyên.

#### Query

| Tham số | Bắt buộc | Quy tắc |
|---|---|---|
| `search` | **Có** | 1–50 ký tự sau khi trim. Thiếu hoặc rỗng → 400. |
| `limit` | Không | Số nguyên 1–20. Mặc định `8`. Ngoài khoảng → 400. |

#### Response `200`
```json
{
  "data": [
    { "id": 5, "name": "Cà chua", "is_basic_pantry": false }
  ]
}
```

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | integer | Mã nguyên liệu (`ingredient_id` ở các endpoint khác). |
| `name` | string | Tên chuẩn. |
| `is_basic_pantry` | boolean | `true` nếu thuộc tủ bếp cơ bản (muối, đường, dầu ăn, nước mắm, tiêu). Nguồn: `nguyen_lieu.la_gia_vi_co_ban`. |

Không thấy: **`200` + `"data": []`**. Thứ tự do RPC quyết định: khớp chính xác tên chuẩn đứng trước, sau đó theo `ten_nl`, rồi `ma_nl`. RPC giới hạn `p_limit` trong 1–100 và nhận chuỗi rỗng như "tìm tất cả", nên backend tự chặn `search` rỗng (mục 7.2 ở trên).

Lỗi: `400`, `500`.

---

### 7.3. `GET /api/dishes/match` — Đối sánh nguyên liệu (tab Theo nguyên liệu)

- Cần **ít nhất 1 nguyên liệu hợp lệ** (QĐ 4.1).
- Gọi RPC `match_dishes(p_ingredient_ids, p_include_pantry, p_limit, p_offset)` (migration `202611220001_dish_matching.sql`), **không** viết logic đối sánh trong Node. Quy tắc của RPC (đã xác nhận bằng SQL):
  - Mỗi món `ACTIVE` lấy **một** công thức `ACTIVE`: ưu tiên công thức đủ dữ liệu, rồi % khớp cao nhất, rồi ít thiếu nhất, rồi `ma_ct` nhỏ nhất.
  - **Trọng số `PRIMARY:SECONDARY = 2:1`.** `match_percent = round(100 × matched_weight / total_weight, 2)`.
  - Tủ bếp cơ bản (`nguyen_lieu.la_gia_vi_co_ban`) chỉ được tính là có khi `p_include_pantry = true`.
  - Món có nguyên liệu nằm trong hạn chế của người dùng (`han_che_nguyen_lieu`, theo `auth.uid()`) bị loại; khách không bị loại món nào.
  - RPC trả **mọi món `ACTIVE`**, kể cả món khớp 0% và món chưa có công thức `ACTIVE`. Thứ tự: món đủ dữ liệu trước món chưa đầy đủ, rồi `match_percent` giảm dần, rồi ít thiếu hơn, rồi `ma_mon`. Sắp xếp do API quyết định; frontend giữ nguyên thứ tự.
- Frontend chia 4 nhóm; API chỉ trả `readiness` (3 giá trị) và `is_incomplete`. Món `is_incomplete = true` được frontend xếp vào nhóm "Chưa đủ dữ liệu để kết luận" bất kể `readiness`.

#### Quy tắc cho BE10 (PO chốt 22/11/2026)

1. **Luôn truyền `p_include_pantry`** (giá trị `pantry` của request, mặc định contract là `true`). RPC tự mặc định `false`, nên không được bỏ trống.
2. **Truyền `p_limit = 500`, `p_offset = 0`** để lấy hết món (RPC mặc định 100, tối đa 500).
3. **Ánh xạ `readiness`:** RPC trả `COOK_NOW` → contract `READY`. RPC trả `MISSING_1_2` và `NEED_SHOPPING` → giữ nguyên. RPC trả `INCOMPLETE` → tính theo `missing_count` (0 → `READY`, 1–2 → `MISSING_1_2`, còn lại → `NEED_SHOPPING`) và đặt `is_incomplete = true`.
4. **Lỗi `22023` của RPC → `400 VALIDATION_ERROR`** (ID nguyên liệu không tồn tại hoặc null). Mã lỗi khác → `500`, không lộ chi tiết.
5. `have_count`, `total_count`: BE10 tự tính (`total_count` = số dòng `ct_nguyen_lieu` của `ma_ct`; `have_count = total_count − missing_count`). `match_ratio = match_percent / 100`; khi `match_percent` là `null` (món không có công thức `ACTIVE` hoặc công thức không có nguyên liệu, tức `total_weight = 0`) thì `match_ratio = 0` (PO chốt).
6. **Lọc món (Q4, PO chốt):** chỉ giữ món mà công thức do RPC chọn (`ma_ct`) chứa **ít nhất một nguyên liệu người dùng đã chọn** (`ingredients` của request). Nguyên liệu tủ bếp cơ bản tự được coi là có **không tính** vào điều kiện này (nhưng nếu người dùng tự chọn một nguyên liệu tủ bếp thì nó là nguyên liệu người dùng chọn). Món không có công thức (`ma_ct` rỗng) bị loại. Thứ tự các món còn lại giữ nguyên như RPC. Cách làm gợi ý: một truy vấn thêm vào `ct_nguyen_lieu` theo các `ma_ct` và các `ma_nl` của request.
7. **Quyền gọi (Q14, đã đóng 23/11/2026):** backend gọi RPC bằng client `service_role`. Đã gọi thử `match_dishes` bằng `service_role`: `200`, trả kết quả; ID không tồn tại trả HTTP `400` với `code = '22023'` (supabase-js trả `error.code === '22023'`).

#### Query

| Tham số | Bắt buộc | Quy tắc |
|---|---|---|
| `ingredients` | **Có** | CSV ID nguyên liệu, 1–30 ID (RPC cho tới 1000). Thiếu hoặc rỗng → 400. **ID không tồn tại (dù chỉ một) → 400** (RPC từ chối, `22023`). |
| `pantry` | Không | `true` hoặc `false`. Mặc định `true`. Khi `true`, nguyên liệu có `is_basic_pantry` được coi là đã có. Giá trị khác → 400. |

#### Response `200`
```json
{
  "data": [
    {
      "id": 7,
      "name": "Trứng chiên cà chua",
      "image_url": null,
      "match_ratio": 0.78,
      "have_count": 5,
      "total_count": 7,
      "missing": [
        { "id": 3, "name": "Hành lá", "role": "SECONDARY" },
        { "id": 9, "name": "Nước mắm", "role": "SECONDARY" }
      ],
      "readiness": "MISSING_1_2",
      "is_incomplete": false
    }
  ]
}
```

| Trường | Kiểu | Nguồn (cột RPC) |
|---|---|---|
| `id` | integer | `ma_mon` |
| `name` | string | `ten_mon` |
| `image_url` | string \| null | RPC không trả ảnh: lấy thêm từ `mon_an.hinh_anh` |
| `match_ratio` | number 0–1 | `match_percent / 100` (trọng số 2:1, QĐ 4.2); `null` → 0 (PO chốt) |
| `have_count` | integer | Tính như quy tắc 5 (tính cả tủ bếp cơ bản khi `pantry=true`) |
| `total_count` | integer | Tính như quy tắc 5 |
| `missing` | array | `missing_ingredients[]`: `ma_nl` → `id`, `ten_nl` → `name`, `role` giữ nguyên (`PRIMARY` \| `SECONDARY`). Mảng rỗng nếu không thiếu gì |
| `readiness` | string | `READY` \| `MISSING_1_2` \| `NEED_SHOPPING`, ánh xạ theo quy tắc 3 |
| `is_incomplete` | boolean | `is_incomplete` của RPC |

Luôn có `have_count + missing.length = total_count`.

**Ngưỡng `readiness` của RPC** (đã chốt): số nguyên liệu còn thiếu (`missing_count`, tính theo số dòng, không phân biệt chính/phụ) bằng 0 → `COOK_NOW` (`READY`); từ 1 đến 2 → `MISSING_1_2`; còn lại → `NEED_SHOPPING`. Món chưa đầy đủ luôn là `INCOMPLETE` ở RPC (không bao giờ khẳng định sẵn sàng).

**`is_incomplete = true` khi** (theo SQL): món không có công thức `ACTIVE`; `trang_thai_thanh_phan` khác `COMPLETE`; công thức không có nguyên liệu; thiếu `thoi_gian_phut`; không có bước nào; hoặc có nguyên liệu không có (định lượng dương và đơn vị) và cũng không có ghi chú khi `so_luong` rỗng.

Hệ số khớp `match_ratio` và con số `have_count/total_count` có thể không tương ứng nhau (ví dụ 5/7 nhưng 0.78); đó là thiết kế.

Không có món nào: **`200` + `"data": []`** (sau khi lọc theo quy tắc 6).

Lỗi: `400`, `500`.

---

### 7.4. `GET /api/dishes` — Tìm và lọc món (mở rộng mục 2.5)

Giữ nguyên `search`, `ingredients`, `page`, `limit` và response như mục 2.5. Thêm các thay đổi sau (BE09):

| Tham số | Bắt buộc | Quy tắc |
|---|---|---|
| `search` | Không | **Nâng cấp:** không phân biệt hoa thường **và không phân biệt dấu** (`pho bo` tìm được `Phở bò`). SQL `supabase/search_public_dishes.sql` (RPC `search_public_dishes`) đã so khớp bằng `unaccent(lower(...))`; BE09 dùng lại hoặc mở rộng RPC để thêm bộ lọc `the`/`flavor`/`max_cook_time`. |
| `the` | Không | CSV mã tag (mã API, ánh xạ sang `tag.slug` theo 7.0), điều kiện AND. Mã lạ → 400. |
| `category` | Không | Một mã loại món gồm 1–100 ký tự thuộc `A–Z`, `0–9` hoặc `_`. |
| `flavor` | Không | Một mã khẩu vị (`MAN`, `CAY`, `NGOT`, `CHUA`, `THANH`). Mã lạ → 400. |
| `max_cook_time` | Không | Số nguyên 1–1440 (phút). Chỉ trả món có ít nhất một công thức `ACTIVE` với `thoi_gian_phut ≤` giá trị này (tương đương `MIN ≤` giá trị, và cùng nghĩa với `max_minutes` của RPC `search_dishes`); món chưa có thời gian bị loại khi dùng bộ lọc này. |

Các bộ lọc kết hợp AND với nhau và với `search`, `ingredients`. Response mỗi phần tử như v1.0: `id`, `name`, `description`, `image_url`; `meta` có `total` đúng theo bộ lọc. Không có món: `200` + `"data": []`.

Tham số lọc dị ứng Sprint 3 **chưa triển khai** (mục 8.6).

Lỗi: `400`, `500`.

---

### 7.5. `GET /api/dishes/:id` — Chi tiết món

- `:id` là số nguyên dương. Món không tồn tại hoặc không `ACTIVE` → `404`.

#### Response `200`
```json
{
  "data": {
    "id": 12,
    "name": "Canh chua cá lóc",
    "description": "Canh chua thanh mát, hợp ngày nóng.",
    "image_url": null,
    "cook_time_minutes": 30,
    "flavor": "CHUA",
    "tags": ["TROI_MUA", "NAU_CHO_4"],
    "region": "NAM",
    "recipes": [
      {
        "id": 31,
        "dish_id": 12,
        "name": "Canh chua cá lóc miền Tây",
        "servings": null,
        "prep_time_minutes": 40,
        "ingredient_count": 9,
        "incomplete": false
      }
    ]
  }
}
```

- `recipes` dùng **cùng cấu trúc `RecipeSummary`** với mục 7.6. Món chưa có công thức: `"recipes": []`, vẫn là `200`.
- Chỉ liệt kê công thức công khai theo quy tắc ở 7.0 (Q3, backend tự kiểm tra bài đăng gắn kèm), sắp xếp theo `id` tăng dần.

Lỗi: `400`, `404`, `500`.

---

### 7.6. `GET /api/dishes/:id/recipes` — Danh sách công thức của món

- Query `page`, `limit` (mục 1.3). Món không tồn tại hoặc không `ACTIVE` → `404`. Món chưa có công thức → `200` + `"data": []`.

**`RecipeSummary`:**

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | integer | Mã công thức. |
| `dish_id` | integer | |
| `name` | string | |
| `servings` | integer \| null | Khẩu phần. **Hiện luôn `null`** (PO chốt 22/11/2026; DB chưa có cột, thêm ở Sprint 3). Frontend hiện "chưa có thông tin". |
| `prep_time_minutes` | integer \| null | `null` = chưa có thông tin. |
| `ingredient_count` | integer | |
| `incomplete` | boolean | `NOT du_thong_tin_huong_dan` (PO chốt, Q17): công thức chưa đầy đủ khi **không** thỏa đồng thời: `trang_thai_thanh_phan = 'COMPLETE'`, có `thoi_gian_phut`, có ít nhất một bước (QĐ 1.5, QĐ 4.4). |

```json
{
  "data": [
    { "id": 31, "dish_id": 12, "name": "Canh chua cá lóc miền Tây", "servings": null, "prep_time_minutes": 40, "ingredient_count": 9, "incomplete": false }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

Lỗi: `400`, `404`, `500`.

---

### 7.7. `GET /api/recipes/:id` — Chi tiết công thức

- `:id` là số nguyên dương. Công thức không tồn tại, không công khai (quy tắc ở 7.0, Q3), hoặc thuộc món không `ACTIVE` → `404`.

#### Response `200`
```json
{
  "data": {
    "id": 31,
    "dish_id": 12,
    "name": "Canh chua cá lóc miền Tây",
    "servings": null,
    "prep_time_minutes": 40,
    "incomplete": false,
    "ingredients": [
      { "ingredient_id": 100, "name": "Cá lóc", "quantity": 500, "unit": "g", "role": "PRIMARY" },
      { "ingredient_id": 211, "name": "Muối", "quantity": null, "unit": null, "role": "SECONDARY" }
    ],
    "steps": [
      { "order": 1, "content": "Sơ chế cá, ướp với chút muối." },
      { "order": 2, "content": "Nấu nước dùng, cho cá vào." }
    ]
  }
}
```

- `ingredients` cùng cấu trúc với `GET /api/posts/:id` (mục 2.2). `quantity` và `unit` là `null` nghĩa là **"tùy khẩu vị"**.
- `steps` sắp xếp theo `order` tăng dần, `order` bắt đầu từ 1.
- Không bịa giá trị khi thiếu dữ liệu: `servings` / `prep_time_minutes` là `null`, `incomplete = true` (QĐ 1.5).

Lỗi: `400`, `404`, `500`.

---

### 7.8. `GET /api/ingredients/suggest-next` — Nguyên liệu nên mua thêm (P1)

> **P1, không còn dời Sprint 3** (PO chốt 22/11/2026). Migration `origin/db` không có RPC riêng cho việc này, nên làm từ kết quả của `match_dishes`.

**Cách làm:** gọi `match_dishes` **một lần** (cùng quy tắc gọi và xử lý lỗi như 7.3, kể cả luôn truyền `p_include_pantry`), rồi trong backend chỉ gom nhóm kết quả, không viết lại công thức đối sánh:
1. Giữ các món có `missing_count = 1` **và** `is_incomplete = false`, trên danh sách đã lọc theo quy tắc 6 của 7.3 (Q4).
2. Mỗi món có đúng một nguyên liệu thiếu (phần tử duy nhất trong `missing_ingredients`).
3. Nhóm theo nguyên liệu thiếu: `unlock_count` = số món, `dish_ids` = ID các món (tăng dần).
4. Sắp xếp theo `unlock_count` giảm dần, rồi `ingredient.id` tăng dần.

| Tham số | Bắt buộc | Quy tắc |
|---|---|---|
| `ingredients` | **Có** | CSV ID nguyên liệu đang có, 1–30 ID. Thiếu, rỗng hoặc ID không tồn tại (`22023`) → 400. |
| `pantry` | Không | Như 7.3, mặc định `true`, để khớp công tắc tủ bếp ở tab Theo nguyên liệu (PO duyệt). |

#### Response `200`
```json
{
  "data": [
    { "ingredient": { "id": 3, "name": "Hành lá" }, "unlock_count": 4, "dish_ids": [7, 12, 15, 21] }
  ]
}
```

Trả tối đa 10 phần tử (PO duyệt). Không có gợi ý: `200` + `"data": []`.

Lỗi: `400`, `500`.

---

### 7.9. Ánh xạ JSON ↔ Database (Sprint 2)

Nguồn: migration DB10–DB12 trên `origin/db` (`23b78ef`), `docs/schema-notes.md` và SQL trong `supabase/`; snapshot Supabase 22/11/2026 chỉ dùng khi migration không nói ([schema-snapshot-2026-11-22.md](schema-snapshot-2026-11-22.md)).

**Đã xác nhận bằng migration:**

| JSON | Bảng.cột DB |
|---|---|
| `id`, `name`, `description` / `short_description`, `image_url` (món) | `mon_an.ma_mon`, `ten_mon`, `mo_ta_ngan`, `hinh_anh`; lọc `mon_an.trang_thai = 'ACTIVE'` |
| `region`, lọc `vung_mien` | `mon_an.vung_mien`, `CHECK IN ('BAC','TRUNG','NAM','KHAC')`, `NULL` = chưa phân loại |
| `tags[]`, lọc `the` | `tag.slug` (kebab-case chữ thường, `UNIQUE`) qua `mon_an_tag(ma_mon, ma_tag)`; mã API ↔ slug theo 7.0. Khách chỉ thấy tag của món `ACTIVE` (RLS) |
| `is_basic_pantry` | `nguyen_lieu.la_gia_vi_co_ban` (boolean, mặc định `false`) |
| Tìm nguyên liệu | RPC `search_ingredients`; tên chuẩn hóa không dấu: `nguyen_lieu.ten_khong_dau` (cột sinh từ `normalize_ingredient_name`); đồng nghĩa: `nguyen_lieu_dong_nghia(ten_goi, ten_khong_dau, ma_nl)` |
| `recipes[].id`, `dish_id`, `name` | `cong_thuc.ma_ct`, `ma_mon`, `ten_ct` |
| `prep_time_minutes` | `cong_thuc.thoi_gian_phut` |
| Công thức đang hiển thị | `cong_thuc.trang_thai = 'ACTIVE'` (`CHECK IN ('ACTIVE','HIDDEN','DELETED')`); RLS cho phép đọc công thức `ACTIVE` |
| `ingredients[]` (công thức) | `ct_nguyen_lieu` (`so_luong`, `don_vi`, `vai_tro_nl` ∈ `PRIMARY`/`SECONDARY`) + `nguyen_lieu` (`ma_nl`, `ten_nl`) |
| `steps[]` | `buoc_cong_thuc` (`stt` → `order`, `noi_dung` → `content`) |
| `ingredient_count` | số dòng `ct_nguyen_lieu` của công thức |
| `match_ratio`, `missing`, `readiness`, `is_incomplete` | RPC `match_dishes`, ánh xạ ở 7.3: trọng số 2:1, ngưỡng 0 / ≤2 / còn lại, `COOK_NOW` → `READY` |
| `cook_time_minutes` (món), lọc `max_cook_time` | PO chốt: `MIN(cong_thuc.thoi_gian_phut)` của công thức `ACTIVE`, `null` nếu không có; lọc cùng nghĩa với `search_dishes(max_minutes)` |
| `suggest-next` | Không có RPC riêng; gom nhóm từ `match_dishes` (7.8) |

**Chưa chốt hoặc có lệch:**

| Nội dung | Tình trạng |
|---|---|
| Slug thật của chip hoàn cảnh | Bảng `tag` và `mon_an_tag` **đang rỗng** (đọc 22/11/2026); fixture test của TV3 dùng `bua-sang`, `an-nhanh`. Lọc `the` không trả món nào cho đến khi DA04 nạp tag đúng quy tắc mã ↔ slug (đã chốt, Q15) |
| `flavor`, lọc `flavor` | `mon_an` không có cột khẩu vị. Ứng viên chưa xác nhận: `thuoc_tinh_mon` (`nhom_tt`, `gia_tri`) qua `mon_an_thuoc_tinh`. **`flavor = null` trong Sprint 2** (PO chốt); nguồn dữ liệu xử lý ở Sprint 3 |
| `servings` | Không có cột khẩu phần. PO chốt: luôn `null` ở Sprint 2, thêm cột ở Sprint 3 |
| `incomplete` của công thức (7.5–7.7) | **Đã chốt (PO, Q17):** `NOT du_thong_tin_huong_dan`, với `du_thong_tin_huong_dan` = `trang_thai_thanh_phan = 'COMPLETE'` và có `thoi_gian_phut` và có ít nhất một bước (định nghĩa của view `thong_tin_cong_thuc`). View do migration chỉ cấp `SELECT` cho `anon`, `authenticated`; TV3 đã cấp thêm cho `service_role` trên Supabase (23/11/2026, đọc được), nên backend có thể đọc view hoặc tính cùng điều kiện trên bảng `cong_thuc` và `buoc_cong_thuc` |
| Công thức công khai (7.5–7.7) | **Đã chốt (PO, Q3):** `cong_thuc.trang_thai = 'ACTIVE'` và mọi bài đăng gắn kèm (`bai_dang.ma_ct`) phải `PUBLIC`; DB chỉ kiểm tra `ACTIVE` (RLS) nên backend (BE09) tự kiểm tra bài đăng. Migration chưa thấy ràng buộc mỗi công thức chỉ có một bài đăng |
| Quyền gọi `match_dishes` bằng `service_role` | **Đã đóng (Q14, 23/11/2026):** TV3 đã `GRANT SELECT ON public.han_che_nguyen_lieu TO service_role` trên Supabase; đã xác nhận `match_dishes` gọi được và view `thong_tin_cong_thuc` đọc được bằng `service_role`. Lệnh GRANT cần có trong migration (`supabase/legacy-migrations/202611230001_service_role_grants.sql`, nhánh `linh/db-grants`, chờ TV3 duyệt) để môi trường khác chạy lại được |

---

### 7.10. Câu hỏi còn mở

**Cho TV3 (Database):**
- **Q1.** `servings`: **đã chốt (PO 22/11/2026)**: nullable, luôn `null` ở Sprint 2; thêm cột ở Sprint 3. Frontend hiện "chưa có thông tin".
- **Q2.** **Đã chốt** bằng migration `202611220001_dish_matching.sql`: trọng số `PRIMARY:SECONDARY = 2:1`; ngưỡng `readiness` (thiếu 0 / ≤ 2 / còn lại); nguồn `is_incomplete`; cột trả về của `match_dishes` và `search_ingredients`. `have_count`/`total_count`: BE10 tự tính (PO). Hai điều còn nhắc: RPC không có tham số `limit` mặc định phù hợp (mặc định 100, BE10 truyền 500) và `match_percent` có thể `null` (xem 7.3).
- **Q3.** **Đã chốt (PO 22/11/2026):** công thức công khai = `cong_thuc.trang_thai = 'ACTIVE'` và mọi bài đăng gắn kèm phải `PUBLIC`; backend tự kiểm tra vì RLS chỉ kiểm tra `ACTIVE`. Ghi cho BE09 (7.0). TV3 vẫn có thể xác nhận ở buổi họp, đặc biệt trường hợp một công thức có nhiều bài đăng.
- **Q4.** **Đã chốt (PO 22/11/2026):** BE10 chỉ trả món có công thức (do RPC chọn) chứa ít nhất một nguyên liệu người dùng chọn; tủ bếp cơ bản không tính; `match_percent` `null` thì `match_ratio = 0` (7.3, quy tắc 5–6).
- **Q5.** Đã biết: `region` ← `mon_an.vung_mien`; `is_basic_pantry` ← `nguyen_lieu.la_gia_vi_co_ban`; tag ← `tag.slug` (qua quy tắc ánh xạ); `cook_time_minutes` theo quy tắc PO; `flavor = null` ở Sprint 2. **Còn mở:** dữ liệu `tag`/`mon_an_tag` (đang rỗng, chờ DA04) và đồng ý để `GET /api/suggestions` truy vấn bảng `mon_an`/`mon_an_tag`/`tag` thay vì RPC (RPC `search_dishes` không lọc theo tag và không có vùng miền).
- **Q14.** **Đã đóng (23/11/2026).** TV3 đã chạy `GRANT SELECT ON public.han_che_nguyen_lieu TO service_role` trên Supabase. Xác nhận bằng cách gọi thật: `match_dishes` bằng `service_role` trả `200` (trước đó `42501`), ID không tồn tại trả `22023`; view `thong_tin_cong_thuc` cũng đọc được. Backend dùng client `service_role`, không cần client `anon`. Còn việc đưa lệnh GRANT vào migration để chạy lại được trên môi trường khác.
- **Q15.** **Đã chốt (PO 22/11/2026):** API dùng mã in hoa; backend ánh xạ ↔ `tag.slug` kebab-case (`troi-mua` ↔ `TROI_MUA`) cả chiều vào (`the`) và ra (`tags[]`). Cần DA04 nạp slug theo quy tắc này.
- **Q16.** **Đã chốt (PO 22/11/2026):** `GET /api/suggestions` chỉ gợi ý món `ACTIVE` có ảnh và mô tả không rỗng, giống `search_dishes`.
- **Q17.** **Đã chốt (PO 22/11/2026):** `incomplete = NOT du_thong_tin_huong_dan` cho công thức ở 7.5–7.7.

**Cho TV2 (Frontend, gồm Hương cho FE07–FE09 và người làm FE10):**
- **Q6.** Contract dùng key tiếng Anh; `adapters.js` nhận được cả hai nên không cần sửa. Xin xác nhận đồng ý chọn tiếng Anh.
- **Q7.** `mapSuggestionDish` không đọc `region` (bỏ qua, không lỗi). `mapDish`, `mapRecipeSummary`, `mapRecipeDetail` chưa đọc `cook_time_minutes`, `flavor`, `tags`, `region`, `servings` và `recipes[]` trong chi tiết món. FE10 cần bổ sung mapper khi nối API.
- **Q8.** `GET /api/dishes` giữ response như v1.0 (không có `cook_time_minutes`, `flavor`). Thẻ kết quả `/search` có cần thêm hai trường này không?
- **Q9.** `flavor` ở `/api/dishes` hiện chỉ nhận **một** mã. FE10 có cần chọn nhiều khẩu vị cùng lúc không?
- **Q10.** Có hai cờ mock: `VITE_USE_MOCK_API` (lớp `src/api/*` của FE07–FE09, mặc định bật nếu khác `'false'`) và `VITE_USE_MOCK` (lớp `src/lib/api`, chỉ trong chế độ dev và `'true'`). Khi tích hợp (INT02) cần đặt đúng cả hai.

**Cho TV4 (BE09, BE10):**
- **Q11.** `GET /api/dishes/match` bắt buộc đăng ký trước route `/:id` (xem 7.0).
- **Q12.** `ingredients` ở `GET /api/dishes` (v1.0: món chứa **tất cả** ID, tối đa 20) và ở `/api/dishes/match` (đối sánh, tối đa 30) khác ngữ nghĩa và khác giới hạn; xác nhận vẫn giữ riêng.
- **Q13.** **Đã chốt:** RPC từ chối **mọi** ID không tồn tại bằng `22023`, nên contract quy định `400` khi có bất kỳ ID nào không tồn tại (QĐ 4.1).

### 7.11. Đối chiếu với frontend (22/11/2026)

Đối chiếu với `frontend/src/api/adapters.js` (nhánh `huong/feat/FE07-FE09-suggest-tabs`, `c302662`), các client `suggestionsApi.js`, `ingredientsApi.js`, `dishMatchApi.js`, và `frontend/docs/api-assumptions.md`.

- **Khớp, không cần sửa frontend:** tên query (`exclude`, `the`, `random`, `limit`, `vung_mien`, `search`, `ingredients`, `pantry`); key tiếng Anh của `mapSuggestionDish`, `mapIngredientItem`, `mapMatchDish`; `missing[].role`; `readiness` ba giá trị; `GET /api/dishes/:id/recipes` và `GET /api/recipes/:id` theo `api-assumptions.md` (mục 4).
- **Lệch hoặc chưa đọc:** Q1, Q7, Q8 ở trên. Ngoài ra `mapMatchDish` đưa mọi `readiness` lạ về `NEED_SHOPPING` và `role` lạ về `SECONDARY`; contract chỉ cho phép đúng các giá trị đã liệt kê nên trường hợp này không xảy ra nếu backend đúng.
- **Contract mở rộng so với `api-assumptions.md`:** `GET /api/dishes/:id` có thêm `cook_time_minutes`, `flavor`, `tags`, `region`, `recipes[]`; `RecipeSummary` có thêm `servings`; `GET /api/recipes/:id` có thêm `servings`. Tất cả là bổ sung, không đổi tên hay bỏ trường mà frontend đang dùng.

### 7.12. Xác nhận contract v2.0

Contract chỉ chốt khi các thành viên sau xác nhận dùng được và các câu hỏi Q1–Q17 đã có câu trả lời (Q5 còn mở).

| Vai trò | Người | Nội dung xác nhận | Họ tên / ngày |
|---|---|---|---|
| TV2 (Frontend) | | Khớp adapter/mapper; Q6–Q10 | |
| TV3 (Database) | | Khớp schema Supabase, DB10–DB12; Q5 (Q1–Q4, Q14–Q17 đã đóng) | |
| TV4 (Backend BE09, BE10) | | Dùng được cho BE09, BE10; Q11–Q13 | |

---

## 8. Sprint 3 — Hồ sơ, phân quyền, kiểm duyệt, đăng bài, bình luận và lọc dị ứng

Đối chiếu backend trên nhánh tích hợp PR #49, quyết định [PO03](sprint3-decisions.md) mục 1–5 và D1–D5. Các mục có nhãn **chưa triển khai** là contract đích, chưa phải bằng chứng hệ thống đã đáp ứng. Migration Sprint 3 đã được kiểm thử local; DB chung còn chờ backup, rehearsal và PO duyệt.

| Endpoint hoặc hành vi | Trạng thái backend |
|---|---|
| `GET /api/me` | Đã có, trả hồ sơ tài khoản và vai trò theo mục 2.6 |
| `GET`, `PUT /api/me/profile` | Đã triển khai trong BE13 |
| `GET`, `PUT /api/me/allergies` | Đã triển khai trong BE13 |
| `GET /api/admin/reports`, `POST /api/reports`, `PUT /api/admin/reports/:id/resolution`, `PUT /api/admin/users/:id/status` | Đã triển khai trong BE16 |
| `POST /api/posts` và `ingredients[].role` | Đã có. BE15 kiểm tra ít nhất một `PRIMARY` ở backend và RPC |
| `GET`, `POST /api/posts/:id/comments` | Chưa triển khai |
| `PUT /api/posts/:id/reaction` | Chưa triển khai (mục 8.7) |
| `GET /api/dishes` và `GET /api/dishes/search` | Đã nối lọc và cảnh báo dị ứng trên nhánh tích hợp; chưa áp migration lên DB chung |
| `GET /api/allergy-groups` | Đã triển khai trên nhánh PO03; chưa kiểm chứng trên database dự án |
| Lọc dị ứng trên suggestions, dishes/match, dishes và dishes/search | Đã tích hợp trong PR #49; QA trên DB chung còn chờ migration |

Các endpoint dùng envelope lỗi ở mục 1.2. Backend validate body, query và params theo hợp đồng từng route. ID bài, bình luận, báo cáo, nhóm dị ứng và nguyên liệu là số nguyên dương an toàn trong JSON. ID tài khoản là UUID. Người thực hiện thao tác luôn lấy từ token Supabase đã xác minh. ID trên URL quản trị chỉ chỉ định tài khoản đích.

### 8.1. Hồ sơ và dị ứng/kiêng kỵ (KAN-264)

**Hồ sơ cá nhân — đã triển khai.** API hồ sơ dùng đường dẫn riêng cho dữ liệu chỉnh sửa được và ghi chú ăn uống. `GET /api/me` tiếp tục trả cấu trúc ở mục 2.6.

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `GET /api/me/profile` | Bearer token | `200`, `{ "data": Profile }` | `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |
| `PUT /api/me/profile` | Bearer token và body `Profile` | `200`, `{ "data": Profile }` sau khi lưu | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |

Ví dụ `Profile` dùng trong body PUT và trong `data` của response:

```json
{
  "display_name": "Minh",
  "avatar_url": null,
  "dietary_notes": "Ưu tiên món ít cay"
}
```

PUT yêu cầu đủ ba trường và cập nhật cùng một giao dịch. `display_name` là chuỗi còn nội dung sau trim, `avatar_url` là URL HTTP(S) hoặc `null`, `dietary_notes` là chuỗi 1–2000 ký tự sau trim hoặc `null`. `null` xóa giá trị tương ứng. Hai trường đầu ánh xạ sang `nguoi_dung.ten_hien_thi` và `anh_dai_dien`. Ghi chú lưu ở `ho_so_an_uong.ghi_chu_an_uong`. Backend bỏ qua `user_id` trong body và lấy danh tính từ JWT. Các trường ngoài cấu trúc còn lại, gồm vai trò và trạng thái tài khoản, trả `400`. Thiếu hàng tài khoản hoặc hồ sơ ăn uống trả `409 PROFILE_NOT_FOUND`. Chỉ chủ hồ sơ có tài khoản `ACTIVE` được đọc và sửa qua các route này.

**Dị ứng/kiêng kỵ — đã triển khai.**

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `GET /api/me/allergies` | Bearer token | `200`, `{ "data": Restrictions }` | `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |
| `PUT /api/me/allergies` | Bearer token và body `Restrictions` | `200`, `{ "data": Restrictions }` sau khi lưu | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |

Ví dụ `Restrictions` dùng trong body PUT và trong `data` của response:

```json
{
  "allergy_group_ids": [2],
  "ingredient_restrictions": [
    { "ingredient_id": 100, "type": "ALLERGY" },
    { "ingredient_id": 210, "type": "AVOID" }
  ]
}
```

PUT thay thế cả hai danh sách của chủ hồ sơ trong một giao dịch. Gửi cả hai mảng, dùng `[]` để xóa danh sách tương ứng. `han_che_an_uong` là bảng canonical: nhóm lưu bằng `ma_nhom`, hạn chế nguyên liệu lưu bằng `ma_nl` và `loai_han_che`. Mỗi nhóm hoặc nguyên liệu chỉ xuất hiện một lần trong mảng tương ứng. ID không tồn tại, trùng ID, `type` ngoài `ALLERGY`/`AVOID` hoặc trường ngoài cấu trúc trả `400`. Backend bỏ qua `user_id` ở cấp ngoài cùng của body. GET và PUT trả mỗi danh sách theo ID tăng dần. Thiếu hồ sơ trả `409 PROFILE_NOT_FOUND`.

Hai PUT dùng RPC `update_own_profile` và `replace_own_allergies`. GET dị ứng dùng RPC `get_own_allergies` để đọc cả hai danh sách từ cùng một snapshot của database. Các RPC nằm trong migration `202612100002_be13_profile_allergy.sql`; đã PASS trên Supabase local và chưa áp lên DB chung.

Response GET và PUT thêm `name` trong mỗi phần tử `ingredient_restrictions`, lấy từ `nguyen_lieu.ten_nl`. Body PUT giữ nguyên `{ ingredient_id, type }`, không nhận tên do client gửi. Backend đã triển khai trên nhánh PO03; chưa kiểm chứng trên database dự án.

`GET /api/allergy-groups` là route công khai, chỉ đọc `nhom_di_ung` và trả `200` với `{ "data": [{ "id": 2, "slug": "seafood", "name": "Hải sản" }] }`. ID và tên chỉ là ví dụ; giá trị thực lấy từ database. Danh sách theo ID tăng dần, không chứa hồ sơ dị ứng riêng tư. Lỗi `500 INTERNAL_ERROR`. Route đã triển khai trên nhánh PO03 nhưng chưa kiểm chứng trên database dự án; frontend dùng nó cho thanh tìm kiếm/bộ lọc, hai tab gợi ý và hồ sơ hiện có, không tạo trang danh mục.

### 8.2. Vai trò và quyền (KAN-265)

`GET /api/me` **đã có**. Request dùng Bearer token và không có body. Response `200` và lỗi `401`, `403`, `409`, `500` theo mục 2.6. Frontend đọc `vai_tro` (`USER` hoặc `ADMIN`) để hiển thị thao tác phù hợp. Vai trò do hệ thống cấp từ `nguoi_dung.vai_tro`.

| Thao tác trong phạm vi | Khách | `USER ACTIVE` | `ADMIN ACTIVE` |
|---|---|---|---|
| Tìm món, đọc bài và bình luận công khai | Có | Có | Có |
| Đọc/sửa hồ sơ và dị ứng của mình, đăng bài, bình luận, gửi báo cáo | `401` | Có | Có |
| Xử lý báo cáo, khóa/mở khóa tài khoản | `401` | `403` | Có |

Middleware `requireAuth` **đã có** để xác minh token. Kiểm tra tài khoản `ACTIVE` đã có trong luồng `GET /api/me` và RPC đăng bài. Middleware `requireAdmin` đã được gắn vào hai route quản trị ở mục 8.3. Route bảo vệ phải kiểm tra trạng thái hiện hành và quyền ở backend. PostgreSQL kiểm tra tiếp bằng RLS, trigger và các hàm `app_private.active_user()`, `app_private.is_admin()` theo danh tính từ JWT. Truy vấn cần RLS theo người dùng phải chạy dưới JWT đó. Admin chỉ được đọc/sửa hồ sơ ăn uống của chính mình. Tài khoản `LOCKED` bị từ chối thao tác cần quyền thành viên hoặc quản trị.

### 8.3. Báo cáo và kiểm duyệt (KAN-266)

Các route HTTP dưới đây **đã triển khai**. Schema có `bao_cao`, `nhat_ky_kiem_duyet` và các RPC trong migration `202611110003_moderation.sql`. Thiếu bản ghi `nguoi_dung` cho tài khoản đã xác thực trả `409 PROFILE_NOT_FOUND` theo mục 1.2.

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `GET /api/admin/reports` | Bearer token của `ADMIN ACTIVE`. Query tùy chọn `status` (`PENDING`, `RESOLVED`, `DISMISSED`), `page`, `limit` theo mục 1.3 | `200` với `{ "data": [Report], "meta": { "page": 1, "limit": 20, "total": 1 } }`, mới nhất trước | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |
| `POST /api/reports` | Bearer token của thành viên `ACTIVE`. Body `{ "target_type": "POST", "target_id": 51, "reason": "Nội dung không phù hợp" }` | `201` với `{ "data": { "id": 8, "target_type": "POST", "target_id": 51, "status": "PENDING" } }` | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (đích đã xóa mềm, không tồn tại hoặc bị RLS ẩn), `409 PROFILE_NOT_FOUND`, `409 REPORT_ALREADY_EXISTS`, `500 INTERNAL_ERROR` |
| `PUT /api/admin/reports/:id/resolution` | Bearer token của `ADMIN ACTIVE`, `:id` là mã báo cáo. Body `{ "decision": "RESOLVED", "reason": "Đã xác minh vi phạm" }` | `200` với `{ "data": { "id": 8, "status": "RESOLVED" } }` | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (ID không tồn tại), `409 PROFILE_NOT_FOUND`, `409 REPORT_ALREADY_PROCESSED`, `500 INTERNAL_ERROR` |
| `PUT /api/admin/users/:id/status` | Bearer token của `ADMIN ACTIVE`, `:id` là UUID tài khoản đích. Body `{ "status": "LOCKED", "reason": "Vi phạm quy định cộng đồng" }` | `200` với `{ "data": { "id": "44444444-4444-4444-4444-444444444444", "status": "LOCKED" } }` | `400 VALIDATION_ERROR` (kể cả tự khóa), `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (đích không tồn tại), `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |

Ví dụ `Report` trong `data` của `GET /api/admin/reports`:

```json
{
  "id": 8,
  "target_type": "POST",
  "target_id": 51,
  "target_author_id": "44444444-4444-4444-4444-444444444444",
  "reason": "Nội dung không phù hợp",
  "status": "PENDING",
  "reporter_id": "11111111-1111-4111-8111-111111111111",
  "resolved_by": null,
  "resolved_at": null,
  "resolution_reason": null,
  "created_at": "2026-12-07T01:00:00.000Z"
}
```

- `reason` bắt buộc là chuỗi có nội dung sau trim. Gửi báo cáo cho đúng một đích, `POST` hoặc `COMMENT`. ID ánh xạ sang `bao_cao.ma_bai` hoặc `ma_bl`. Người gửi lấy từ token. Mỗi người chỉ được báo cáo cùng một đích một lần.
- `GET /api/admin/reports` đọc bảng `bao_cao` dưới JWT của admin nên RLS áp dụng. `target_type` suy ra từ `ma_bai` (`POST`) hoặc `ma_bl` (`COMMENT`). `status` không gửi thì trả mọi trạng thái.
- `target_author_id` lấy từ tác giả thật của `bai_dang` hoặc `binh_luan`, không phải người báo cáo. Trả `null` nếu không thể xác định; frontend vô hiệu hóa thao tác khóa tương ứng. Phải có giá trị cả khi nội dung đã ẩn hoặc báo cáo đã xử lý. Backend đã triển khai trên nhánh PO03 và có unit test cho POST/COMMENT cùng ID; chưa kiểm chứng với database dự án hoặc giao diện.
- `decision` nhận `RESOLVED` hoặc `DISMISSED`, chỉ áp dụng cho báo cáo `PENDING`. Với `RESOLVED`, ẩn nội dung và chuyển **toàn bộ** báo cáo `PENDING` cùng `target_type` và `target_id` thành `RESOLVED` trong **một giao dịch**; ghi người xử lý, thời điểm và lý do trên từng báo cáo. Giữ nguyên `RESOLVED`/`DISMISSED` cũ. Đích đã ẩn vẫn xử lý được báo cáo chờ. `POST` và `COMMENT` có cùng ID là hai đích khác nhau. Với `DISMISSED`, chỉ xử lý báo cáo đang xét, không ẩn nội dung. Hai admin cạnh tranh không được ghi đè kết quả; báo cáo đã xử lý trả `409 REPORT_ALREADY_PROCESSED`. Quy tắc hàng loạt và 409 **chưa triển khai**.
- Sau thao tác, frontend tải lại danh sách, tổng số và phân trang từ server. Khóa/mở khóa tác giả là thao tác độc lập với giải quyết báo cáo; không tự động khóa tài khoản.
- `status` nhận `LOCKED` để khóa hoặc `ACTIVE` để mở khóa. `set_account_state` đổi trạng thái và ghi lý do vào lịch sử khi trạng thái thay đổi. Backend đọc lại trạng thái ở mỗi request bảo vệ và trả `403` cho tài khoản `LOCKED`. Sau khi RPC đổi trạng thái, backend gọi Supabase Auth Admin (`ban_duration`) để chặn cấp phiên khi `LOCKED` và gỡ chặn khi `ACTIVE`. Nếu bước đồng bộ lỗi, API trả `500 INTERNAL_ERROR`; admin gửi lại cùng yêu cầu để hoàn tất. Route cần `SUPABASE_SERVICE_ROLE_KEY` trong môi trường backend.

### 8.4. Vai trò nguyên liệu khi đăng bài (KAN-263)

`POST /api/posts` **đã có**. Dùng Bearer token, body và response `201` theo mục 2.2. Lỗi hiện có gồm `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` và `500 INTERNAL_ERROR`. Backend đã nhận `ingredients[].role`, lưu vào `ct_nguyen_lieu.vai_tro_nl` và trả lại trong response. Bỏ trường này ở một phần tử thì RPC dùng `SECONDARY`.

**Kiểm tra ít nhất một `PRIMARY` khi tạo bài — đã triển khai.** Theo PO03 mục 1, khi tạo hoặc sửa bài công thức phải có ít nhất một phần tử gửi `"role": "PRIMARY"`. Backend kiểm tra trước khi gọi RPC. Migration `202611300002_require_primary_ingredient.sql` kiểm tra lại trong `create_post_with_recipe` trước khi ghi dữ liệu. Nếu thiếu, API trả `400 VALIDATION_ERROR`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Công thức phải có ít nhất một nguyên liệu chính",
    "details": [
      { "field": "ingredients", "message": "Chọn ít nhất một nguyên liệu có role PRIMARY" }
    ]
  }
}
```

Luồng sửa bài **chưa triển khai** và mục này ghi quy tắc áp dụng khi có luồng sửa. Theo PO03, bài cũ chưa có thông tin vai trò được đánh dấu chưa đủ dữ liệu khi đối sánh và bị loại khỏi nhóm sẵn sàng nấu. Migration `202611280005_allergy_queries.sql` đã coi công thức người dùng thiếu `PRIMARY` là chưa đủ dữ liệu. Backend hiện vẫn có thể ánh xạ món chưa đủ dữ liệu thành `READY` nếu số nguyên liệu thiếu bằng 0 (quy tắc Sprint 2 ở mục 7.3).

PO03 chọn công thức khớp nhất cho từng món, ưu tiên công thức dataset khi bằng điểm. Migration hiện xếp theo độ đầy đủ, điểm, số nguyên liệu thiếu và mã công thức. Thứ tự này chưa thực hiện ưu tiên dataset khi bằng điểm.

### 8.5. Bình luận có `parent_id`

Hai route đã có trên nhánh tích hợp Sprint 3; migration liên quan chưa xác minh trên Supabase chung. Migration `202611280004_community_foundation.sql` thêm `binh_luan.parent_id` nullable, tham chiếu `binh_luan.ma_bl`. Cha phải `PUBLIC` và thuộc cùng bài khi tạo trả lời. DB giữ nguyên quan hệ cha sau khi tạo.

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `GET /api/posts/:id/comments` | Công khai, `:id` là mã bài và query `page`, `limit` theo mục 1.3 | `200`, danh sách phẳng `{ "data": [Comment], "meta": { "page": 1, "limit": 20, "total": 1 } }` | `400 VALIDATION_ERROR`, `404 NOT_FOUND` (bài không công khai hoặc không tồn tại), `500 INTERNAL_ERROR` |
| `POST /api/posts/:id/comments` | Bearer token của thành viên `ACTIVE`, `:id` là mã bài. Body `{ "content": "Mình đã thử công thức này.", "parent_id": 14 }` | `201`, `{ "data": Comment }` | `400 VALIDATION_ERROR` (gồm cha không hợp lệ, không công khai hoặc khác bài), `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (bài không công khai hoặc không tồn tại), `500 INTERNAL_ERROR` |

Ví dụ `Comment`:

```json
{
  "id": 15,
  "post_id": 51,
  "parent_id": 14,
  "content": "Mình đã thử công thức này.",
  "author": { "id": "44444444-4444-4444-4444-444444444444", "display_name": "Minh" },
  "created_at": "2026-11-30T08:00:00.000Z"
}
```

`content` phải có nội dung sau trim. Bỏ `parent_id` hoặc gửi `null` để tạo bình luận gốc. GET chỉ trả bình luận công khai, theo `created_at` rồi `id` tăng dần. Danh sách rỗng trả `200` với `data: []` và `meta.total: 0`. Mỗi bình luận luôn có `parent_id`, kể cả `null`. Bình luận con công khai vẫn giữ ID cha khi cha bị ẩn. Nội dung của cha bị ẩn không xuất hiện trong response.

**Giả định tối đa 3 cấp hiển thị.** Bình luận gốc ở cấp 1. Trả lời từ cấp 3 trở đi gắn vào bình luận cấp 3 của nhánh và hiển thị cùng mức thụt lề. Migration không có giới hạn độ sâu. PO03 mục 4 vẫn để ngỏ quy tắc này.

### 8.6. Lọc dị ứng cho các API khám phá và đối sánh

Route công khai **đã có**, nhận các query ở mục 2.5 và 7.4, trả `200` với `data` và `meta` hoặc lỗi `400 VALIDATION_ERROR`, `500 INTERNAL_ERROR`. Backend hiện dùng `search_public_dishes` hoặc `search_catalog_dishes`.

**Lọc dị ứng — đã tích hợp trong PR #49, chờ migration DB chung.** Request nhận query tùy chọn `allergy_group_ids`, là CSV tối đa 1000 ID nhóm phân biệt, ví dụ `GET /api/dishes?allergy_group_ids=2,5&page=1`. Tham số rỗng, sai định dạng, trùng ID hoặc nhóm không tồn tại trả `400 VALIDATION_ERROR`. Khách giữ lựa chọn theo tab trong `sessionStorage` và gửi bằng query. Sau đăng nhập, frontend dùng hồ sơ và bỏ lựa chọn tạm khỏi request. Backend lấy nhóm và hạn chế `ALLERGY`/`AVOID` của chính người dùng từ `han_che_an_uong`. Nếu gửi thêm nhóm qua query khi đã đăng nhập thì hợp với nhóm hồ sơ, theo RPC. Bearer token tùy chọn. Nếu có gửi Bearer token sai hoặc hết hạn, trả `401 UNAUTHORIZED`.

Khi lọc, đánh giá từng công thức đủ điều kiện. Loại công thức khớp hạn chế đã biết, và giữ món nếu còn công thức phù hợp hoặc thiếu dữ liệu để kết luận. Lọc trước phân trang để `meta.total` phản ánh kết quả. Nếu công thức được chọn cho món có nguyên liệu chưa phân loại, món vẫn hiển thị kèm ID cảnh báo. Dùng `recipe_allergy_assessment` trong baseline `202612100001_hosted_baseline.sql` để ánh xạ `excluded` và `unknown_ingredient_ids`; không có ánh xạ hoặc có marker `chua_ro=true` đều được xem là chưa rõ. Khi có JWT, đánh giá dưới JWT để RPC đọc đúng hồ sơ theo RLS.

Ví dụ response `200` khi áp dụng lọc. Phần tử giữ các trường hiện có và thêm `unknown_allergy_ingredient_ids` (mảng rỗng nếu không có ID cảnh báo):

```json
{
  "data": [
    {
      "id": 17,
      "name": "Chả trứng",
      "description": null,
      "image_url": null,
      "unknown_allergy_ingredient_ids": [211],
      "unknown_allergy_ingredients": [{ "id": 211, "name": "Ví dụ nguyên liệu" }]
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

Khi có ID cảnh báo, giao diện hiển thị “Chưa xác định được nguyên liệu này có chứa chất dị ứng bạn đã chọn hay không”. Khi không có xung đột đã biết, câu mô tả tối đa là “Không thấy nguyên liệu bạn đã chọn”. Tránh khẳng định món “an toàn”. Quy tắc PO03 mục 3 áp dụng cho cả hai tab gợi ý; backend đã nối cảnh báo trên nhánh tích hợp.

Phạm vi lọc bao gồm `GET /api/suggestions`, `GET /api/dishes/match`, `GET /api/dishes` và `GET /api/dishes/search` nếu frontend dùng route này. Giữ query `allergy_group_ids` và validation nêu trên trên mọi route. `unknown_allergy_ingredients` bổ sung tên lấy từ `nguyen_lieu` và luôn đi cùng `unknown_allergy_ingredient_ids`. Loại công thức xung đột trước xếp hạng, chọn ngẫu nhiên, giới hạn và phân trang; `meta.total` đếm tập sau lọc. Với món nhiều công thức, đánh giá từng công thức riêng, không dùng dữ kiện của công thức bị loại cho công thức khác. Giữ PRIMARY, trọng số đối sánh, đánh dấu công thức thiếu dữ liệu và ưu tiên dataset khi bằng điểm. Không tự nới điều kiện khi không có kết quả. Hai tab gợi ý và trang tìm kiếm dùng API thật. Khách lưu lựa chọn trong `sessionStorage`; thành viên dùng hồ sơ của chính mình qua JWT đã xác minh. Token sai/hết hạn trả `401`, không chuyển thành khách. Bốn route và tên nguyên liệu đã nối trên nhánh tích hợp; còn cần kiểm chứng RLS và dữ liệu thật.

Production chỉ gọi API thật. Mock ở `suggestionsApi.js`, `dishMatchApi.js`, `ingredientsApi.js`, `ingredientEnhancementsApi.js` và `frontend/src/lib/api` chỉ được bật trong development bằng cờ tường minh; API lỗi không fallback mock. Adapter đã được đồng bộ trên nhánh tích hợp; cần smoke test production/preview với API thật.

### 8.7. Phản ứng bài viết (US 16)

Route đã có trên nhánh tích hợp Sprint 3. SQL Like/Dislike là migration chính thức [`202612100004_like_dislike.sql`](../supabase/migrations/202612100004_like_dislike.sql), đã kiểm thử local nhưng chưa áp dụng lên Supabase chung. Schema mục tiêu có `cam_xuc.loai_cam_xuc` nhận `LIKE` hoặc `DISLIKE`; RPC boolean cũ tiếp tục hoạt động trong giai đoạn chuyển tiếp.

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `PUT /api/posts/:id/reaction` | Bearer token của thành viên `ACTIVE`, `:id` là mã bài. Body `{ "value": "like" }`, `"dislike"` hoặc `null` | `200`, `{ "data": { "my_reaction": "like", "like_count": 12, "dislike_count": 1 } }` | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (bài không công khai hoặc không tồn tại), `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |

Mỗi người có tối đa một phản ứng cho mỗi bài. Gửi `like` hoặc `dislike` để đặt hoặc đổi, gửi `null` để bỏ phản ứng. Gửi lại đúng giá trị đang có vẫn trả `200` với số đếm hiện tại. `my_reaction` là `null` khi không còn phản ứng. Người thực hiện lấy từ token, backend bỏ qua `user_id` trong body. Số đếm chỉ tính phản ứng trên bài công khai.

Giả định chưa được TV3 xác nhận: ràng buộc một người một phản ứng cho mỗi bài ở bảng `cam_xuc`.

---

## 9. Lịch sử thay đổi Sprint 3

| Ngày | Người đổi | Nội dung |
|---|---|---|
| 20/12/2026 | Bảo (FS02) | Bổ sung mục 10.11 cho FS02: `GET /api/dish-attributes`, `GET`/`PUT /api/me/preferences` (bảng `so_thich_nguoi_dung`, có RLS) và quy tắc ưu tiên thứ tự theo sở thích cho `GET /api/suggestions` khi đã đăng nhập (khách giữ nguyên). |
| 09/12/2026 | PO03 | Chốt D1–D5: API thật production; báo cáo cùng đích; tác giả đích; lọc dị ứng trên bốn route; danh mục nhóm qua API và tên nguyên liệu. Đánh dấu rõ phần chưa triển khai. |
| 07/12/2026 | Nguyễn Lưu Hương (TV1) | KAN-267 bổ sung contract phản ứng bài viết (mục 8.7, chưa triển khai). |
| 07/12/2026 | Nguyễn Lưu Hương (TV1) | KAN-266 thêm `GET /api/admin/reports` cho admin xem danh sách báo cáo (có lọc `status`, phân trang). |
| 07/12/2026 | Nguyễn Lưu Hương (TV1) | KAN-266 đồng bộ khóa và mở khóa tài khoản với Supabase Auth (`ban_duration`), cập nhật mục 8.3. |
| 30/11/2026 | Nguyễn Lưu Hương (TV1) | KAN-267 ghi contract hồ sơ, dị ứng, vai trò và quyền, báo cáo, khóa tài khoản, quy tắc `PRIMARY`, `parent_id` và lọc dị ứng. Đối chiếu route backend với migration schema v2, đánh dấu phần chưa triển khai và ghi giả định độ sâu. |
| 30/11/2026 | Nguyễn Lưu Hương (TV1) | KAN-266 cập nhật trạng thái ba route báo cáo và kiểm duyệt, ghi việc gắn `requireAdmin`, bổ sung lỗi `409 PROFILE_NOT_FOUND` và nêu rõ `404` cho nội dung bị xóa mềm hoặc bị RLS ẩn. Làm rõ phạm vi khóa tài khoản trong PostgreSQL và Supabase Auth. |
| 30/11/2026 | Nguyễn Lưu Hương (TV1) | KAN-264 cập nhật trạng thái bốn route hồ sơ và dị ứng, ghi các RPC đọc và ghi, làm rõ cách bỏ qua `user_id` trong body và thứ tự ID của danh sách trả về. |
| 30/11/2026 | Nguyễn Lưu Hương (TV1) | KAN-263 triển khai kiểm tra ít nhất một `PRIMARY` ở backend và RPC tạo bài. Ghi lỗi `400 VALIDATION_ERROR` cho trường `ingredients` và quy tắc mặc định `SECONDARY` cho từng nguyên liệu. |

---

## 10. Sprint 4 — Quán ăn, bài đánh giá, sửa/xóa/nháp bài (BẢN NHÁP)

> **Trạng thái:** bản nháp BE20 (KAN-302), người viết Linh (TV2). Chờ Bảo (DB18), Châu (BE22, BE25), Hương (FE19–FE21), Hiền (QA10) xác nhận trước **15/12/2026**. Toàn bộ mục này **chưa triển khai**. Các câu hỏi mở đã chốt ngày 15/12 (mục 10.13).
> Mục 10.1–10.9 do Linh viết. Mục 10.10 (Châu) và 10.11 (Bảo) để người phụ trách tự điền theo quy ước ở 10.0.

### 10.0. Quy ước và quyết định chung Sprint 4

Giữ nguyên quy ước mục 1: envelope `data`/`meta`, envelope lỗi mục 1.2, phân trang mục 1.3, người thực hiện lấy từ token (mọi `user_id`, `owner_id`, `author_id` trong body bị bỏ qua), tài khoản `LOCKED` trả `403`, đã xác thực nhưng chưa có hồ sơ trả `409 PROFILE_NOT_FOUND`.

**Quyết định đã chốt (14/12):**

| Mã | Quyết định |
|---|---|
| S4-D1 | Thực đơn chỉ gồm món có trong danh mục `mon_an` đang `ACTIVE`. Chủ quán không tạo món mới. |
| S4-D2 | Nghi trùng quán khi quán khác `ACTIVE` nằm trong **100 m** **và** tên gần giống: sau khi chuẩn hóa (không phân biệt hoa thường, bỏ dấu, bỏ khoảng trắng thừa), độ tương đồng trigram **≥ 0,5** **hoặc** tên này chứa trọn tên kia (ví dụ "Phở Hòa" và "Phở Hòa Pasteur"). Kiểm tra khi thêm quán và khi sửa quán có đổi tên hoặc đổi vị trí. Bán kính và ngưỡng là hằng số cấu hình, chỉnh được. Không chặn cứng: trả `409` kèm danh sách nghi trùng; người dùng gửi lại với `confirm_not_duplicate: true` để vẫn tạo hoặc lưu. |
| S4-D3 | Bài đánh giá (`REVIEW`) **bắt buộc** chấm sao số nguyên 1–5 cho **quán**. Trang quán hiện điểm trung bình và số bài đánh giá. |
| S4-D4 | Trạng thái quán: `ACTIVE` (hiển thị), `HIDDEN` (admin ẩn), `DELETED` (chủ quán xóa mềm). Khách và thành viên chỉ thấy `ACTIVE`. Chủ quán vẫn thấy quán `HIDDEN` của mình qua `GET /api/me/restaurants`. |
| S4-D5 | Người thêm quán là chủ sở hữu duy nhất (QĐ 2.3). Chưa có chuyển quyền sở hữu. |

**Mã lỗi mới:**

| HTTP | `code` | Khi nào |
|---|---|---|
| 409 | `RESTAURANT_DUPLICATE_SUSPECTED` | Thêm quán, hoặc sửa quán có **đổi tên hoặc đổi vị trí**, bị nghi trùng (S4-D2), chưa gửi `confirm_not_duplicate: true`. |
| 403 | `NOT_RESTAURANT_OWNER` | Người gọi không phải chủ quán. |
| 403 | `NOT_POST_OWNER` | Người gọi không phải tác giả bài (bài đang `PUBLIC`). Nháp của người khác trả `404` (10.9). |
| 409 | `RESTAURANT_ALREADY_EXISTS` | Đã có quán `ACTIVE` hoặc `HIDDEN` **trùng hệt** tên (sau trim, viết thường) **và** tọa độ. Database chặn cứng bằng index `quan_an_exact_unique`; `confirm_not_duplicate` không vượt qua được. |
| 409 | `POST_NOT_EDITABLE` | Bài đang `HIDDEN` (admin đã ẩn), tác giả không sửa **và không xóa** được; hoặc sửa bài RECIPE có công thức đang được bài khác dùng chung (10.8). Bài `DELETED` không dùng mã này mà trả `404 NOT_FOUND`. |
| 409 | `RESTAURANT_NOT_EDITABLE` | Quán đang `HIDDEN` (admin đã ẩn), chủ quán không sửa thông tin, thực đơn **và không xóa** được. Quán `DELETED` trả `404 NOT_FOUND`. |
| 413 | `PAYLOAD_TOO_LARGE` | Body request vượt 100 KB (giới hạn chung của `express.json`). |

**Nguyên tắc chung cho bài và quán:** đối tượng `DELETED` coi như không tồn tại, mọi thao tác trả `404 NOT_FOUND`. Đối tượng `HIDDEN` bị **đóng băng**: chủ sở hữu sửa hoặc xóa đều nhận `409 ..._NOT_EDITABLE` để biết lý do; người khác nhận `404`. (Khớp trigger `guard_write` hiện có, vốn cấm tác giả chuyển bài `HIDDEN` sang `DELETED`.)

**Mọi route ghi** kiểm tra hồ sơ người gọi như `getCurrentProfile` hiện có: tài khoản `LOCKED` → `403 FORBIDDEN`, chưa có hồ sơ → `409 PROFILE_NOT_FOUND`.

**Đối tượng `Restaurant` dùng chung** (BE21 trả khi ghi; BE22 của Châu trả khi đọc, cùng shape):

```json
{
  "id": 12,
  "name": "Phở Hòa Pasteur",
  "address": "260C Pasteur, Phường Võ Thị Sáu, Quận 3, TP.HCM",
  "location": { "lat": 10.7868, "lng": 106.6915 },
  "opening_hours": "06:00–22:00",
  "description": "Phở bò truyền thống",
  "status": "ACTIVE",
  "is_demo": false,
  "owner": { "id": "44444444-4444-4444-4444-444444444444" },
  "rating": { "average": 4.3, "count": 18 },
  "created_at": "2026-12-15T02:30:00.000Z"
}
```

- `rating.average` làm tròn 1 chữ số thập phân, chỉ tính bài `REVIEW` đang `PUBLIC` **có `diem_danh_gia`**; `rating.count` đếm đúng tập bài đó (bài không có điểm không tính vào cả hai). Backend tự tính (Sprint 4 chấp nhận được, chưa cần view/RPC). Chưa có đánh giá thì `{ "average": null, "count": 0 }`.
- `is_demo` là `true` với quán demo do DB18 nạp; frontend hiện nhãn "Dữ liệu mẫu".
- `owner` chỉ có `id` (frontend so với tài khoản đang đăng nhập để hiện nút quản lý). Không trả tên hay email chủ quán, vì RLS `nguoi_dung` không cho đọc hồ sơ người khác.

**Đối tượng `MenuItem`:**

```json
{ "dish": { "id": 17, "name": "Phở bò" }, "price": 65000, "updated_at": "2026-12-15T02:30:00.000Z" }
```

`price` là số VNĐ, `>= 0`, `< 10 000 000 000`, tối đa 2 chữ số thập phân (khớp `numeric(12,2)`). Sai một trong các điều kiện → `400`. Quy tắc này dùng chung cho `price_paid` (10.6).

---

### 10.1. `POST /api/restaurants` — Thêm quán mới (US12)

- Quyền: **thành viên `ACTIVE`**. Người gọi trở thành chủ quán.
- Quán mới có `status = ACTIVE`.

#### Request body

```json
{
  "name": "Phở Hòa Pasteur",
  "address": "260C Pasteur, Phường Võ Thị Sáu, Quận 3, TP.HCM",
  "location": { "lat": 10.7868, "lng": 106.6915 },
  "opening_hours": "06:00–22:00",
  "description": "Phở bò truyền thống",
  "confirm_not_duplicate": false
}
```

| Trường | Bắt buộc | Quy tắc | Cột DB |
|---|---|---|---|
| `name` | Có | 2–150 ký tự sau trim | `quan_an.ten_quan` |
| `address` | Có | 5–300 ký tự sau trim | `quan_an.dia_chi` |
| `location.lat` | Có | Số trong [-90, 90] | `quan_an.vi_do` |
| `location.lng` | Có | Số trong [-180, 180] | `quan_an.kinh_do` |
| `opening_hours` | Không | Chuỗi 1–100 ký tự hoặc `null` (văn bản tự do) | `quan_an.gio_mo_cua` (**DB18 thêm**) |
| `description` | Không | 1–1000 ký tự hoặc `null` | `quan_an.mo_ta` (**DB18 thêm**) |
| `confirm_not_duplicate` | Không | Boolean, mặc định `false` | — |

#### Response `201 Created`

`{ "data": <Restaurant> }` với `rating = { "average": null, "count": 0 }`.

#### Response `409 RESTAURANT_DUPLICATE_SUSPECTED`

```json
{
  "error": {
    "code": "RESTAURANT_DUPLICATE_SUSPECTED",
    "message": "Có thể quán này đã có trên hệ thống",
    "candidates": [
      { "id": 12, "name": "Phở Hòa", "address": "260C Pasteur, Quận 3", "distance_m": 18 }
    ]
  }
}
```

Frontend hiện danh sách để người dùng chọn "Đây là quán này" (chuyển sang trang quán) hoặc "Vẫn thêm mới" (gửi lại cùng body với `confirm_not_duplicate: true`). Khi đã xác nhận, backend tạo quán dù có nghi trùng.

#### Lỗi

`400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `409 RESTAURANT_DUPLICATE_SUSPECTED`, `409 RESTAURANT_ALREADY_EXISTS`, `500 INTERNAL_ERROR`.

Thứ tự: trùng hệt (index DB) luôn trả `RESTAURANT_ALREADY_EXISTS`, kể cả khi đã gửi `confirm_not_duplicate: true`. Chỉ nghi trùng (S4-D2) mới được xác nhận để vượt qua.

---

### 10.2. `PUT /api/restaurants/:id` — Chủ quán sửa thông tin quán (US13)

- Quyền: **chủ quán**. Chỉ sửa được quán `ACTIVE`. Quán `HIDDEN` trả `409 RESTAURANT_NOT_EDITABLE`; quán `DELETED` trả `404` (nguyên tắc ở 10.0).
- Body giống 10.1, phải gửi đủ `name`, `address`, `location` (thay thế toàn bộ). Trường tùy chọn không gửi thì đặt `null`.
- Nếu `location` hoặc `name` thay đổi thì kiểm tra nghi trùng như 10.1, bỏ qua chính quán này.

Response `200`: `{ "data": <Restaurant> }`.
Lỗi: `400`, `401`, `403 FORBIDDEN`, `403 NOT_RESTAURANT_OWNER`, `404 NOT_FOUND`, `409 PROFILE_NOT_FOUND`, `409 RESTAURANT_DUPLICATE_SUSPECTED`, `409 RESTAURANT_ALREADY_EXISTS`, `409 RESTAURANT_NOT_EDITABLE`, `500`.

### 10.3. `DELETE /api/restaurants/:id` — Chủ quán xóa quán

- Quyền: **chủ quán**. Xóa mềm: `status = DELETED`. Thực đơn và bài đánh giá giữ nguyên trong DB nhưng không hiển thị công khai.
- Quán `HIDDEN` → `409 RESTAURANT_NOT_EDITABLE`. Quán đã `DELETED` (ví dụ xóa ở tab khác) → `404`.
- Response `204 No Content`. Lỗi: `400`, `401`, `403`, `403 NOT_RESTAURANT_OWNER`, `404`, `409 PROFILE_NOT_FOUND`, `409 RESTAURANT_NOT_EDITABLE`, `500`.

---

### 10.4. Thực đơn và giá (US13)

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `PUT /api/restaurants/:id/menu/:dishId` | Chủ quán. Body `{ "price": 65000 }` | `200`, `{ "data": <MenuItem> }`. Món chưa có trong thực đơn thì thêm, có rồi thì cập nhật giá và `updated_at` | `400` (giá sai, `dishId` không phải món `ACTIVE`), `401`, `403`, `403 NOT_RESTAURANT_OWNER`, `404` (quán `DELETED` hoặc không tồn tại), `409 RESTAURANT_NOT_EDITABLE` (quán `HIDDEN`), `409 PROFILE_NOT_FOUND`, `500` |
| `DELETE /api/restaurants/:id/menu/:dishId` | Chủ quán | `204` | `400`, `401`, `403`, `403 NOT_RESTAURANT_OWNER`, `404` (quán `DELETED`, không tồn tại, hoặc món không có trong thực đơn), `409 RESTAURANT_NOT_EDITABLE` (quán `HIDDEN`), `409 PROFILE_NOT_FOUND`, `500` |

- Chủ quán chọn món bằng API tìm món có sẵn (`GET /api/dishes?search=`), không gõ tên tự do (S4-D1).
- Thực đơn đọc qua chi tiết quán `GET /api/restaurants/:id` (mục 10.10, Châu).

### 10.5. `GET /api/me/restaurants` — Quán của tôi

- Quyền: **thành viên**. Trả các quán người gọi sở hữu, trạng thái `ACTIVE` và `HIDDEN` (không trả `DELETED`), mới nhất trước, có phân trang.
- Response `200`: `{ "data": [<Restaurant>], "meta": {...} }`. Dùng cho FE20 để hiện nút quản lý thực đơn.

---

### 10.6. Bài đánh giá quán (US15) — mở rộng `POST /api/posts`

Thêm trường `type`. Không gửi `type` thì coi là `RECIPE` và giữ nguyên hành vi mục 2.2 (không phá client cũ).

#### Request body khi `type = "REVIEW"`

```json
{
  "type": "REVIEW",
  "restaurant_id": 12,
  "dish_id": 17,
  "price_paid": 65000,
  "rating": 5,
  "title": "Phở Hòa vẫn ngon như xưa",
  "content": "Nước dùng ngọt thanh, thịt mềm. Phục vụ nhanh."
}
```

| Trường | Bắt buộc | Quy tắc | Cột DB |
|---|---|---|---|
| `restaurant_id` | Có | Quán tồn tại và `ACTIVE` | `bai_dang.ma_quan` |
| `rating` | Có | Số nguyên 1–5 | `bai_dang.diem_danh_gia` (DB18 đã thêm 17/12) |
| `title` | Có | 3–150 ký tự sau trim | `bai_dang.tieu_de` |
| `content` | Có | 1–2000 ký tự sau trim | `bai_dang.noi_dung` |
| `dish_id` | Không | Món `ACTIVE` trong danh mục (không bắt buộc có trong thực đơn quán) | `bai_dang.ma_mon_da_dung` |
| `price_paid` | Không | `null` hoặc số theo quy tắc giá ở `MenuItem` (10.0) | `bai_dang.gia_da_tra` |
| `ingredients`, `steps` | Không được gửi | Gửi kèm với `REVIEW` trả `400` | — |

Backend ghi `loai_bai = 'REVIEW'`, `trang_thai = 'PUBLIC'`. Mỗi người được viết nhiều bài đánh giá cho cùng một quán (mỗi lần ghé là một bài).

#### Response `201`

```json
{
  "data": {
    "id": 88,
    "type": "REVIEW",
    "title": "Phở Hòa vẫn ngon như xưa",
    "content": "Nước dùng ngọt thanh, thịt mềm. Phục vụ nhanh.",
    "rating": 5,
    "price_paid": 65000,
    "restaurant": { "id": 12, "name": "Phở Hòa Pasteur" },
    "dish": { "id": 17, "name": "Phở bò" },
    "author": { "id": "4444...", "display_name": "Minh" },
    "created_at": "2026-12-16T05:00:00.000Z",
    "edited_at": null
  }
}
```

**Ảnh hưởng tới route cũ:**
- `GET /api/posts` nhận thêm query `type` = `RECIPE` | `REVIEW`, mặc định `RECIPE` (giữ hành vi cũ). Tab "Quán ăn" ở Cộng đồng gọi `type=REVIEW`.
- `GET /api/posts/:id` trả được cả bài `REVIEW` (mục 2.4 cũ trả `404` cho `REVIEW`, nay bỏ giới hạn này). Mọi bài trả thêm `type` và `edited_at`.
- Cảm xúc, bình luận, chia sẻ, báo cáo (mục 8) áp dụng cho bài `REVIEW` như bài `RECIPE`.
- Bài `REVIEW` của quán không còn `ACTIVE` không xuất hiện ở bảng tin, chi tiết bài và danh sách đánh giá.
- **Cách triển khai đọc:** RPC `get_public_posts` / `get_public_post` hiện chỉ lấy RECIPE và đang được frontend, QA dùng. **Không sửa hai RPC này.** Thêm RPC mới (`SECURITY DEFINER`, chỉ trả `display_name`, không trả email): `get_public_reviews(p_restaurant_id, p_limit, p_offset)`, `get_public_review(p_post_id)`. `GET /api/posts?type=RECIPE` (mặc định) giữ đường cũ; `type=REVIEW` dùng RPC mới. `type=ALL` **không làm** trong Sprint 4 (bỏ khỏi contract).

### 10.7. `GET /api/restaurants/:id/reviews` — Đánh giá của quán (US11)

- Quyền: công khai. Quán phải `ACTIVE`, không thì `404`.
- Chỉ trả bài `REVIEW` đang `PUBLIC`, mới nhất trước, phân trang mục 1.3.

```json
{
  "data": [
    {
      "id": 88, "title": "Phở Hòa vẫn ngon như xưa", "content": "Nước dùng ngọt thanh...",
      "rating": 5, "price_paid": 65000, "dish": { "id": 17, "name": "Phở bò" },
      "author": { "id": "4444...", "display_name": "Minh" },
      "like_count": 3, "comment_count": 1,
      "created_at": "2026-12-16T05:00:00.000Z", "edited_at": null
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 18 },
  "summary": { "average": 4.3, "count": 18, "distribution": { "1": 0, "2": 1, "3": 2, "4": 6, "5": 9 } }
}
```

Lỗi: `400`, `404`, `500`.

---

### 10.8. Sửa và xóa bài của mình (US14, QĐ 3.2, 3.3)

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `PUT /api/posts/:id` | Tác giả. Body giống lúc tạo theo `type` của bài (RECIPE: mục 2.2; REVIEW: mục 10.6). Không đổi được `type`. RECIPE **không đổi được `dish_id`** (khác món cũ → `400`, trường `dish_id`), vì trigger `guard_write` cấm đổi `cong_thuc.ma_mon` | `200`, cấu trúc như `GET /api/posts/:id`, `edited_at` là thời điểm sửa | `400`, `401`, `403`, `403 NOT_POST_OWNER`, `404` (không tồn tại hoặc `DELETED`), `409 POST_NOT_EDITABLE` (`HIDDEN`, hoặc công thức dùng chung), `409 PROFILE_NOT_FOUND`, `500` |
| `DELETE /api/posts/:id` | Tác giả. Chỉ bài `PUBLIC` | `204`. Xóa mềm `trang_thai = DELETED` | `400`, `401`, `403`, `403 NOT_POST_OWNER`, `404` (không tồn tại hoặc đã `DELETED`), `409 POST_NOT_EDITABLE` (`HIDDEN`), `409 PROFILE_NOT_FOUND`, `500` |

- Sửa bài RECIPE thay thế toàn bộ nguyên liệu và bước nấu trong **một transaction**; lỗi giữa chừng thì giữ nguyên nội dung cũ (QĐ 3.2). Vẫn bắt buộc ít nhất một `PRIMARY` (mục 8.4).
- Sửa không làm thay đổi số cảm xúc, bình luận, chia sẻ. Backend ghi `bai_dang.sua_luc`.
- Sửa bài RECIPE ghi thẳng vào công thức của bài (không tạo bản sao). Nếu công thức đó đang được **bài khác** dùng chung (`bai_dang.ma_ct` trùng; luồng đăng bài thường không tạo ra trường hợp này) → `409 POST_NOT_EDITABLE`, message "Công thức này đang được bài viết khác sử dụng, không sửa được".
- Bài `DELETED`: không còn trên bảng tin; `GET /api/posts/:id` trả `404`; cảm xúc, bình luận, báo cáo trả `404` (QĐ 3.3).
- **Bài đã xóa coi như không tồn tại:** mọi thao tác trên bài `DELETED` trả `404 NOT_FOUND`, kể cả khi tác giả sửa bài ở một tab trong lúc tab khác đã xóa bài đó. Chỉ bài `HIDDEN` mới trả `409 POST_NOT_EDITABLE`, vì bài vẫn còn và tác giả cần biết lý do không sửa được.
- Admin không dùng route này; admin ẩn bài qua mục 8.3.

### 10.9. Bản nháp (US14)

Nháp là `bai_dang` có `trang_thai = 'DRAFT'`, dữ liệu đang soạn lưu ở `ban_nhap_cong_thuc.du_lieu` (JSONB). Chỉ tác giả xem được.

**Sprint 4 chỉ hỗ trợ nháp bài công thức (`RECIPE`)**, khớp US14 và trigger `guard_community_payload` hiện có. Bài đánh giá không có nháp.

| Endpoint | Request | Thành công |
|---|---|---|
| `POST /api/drafts` | Thành viên. Body `{ "data": { ... } }`. `data` là một phần body RECIPE của `POST /api/posts`, được phép thiếu trường. Gửi `type` khác `RECIPE` → `400` | `201`, `{ "data": <Draft> }` |
| `GET /api/me/drafts` | Thành viên. Phân trang | `200`, danh sách `<Draft>` của mình, sửa gần nhất trước |
| `GET /api/drafts/:id` | Tác giả | `200`, `{ "data": <Draft> }` |
| `PUT /api/drafts/:id` | Tác giả. Body `{ "data": { ... } }` (thay thế toàn bộ `data`) | `200`, `{ "data": <Draft> }` |
| `DELETE /api/drafts/:id` | Tác giả | `204`. Xóa mềm: `trang_thai = DELETED` (trigger `guard_write` và RLS cấm xóa cứng `bai_dang`). Nháp đã xóa không còn trong danh sách |
| `POST /api/drafts/:id/publish` | Tác giả. Không body | `201`, cấu trúc như `POST /api/posts`. Validate đầy đủ như lúc đăng; thiếu trường thì `400` và nháp giữ nguyên |

```json
{
  "id": 95,
  "type": "RECIPE",
  "data": { "dish_id": 17, "title": "Phở bò", "ingredients": [], "steps": [] },
  "updated_at": "2026-12-16T05:00:00.000Z"
}
```

- Giới hạn kích thước là giới hạn chung của body (100 KB), vượt → `413 PAYLOAD_TOO_LARGE`. Backend chỉ kiểm tra `data` là object và kiểu của các trường có gửi; không bắt đủ trường.
- **Nháp của người khác trả `404`, không phải `403`** (RLS ẩn nháp người khác, backend không phân biệt được và cũng không nên tiết lộ nháp tồn tại).
- Lỗi chung: `400`, `401`, `403` (tài khoản `LOCKED`), `404` (không tồn tại, của người khác, không phải nháp, đã xóa hoặc đã đăng), `409 PROFILE_NOT_FOUND`, `413`, `500`.
- Nháp không xuất hiện ở bất kỳ API công khai nào và không nhận cảm xúc, bình luận, báo cáo. `POST /api/reports` với đích là nháp → `404` (cần bổ sung kiểm tra trong `createReport`, hiện chỉ loại `DELETED`).

---

### 10.10. Phần của Châu (BE22, BE25, KAN-297) — chờ điền

Dùng đối tượng `Restaurant` và `MenuItem` ở 10.0.

- `GET /api/restaurants` — quán `ACTIVE` theo `dish_id`, khoảng cách (`lat`, `lng`, `radius_m`), khoảng giá (`price_min`, `price_max`), phân trang; mỗi phần tử thêm `distance_m` (khi có tọa độ) và `price` của món đang lọc.
- `GET /api/restaurants/:id` — `Restaurant` + `menu: [<MenuItem>]`.
- Tìm kiếm bài đăng (mở rộng `GET /api/posts` với `q`, hay route riêng): Châu chọn, ghi rõ ở đây.
- Lọc món theo loại món, khẩu vị, thời gian chế biến (bổ sung mục 7.4).

### 10.11. Phần của Bảo (FS01–FS03)

- Lưu món yêu thích (FS01): `GET /api/me/saved-dishes`, `PUT`/`DELETE /api/me/saved-dishes/:dishId`.
- Upload ảnh/video (FS03, P1): chờ điền.

#### FS02 — Sở thích ăn uống và ưu tiên gợi ý (US4, QĐ 1.3)

**Danh mục thuộc tính chọn sở thích (công khai):**

- `GET /api/dish-attributes` — không yêu cầu đăng nhập; đọc `public.thuoc_tinh_mon` (`ma_tt`, `nhom_tt`, `gia_tri`) qua anon client và chỉ trả hai nhóm thuộc tính hỗ trợ:
  - `CATEGORY` (chuẩn hóa `nhom_tt` thuộc `LOAI_MON`, `LOAI`, `CATEGORY`, `TYPE`).
  - `FLAVOR` (chuẩn hóa `nhom_tt` thuộc `KHAU_VI`, `KHAUVI`, `FLAVOR`, `TASTE`).
- Response `200 OK`: `{ "data": [{ "id": 1, "group": "CATEGORY", "name": "Món nước" }, { "id": 4, "group": "FLAVOR", "name": "Cay" }] }`. Lỗi: `500 INTERNAL_ERROR`.

**Xem và cập nhật sở thích của tôi (yêu cầu đăng nhập `ACTIVE`, có RLS):**

| Endpoint | Request | Thành công | Lỗi |
|---|---|---|---|
| `GET /api/me/preferences` | Bearer token | `200`, `{ "data": Preferences }` | `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |
| `PUT /api/me/preferences` | Bearer token và `{ "attribute_ids": [1, 4] }` | `200`, `{ "data": Preferences }` sau khi lưu | `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 PROFILE_NOT_FOUND`, `500 INTERNAL_ERROR` |

Ví dụ `Preferences`:
```json
{
  "attribute_ids": [1, 4],
  "attributes": [
    { "id": 1, "group": "CATEGORY", "name": "Món nước" },
    { "id": 4, "group": "FLAVOR", "name": "Cay" }
  ]
}
```

- Mọi thao tác đọc/ghi trên `public.so_thich_nguoi_dung` chạy bằng user client (`createUserClient(accessToken)`) theo JWT của người gọi nên tuân thủ trực tiếp RLS (`ma_nd = auth.uid()` và `app_private.active_user()`). Quản trị viên cũng không đọc hay sửa được sở thích của người khác.
- `PUT` thay thế toàn bộ danh sách sở thích của chính người gọi (`[]` để xóa hết); bỏ qua `user_id` nếu client gửi kèm; từ chối (`400 VALIDATION_ERROR`) khi trùng ID, sai kiểu, có trường lạ, hoặc chứa ID không tồn tại / không thuộc nhóm `CATEGORY`/`FLAVOR` (không làm mất sở thích đã lưu trước đó).
- **Ưu tiên gợi ý (`GET /api/suggestions`):**
  - **Khách (chưa đăng nhập):** giữ nguyên hoàn toàn hành vi cũ, không truy vấn `so_thich_nguoi_dung` hay `mon_an_thuoc_tinh`.
  - **Thành viên đã đăng nhập:** sau khi áp dụng toàn bộ bộ lọc hiện có (`the`, `vung_mien`, `exclude`, lọc dị ứng), backend đếm số thuộc tính khớp giữa `mon_an_thuoc_tinh` và `so_thich_nguoi_dung` của người gọi và ưu tiên món có số thuộc tính khớp cao hơn lên trước (khi `random=false`: sắp theo số khớp giảm dần rồi `ma_mon` tăng dần; khi `random=true`: xáo trộn trong từng bậc số khớp từ cao đến thấp). Món không khớp sở thích không bị loại khỏi danh sách mà xếp sau các món khớp. Nếu người dùng chưa lưu sở thích thì giữ nguyên thứ tự mặc định.

---

### 10.12. Ánh xạ JSON ↔ Database và yêu cầu cho DB18

| JSON | Cột DB | Ghi chú |
|---|---|---|
| `Restaurant.id` | `quan_an.ma_quan` | |
| `name`, `address` | `quan_an.ten_quan`, `dia_chi` | |
| `location.lat`, `location.lng` | `quan_an.vi_do`, `kinh_do` | |
| `status` | `quan_an.trang_thai` | Đã có CHECK `ACTIVE/HIDDEN/DELETED` |
| `owner.id` | `quan_an.ma_chu_so_huu` | |
| `opening_hours`, `description`, `is_demo` | `quan_an.gio_mo_cua`, `mo_ta`, `la_du_lieu_mau` | **DB18 thêm**, đều nullable trừ `la_du_lieu_mau` (mặc định `false`) |
| `MenuItem.price`, `updated_at` | `thuc_don.gia_ban`, `cap_nhat_luc` | Khóa `(ma_quan, ma_mon)` |
| `post.type` | `bai_dang.loai_bai` | `RECIPE`/`REVIEW` |
| `rating` | `bai_dang.diem_danh_gia` | DB18 đã thêm 17/12 (`202612170001_restaurant_review_score.sql`): `smallint`, CHECK 1–5 và chỉ cho `REVIEW`, **cho phép NULL**. Backend bắt buộc `rating` khi tạo/sửa REVIEW (400 nếu thiếu). |
| `restaurant_id`, `dish_id` (review), `price_paid` | `bai_dang.ma_quan`, `ma_mon_da_dung`, `gia_da_tra` | Cột đã có |
| `edited_at` | `bai_dang.sua_luc` | |
| Draft `data`, `updated_at` | `ban_nhap_cong_thuc.du_lieu`, `sua_luc` | |

**Yêu cầu gửi Bảo cho DB18:**
1. Thêm các cột đánh dấu **DB18 thêm** ở bảng trên.
2. ~~Ràng buộc `thuc_don`~~: đã có sẵn trong baseline, không cần làm.
3. Hàm kiểm tra nghi trùng (S4-D2): mở rộng từ `nearby_restaurants(latitude, longitude, radius_metres)` đã có (dòng 1312 baseline) thành `find_duplicate_restaurants(lat, lng, name, exclude_id)` trả thêm `similarity` và loại trừ chính quán đang sửa. **Giữ nguyên** index `quan_an_exact_unique` (chặn trùng hệt → `RESTAURANT_ALREADY_EXISTS`).
4. RLS: mọi người đọc quán `ACTIVE`; chỉ `ma_chu_so_huu` sửa quán và `thuc_don` của quán mình; chủ quán đọc được quán `HIDDEN` của mình.
5. Cách tính `rating` (view hoặc RPC), chỉ tính `REVIEW` + `PUBLIC`.
6. Nới ràng buộc `tieu_de`/`noi_dung` của `bai_dang` cho `trang_thai = 'DRAFT'` (mục 10.13). Chỉ cần cho RECIPE; `guard_community_payload` giữ nguyên. **Thêm:** nới `bai_dang_target` để bài RECIPE không có `ma_ct` được ở trạng thái `DRAFT` **hoặc `DELETED`** (hiện chỉ cho `DRAFT`, nên xóa mềm nháp chưa có công thức bị lỗi `23514`; Codex đã kiểm chứng bằng PGlite).
7. Duyệt và đánh số các RPC Linh viết trong file `PENDING_*.sql`: `get_public_reviews`, `get_public_review`, tạo bài REVIEW, sửa bài RECIPE, tạo/đăng/xóa nháp. Đã có sẵn và **không cần làm**: PK/FK `thuc_don`, trigger `cap_nhat_luc`, RLS chủ quán (đọc quán `HIDDEN` của mình, quản lý quán và thực đơn).

### 10.13. Các câu hỏi đã chốt (15/12, Bảo)

| # | Câu hỏi | Kết luận |
|---|---|---|
| 1 | Nháp thiếu tiêu đề/nội dung vi phạm ràng buộc `bai_dang` | Bảo nới ràng buộc `tieu_de`/`noi_dung` cho `trang_thai = 'DRAFT'` trên Supabase (gộp vào migration DB18). Backend **không** ghi tiêu đề giả. Khi `publish` vẫn validate đầy đủ như mục 2.2/10.6. |
| 2 | Có thêm đích báo cáo `RESTAURANT` không | **Không** trong Sprint 4. Cần ẩn quán thì Bảo chạy SQL đặt `trang_thai = 'HIDDEN'`. Ghi vào "vấn đề còn tồn tại" của báo cáo cuối. |
| 3 | Ngưỡng nghi trùng | Xem S4-D2 (đã cập nhật theo kết quả thử của Bảo). |

**Quyết định sau khi đối chiếu schema thật (15/12 chiều, Phase 0 của Codex):** chọn hướng giữ ràng buộc DB có sẵn, sửa contract cho khớp.

| # | Phát hiện | Quyết định |
|---|---|---|
| 4 | Index `quan_an_exact_unique` chặn trùng hệt tên + tọa độ | Giữ index. Thêm `409 RESTAURANT_ALREADY_EXISTS`, không vượt qua được bằng `confirm_not_duplicate`. |
| 5 | `guard_write` cấm tác giả chuyển bài `HIDDEN` → `DELETED` | `HIDDEN` bị đóng băng: không sửa, không xóa (409). Áp cùng cho quán. |
| 6 | `guard_write` cấm đổi `cong_thuc.ma_mon` | Sửa RECIPE không đổi được món. |
| 7 | `guard_community_payload` chỉ nhận nháp RECIPE | Sprint 4 chỉ có nháp RECIPE. |
| 8 | Trigger + RLS cấm xóa cứng `bai_dang`, ẩn nháp người khác | Xóa nháp là xóa mềm; nháp người khác trả 404. Cần Bảo nới thêm `bai_dang_target` cho RECIPE `DELETED` không có `ma_ct` (10.12 mục 6). |
| 9 | `get_public_posts`/`get_public_post` chỉ lấy RECIPE, đang dùng chung | Không sửa; thêm RPC riêng cho REVIEW. Bỏ `type=ALL`. |
| 10 | RLS `nguoi_dung` không cho đọc hồ sơ người khác | `Restaurant.owner` chỉ trả `id`. Tên tác giả bài đánh giá lấy qua RPC `SECURITY DEFINER` như bài RECIPE. |
| 11 | Body giới hạn 100 KB, errorHandler chưa xử lý | Dùng giới hạn chung; thêm `413 PAYLOAD_TOO_LARGE`. |
| 12 | `gia_da_tra`, `gia_ban` là `numeric(12,2)` | `>= 0`, `< 10^10`, tối đa 2 chữ số thập phân. |
| 13 | Không có `UNIQUE` trên `bai_dang.ma_ct`; tạo bản sao công thức khi sửa sẽ làm bản sao lọt vào gợi ý/đối sánh | Không tạo bản sao. Công thức dùng chung → `409 POST_NOT_EDITABLE`. |
| 14 | `match_dishes_v2` và gợi ý có lọc dị ứng không kiểm tra trạng thái bài liên kết: công thức của bài `HIDDEN`/`DELETED` vẫn được gợi ý (lỗi có sẵn từ Sprint 3, vi phạm QĐ 3.3) | Tạo bug riêng cho Châu (chủ module gợi ý), Bảo hỗ trợ SQL. Không sửa trong BE24. |

### Lịch sử thay đổi Sprint 4

| Ngày | Người đổi | Nội dung |
|---|---|---|
| 20/12/2026 | Bảo (FS02) | Bổ sung mục 10.11 cho FS02: `GET /api/dish-attributes`, `GET`/`PUT /api/me/preferences` (bảng `so_thich_nguoi_dung`, có RLS) và quy tắc ưu tiên thứ tự theo sở thích cho `GET /api/suggestions` khi đã đăng nhập (khách giữ nguyên). |
| 18/12/2026 | Linh (TV2) | BE23: `GET /api/restaurants/:id/reviews` trả thêm `summary { average, count, distribution }`; `meta.total` đếm mọi bài REVIEW PUBLIC (dùng phân trang), `summary.count` chỉ đếm bài có điểm. Bài RECIPE: backend tự gắn `type: "RECIPE"`; `edited_at` lấy từ `bai_dang.sua_luc` ở chi tiết bài (không sửa RPC `get_public_post`). |
| 18/12/2026 | Linh (TV2) | `rating.count` chỉ đếm bài REVIEW PUBLIC có điểm, khớp với `average`. `find_duplicate_restaurants` (PENDING) trả thêm `is_exact` để phân biệt `RESTAURANT_ALREADY_EXISTS` với nghi trùng; cần `pg_trgm`. Thêm PENDING chặn chủ quán tự mở lại quán `HIDDEN` và ghi thực đơn quán `HIDDEN` ở tầng DB. |
| 18/12/2026 | Linh (TV2) | Đổi tên cột `so_sao` thành `diem_danh_gia` theo migration DB18 của Bảo (cột nullable ở DB, backend bắt buộc `rating` cho REVIEW). JSON vẫn là `rating`. |
| 15/12/2026 | Linh (TV2) | Thêm 10.13 mục 13–14: sửa RECIPE không tạo bản sao, công thức dùng chung trả `409 POST_NOT_EDITABLE`; ghi nhận lỗi gợi ý vẫn lấy công thức của bài đã ẩn/xóa. |
| 15/12/2026 | Linh (TV2) | Sửa theo đối chiếu schema (10.13 mục 4–12): thêm `RESTAURANT_ALREADY_EXISTS`, `PAYLOAD_TOO_LARGE`; `HIDDEN` không sửa/xóa; RECIPE không đổi món; nháp chỉ RECIPE, xóa mềm, nháp người khác 404; REVIEW đọc qua RPC mới, bỏ `type=ALL`; `owner` chỉ còn `id`; quy tắc giá; kiểm tra hồ sơ ở route ghi. |
| 15/12/2026 | Linh (TV2) | Chốt 10.13 theo trả lời của Bảo: nới ràng buộc nháp ở DB; không thêm báo cáo quán; S4-D2 đổi sang 100 m, tương đồng ≥ 0,5 hoặc tên chứa nhau (theo kết quả thử 6 cặp). |
| 15/12/2026 | Linh (TV2) | Sửa theo review của Bảo: thống nhất mã lỗi khi sửa bài đã xóa (`404`, chỉ `HIDDEN` trả `409 POST_NOT_EDITABLE`); bổ sung trường hợp đổi tên quán vào điều kiện nghi trùng ở 10.0. Áp cùng nguyên tắc `DELETED` → `404`, `HIDDEN` → `409` cho quán (thêm `RESTAURANT_NOT_EDITABLE`); ghi rõ tác giả/chủ quán được xóa đối tượng đang `HIDDEN`. |
| 14/12/2026 | Linh (TV2) | Bản nháp BE20: quán, thực đơn, bài đánh giá có chấm sao, sửa/xóa bài, bản nháp; quyết định S4-D1–D5; yêu cầu DB18. |
