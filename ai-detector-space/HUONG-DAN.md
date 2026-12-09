# Cài máy chủ AI detection (SlopTotal) — chỉ làm một lần

Nút **🔎 AI detect** (Results → Homework → bấm điểm của sinh viên) gửi bài viết tới một máy chủ SlopTotal mà bạn tự chạy,
nên bài của sinh viên không đi đâu khác. Tôi (Claude) không thể tạo máy chủ này thay bạn vì cần tài khoản của bạn.
**Chưa thử trên Hugging Face thật** — nếu bước nào lỗi, gửi lại thông báo lỗi để chỉnh.

## Cách 1 — Hugging Face Space miễn phí (khuyên dùng)
1. Vào huggingface.co, đăng nhập, **New → Space**, tên tuỳ ý (ví dụ `sloptotal`), SDK chọn **Docker (Blank)**, phần cứng **CPU basic** (16 GB, miễn phí).
2. Trong Space, **Files → Add file → Upload files**: tải lên hai file trong thư mục `ai-detector-space/` của repo: `Dockerfile` và `README.md` (đè lên README có sẵn).
3. Đợi Space build và tải model (~10 GB, khoảng 10–20 phút lần đầu). Khi trạng thái là **Running**, địa chỉ của bạn là `https://<tên-tài-khoản>-<tên-space>.hf.space`.
4. Trong ArticuWrite: **Settings → AI detection server**, dán địa chỉ, **Save**, **Test connection**.

Lưu ý: Space miễn phí tự “ngủ” sau một thời gian không dùng; lần bấm đầu tiên sau đó có thể chờ vài phút.

## Cách 2 — Máy tính của bạn (cần Docker và 12 GB RAM trống)
`docker run -d -p 8000:8000 -e SLOPTOTAL_FIRST_PARTY_ORIGINS="^https://l2practice\.github\.io$" -v sloptotal-models:/app/models ghcr.io/pablocaeg/sloptotal`
rồi đưa `http://localhost:8000` ra internet bằng một tunnel HTTPS (trang ArticuWrite chạy HTTPS nên không gọi được địa chỉ `http://` thường).

## Độ tin cậy (theo chính số đo của tác giả công cụ)
- Phân biệt người/AI: AUC 0.942 trên bộ SlopBench; gắn nhầm bài người thật là “Likely AI” khoảng 1.7%.
- **Bài của người học tiếng Anh (TOEFL): khoảng 15% bài người thật vẫn bị gắn “Likely AI”.** Sinh viên của bạn thuộc nhóm này.
- Bài đã qua công cụ “humanizer” chỉ bị phát hiện khoảng một nửa. Bài dưới ~80 từ: điểm rất yếu.
Vì vậy đây chỉ là dấu hiệu để xem xét, không dùng một mình làm bằng chứng.
