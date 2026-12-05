#!/bin/sh
# Mockup hack (#530, transit): encodes one transit clip's frames. Usage: encode530t.sh t1|t2
# Run as: docker compose run --rm ffmpeg tools/capture/encode530t.sh t1
set -e
X=$1
cd /repo/captures/m530t
mkdir -p out
IN=transit-$X/f%04d.png
# The far leg right of the mast: its foot, knee and shin, the far wall and the land above it.
CROP=crop=640:360:1050:10
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
ffmpeg -y -loglevel error -framerate 60 -i $IN -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart out/530-transit-$X-full.mp4
ffmpeg -y -loglevel error -framerate 60 -i $IN -vf $CROP -c:v libx264 -preset slow -crf 10 -pix_fmt yuv420p -movflags +faststart out/530-transit-$X-crop.mp4
for s in "footfall 168" "travel 240"; do
  set -- $s
  ffmpeg -y -loglevel error -framerate 60 -start_number $2 -i $IN -frames:v 48 -vf "$CROP,drawtext=fontfile=$FONT:text='frame %{eif\:n+$2\:d}  tick %{eif\:trunc((n+$2)/6)\:d}':x=6:y=6:fontsize=15:fontcolor=0xc0102a:box=1:boxcolor=white@0.8,tile=6x8:padding=4:color=white" -update 1 -frames:v 1 out/530-transit-$X-sheet-$1.png
done
ls -la out | grep "transit-$X"
