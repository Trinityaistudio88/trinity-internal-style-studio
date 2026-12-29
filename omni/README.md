# Trinity Omni Creative Studio

Production engine added beside the original style studio. The original page (`../index.html`, F1 to F23) is unchanged and is served inside this studio at `/style-studio`.

One instruction becomes a plan, a render, measured checks, an independent review, and a batch that waits for the owner's approval. Nothing is published without that approval, and no paid provider can be used while spending is $0.

- `src/` engine, gateway (HTTP and MCP), worker, publishing, Supabase copy
- `workers/remotion/` video, `projects/` finished pieces, `web/` dashboard
- `n8n/` the 24 workflows as importable files, with placeholders for private ids
- `deploy/` Docker files for the server, the Supabase migration, backup script

Run: `npm ci`, then `npm test` and `npm run typecheck`. Server setup: copy `deploy/env.example` to `deploy/.env`, fill it in, then `docker compose --env-file .env up -d --build` inside `deploy/`. Then `./tailscale.sh` gives it a private https address, plus a public one for signed media links only. Add `-f docker-compose.yml -f docker-compose.n8n.yml` to let n8n on the same server reach it.

On first start the saved skills in `skills/` are loaded into the vault. Uploads and the Drive sync add newer versions.

## The page

- **Create**: paste one or more prompts, choose Reel, Carousel, Post, Ad or Website, press Create.
- **Month**: choose what goes out on each weekday, give a theme and any own ideas, see the whole plan, change it, then start it. Pieces are made one at a time in date order and wait when a plan limit is reached.
- **Pieces** and **Needs you**: progress, preview, change requests and the final yes.
- **More**: all earlier pages, including the F1 to F23 style studio.

The page is built from `web/src` with `node web/build.ts`. `node web/build.ts --demo <folder>` writes a preview with sample data.

`library/`, `skills/` and `docs/` hold the owner's prompt library, so keep this repository private. Drive ids stay in `n8n/private.json`, which is never committed.
