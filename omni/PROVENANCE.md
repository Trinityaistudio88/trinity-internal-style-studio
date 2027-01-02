# Provenance

Where every part of this studio comes from and what we may do with it. `LICENSE` covers what Trinity AI Studio owns. A test fails when a media file, font or package licence is missing from this page.

"Not recorded" means exactly that: nobody has written the origin down yet, so confirm it before the file is used in public.

## Supplied by the owner

Uploaded by the owner for this studio. The first five are the originals listed with their checksums in `library/brand/reference-manifest.json`, and a test checks that they have not changed. No generator may touch the face, glasses or logo. Who took the photographs, and whether that person gave the rights in writing, is not recorded.

- `library/brand/01-founder-hero.webp`
- `library/brand/02-original-logo.webp`
- `library/brand/03-manifesto.webp`
- `library/brand/04-product-editorial.webp`
- `library/brand/05-ordinary-is-expensive.webp`
- `library/brand/founder-dog-street-bw.jpeg`
- `library/brand/founder-portrait-bw.jpeg`
- `library/brand/founder-street-sign.jpeg`

Documents and skill files from the owner's own library. Some collect prompts and techniques seen elsewhere, so the studio borrows structure only, never words, pictures, names or people. Their authors are not recorded.

- `library/files/3D website generator playbook (1).pdf`
- `library/files/Auto video editor prompt 17 effects.pdf`
- `library/files/Automatic websites and ad reels playbook.pdf`
- `library/files/Reel Studio setup and style guide.pdf`
- `library/files/Trinity Style Library.xlsx`
- `library/files/reel-studio.skill`
- `library/files/trinity-content-studio.skill`

The text files in `library/files`, `library/drive` and `library/program`, and the skills made from them in `skills/`, have the same origin.

## Added while this studio was built

- `workers/remotion/public/claude-skills.wav`: music for the first reel. The studio makes its music in code with `workers/score.py` and uses no recordings.
- `web/hero.mp4`: the opening film, added together with the 3D camera in `workers/cinema`.
- `web/hero.jpg`: the still shown before the opening film.
- `workers/cinema/soap-mark.png`: the mark pressed into the soap in `workers/cinema/pills.py`. How it was drawn is not recorded.

Small samples of the thumbnail styles, shown when a style is chosen. They show the founder. How each was made is not recorded.

- `library/brand/covers/ST26.webp`
- `library/brand/covers/ST27.webp`
- `library/brand/covers/ST28.webp`
- `library/brand/covers/ST29.webp`
- `library/brand/covers/ST32.webp`
- `library/brand/covers/ST33.webp`

Moving previews of the reel designs, made by the studio's own renderer with `web/looks.ts`:

- `library/looks/blueprint.jpg`
- `library/looks/blueprint.mp4`
- `library/looks/cards.jpg`
- `library/looks/cards.mp4`
- `library/looks/cinema.jpg`
- `library/looks/cinema.mp4`
- `library/looks/command.jpg`
- `library/looks/command.mp4`
- `library/looks/count.jpg`
- `library/looks/count.mp4`
- `library/looks/editorial.jpg`
- `library/looks/editorial.mp4`
- `library/looks/kinetic.jpg`
- `library/looks/kinetic.mp4`
- `library/looks/ribbon.jpg`
- `library/looks/ribbon.mp4`
- `library/looks/split.jpg`
- `library/looks/split.mp4`
- `library/looks/spotlight.jpg`
- `library/looks/spotlight.mp4`
- `library/looks/tunnel.jpg`
- `library/looks/tunnel.mp4`
- `library/looks/widescreen.jpg`
- `library/looks/widescreen.mp4`

- `library/looks/sample.jpg`: the picture placed inside those previews. How it was made is not recorded.
- `library/files/marketing-craft.skill`: supplied by the owner's side together with the marketing skills.

## Made later by the studio

