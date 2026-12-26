#!/usr/bin/env bash
# Converts slow-mo promo capture WebM into a high-FPS H.264 MP4 ready for TikTok, Reels, Shorts, and X.
set -euo pipefail

INPUT="${1:-output/promo-raw.webm}"
OUTPUT="${2:-output/promo.mp4}"
FACTOR="${3:-0.5}"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Error: ffmpeg is not installed. Install with 'brew install ffmpeg' or 'sudo apt-get install ffmpeg'." >&2
  exit 1
fi

if [[ ! -f "$INPUT" ]]; then
  echo "Error: input video not found: $INPUT" >&2
  exit 1
fi

OUT_FPS="$(python3 -c "print(int(round(25 / float('$FACTOR'))))")"
mkdir -p "$(dirname "$OUTPUT")"

ffmpeg -y -i "$INPUT" \
  -filter:v "setpts=${FACTOR}*PTS,fps=${OUT_FPS}" \
  -c:v libx264 -crf 23 -preset medium -pix_fmt yuv420p -movflags +faststart \
  -an "$OUTPUT"

echo "Saved ${OUTPUT} (${OUT_FPS} FPS)"
ls -lh "$OUTPUT"
