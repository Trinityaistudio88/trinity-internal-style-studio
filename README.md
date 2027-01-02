# Trinity

| Folder | What is in it |
|---|---|
| [`wow-sites/`](wow-sites/) | Six animated website templates and a [build guide](wow-sites/BUILD_GUIDE.md) |
| [`studio/`](studio/) | Internal style studio for reels and carousels |
| [`viral-reels/`](viral-reels/) | Viral reels system (planning demos only) |
| [`reel-templates/`](reel-templates/) | Six cinematic 9:16 reel templates with editable text and MP4 previews |
| [`research/`](research/) | Reference profile study notes |

`index.html` at the top links to the three website folders. Everything opens by double-clicking, with no build step.
The templates and viral reels page load fonts from Google Fonts.

## Style studio (static build)

**Internal only. Not for selling.** A single self-contained `studio/index.html` (no external dependencies, works offline) rebuilt from the Trinity style system so it can live in any GitHub repo. Nothing in this file generates media, posts, sends messages, or charges anything.

## Open / deploy
- **Locally:** open `studio/index.html` in any browser (double-click works; no server needed).
- **GitHub Pages:** put this repo on a static host, then Settings → Pages → deploy from branch. Any static host works the same way.
- No build step, no API keys, no accounts.

## Features
- Reel (9:16) / Carousel (4:5) fork with duration/slides and MAP-or-ICON keyword only.
- 27 animated style templates **F1–F27** covering Dani's 8 reels (S1–S8) and the sent reference profiles (F24–F27 from the [@nick_saraev study](research/nick-saraev/README.md)), with search, format/keyword filters, preview, and compare (up to 3).
- Inputs: product/subject, niche, hook, claim, content — with a live cover mock (cover = hook frame = thumbnail).
- Full production packet export (copy or download `.md`): storyboard beats, start/end frame prompts (end = edit of start), motion prompt, negative prompt, edit/sound spec, sacred counts, fail modes, caption, and QA gates.
- Project save / load / delete.
- Profile library: 37 entries with borrow/reject technique notes and blocked/provisional flags.
- Canonical palette only: obsidian `#0A0A0A`, charcoal `#1A1714`, ivory `#F5EFE3`, burnt orange `#E86A17` ≤5%, champagne gold `#C9A24B` micro-accent. English UI.

## Differences from the live Space
| Live Space (`trinity-internal-style-studio`, fullstack) | This static build |
|---|---|
| Server project saving (save/list/delete actions) | **localStorage** in your browser — per-device, not synced; clearing browser data deletes projects |
| `polishcopy` AI action | **Local polish** — hook/caption variants generated in-browser from templates + your inputs; labelled local, no AI service, no network |
| Hosted Space | One offline file; deploy anywhere static |

## QA gates (unchanged)
- Visual advance **≥95**; publish **≥99** independent min-frame/slide (98 fails, no rounding/averaging) + Dani exact batch.
- Text-free plates, real triquetra/type composited in edit, orange ≤5% histogram, sacred counts exact, AI label, keyword DM test before any batch.
- No asset is claimed ≥95/≥99 here; Dani's verdict pending.

## Source-of-truth & honest gaps
Rebuilt 2026-12-29 from `MASTER_IG_STYLE_BIBLE_20261229.md`, `FULL_IG_VIDEO_ANALYSIS_V2_20261229.md`, and `REFERENCE_IG_DESIGN_SYSTEM_20261228.md` (technique/structure only — never IP, assets, text, faces, brands, or metrics).
- F24–F27 were added 2027-01-02 from the @nick_saraev format study; they are not in the live Space.
- Docs define **F1–F20** fully. **F21–F23** are the documented older-profile variants (World Proof Journey, Quiet Stage, Numbered Franchise Breakout) promoted to templates to match the live studio's 23 — their packets follow the same canon but were not separate numbered formats in the docs.
- `@viashaan` appears in the live-studio spec but not in the source docs; it is listed as **provisional** with no invented style claims, pending audit/screenshots.
- `@bitbyybit.ai` and `@eightsenses.realestate` remain **blocked** (no indexed evidence); F14 stays provisional.
