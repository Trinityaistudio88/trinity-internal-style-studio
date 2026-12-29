# Trinity Omni Creative Studio

Production engine added beside the original style studio. The original page (`../index.html`, F1 to F23) is unchanged and is served inside this studio at `/style-studio`.

One instruction becomes a plan, a render, measured checks, an independent review, and a batch that waits for the owner's approval. Nothing is published without that approval, and no paid provider can be used while spending is $0.

- `src/` engine, gateway (HTTP and MCP), worker, publishing, Supabase copy
- `workers/remotion/` video, `projects/` finished pieces, `web/` dashboard
- `n8n/` the 24 workflows as importable files, with placeholders for private ids
- `deploy/` Docker files for the server, the Supabase migration, backup script

Run: `npm ci`, then `npm test` and `npm run typecheck`. Server setup: copy `deploy/env.example` to `deploy/.env`, fill it in, then `docker compose --env-file .env up -d --build` inside `deploy/`.

The private prompt library, the skill files made from it, and account ids are left out on purpose because this repository is public.
