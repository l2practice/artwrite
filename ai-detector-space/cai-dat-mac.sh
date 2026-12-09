#!/bin/bash
# Cài DetectorScope server trên Mac và cho tự chạy khi bật máy (launchd).
# Chạy một lần:  bash cai-dat-mac.sh
set -e
SRC="$(cd "$(dirname "$0")" && pwd)"
DIR="$HOME/ai-detector"
LABEL="com.artwrite.ai-detector"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PY="$(command -v python3.11 || command -v python3.12 || command -v python3)"

mkdir -p "$DIR"
cp "$SRC/app.py" "$SRC/requirements-mac.txt" "$DIR/"
[ -d "$DIR/venv" ] || "$PY" -m venv "$DIR/venv"
"$DIR/venv/bin/pip" install -q --upgrade pip
"$DIR/venv/bin/pip" install -q -r "$DIR/requirements-mac.txt"

cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$DIR</string>
  <!-- caffeinate: Mac không tự ngủ khi đang chạy server -->
  <key>ProgramArguments</key><array>
    <string>/usr/bin/caffeinate</string><string>-is</string>
    <string>$DIR/venv/bin/python</string><string>app.py</string>
  </array>
  <key>EnvironmentVariables</key><dict>
    <key>PORT</key><string>7860</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$DIR/server.log</string>
  <key>StandardErrorPath</key><string>$DIR/server.log</string>
</dict></plist>
PL

launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
echo "Xong. Server đang nạp model (vài phút lần đầu). Kiểm tra:  curl http://localhost:7860/health"
echo "Log: $DIR/server.log"
