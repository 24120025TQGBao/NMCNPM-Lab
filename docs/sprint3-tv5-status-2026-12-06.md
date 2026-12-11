# TV5 — trạng thái sau khi tiếp tục task ngày 06/12/2026

Đã fetch toàn bộ origin và fast-forward main từ `1652374` lên `b253f63`. Đã cập nhật main vào bốn nhánh task hiện tại, không reset/rebase hoặc ghi đè thay đổi của người dùng. Main chỉ thêm/revert tài liệu; source sản phẩm chưa đổi. Nhánh `fix/ui@b95b0a0` có thay đổi thật, DB `29ca825` thêm nhật ký schema/report. Không merge nhánh revert hoặc PR32.

| Task | Đã làm tự động | Chưa xong vì |
|---|---|---|
| QA07 / PR40 | GET-only audit toàn bộ 72 món ACTIVE; 0 món đủ bốn trường nguồn. Thêm script tái chạy; oracle 6/6 PASS. Commit `6a4e5bb`. | Chờ dataset DA07 ≥30 món có nhãn/nguồn được duyệt và báo cáo nạp DB19; chưa có đầu vào đúng revision để xác nhận 10–15 ca tính tay. |
| QA08a / PR39 | Giữ C01–C41 từ BE17, thêm C42–C47 cho schema live thay đổi; đọc metadata Supabase, ghi rõ phần contract cũ chưa đồng bộ. Commit `1eb8ce3`. | BE17/BE13/BE18/BE19 cần đồng bộ contract/schema; PO cần đối chiếu AC chính thức và duyệt kế hoạch. |
| QA08 / PR41 | Hồi quy UI mới, phát hiện và sửa lỗi nhóm rỗng trên nhánh riêng; 235 FE PASS, lint/build đạt. Bổ sung evidence và hướng dẫn từng bước. Commit báo cáo `2fca218`. | Chưa có bản tích hợp cuối S3 KAN-296, BE18/BE19 và migration mới trong Git; cần contract/plan được duyệt cùng tài khoản/dữ liệu QA để chạy auth/RLS/lock thật. |
| QA09 / PR38 | Bộ risk trên UI mới: 21 PASS, 3 TODO. Framework, adapters, state phiên và route guard đã hoạt động; bổ sung bằng chứng CI bản đã push. | Ba test dị ứng chưa triển khai vì thiếu component thật và contract hai tab. Không coi cảnh báo thiếu dữ liệu công thức là cảnh báo dị ứng. |

## Phần code đã hoàn tất, sẵn sàng review local

`hien/QA08-ui-regression-fix@287a223`: nhánh tạo từ main rồi nhận code `fix/ui`, sửa **UI-R01**. Trước sửa, nhóm không có món vẫn có tab, trái S2-02.10; test tái hiện 4 PASS/1 FAIL. Sau sửa toàn bộ frontend 235 PASS. Có 5 test mới cho ẩn nhóm rỗng, incomplete 100%, tỷ lệ/thứ tự, truy vấn mới và kết quả rỗng. Không thay thiết kế V7 hoặc nhánh thành viên. Chưa push, chưa có CI của commit này. UI-R01 chưa phải Jira Bug.

## Phát hiện cần các chủ task xử lý

Nhật ký DB ghi các thay đổi đã được áp dụng trên Supabase, nhưng ba migration 02–03/12 chưa có trên Git. Đọc OpenAPI 200 cho thấy bảng `han_che_an_uong`, cấu trúc `cam_xuc` chỉ LIKE và không expose các bảng hồ sơ/hạn chế cũ. BE13 `4389256` vẫn join `ho_so_an_uong(ghi_chu_an_uong)`. Metadata phù hợp nhật ký; không dùng sự vắng mặt trong OpenAPI để khẳng định DROP vật lý hoặc RLS đúng. Không tự chạy lại migration, sửa schema hoặc đoán contract mới.

## Tài liệu bàn giao

- Nhánh QA07: `docs/qa07-update-2026-12-06.md`, script audit và JSON kết quả.
- Nhánh QA08a: `docs/qa08a-schema-delta-2026-12-06.md`, gồm C42–C47 và câu hỏi cần quyết định.
- Nhánh QA08: `docs/qa08-update-2026-12-06.md` và `docs/qa08-remaining-manual-2026-12-06.md`, gồm SQL SELECT xác minh schema, cách chuẩn bị QA identities, test dữ liệu, báo cáo và tạo bug.
- Nhánh QA09: `docs/qa09-update-2026-12-06.md` và JSON risk mới.

PR38–41 hiện vẫn draft trên GitHub. CI của các SHA đã push ngày 01/12 đều xanh, được đọc lại bằng GitHub API; các commit mới local chưa có CI. Không xác minh hoặc thay trạng thái Jira trực tiếp vì phiên này không có connector Jira đã xác thực. Không gửi tin nhắn cho thành viên, không push, không đổi draft/merge PR, không ghi dữ liệu Supabase. Các request live chỉ GET metadata và trường nguồn công khai.

Commit dùng Nguyễn Hà Minh Hiền / `181040963+LuftNguyen@users.noreply.github.com`, không thêm co-author. Bản báo cáo thiết kế/HTML ở worktree riêng không bị thay đổi khi tiếp tục các task này.
