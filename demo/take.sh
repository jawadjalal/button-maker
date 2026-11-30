#!/bin/bash
# The film on a render box: frames, then the encode. Detached: bash take.sh <app-url>
# film.mjs writes 1920 px wide crops of each shot (see SHOTS there); the encode scales any push-in frame back to 1920 x 1080.
set -u
URL=${1:-http://127.0.0.1:4173/}
mkdir -p /home/node/f /home/node/out && find /home/node/f -maxdepth 1 -name '*.jpg' -delete
cd /home/node/pw && node film.mjs "$URL" /home/node/f > /home/node/film.log 2>&1
cd /home/node && ffmpeg -loglevel error -y -framerate 30 -i f/%05d.jpg \
  -vf 'scale=1920:1080:flags=lanczos,format=yuv420p' \
  -c:v libx264 -preset slow -crf 16 -r 30 -movflags +faststart out/button-maker.mp4 >> /home/node/film.log 2>&1
echo TAKE_DONE >> /home/node/film.log
