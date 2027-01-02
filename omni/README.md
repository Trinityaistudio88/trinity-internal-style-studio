# Trinity Omni Creative Studio

Production engine added beside the original style studio. The original page (`../index.html`, F1 to F23) is unchanged and is served inside this studio at `/style-studio`.

One instruction becomes a plan, a render, measured checks, an independent review, and a batch that waits for the owner's approval. Nothing is published without that approval, and no paid provider can be used while spending is $0.

- `src/` engine, gateway (HTTP and MCP), worker, publishing, Supabase copy
- `workers/remotion/` video, `projects/` finished pieces, `web/` dashboard
- `n8n/` the workflows as importable files, with placeholders for private ids
- `deploy/` Docker files for the server, the Supabase migration, backup script

Run: `npm ci`, then `npm test` and `npm run typecheck`. Server setup: copy `deploy/env.example` to `deploy/.env`, fill it in, then `docker compose --env-file .env up -d --build` inside `deploy/`. Then `./tailscale.sh` gives it a private https address with nothing open to the internet. When posts are ready to go out, `./tailscale.sh public` also opens the signed media links GoHighLevel downloads, and `./tailscale.sh private` closes them again. A link works only while its file is in a batch the owner approved, and the emergency stop closes them all. Add `-f docker-compose.yml -f docker-compose.n8n.yml` to let n8n on the same server reach it. Then `./n8n-install.sh` copies the 24 workflows and their shared connection into that n8n with every schedule off. Posts the owner approves are sent automatically, so leave the public media links open (`./tailscale.sh public`) while that is on.

On start the original files in `library/` are loaded into the vault. The saved skills in `skills/` are the fallback.

## Brand, pictures and covers

The look follows the brand bible in `library/files` (black, graphite, orange, Archivo and Inter). Founder photos are used as they are: no generator may touch the face, glasses or logo. Covers use the owner's thumbnail styles ST26 to ST33 (`src/covers.ts`), drawn in code so words are exact. ST30 and ST31 wait for a real side profile photo, ST27 and ST28 for a version within the orange limit.

Orange is `#FF6A00` on at most 10% of every finished picture, cover, sampled moment of a video and web page. It is always measured, also when it comes from a photo, a clip or a filmed product. Slides behind a cover keep the black look.

Pictures and clips are uploaded from the page and get one of three roles: shown whole, used as the logo, or inspiration only. A note with "cover" puts a picture on the cover.

## Keys

- The owner key opens everything. It stays with the owner.
- The n8n key opens only what the workflows call (`SERVICE_CALLS` in `src/gateway.ts`), plus the emergency stop. New routes are for the owner unless they are added there.
- The optional Claude key opens only `/mcp`, which has no way to approve or post.

Every program the studio starts goes through `src/run.ts`, which stops it at a time limit. Who owns what, and where each file comes from, is in `LICENSE` and `PROVENANCE.md`.

## The review gate

A model never scores its own work. Each plan records every model that planned or corrected the piece, and the reviewer is a different one: Opus reviews what Sonnet and Haiku made, and Sonnet reviews FLAGSHIP pieces made by Opus. The reviewer opens only the finished files and the owner's pictures. Every second of a reel, every screen width of a website and every slide and cover needs its own score, and the lowest one decides: 95 to move on, 99 to publish. A missing score, two scores for one unit, or an unknown maker does not pass. `npm run test:coverage` also fails when less than 90% of the lines in `src/` are tested.

## Plan first, then pictures

Every piece is planned in full before anything is made: idea, shots, lens, light, start and end picture, and what each picture must show. `src/engine.ts` checks the plan in code and a separate model judges it (`src/critic.ts`). A weak plan goes back up to two times with the faults named. A product reinvention also needs a locked product design and one master picture that every later picture is made from.

ChatGPT makes the pictures through its own sign-in, and Gemini is the backup through Google's `agy` program. Neither uses an API key. Every picture is judged before it is used: 95 is the target and 90 the lowest accepted. A weak one is made again, at most three tries in all, and after that the piece stops and says why. Nobody has to accept pictures by hand. Publishing still needs the owner's yes. Scores are a model's opinion, not proof of how a post will do.

Claude writes and directs the reels, films products with the 3D camera, and moves between a start and an end picture. No AI video generator is connected, because those cost money.

Skills packed from Claude (a `.skill` file) are added on the Library page. A plan uses at most two of them, beside the owner's own prompts.

