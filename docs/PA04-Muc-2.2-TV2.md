## 2.2 Đặc tả các test case

**PA04 · Hôm nay ăn gì? · Phần TV2**

### POST `/api/posts`

**Test case** — Tạo bài viết công thức với dữ liệu hợp lệ (BE03).

**Related Use case** — Đăng bài viết công thức (Story S1-02).

**Context** — Backend Express chạy cục bộ với Supabase Auth và RPC giả lập. Token `valid-test-token` đại diện cho hồ sơ `ACTIVE`. Món Phở bò trong dữ liệu thử có `dish_id = 17`.

**Input Data**

```http
POST /api/posts
Authorization: Bearer valid-test-token
Content-Type: application/json
```

```json
{
  "dish_id": 17,
  "title": "QA E2E recipe",
  "content": "Recipe created through the API flow.",
  "ingredients": [
    { "name": "QA E2E ingredient", "quantity": 250, "unit": "g", "role": "PRIMARY" }
  ],
  "steps": [
    { "content": "Prepare the ingredient." },
    { "content": "Cook and serve." }
  ]
}
```

**Expected Output** — HTTP `201 Created`. `data.id` là mã bài mới. Tiêu đề và nội dung khớp yêu cầu, `data.dish.id` bằng `17` và `data.author.id` khớp tài khoản của token. `data.ingredients` có một nguyên liệu. `data.steps` có hai bước với `order` lần lượt là `1` và `2`.

**Test steps**

1. Khởi tạo ứng dụng với hồ sơ `ACTIVE` và RPC tạo bài giả lập.
2. Gửi yêu cầu POST với token và JSON ở trên.
3. Đối chiếu mã HTTP, tiêu đề, nội dung, tác giả, món, nguyên liệu và thứ tự bước nấu trong `data`.

**Actual Output** — HTTP `201`. `data.id = 51`, `data.dish.id = 17` và `data.author.id = 44444444-4444-4444-4444-444444444444`. Phản hồi có tiêu đề và nội dung đã gửi, một nguyên liệu và hai bước theo thứ tự `1`, `2`. [Bài kiểm thử backend](../backend/tests/sprint1-flow.test.js)

**Result** — **Passed** (API với Supabase giả lập).

### GET `/api/dishes` tìm món theo tên

**Test case** — Tìm món theo tên với từ khóa `pho`.

**Related Use case** — Tra cứu món ăn theo tên.

**Context** — Backend Express chạy cục bộ. RPC `search_public_dishes` được giả lập để trả một kết quả cho từ khóa `pho`, món Phở bò có ID `17`. Endpoint cho phép truy cập công khai.

**Input Data**

```http
GET /api/dishes?search=pho&page=1&limit=5
```

**Expected Output** — HTTP `200 OK`. `data` chứa một món Phở bò có ID `17`. `meta` có `page = 1`, `limit = 5` và `total = 1`. [Đặc tả API](api.md#25-get-apidishes--tra-cứu-món-ăn-tv4)

**Test steps**

1. Khởi tạo ứng dụng với RPC trả món Phở bò và tổng số kết quả bằng `1`.
2. Gửi yêu cầu GET ở trên, bỏ trống header `Authorization`.
3. Kiểm tra mã HTTP, ID và tên món trong `data`, cùng các trường phân trang trong `meta`.

**Actual Output** — HTTP `200`. `data` chứa món Phở bò (ID `17`), với `meta = { "page": 1, "limit": 5, "total": 1 }`. [Bài kiểm thử backend](../backend/tests/sprint1-flow.test.js)

**Result** — **Passed** (API với RPC giả lập).
