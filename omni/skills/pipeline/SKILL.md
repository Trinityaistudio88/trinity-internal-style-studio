---
name: pipeline
description: "# Pipeline Stack: Remotion (composition, motion), FFmpeg (cuts, audio), Whisper (word timestamps), a video matting model (presenter cut-out). Check licenses before use and tell the user about any paid one. Verify current"
---

# Pipeline

Version 1. Kind: reference. Source: /mnt/project-files/reel-studio.skill (reel-studio/references/pipeline.md).

# Pipeline

Stack: Remotion (composition, motion), FFmpeg (cuts, audio), Whisper (word timestamps), a video matting model (presenter cut-out). Check licenses before use and tell the user about any paid one. Verify current APIs from official docs before coding.

Layout: one folder per project; `components/` (one component per effect, shared props: start, duration, words, assets, accent), `styles/` (tokens only: fonts, colors, easing), `scenes/`, `plan.json`.

plan.json is the single source of truth: [{start,end,beat,style,effect,text,assets[],reason}]. The composition reads it; no timings hardcoded elsewhere. Validate before render: no overlaps, inside clip duration, assets exist.

Steps
1. Inspect clip (ffprobe): size, fps, duration, audio. No audio: ask for a script, or time captions from the script.
2. Transcribe in the spoken language; word timestamps. Fix names the user supplied.
3. Cut silences over 0.4 s, fillers, repeated takes.
4. Label beats: hook, claim, list, number, proof, problem, solution, call to action.
5. Matte presenter. Check hair and hands on 5 frames; if edges flicker, use layouts with no cut-out.
6. Write plan.json, then build.
7. Render a low-resolution draft, extract one frame per scene, inspect, fix, render final H.264 30 fps.
8. Sound: keep voice clear; short whoosh, pop and click accents on transitions from licensed or generated files; music well under the voice; loudness about -14 LUFS.

Failures: matting fails: full-frame layouts. Transcription unsure: show the user the doubtful words. Missing asset: typography or shape scene, and say so. Render error: fix the cause, never silently drop a scene.

## Do not use for

Not stated in the source.
