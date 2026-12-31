# Tích hợp thiết kế V7 vào ứng dụng

Nguồn đối chiếu: `Hom_nay_an_gi_UI_preview_v7.html` (file duyệt ở thư mục cha), `docs/api.md`, frontend/backend trên `origin/main@b253f63`, migration và đề xuất schema của `origin/db@29ca825`. File V7 là bản mẫu có dữ liệu và tương tác minh họa; các màn hình dưới đây dùng component và API hiện tại.

| Màn hình V7 | Route/component production | API đang dùng | Trạng thái |
|---|---|---|---|
| Trang chủ | `/`, `HomePage`, `AppLayout` | Không cần API | Đã tích hợp bố cục, ảnh, họa tiết, chuyển động và ba phân hệ theo V7 |
| Đăng nhập/đăng ký | `/login`, `/register`, `AuthForm` | Supabase Auth, hồ sơ qua backend | Đã đổi bố cục hai khối; giữ xác thực thật |
| Khám phá | `/goi-y`, `SuggestTab` | `/api/suggestions`, `/api/suggestions/next` | Giữ gợi ý, hoàn cảnh/vùng miền, lịch sử phiên; thêm lối vào tìm kiếm |
| Tìm món | `/search`, `SearchPage` | `/api/dishes/search`, `/api/dishes/categories` | Giữ route cũ và bộ lọc/dữ liệu thật; truy cập từ Khám phá |
| Nguyên liệu | `/goi-y?tab=nguyen-lieu`, `IngredientMatchTab` | `/api/ingredients`, `/api/dishes/match`, BE11/BE12 | Bốn nhóm chuyển thành tab; giữ tỷ lệ và thứ tự API, chọn món và danh sách đi chợ gộp trùng |
| Chi tiết món, danh sách/chi tiết công thức | `/dishes/:id`, `/dishes/:id/recipes`, `/recipes/:id` | BE09 catalog endpoints | Đã có dữ liệu thật và nhiều công thức/món; lựa chọn Quán ăn chưa có liên kết dữ liệu |
| Quán ăn | `/restaurants`, `UnderConstructionPage` | Chưa có API quán production | Chưa tích hợp danh sách, bản đồ, thực đơn, đánh giá, quản lý quán |
| Cộng đồng Tự nấu | `/community`, `CommunityPage`, `PostCard`, `PostDetailPage` | `GET /api/posts`, `GET /api/posts/:id`, `POST /api/posts` | Bảng tin dọc; tác giả/nội dung/công thức từ API; tạo bài công thức thật |
| Cộng đồng Quán ăn | Tab trong `/community` | Chưa có API review production | Hiển thị trạng thái chưa triển khai, không gọi tham số `type=REVIEW` vì backend hiện bỏ qua |
| Thích, bình luận, chia sẻ, báo cáo | Component API mới chỉ là giả định/mock | Chưa có endpoint production tương ứng trên main | Chưa hiện nút tương tác giả; schema mới chỉ cho Thích/Bỏ thích, chưa đưa cảm xúc mẫu vào production |
| Hồ sơ, dị ứng, món lưu, bản nháp, quản trị | Route placeholder có guard trong `router.jsx` | Chưa đủ endpoint production | Giữ trạng thái đang xây dựng và quyền truy cập hiện tại |

Các khác biệt chủ ý: dữ liệu quán và bài đánh giá mẫu của V7 không được đưa vào production; ảnh bài viết, bình luận và lượt thích chưa xuất hiện vì response/API trên main chưa cung cấp; tìm món được mở từ Khám phá, route `/search` được bảo toàn. Không thay đổi schema, RLS hay API contract.

Font Noto Sans/Noto Serif và bốn ảnh ẩm thực được tách từ bản thiết kế đã duyệt thành asset của ứng dụng. Giấy phép font được lưu tại `frontend/src/assets/v7/FONT-LICENSE.txt`.

## Kiểm tra local

- Frontend: lint đạt (4 cảnh báo có sẵn), 230/230 test đạt, build đạt.
- Backend: lint đạt, 258/258 Vitest và 10/10 Node test đạt khi cho phép bind localhost.
- Chrome headless: chụp `docs/ui-v7-evidence/` cho trang chủ, đăng nhập, Khám phá desktop và Nguyên liệu mobile. Trang chủ và đăng nhập tại viewport 390px có `scrollWidth = innerWidth = 390`.
- Backend local `/api/health` trả 200 qua Vite proxy. `/api/suggestions` trả 500 vì file `.env` hiện tại thiếu `SUPABASE_SERVICE_ROLE_KEY`; vì vậy chưa thể nghiệm thu dữ liệu Supabase thật, xác thực hay quyền bằng trình duyệt. Ảnh Khám phá/Nguyên liệu dùng mock phát triển có sẵn của FE07–FE09, không phải dữ liệu production.
