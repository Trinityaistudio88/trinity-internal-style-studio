---
name: video-production-playbook-eight-senses-style-editing-rules-h
description: "## Editing rules: hook, pacing, text, sound The first frame must already show the objection, the headline and the finished result. These numbers are our working spec, informed by their reels and product pages. - **Canvas"
---

# Video production playbook: Eight Senses style: Editing rules: hook, pacing, text, sound

Version 1. Kind: reference. Source: /mnt/project-files/Trinity AI video playbook.md (section "Editing rules: hook, pacing, text, sound").

## Editing rules: hook, pacing, text, sound

The first frame must already show the objection, the headline and the finished result. These numbers are our working spec, informed by their reels and product pages.

- **Canvas:** 1080×1920, 30 fps, H.264 MP4.
- **Safe area:** keep text between x 60–1020 and y 220–1500.
- **Hook:** readable with sound off within 1 second, no logo intro.
- **Pacing:** something changes every 0.8 to 1.5 seconds.
- **Text:** 1 to 3 words at a time, timed to speech. One giant word, the rest small.
- **Camera:** zoom out at the start, push in on key words, zoom-through cuts, soft shake on hits.
- **Sound:** whoosh on transitions, click on UI, pop on words. Final mix −14 LUFS.
- **Loop:** last frame close to the first.

### Build order

`probe clip → transcribe → plan.json → cut-out → stills → approval → frames → mix → MP4 → frame-sheet check`

Each scene is a web page with a `seek(t)` function, captured frame by frame in headless Chrome. The same time always gives the same picture, so fixes are exact.

```json
{"format":"F2","fps":30,"size":[1080,1920],
 "source":"clip.mp4","brand":"brand.json",
 "scenes":[{"start":0.0,"end":2.1,"big":"WOW",
   "small":"this was ordinary","camera":"push","sfx":"pop"}],
 "cta":{"keyword":"WOW","text":"Comment WOW"}}
```

Encode and level:

```bash
ffmpeg -framerate 30 -i frames/%05d.png -i mix.wav \
  -af loudnorm=I=-14:TP=-1.5:LRA=11 \
  -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest out.mp4
```

If something fails: no word timings → ask for the script; ragged cut-out → put the big word above the head instead; missing font → use the fallback and say so.

## Do not use for

Not stated in the source.
