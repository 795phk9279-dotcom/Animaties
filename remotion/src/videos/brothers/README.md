# Two seats left (30 s)

Een rijk stel bespot twee broers die aan hun bezorgbedrijf bouwen, tot hun sportwagen het begeeft en de broers ze een lift geven.

1. Modellen: `pip install numpy scipy scikit-image fast-simplification` en dan `modeling/brothers/build.sh` (schrijft naar `public/brothers`, staat niet in git)
2. Stemmen: `audio-src/brothers/voices.py <map met Kokoro-model> <voices-map>`
3. Timing en lippen: `audio-src/brothers/timeline.py <voices-map> src/videos/brothers/lips.json`
4. Geluid: `audio-src/brothers/mix.py <voices-map> out/brothers_mix.wav`
5. Video: `scripts/render-brothers.sh out/brothers_mix.wav out/brothers.mp4`

`Brothers.tsx` = regie (shots, camera's, spel), `actor.ts` = figuren, `car.ts` = auto's, `street.ts` = straat.
De tekst op de kleding staat in `LOGO` in `actor.ts`.
