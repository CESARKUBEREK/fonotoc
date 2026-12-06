# Vídeo de la tarjeta de visita

`visita-es.html` / `visita-fr.html` dibujan el vídeo: `render(t)` coloca cada elemento en el segundo `t`.
Se filma con Playwright a 1920×1080 y 30 fps, una escena por archivo, y se unen sin recodificar:

```
cp ../../img/logo-reverse.svg .   # y las fuentes BricolageGrotesque-Bold.ttf y DMSans.ttf
python3 render.py "$PWD/visita-es.html" out 0,3,8,11.6,15.4,19.5
(cd out && printf "file 's%d.mp4'\n" 0 1 2 3 4 > list.txt && ffmpeg -f concat -safe 0 -i list.txt -c copy -movflags +faststart video.mp4)
```

Salida publicada: `img/tarjetas/video-visita-es.mp4` / `video-visita-fr.mp4` (+ póster `.jpg`, fotograma del segundo 9,5).
