#!/bin/bash
# re-render frames from START on, then re-encode
cd /home/node/pw && START=${1:?} node film.mjs http://127.0.0.1:4173/ /home/node/f > /home/node/tail.log 2>&1
cd /home/node && ffmpeg -loglevel error -y -framerate 30 -i f/%05d.jpg -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -r 30 -movflags +faststart out/button-maker.mp4 >> /home/node/tail.log 2>&1
echo TAIL_DONE >> /home/node/tail.log
