# Animation studio: design

Approved by the owner on 31 December 2026 ("Auto-post after five").

## Intent
A studio only for original cartoon characters. The owner supplies the character pictures; the studio writes, draws,
animates, checks, posts to Instagram and YouTube Shorts, and learns, without daily work.

**Goals:** two wordless 12-second looping videos a week; the characters always look like the owner's pictures;
no Trinity branding; spending inside the shared $25 a month.
**Non-goals:** dialogue, long videos, other platforms, reading views automatically.
**Anti-goals:** posting to Trinity's accounts; copying a film, game or another creator's character; a strange-looking video going out by itself.

## Approaches
1. **A second studio inside the same server program (chosen).** Own page, records, files, accounts and stop button; reuses the
   sign-ins, spending counter, job queue and sender. No new container, port or key.
2. A mode inside the Trinity page. Less work, but mixes brands, calendars and accounts.
3. A full second installation. Clean separation, but two spending counters and two programs using one ChatGPT sign-in at once.

## Rules
- Records live in `toon.db`, files in `toon/`. The paid requests and subscriptions stay in the main records, so the $25 limit is one number.
  The animation share is $13 a month and can be changed. Every animation id starts with `toon_`; that is how its spending is counted.
- Steps: ideas (20, best kept) → story and critic → 2 pictures, each compared with the originals → 2 live shots of 6 s → sound and edit → final check → post.
- Pictures and shots get one remake each. After that the video is held for the owner; no more money is spent on it.
- Shot 2 ends on picture 1, so the video loops. Music is exactly as long as the video.
- The owner approves the first five videos. Later videos post by themselves only when every check passed, both accounts are connected and
  posting is on. Held videos and test videos never post by themselves. Videos that were already waiting at the fifth yes keep waiting. "Ask me every time" is a switch.
- The first video is made twice, with `ltx-2-3-fast` ($0.06/s) and `ltx-2-5-fast` ($0.13/s), about $2.28. The owner picks; that starts the automatic work.
- Accounts are chosen by the owner. An account Trinity has posted to is refused, and a chosen one is taken out of Trinity's list.
- GoHighLevel has no AI label field and no views per post (checked 31 December 2026). The caption says "Made with AI" and the owner types in views.
- Stop: no new steps, no new posts. The main studio's stop also stops payments for both.

## Left to the builder
Wording of prompts, sound synthesis, page layout.
