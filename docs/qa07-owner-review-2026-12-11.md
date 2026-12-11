# QA07 — xác nhận kỹ thuật 15 ca trên PR49 `09928d5`

Ngày 11/12/2026, theo cập nhật PO 10/12 do Hiền cung cấp và handoff trong `integration/sprint4@3187da4`. **Kết quả QA07: 15/15 PASS** trên mẫu thực đã được bàn giao; không còn giữ blocker thiếu giấy phép cho phép đối chiếu này.

## Cách kiểm chứng

1. Cố định backend PR49 `09928d5743652f72e5b5cc3cf164ba9e07357d0c`; đối chiếu backend/fixture không khác mốc này trước khi chạy.
2. Đọc 15 mã món/công thức và lựa chọn `[3,5,6,24,13,1]` từ fixture bàn giao trong fixed head, `pantry=false`.
3. GET các dòng `ct_nguyen_lieu` công khai của đúng 15 công thức; tự tính PRIMARY=2, SECONDARY=1 bằng oracle độc lập có sẵn. Expected được tính từ nguyên liệu/vai trò, không lấy từ response match.
4. So lại phép tính với oracle bàn giao rồi GET `/api/dishes/match` từ backend cố định nối đúng project. Đối chiếu công thức, tỷ lệ, have/total và missing IDs; cả 15 ca khớp.

Script: `scripts/qa07-review-pr49.mjs`. Bằng chứng đã lược bỏ credential: `docs/qa07-owner-evidence-2026-12-11.json`, gồm trọng số tử/mẫu và expected/actual từng ca. Không có mutation, import hoặc crawl dữ liệu.

```powershell
$env:QA_SOURCE_ROOT = '<checkout-source-09928d5>'
$env:QA_ENV_FILE = '<backend-env-local>'
node scripts/qa07-review-pr49.mjs docs/qa07-owner-evidence-2026-12-11.json
```

## Phạm vi nghiệm thu

PO cho phép trường nguồn/giấy phép chưa biết là NULL; **NULL license không phải lỗi QA** và không được tự điền giá trị giả. Các nhận định cũ yêu cầu mọi món đủ cả bốn trường nguồn được thay thế cho nghiệm thu mẫu QA07 này. Tình trạng chất lượng/nguồn và báo cáo import vẫn được data owner theo dõi riêng, không suy ra đã nghiệm thu DA07/DB19 chỉ từ 15 ca matching.

Mẫu hosted hiện có một công thức/món. Bằng chứng nhiều công thức/tie-break D4 được reuse từ test PostgreSQL/API/JWT local trên nhánh tích hợp; không gọi đó là test D4 hosted đã áp migration. Không lặp backup/restore/rehearsal đã PASS.

Kết quả kỹ thuật đã sẵn sàng review PO. Không tự chuyển trạng thái/assignee Jira, push hoặc tuyên bố Sprint3 đã được chấp nhận. Không phát hiện mismatch trong 15 ca này.
