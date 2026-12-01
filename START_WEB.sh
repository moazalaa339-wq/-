#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
echo "Hawa Engine (متصفح) → http://127.0.0.1:8765/index.html"
( sleep 1; command -v xdg-open >/dev/null && xdg-open "http://127.0.0.1:8765/index.html" || open "http://127.0.0.1:8765/index.html" ) >/dev/null 2>&1 &
exec python3 http_server.py
