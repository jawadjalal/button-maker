#!/bin/sh
# Records and encodes the film. Runs detached on the render box: sh demo/take.sh [seconds]
cd /home/node/bm || exit 1
mkdir -p f out
find f -maxdepth 1 -name '*.jpg' -delete
node demo/film-rec.mjs "http://127.0.0.1:4173/film.html" f ${1:-42} 30 > film.log 2>&1
ffmpeg -loglevel error -y -framerate 30 -i f/%05d.jpg -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -r 30 -movflags +faststart out/button-maker-16x9.mp4
ffmpeg -loglevel error -y -i out/button-maker-16x9.mp4 -vf "fps=0.5,scale=480:-1,tile=4x5" -frames:v 1 -q:v 3 out/sheet.jpg
echo TAKE_DONE >> film.log
