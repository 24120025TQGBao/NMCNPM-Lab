# Thiết kế dữ liệu — Hôm nay ăn gì?

Nguồn chương 4 của tài liệu thiết kế: 26 bảng nghiệp vụ, 142 thuộc tính và 41 quan hệ FK nội bộ public.

| File | Mục đích |
|---|---|
| `Thiet-ke-du-lieu-4.1-4.2.md` | Nội dung báo cáo, đặc tả thuộc tính và miền giá trị, Mermaid tổng thể |
| `so-do-chi-tiet.md` | Nguồn Mermaid cho năm phân hệ |
| `Thiet-ke-du-lieu.drawio` | ERD Crow’s Foot chỉnh sửa được, gồm sáu trang |
| `schema-design-2026-12-03.json` | Schema tham chiếu local dùng để sinh bảng và sơ đồ |
| `embedded-diagrams/` | Sáu SVG hiện tại được nhúng trong HTML |
| `report.html` | Báo cáo kèm toàn bộ sơ đồ; mở trực tiếp, dùng được offline |

## Sửa nội dung báo cáo

Cần Python 3 và Pandoc. Từ thư mục gốc repository:

```sh
sh docs/report-thiet-ke-du-lieu/build-html.sh
```

Lệnh cập nhật `report.html` và tạo ZIP chia sẻ tại chỗ. ZIP và cache Python được Git bỏ qua; HTML được giữ trong repository để xem báo cáo ngay. Sau khi sửa Markdown, chạy lại lệnh và commit cả nguồn lẫn HTML.

## Cập nhật mô hình dữ liệu

Cần thêm backend dependencies và Graphviz (`dot`):

```sh
node supabase/tools/export_design_schema.mjs
python3 docs/report-thiet-ke-du-lieu/generate_design_artifacts.py
sh docs/report-thiet-ke-du-lieu/build-html.sh
```

Exporter dựng PostgreSQL local từ fixture và migration; không kết nối hoặc sửa Supabase. Generator cập nhật bảng đặc tả, Mermaid, SVG và draw.io. Sau khi đổi sơ đồ, chỉ giữ các SVG có hash tương ứng với sáu block Mermaid hiện tại.

Có thể sửa bố cục và connector trực tiếp trong draw.io. Chạy lại generator sẽ ghi đè những chỉnh sửa bố cục đó; sửa hình không tự thay đổi FK hoặc tạo migration trong database.

## Trạng thái triển khai

Người dùng xác nhận ngày 03/12/2026: các thay đổi đã áp dụng trên Supabase nhưng chưa commit vào nhánh `db`. JSON là schema tham chiếu local; trạng thái triển khai dựa trên xác nhận của người dùng, chưa phải kiểm kê catalog mới. Xem [nhật ký và checklist bàn giao](../../thay-doi-csdl-2026-12-03.md). Không chạy lại migration chỉ vì file chưa được commit.
