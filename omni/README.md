# Trinity Omni Creative Studio

Production engine added beside the original style studio. The original page (`../index.html`, F1 to F23) is unchanged and is served inside this studio at `/style-studio`.

One instruction becomes a plan, a render, measured checks, an independent review, and a batch that waits for the owner's approval. Nothing is published without that approval, and no paid provider can be used while spending is $0.

- `src/` engine, gateway (HTTP and MCP), worker, publishing, Supabase copy
- `workers/remotion/` video, `projects/` finished pieces, `web/` dashboard
- `n8n/` the 24 workflows as importable files, with placeholders for private ids
- `deploy/` Docker files for the server, the Supabase migration, backup script

Run: `npm ci`, then `npm test` and `npm run typecheck`. Server setup: copy `deploy/env.example` to `deploy/.env`, fill it in, then `docker compose --env-file .env up -d --build` inside `deploy/`. Then `./tailscale.sh` gives it a private https address, plus a public one for signed media links only. Add `-f docker-compose.yml -f docker-compose.n8n.yml` to let n8n on the same server reach it.

On start the original files in `library/` are loaded into the vault. The saved skills in `skills/` are the fallback.

## Brand, pictures and covers

The look follows the brand bible in `library/files` (black, graphite, orange, Archivo and Inter). Founder photos are used as they are: no generator may touch the face, glasses or logo. Covers use the owner's thumbnail styles ST26 to ST33 (`src/covers.ts`), drawn in code so words are exact. ST30 and ST31 wait for a real side profile photo. Slides behind a cover keep the black look.

Pictures and clips are uploaded from the page and get one of three roles: shown whole, used as the logo, or inspiration only. A note with "cover" puts a picture on the cover.

## The review gate

A model never scores its own work. Each plan records every model that planned or corrected the piece, and the reviewer is a different one: Opus reviews what Sonnet and Haiku made, and Sonnet reviews FLAGSHIP pieces made by Opus. The reviewer opens only the finished files and the owner's pictures. Every second of a reel, every screen width of a website and every slide and cover needs its own score, and the lowest one decides: 95 to move on, 99 to publish. A missing score, two scores for one unit, or an unknown maker does not pass. `npm run test:coverage` also fails when less than 90% of the lines in `src/` are tested.

## The 3D camera
`workers/cinema/film.py` films product concepts with Blender (free software, runs on this server, no account and no credits). Claude gives a reel scene a `film` choice (form, material, set, move, frame); `src/cinema.ts` checks it, films it, develops it to 1080x1920 and keeps the shot for reuse in `data/film`. It films objects only: never people, logos or words, and the piece says it is a concept. Slow moves are filmed at 10 pictures a second and the lab fills in the rest, so a 3 second shot takes a few minutes on 4 processor cores and roughly three times that on a small server. Every reel also gets the same finish: rising words, the halo, light on the cuts, grain and a film score made by `workers/score.py`.

## Series, plan and autopilot

`src/brain.ts` holds the originality check, the ranking, the batches, the radar and the emergency stop. `library/program/plan-90.txt` is the written 90-day plan. Autopilot plans and makes, never posts: every batch still needs the owner's yes. After pulling, run `deploy/supabase/0002_brain.sql` once if the Supabase copy is used.

## The page

- **Create**: paste one or more prompts, choose Reel, Carousel, Post, Ad or Website, press Create.
- **Month**: choose what goes out on each weekday, give a theme and any own ideas, see the whole plan, change it, then start it. Pieces are made one at a time in date order and wait when a plan limit is reached.
- **Pieces** and **Needs you**: progress, preview, change requests and the final yes.
- **More**: all earlier pages, including the F1 to F23 style studio.

The page is built from `web/src` with `node web/build.ts`. `node web/build.ts --demo <folder>` writes a preview with sample data.

`library/`, `skills/` and `docs/` hold the owner's prompt library, so keep this repository private. Drive ids stay in `n8n/private.json`, which is never committed.
