# radar_week.png (1080x1350) -> 1080x1920 Short with a slow zoom and our own music
set -e
IN=$1; OUT=$2; SEED=${3:-0}; D=15
python3 tools/short_music.py music.wav $D $SEED
ffmpeg -loglevel error -y -framerate 30 -loop 1 -t $D -i "$IN" -i music.wav \
  -filter_complex "[0:v]scale=1080:1350,pad=1080:1920:0:285:color=0x0C0806,scale=2160:3840,zoompan=z='1+0.05*on/($D*30)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30,fade=in:st=0:d=0.4,fade=out:st=$(($D-1)):d=1,format=yuv420p[v]" \
  -map "[v]" -map 1:a -c:v libx264 -preset veryfast -crf 20 -c:a aac -b:a 160k -shortest -movflags +faststart "$OUT.tmp.mp4"
mv "$OUT.tmp.mp4" "$OUT"