Every finished file is stored with its maker, prompt, references, checksum and usage rights (table `asset_versions`), and every plan with the models that wrote it (`production_plans`). Generated pictures come only from the owner's own ChatGPT or Gemini subscription.

## Fonts

All three are under the SIL Open Font License 1.1. It allows commercial use and asks that the licence travels with the font files, so it is stored beside them.

- Archivo, copyright 2020 The Archivo Project Authors, `workers/remotion/fonts/OFL-archivo.txt`
  - `workers/remotion/fonts/archivo-latin-800-normal.woff2`, `workers/remotion/public/archivo-latin-800-normal.woff2`
- Inter, copyright 2020 The Inter Project Authors, `workers/remotion/fonts/OFL-inter.txt`
  - `workers/remotion/fonts/inter-latin-wght-normal.woff2`, `workers/remotion/public/inter-latin-wght-normal.woff2`
- Instrument Serif, copyright 2022 The Instrument Serif Project Authors, `workers/remotion/fonts/OFL-instrument-serif.txt`
  - `workers/remotion/fonts/instrument-serif-latin-400-normal.woff2`, `workers/remotion/public/instrument-serif-latin-400-normal.woff2`
  - `workers/remotion/fonts/instrument-serif-latin-400-italic.woff2`, `workers/remotion/public/instrument-serif-latin-400-italic.woff2`

## Programs

**Remotion needs a check by the owner.** It is free for a person, a non-profit, or a company of up to 3 employees. A larger company must buy a company licence: <https://www.remotion.dev/docs/license/pricing>. Whether Trinity AI Studio is within the free limit is not recorded.

FFmpeg, Poppler, Python and Blender (`bpy`, GNU GPL) are installed into the Docker image and run as separate programs. They are not part of this repository. If the image itself is ever given to someone else, their licences ask for their source code to be offered too, so keep the image internal. Claude Code and Codex run under the owner's own Anthropic and OpenAI accounts and terms.

## Packages from npm

Counted from `package-lock.json`, including the ones used only for other systems or while developing.

| Licence | Packages | For example |
|---|---|---|
| `MIT` | 258 | @babel/code-frame, @babel/compat-data, @babel/core and others |
| `Apache-2.0` | 41 | @img/sharp-darwin-arm64, @img/sharp-darwin-x64, @img/sharp-freebsd-wasm32 and others |
| `SEE LICENSE IN LICENSE.md` | 17 | @remotion/bundler, @remotion/cli, @remotion/compositor-darwin-arm64 and others |
| `ISC` | 14 | electron-to-chromium, icss-utils, isexe and others |
| `LGPL-3.0-or-later` | 10 | @img/sharp-libvips-darwin-arm64, @img/sharp-libvips-darwin-x64, @img/sharp-libvips-linux-arm and others |
| `BSD-2-Clause` | 9 | dotenv, entities, eslint-scope and others |
| `BSD-3-Clause` | 6 | @xtuc/ieee754, fast-uri, source-map and others |
| `MPL-2.0` | 4 | @mediabunny/aac-encoder, @mediabunny/flac-encoder, @mediabunny/mp3-encoder and others |
| `OFL-1.1` | 3 | @fontsource-variable/inter, @fontsource/archivo, @fontsource/instrument-serif |
| `Apache-2.0 AND LGPL-3.0-or-later` | 3 | @img/sharp-win32-arm64, @img/sharp-win32-ia32, @img/sharp-win32-x64 |
| `Unlicense` | 2 | fs-monkey, memfs |
| `Apache-2.0 AND LGPL-3.0-or-later AND MIT` | 1 | @img/sharp-wasm32 |
| `Python-2.0` | 1 | argparse |
| `CC-BY-4.0` | 1 | caniuse-lite |
| `BlueOak-1.0.0` | 1 | graceful-fs |
| `(MIT OR GPL-3.0-or-later)` | 1 | jszip |
| `(MIT AND Zlib)` | 1 | pako |
| `0BSD` | 1 | tslib |
