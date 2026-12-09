#!/bin/sh
# Rebuild the Telco Signal API film from the library root (LIB), with this folder as the project.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LIB=${LIB:-/root/lemo-opuscar}; export LIB
cd "$LIB"; PY=.venv/bin/python
$PY core/tts/tts.py "$HERE/lines.json" "$HERE/voices"                 # voice (Kokoro, offline)
$PY core/tts/asr_check.py "$HERE/lines.json" "$HERE/voices"           # whisper check, line by line
node core/render/events.mjs "$HERE"                                   # picture events → events.json
$PY "$HERE/mix.py"                                                    # score + ambience + foley + voice → mix.wav
$PY "$HERE/tools/subs.py" && $PY core/render/srt.py "$HERE/out/srt.json" "$HERE/subtitles_en.srt"
node core/render/readcheck.mjs "$HERE" || true                       # on-screen text stays long enough to read
node core/render/video.mjs "$HERE" --fps 24 --workers 3 --out "$HERE/out/video.mp4"
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/mix.wav" "$HERE/telco-signal-api.mp4" 24 0
