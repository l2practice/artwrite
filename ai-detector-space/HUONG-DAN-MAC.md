# Chạy AI detector trên Mac Mini (dùng từ nhiều máy)

Mac Mini là server, các máy khác (laptop, điện thoại) gọi tới nó qua một địa chỉ HTTPS cố định
do **Tailscale Funnel** cấp (miễn phí, không cần tên miền).

## A. Cài server (làm một lần, trên Mac Mini)
1. Cần Python 3.11+ (`python3 --version`). Nếu thiếu: `brew install python@3.11`.
2. Tải repo (hoặc chỉ thư mục `ai-detector-space/`) về Mac, rồi:
   ```
   cd artwrite/ai-detector-space
   bash cai-dat-mac.sh
   ```
3. Chờ vài phút (lần đầu tải ~5 GB model). Kiểm tra: `curl http://localhost:7860/health`
   → `"status":"healthy"` là xong. Server tự chạy lại mỗi khi bật máy hoặc khi bị lỗi.
4. System Settings → Battery/Energy → bật **Start up automatically after a power failure**
   và **Prevent automatic sleeping**/**Wake for network access**.

## B. Địa chỉ HTTPS cho mọi máy (Tailscale Funnel)
1. Cài Tailscale trên Mac Mini (tailscale.com/download), đăng nhập.
2. Trong admin console (login.tailscale.com) → DNS: bật **MagicDNS** và **HTTPS Certificates**.
3. Trên Mac Mini, Terminal: `tailscale funnel --bg 7860`
   Lệnh in ra địa chỉ dạng `https://<tên-máy>.<tên>.ts.net` — đó là URL cố định.
4. Mở `<URL>/health` từ máy khác/điện thoại: phải thấy `healthy`.
5. Teacher → Settings → **AI detection server** → dán URL → Save → Test connection.

Funnel là địa chỉ công khai. Trình duyệt chỉ cho phép trang `l2practice.github.io` gọi (CORS),
nhưng ai có URL vẫn gọi trực tiếp được. Đừng đăng URL lên chỗ công cộng.

## C. Đang ở xa, chưa cài được?
Server phải cài khi có người ở trước Mac Mini, hoặc bạn có cách điều khiển từ xa
(Screen Sharing / SSH qua Tailscale). Nếu đã bật một trong hai, bạn làm được từ xa, các bước y như trên.

## Lỗi thường gặp
- `loading` lâu: model đang nạp (~5 phút sau khi bật máy). Chờ.
- Test connection lỗi từ máy khác: kiểm tra `tailscale funnel status` trên Mac Mini.
- Xem log: `tail -f ~/ai-detector/server.log`
- Dừng: `launchctl unload ~/Library/LaunchAgents/com.artwrite.ai-detector.plist`
- Cập nhật app.py: chạy lại `bash cai-dat-mac.sh`.