## Photo sets
`src/looks.ts` holds fourteen studio sets, such as Dark Studio, Sunlit Stone, Clear Water and Colour Room. Each has its own place, light, colours and lens. Name one in the request ("in the Clear Water look"), or the plan chooses one and avoids those of the last few pieces.

The studio adds the set, the frame for the format and one photographic finish to every picture request, so quality does not depend on what the plan remembered. A picture made to be cut out is asked for on flat grey and is cut out at once as a test. The critic checks a named list of faults that real attempts had, and whether the product is recognised at phone size.

## The 3D camera
`workers/cinema/film.py` films product concepts with Blender (free software, runs on this server, no account and no credits). Claude gives a reel scene a `film` choice (form, material, set, move, frame); `src/cinema.ts` checks it, films it, develops it to 1080x1920 and keeps the shot for reuse in `data/film`. It films objects only: never people, logos or words, and the piece says it is a concept. Slow moves are filmed at 10 pictures a second and the lab fills in the rest, so a 3 second shot takes a few minutes on 4 processor cores and roughly three times that on a small server. Every reel also gets the same finish: rising words, the halo, light on the cuts, grain and a film score made by `workers/score.py`.

## Finished reel designs

Forty-nine designs come with what each one is for and needs in `src/templates.ts`. Every design works as a reel, a post, a story, a wide banner and a carousel: `workers/remotion/Templates.tsx`, `Cinema.tsx` and `Scenes.tsx` film them and `src/layouts.ts` draws the still ones. Ask for one by name ("Use the Big Offer template for a story about ..."), or let the plan choose one when it suits the idea and the length. A plan that gives a design the wrong number of words or pictures is sent back with the reason.

## LTX video (optional, paid)

Motion comes from the free studio camera. `src/ltx.ts` can film a scene with LTX from its first and last picture instead. It runs only when all three are true: `LTX_API_KEY` is on the server, `LTX_MONTHLY_USD` is above 0, and the request says "with LTX". The cost is recorded before a clip is ordered, and nothing is ordered past the monthly limit. A clip that fails leaves its scene to the free camera. `deploy/sign-in.sh` asks for the key and the limit.

## Series, plan and autopilot

`src/brain.ts` holds the originality check, the ranking, the batches, the radar and the emergency stop. `library/program/plan-90.txt` is the written 90-day plan. Autopilot plans and makes, never posts: every batch still needs the owner's yes. Once approved, the gateway sends it by itself (`src/sender.ts`, every 2 minutes) and checks later what went live. n8n is not needed for that. The emergency stop also stops the sending. After pulling, run `deploy/supabase/0002_brain.sql` once if the Supabase copy is used.

## Cinematic websites

Order one on the Create page with the business, a few pictures and the contact details. Claude plans one transformation in four stages and writes every word. ChatGPT makes the four pictures, each checked by Claude. LTX films the three changes between them (about $2.34 a website, inside the monthly limit). The page plays that film while the visitor scrolls. A shot that is refused or does not fit the limit becomes a dissolve, so the website is always finished.

`src/site.ts` holds the jobs `siteplan`, `siteclip` and `sitefix`, `src/site-rules.ts` the fixed rules, `src/scrollsite.ts` the page and `web/scrollsite/film.js` the player. Prices, figures, awards and contact details that the owner did not write are refused. Without a business name the footer says that the brand is an invented concept. Below 95 the words, colours and type are corrected, at most twice. The preview address works for two hours and runs apart from the studio. The download is a folder of plain files that any web host accepts. Nothing is put online by the studio.

If the Supabase copy is used, run the files in `deploy/supabase` in order after pulling. They can be run again safely. `0003_owner_keys.sql` must run before the new copy starts.

## The page

- **Create**: paste one or more prompts, choose Reel, Carousel, Post, Ad, Cinematic website or Simple website, press Create.
- **Month**: choose what goes out on each weekday, give a theme and any own ideas, see the whole plan, change it, then start it. Pieces are made one at a time in date order and wait when a plan limit is reached.
- **Pieces** and **Needs you**: progress, preview, change requests and the final yes.
- **More**: all earlier pages, including the F1 to F23 style studio.

The page is built from `web/src` with `node web/build.ts`. `node web/build.ts --demo <folder>` writes a preview with sample data.

`library/`, `skills/` and `docs/` hold the owner's prompt library, so keep this repository private. Drive ids stay in `n8n/private.json`, which is never committed.
