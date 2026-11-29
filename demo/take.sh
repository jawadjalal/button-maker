#!/bin/bash
# e2e, then the film, then the encode. Detached: bash /home/node/pw/take.sh
cd /home/node/bm && npx playwright test e2e/app.spec.ts --reporter=line > /home/node/e2e.log 2>&1; echo E2E_DONE >> /home/node/e2e.log
mkdir -p /home/node/f /home/node/out && find /home/node/f -maxdepth 1 -name '*.jpg' -delete
cd /home/node/pw && node film.mjs http://127.0.0.1:4173/ /home/node/f > /home/node/film.log 2>&1
cd /home/node && ffmpeg -loglevel error -y -framerate 30 -i f/%05d.jpg -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -r 30 -movflags +faststart out/button-maker.mp4 >> /home/node/film.log 2>&1
echo TAKE_DONE >> /home/node/film.log
