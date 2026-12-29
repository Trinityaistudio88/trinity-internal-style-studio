# Video production playbook: Eight Senses style

Dec 29, 2026 · @Daniela

## How to use this playbook

Attach this file, your raw clip and your logo, then type: **“Follow the playbook. Make format F1 about \[topic\].”**

Rules for Claude when this file is attached:

1. Use Claude Code (desktop or terminal) on a paid plan. A file alone installs no editing tools.
2. Check the tools first and list anything missing.
3. Ask for any missing input: clip, offer, keyword, brand assets. Never invent results, clients, comments or prices.
4. Write `plan.json`, then show one still per scene.
5. Render the video only after I approve the stills.
6. Watch the output as a frame sheet and run the checklist before delivering.
7. Copy the structure of this style, never Eight Senses’ name, footage, artwork or wording.

This playbook gives the method and specs. It contains no finished renderer: Claude builds that on the first run, then reuses it.

## What the account makes and what performs

[@eightsenses.media](https://www.instagram.com/eightsenses.media/reels/) sells Claude video-editing skills, and each reel is a live demo of one. On 29 December 2026 it showed 37.8K followers and 354 posts.

The funnel: a sceptical comment on screen → proof by before and after → “Comment EDIT” → a link to their [Gumroad store](https://eightsensesmedia.gumroad.com).

Strongest reels among 20 sampled from 153 found:

| Posted | Likes | Comments | Caption angle |
| --- | --- | --- | --- |
| 13 Nov | 7,216 | 16K | Four speakers, four styles, one skill |
| 13 Dec | 2,728 | 2,638 | “Claude can’t edit. It’s garbage.” |
| 6 Nov | 2,059 | 4,545 | Before and after from one plain clip |
| 9 Nov | 1,589 | 4,801 | Four speakers, four styles, one skill |
| 17 Dec | 629 | 1,217 | Listing videos, answering “can’t edit” |

- **Comments often beat likes.** The keyword offer drives this, so treat comments as the lead metric.
- **Age matters.** Older reels have had longer to collect, and reels posted today showed under 100 likes.
- **Short.** The three reels I timed ran 10 to 14 seconds.

## Tools and skills behind the videos

Their product pages show a code-rendered pipeline run by Claude Code, not a manual editing app.

| Job | Tool | Note |
| --- | --- | --- |
| Orchestration | Claude Code | Their pages ask for a paid plan, some for Opus 5.5 or higher |
| Scene rendering | Node.js 22+, Google Chrome | Layouts drawn as web pages |
| Encoding and audio | ffmpeg | Loudness set to −14 LUFS |
| Scripts | Python 3 |  |
| Transcription | faster-whisper | Free, gives word timings |
| Voice-over | kokoro-onnx or ElevenLabs | Or your own recording |
| Pictures | Gemini via Claude in Chrome | Used for collage films |
| Fonts | DM Sans, Playfair italic, The Seasons or Gloock, Helvetica | Varies by skill |

Sources: [Vox collage](https://eightsensesmedia.gumroad.com/l/vox-collage-claude-skill), [ribbon reels](https://eightsensesmedia.gumroad.com/l/premium-reels-template-claude-skill), [Elegant Flow](https://eightsensesmedia.gumroad.com/l/elegant-flow-presenter-reels-claude-skill).

Their skills, as named on the store and in captions:

| Skill | What it does |
| --- | --- |
| Ribbon Reels | Glass ribbon, cards, abstract cut-aways around a speaker |
| Real Estate Bounce / Kinetic Text | Giant word behind the head, words landing on speech |
| 3D Real Estate / 3D Text | Words around the person with a moving camera |
| Elegant Flow | Word rings, photo orbits, charts, search bar |
| Vox Collage | Paper cut-out story films |
| Podcast Editorial Clips | 16:9 podcast clips |
| Viral Check | Scores a reel out of 100 before posting |

Single skills list at about $20 to $39, and the [4-skill bundle](https://eightsensesmedia.gumroad.com/l/ai-video-editing-bundle-claude-skills) at $49. Buying one is the shortcut to their exact look. How they cut the person out of the background is not published.

## Video formats: when to use each and how to build it

Use F1 to sell, F2 to show expertise, F3 to tell a story, and F4 for premium brand moments.

| Format | Use when | Input needed | Length |
| --- | --- | --- | --- |
| F1 Proof reel (before/after) | Selling editing, rebranding or websites | Original asset + finished version | 10–14 s |
| F2 Word behind head | You speak to camera: tips, offers | One vertical clip, clean audio | 10–15 s |
| F3 Paper collage story | No footage, or explaining an idea | Script with true facts, images | 14–40 s |
| F4 Ribbon and glass | Launches, founder intro, premium offer | One talking-head clip | 10 s |

### F1: Proof reel

Layout on 1080×1920, held for the whole video:

- Top: the objection in a comment card.
- Under it: a three-line headline (small script, huge condensed word, italic question), such as “Wait… TRINITY made this?”
- Left: a small BEFORE frame, desaturated and static.
- Right: a large AFTER frame playing the finished edit.
- Lower left: a small “prompt and render” window.
- Background: dark vertical ribbed curtain with slow light movement.

Variant: add a chat bar with the one-line prompt, a ticked build list, and an editing timeline strip with a moving playhead.

### F2: Word behind head

Layers from back to front: footage → one giant keyword → cut-out of the person → small white words → UI chips.

1. Transcribe with word timings.
2. Pick 5 or 6 key words, one per phrase.
3. Cut out the person frame by frame (I recommend `rembg` with the human model).
4. Swap the big word at each phrase, alternating two accent colours.
5. Pop it in: scale 0.85 → 1.05 → 1.0 over 8 frames.

### F3: Paper collage story

- Cut-outs with white torn edges on textured paper or sky.
- One huge condensed red word per scene.
- 3 or 4 depth layers moving at different speeds, with a slow push-in.
- Change scene every 2.5 to 4 seconds.
- Make the BEFORE version as a pencil sketch of the same timeline.
- End on a branded newspaper or poster card with the call to action.

### F4: Ribbon and glass

- Alternate speaker → abstract glass scene → speaker.
- A ribbon passes behind and in front of the person.
- Frosted cards, photo tiles, and a circular portrait scene with a search bar.
- Clean sans text with one italic serif accent word and a self-drawing underline.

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

## Adapting it to Trinity AI

Our angle is **ordinary → wow**: show a plain product, photo or website becoming a brand. Eight Senses sells the editing tool; Trinity AI sells the transformation.

### Proposed look (replace with final brand assets)

| Element | Proposal |
| --- | --- |
| Background | Near-black with a warm gold light sweep |
| Accents | Gold #D4AF6A and ivory #F5F0E6 |
| Headline font | Anton |
| Accent font | Playfair Display italic |
| Body font | DM Sans |
| Signature | “BEFORE → WOW” tag and a small trinityai.studio mark |

The gold look sets us apart from their silver curtain and Claude branding.

### First reels to make

| Reel | Format | Hook on screen | Show | Keyword |
| --- | --- | --- | --- | --- |
| Product rebrand | F1 | “It’s just a jar.” | Plain jar → branded launch visual | WOW |
| Website makeover | F1 | “My website is fine.” | Old page → cinematic page | SITE |
| AI agent | F2 | “Who answers at 2 a.m.?” | You on camera plus a chat demo | AGENT |
| Trinity story | F3 | “Ordinary is a choice.” | Your journey as collage | STORY |
| Trinity to Start | F4 | “Meet your AI business partner.” | Product walkthrough | START |

### Honesty rules

- Show only real transformations we made. Label self-made samples “concept”.
- Use real comments, or frame the objection as “You might think…”. Do not fake a follower.
- Claim no client results until there are clients.
- Use music, fonts and footage we have rights to.

Before posting a keyword reel, set up and test the automatic reply that sends the link, for example in GoHighLevel.

## Brief template and quality checklist

Copy, fill and send with this file:

```markdown
Format: F1 / F2 / F3 / F4
Topic:
Objection or hook (under 8 words):
Before asset:
After asset or raw clip:
What must be seen:
Facts I can claim:
Comment keyword and link:
Voice: mine / AI / none
Music: yes (file) / no
```

Claude ticks all of these before delivering:

- [ ] Frame 1 explains the video with sound off
- [ ] Before and after are clearly the same subject
- [ ] No text covers a face or leaves the safe area
- [ ] Words match speech within 0.1 s
- [ ] Cut-out edges are clean on every scene
- [ ] Loudness is −14 LUFS, voice clear over effects
- [ ] Every claim is true and every asset is ours or licensed
- [ ] Keyword and link were tested

### Basis and limits of this analysis

I loaded 153 reels, read likes, comments and captions on 20, sampled 12 frames each from 3, and read several store pages. I did not listen to audio or see the code inside their paid skills.

Sources: [profile](https://www.instagram.com/eightsenses.media/reels/), [store](https://eightsensesmedia.gumroad.com), [reel 13 Nov](https://www.instagram.com/reel/DfsjIgTj8-9/), [collage reel](https://www.instagram.com/reel/DhiWRlBKfdP/), [listing reel](https://www.instagram.com/reel/DhDszIaMB3o/).
