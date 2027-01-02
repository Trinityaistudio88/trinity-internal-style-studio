# Web animation skills

Nine Claude Code skills in `.claude/skills/`, copied unchanged from https://github.com/iart-ai/web-animation-skills at commit 4aeef54b92e68befcc13c78474921daffb879e81 (MIT, see LICENSE here).

Read before copying: every skill, reference and script. Nothing sends data anywhere. Notes:

- Where a skill says `scripts/`, the helpers are in `.claude/web-animation-pack/scripts/`.
- `seek-shot.sh` runs `npx -y playwright`, which downloads the newest Playwright without asking.
- The page transition skill relies on an internal Next.js import that can change between versions.

To update, read the new version first, then copy it again.
