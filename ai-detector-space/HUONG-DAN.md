# Cài máy chủ AI detection (DetectorScope) — chỉ làm một lần

Nút **🔎 AI detect** (Results → Homework → bấm điểm của sinh viên) gửi bài viết tới một máy chủ DetectorScope mà bạn tự chạy.
Tôi (Claude) không tạo được máy chủ thay bạn vì cần tài khoản Hugging Face của bạn.
Phần mã (`app.py`) đã được tôi chạy thử thật trên CPU. **Phần build trên Hugging Face thì chưa thử** — nếu lỗi, gửi lại thông báo lỗi để chỉnh.

## Các bước
1. Vào huggingface.co, đăng nhập (miễn phí). **New → Space**: tên tuỳ ý (ví dụ `articuwrite-detector`), SDK chọn **Gradio** (không chọn Docker — Docker hiện bị tính phí), template **Blank**, phần cứng **CPU basic** (16 GB, miễn phí), **Public**.
2. Trong Space: **Files → Add file → Upload files**, tải lên ba file trong thư mục `ai-detector-space/` của repo: `README.md` (đè lên file có sẵn), `requirements.txt`, `app.py`.
3. Đợi Space build (vài phút) và tải mô hình (~5 GB, lần đầu vài phút). Khi trạng thái là **Running**, mở `https://<tên-tài-khoản>-<tên-space>.hf.space/health`: khi thấy `"status":"healthy"` là xong (đang `loading` thì chờ thêm).
4. Trong ArticuWrite: **Settings → AI detection server**, dán địa chỉ `https://<tên-tài-khoản>-<tên-space>.hf.space`, **Save**, rồi **Test connection**.

Lưu ý:
- Space miễn phí tự “ngủ” sau một thời gian không dùng; lần bấm đầu tiên sau đó phải chờ tải lại mô hình (vài phút).
- Mỗi bài mất khoảng 10–40 giây trên CPU miễn phí. Máy chủ chỉ xử lý một bài tại một thời điểm.
- Muốn một trang khác (không phải l2practice.github.io) được gọi: Space → Settings → Variables and secrets → thêm biến `ALLOWED_ORIGIN_REGEX`.

## Độ tin cậy — đọc kỹ
Chính nhóm tác giả DetectorScope ghi trong repo: đây là sản phẩm nghiên cứu, **sai cả với bài do người thật viết**, độ chính xác ngoài các lĩnh vực và các mô hình AI đã huấn luyện **chưa được chứng minh**, và **không được dùng làm căn cứ quyết định về từng cá nhân (ví dụ liêm chính học thuật)**.
Công cụ được huấn luyện trên bài của người bản ngữ; bài của người học tiếng Anh dễ bị nghi nhầm hơn (chưa có số đo riêng cho nhóm này).
Hãy xem kết quả như một gợi ý để hỏi sinh viên, đối chiếu với bản nháp và lịch sử bài, không dùng một mình để kết luận.
