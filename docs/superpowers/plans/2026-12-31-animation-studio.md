# Animation studio implementation plan

**Goal:** the studio in `docs/superpowers/specs/2026-12-31-animation-studio-design.md`.
**Architecture:** `omni/src/toon/*` runs in the existing gateway and worker with its own `Store` (`toon.db`). `main` is the Trinity store: sign-ins and money. `t` is the animation store.
**Tech stack:** existing (Node 22 TypeScript, SQLite, ffmpeg, Python/numpy). No new dependency.

## Tasks (tests first, one commit each)
- [ ] 1. `src/budget.ts`: `ltx-2-3-fast` 0.06, `ltx-2-3-pro` 0.08, optional `last` picture sent as `last_frame_uri`. `src/publishing.ts`: Trinity never picks an account in `toon_accounts`, and prefers the account it knew first.
- [ ] 2. `src/toon/studio.ts`: settings, cast, money (`moneyReason`), slots (`nextSlot`), accounts (`claim`), approval (`approveEpisode`), `tick`, `toonWake`, `view`.
- [ ] 3. `src/toon/story.ts` (prompts, schemas, `storyProblems`) and `src/toon/make.ts` (`toonHandlers(main)`), `workers/toon_sound.py`.
- [ ] 4. Gateway routes `/api/toon/*`, page `/animation`, second sender, worker alternates between both queues.
- [ ] 5. `web/src/toon.js`, `toon.css`, `web/build.ts`; checked in a browser at phone and desktop size.
- [ ] 6. `deploy/updates/animation.sh`, `deploy/check.sh`; the update applied to a copy of the installed version.

## Review focus (each has a test)
- The program restarts after a shot was paid for: the shot is not bought again.
- The limit is reached halfway: the video waits and continues later, it is not lost.
- The owner approves after the planned time has passed: it moves to the next free slot.
- A Trinity account is chosen for cartoons: refused.
- A video fails a check after the fifth yes: held, never posted.
