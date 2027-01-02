# Trinity Internal Style Studio — static build

**Internal only. Not for selling.** `index.html` plus the `omni/` folder next to it (no external dependencies, works offline) rebuilt from the Trinity style system so it can live in any GitHub repo. Nothing in this file generates media, posts, sends messages, or charges anything.

## Open / deploy
- **Locally:** open `index.html` in any browser (double-click works; no server needed).
- **GitHub Pages:** put `index.html` and `omni/` (and this README) in a repo, then Settings → Pages → deploy from branch. Any static host works the same way.
- No build step, no API keys, no accounts.

## Features
- Reel (9:16) / Carousel (4:5) fork with duration/slides and MAP-or-ICON keyword only.
- 23 animated style templates **F1–F23** covering Dani's 8 reels (S1–S8) and the sent reference profiles, with search, format/keyword filters, preview, and compare (up to 3).
- Inputs: product/subject, niche, hook, claim, content — with a live cover mock (cover = hook frame = thumbnail).
- Full production packet export (copy or download `.md`): storyboard beats, start/end frame prompts (end = edit of start), motion prompt, negative prompt, edit/sound spec, sacred counts, fail modes, caption, and QA gates.
- Project save / load / delete.
- Profile library: 37 entries with borrow/reject technique notes and blocked/provisional flags.
- **Creative Brain (section 7)**: opens a masterbook `.docx` or an idea list `.json` in the browser, then sorts ideas by an editable score, flags near-repeats, marks what needs proof or an AI label, builds a calendar (Bogotá time) that avoids the same type twice in a row, and approves one exact batch. Any change to a hook, caption, date, time or platform cancels the approval. Exports CSV in the Trinity Content Calendar columns. Approval never publishes.
- Canonical palette only: obsidian `#0A0A0A`, charcoal `#1A1714`, ivory `#F5EFE3`, burnt orange `#FF6A00` ≤10%, champagne gold `#C9A24B` micro-accent. English UI.

## Differences from the live Space
| Live Space (`trinity-internal-style-studio`, fullstack) | This static build |
|---|---|
| Server project saving (save/list/delete actions) | **localStorage** in your browser — per-device, not synced; clearing browser data deletes projects |
| `polishcopy` AI action | **Local polish** — hook/caption variants generated in-browser from templates + your inputs; labelled local, no AI service, no network |
| Hosted Space | Offline files; deploy anywhere static |

## Creative Brain: files and limits
- `omni/engine.js`: reading, scoring, repeats, calendar, approval hash, CSV. `omni/ui.js`: the section 7 screen. Ideas are saved in this browser (IndexedDB); use **Save backup** to move them.
- Scores are editorial estimates for sorting. They are not predictions and nothing learns from results yet.
- Not connected to n8n, HighLevel or any generator. The CSV is the hand-off.
- Tests: `node --test tests/*.test.js` (Node 20+). All test content is made up.
- `demos/aura/index.html`: a working scroll-driven 3D page for a fictional fragrance. Rebuild with `demos/aura/build.sh`.

## This repository is public
GitHub shows it as public, although this tool is internal. Masterbooks, idea lists, analytics and client material must not be committed; `.gitignore` blocks the usual names. Make the repository private in GitHub settings if it should be internal.

## QA gates (unchanged)
- Visual advance **≥95**; publish **≥99** independent min-frame/slide (98 fails, no rounding/averaging) + Dani exact batch.
- Text-free plates, real triquetra/type composited in edit, orange ≤10% histogram, sacred counts exact, AI label, keyword DM test before any batch.
- No asset is claimed ≥95/≥99 here; Dani's verdict pending.

## Source-of-truth & honest gaps
Rebuilt 2026-12-29 from `MASTER_IG_STYLE_BIBLE_20261229.md`, `FULL_IG_VIDEO_ANALYSIS_V2_20261229.md`, and `REFERENCE_IG_DESIGN_SYSTEM_20261228.md` (technique/structure only — never IP, assets, text, faces, brands, or metrics).
- Docs define **F1–F20** fully. **F21–F23** are the documented older-profile variants (World Proof Journey, Quiet Stage, Numbered Franchise Breakout) promoted to templates to match the live studio's 23 — their packets follow the same canon but were not separate numbered formats in the docs.
- `@viashaan` appears in the live-studio spec but not in the source docs; it is listed as **provisional** with no invented style claims, pending audit/screenshots.
- `@bitbyybit.ai` and `@eightsenses.realestate` remain **blocked** (no indexed evidence); F14 stays provisional.

## Website templates
[`wow-sites/`](wow-sites/) holds six animated landing page templates and a [build guide](wow-sites/BUILD_GUIDE.md).
Open `wow-sites/index.html`. Unlike the studio file, these load fonts from Google Fonts (system fonts are used offline).
