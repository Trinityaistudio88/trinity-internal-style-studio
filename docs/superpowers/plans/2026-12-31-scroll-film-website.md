# Scroll-film website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** `website3d` orders produce a tested scroll-film website with private preview and download.
**Architecture:** `src/site.ts` holds the plan schema, prompts, rules and job handlers; `src/scrollsite.ts` turns pictures and shots into a static folder without model calls; existing image, budget, inspector, review and queue code is reused.
**Tech Stack:** Node 22 TypeScript, ffmpeg, sharp, playwright-core. No new dependency.
**Spec:** docs/superpowers/specs/2026-12-31-scroll-film-website-design.md

## Global Constraints
- Paid use only through `ask()` in budget.ts. $25 a month in total.
- Four stages, three shots, 6 seconds each, 1920x1080. 48 frames per shot.
- First load under 1.5 MB; landscape set under 16 MB, portrait set under 9 MB.
- No contact detail, price, figure or review that is not in the order.

## Review Focus
- No contact given: the main button must lead to a real section (task 2).
- Business name with `<script>` or quotes: shown as text (task 2).
- Unsafe booking link such as `javascript:`: refused at the order (task 1).
- One shot refused, two accepted: site still has all three transitions (task 2, 3).
- Colours too close to read: refused with the reason (task 1).

### Task 1: Order details and plan rules
Files: create `src/site.ts`, `tests/site.test.ts`; modify `director.ts` (Brief.site, website3d canon), `gateway.ts` (create_production.site).
Produces: `type SiteInfo = { business?, whatsapp?, booking?, email?, address?, hours?, colors?: string[] }`, `readSite(x: unknown): SiteInfo`, `siteProblems(plan: Row, brief: Brief): string[]`.
- [ ] Tests: readSite rejects `javascript:` links, bad colours, unknown fields; siteProblems flags three stages, contrast under 4.5, "$49" not in the order, "award", invented contact; accepts a good plan
- [ ] Implement, run `node --test tests/site.test.ts`, commit

### Task 2: Builder
Files: create `src/scrollsite.ts`, `web/scrollsite/film.js`; modify `render.ts` (checkSite).
Produces: `buildScrollSite(i: { plan: Row; info: SiteInfo; stills: string[]; shots: (string | null)[]; own: Row[] }, out: string, beat?: () => void): Promise<string>` returning index.html; `checkSite` waits for `data-film`.
- [ ] Tests with synthetic pictures: 144 landscape and 144 portrait frames, first and last frame match the stills, all checks pass at three widths, picture changes on scroll, escaped name, no dead links, reduced motion shows four stills
- [ ] Implement, run, commit

### Task 3: Jobs
Files: modify `site.ts`, `handlers.ts`, `budget.ts` (`last`, `wide`), `eye.ts` (`inspectTransition`), `photo.ts` (`own` masters), `month.ts`.
Produces jobs `siteplan`, `siteclip`, `sitefix`; `askChange` works for website3d.
- [ ] Tests: LTX request carries `last_frame_uri` and 1920x1080; reel requests unchanged; whole production with simulated tools ends finished; below 95 runs `sitefix` at most twice; a change request rebuilds
- [ ] Implement, run, commit

### Task 4: Page, preview and download
Files: modify `gateway.ts`, `web/src/app.js`, `web/src/base.js`, `web/src/demo.js`, `omni/README.md`; create `deploy/updates/cinematic-websites.sh`.
Produces: `GET /api/site/link?campaign=` returning `{ preview, download }`, `/preview/<campaign>/<expiry>/<signature>/...`.
- [ ] Tests: no link without key, changed signature and `..` refused, page is sandboxed, zip opens
- [ ] Implement, rebuild page, run the whole suite and typecheck, real-browser look, commit
