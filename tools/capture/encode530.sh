#!/bin/sh
# Mockup hack (#530): encodes one clip's frames. Usage: encode530.sh a|b|c
set -e
X=$1
cd /repo/captures/m530
mkdir -p out
IN=motion-$X/f%04d.png
CROP=crop=640:360:985:480
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
ffmpeg -y -loglevel error -framerate 60 -i $IN -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart out/530-$X-full.mp4
ffmpeg -y -loglevel error -framerate 60 -i $IN -vf $CROP -c:v libx264 -preset slow -crf 10 -pix_fmt yuv420p -movflags +faststart out/530-$X-crop.mp4
ffmpeg -y -loglevel error -framerate 60 -start_number 360 -i $IN -frames:v 330 -vf "$CROP,fps=50,split[a][b];[a]palettegen=max_colors=160:stats_mode=full[p];[b][p]paletteuse=dither=none" out/530-$X-fight.gif
for s in "wake 396" "kill 600"; do
  set -- $s
  ffmpeg -y -loglevel error -framerate 60 -start_number $2 -i $IN -frames:v 48 -vf "$CROP,drawtext=fontfile=$FONT:text='frame %{eif\:n+$2\:d}  tick %{eif\:trunc((n+$2)/6)\:d}':x=6:y=6:fontsize=15:fontcolor=0xc0102a:box=1:boxcolor=white@0.8,tile=6x8:padding=4:color=white" -update 1 -frames:v 1 out/530-$X-sheet-$1.png
done
ls -la out | grep "530-$X"
