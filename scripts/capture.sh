#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs /tmp/codeexpiry-demo /tmp/codeexpiry-user/User /tmp/codeexpiry-app
curl -fsSL 'https://update.code.visualstudio.com/latest/linux-x64/stable' | tar -xz --strip-components=1 -C /tmp/codeexpiry-app
python - <<'PY'
from pathlib import Path
from datetime import date,timedelta
today=date.today()
path=Path("/tmp/codeexpiry-demo/demo.js")
path.write_text(f"// @expires {today-timedelta(days=10)} owner=demo renewals=0: Remove temporary fallback\nfunction legacyFallback() {{ return true; }}\n\n// @expires {today+timedelta(days=2)} owner=demo renewals=1: Replace placeholder cache\nconst useLegacyCache = true;\n\n// @expires {today+timedelta(days=40)} owner=demo: Review migration\nconst migrationEnabled = true;\n")
PY
cat > /tmp/codeexpiry-user/User/settings.json <<'JSON'
{"workbench.startupEditor":"none","workbench.colorTheme":"Default Dark Modern","window.zoomLevel":1,"editor.fontSize":18,"security.workspace.trust.enabled":false,"telemetry.telemetryLevel":"off","update.mode":"none","extensions.autoUpdate":false,"workbench.tips.enabled":false,"window.title":"CodeExpiry demonstration","editor.minimap.enabled":false}
JSON
set +e
node src/cli.js /tmp/codeexpiry-demo
status=$?
set -e
test "$status" = 1
xsetroot -solid '#101820'
/tmp/codeexpiry-app/code --no-sandbox --disable-gpu --disable-workspace-trust --skip-welcome --skip-release-notes --user-data-dir /tmp/codeexpiry-user --extensions-dir /tmp/codeexpiry-extensions --extensionDevelopmentPath="$PWD" /tmp/codeexpiry-demo /tmp/codeexpiry-demo/demo.js > /tmp/codeexpiry-app.log 2>&1 &
vscode=$!
window=$(timeout 70 xdotool search --sync --onlyvisible --name 'CodeExpiry demonstration|Extension Development Host|demo.js' | head -1)
xdotool windowmove "$window" 0 0
xdotool windowsize "$window" 1280 800
xdotool windowfocus "$window"
sleep 10
ffmpeg -hide_banner -loglevel error -y -f x11grab -framerate 15 -video_size 1280x800 -i "$DISPLAY" -t 15 -c:v libx264 -pix_fmt yuv420p -movflags +faststart /tmp/CodeExpiry-demo.mp4 &
recording=$!
xdotool key ctrl+shift+m
sleep 4
scrot -o docs/screenshot.png
xdotool key ctrl+shift+p
sleep 1
xdotool type 'CodeExpiry: Refresh Workspace'
sleep 2
xdotool key Return
sleep 5
wait "$recording"
kill "$vscode" 2>/dev/null || true
