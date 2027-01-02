# Supabase mapping — studio / Omni (2027-01-02)

Status: **no Supabase project is approved or linked for this repo.** Do not
point the copy at any project until Dani approves the exact project ref.

- The static studio twin (repo root `index.html`, `studio/`, `viral-reels/`,
  `wow-sites/`, `demos/`) has no database and must never hold a Supabase key.
- Omni's optional one-way copy (`omni/src/supabase.ts`, compose profile
  `supabase`, service `supabase-copy` only) reads server-side env:
  `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_OWNER_ID`
  (see `omni/deploy/env.example`, all empty by default; unset = copy off).
- No project ref is hardcoded anywhere in this repo. A staging project
  (`rdqozkrebdstcfdozbxn`, sitaoslive "Trinity AI") was proposed on
  2027-01-01/02 but is **not approved** — do not wire it, send data to it,
  or put its ref in code/env examples without Dani's exact approval.
- Env-name canon: `SUPABASE_SECRET_KEY` is the current name (new
  `sb_secret_...` keys). `SUPABASE_SERVICE_ROLE_KEY` is the legacy JWT name
  (deprecated by Supabase in early 2027); do not add it here. Secret /
  service-role keys bypass RLS: server-only, never `VITE_*` /
  `NEXT_PUBLIC_*`, never in browser, mobile, or static-page code. Only a
  publishable key (`sb_publishable_...`) may ever ship to a client, and
  this repo currently needs none.
- New secret keys are sent on the `apikey` header only; `Authorization:
  Bearer` is reserved for legacy JWT keys / user JWTs (Supabase rejects
  `sb_secret_...` as a Bearer token). `src/supabase.ts` enforces this.
- Guard: `omni/tests/supabase-guard.test.ts` fails if a secret/service key
  name or `sb_secret_` value appears in client-facing files, if
  `env.example` gains a non-empty or legacy-named Supabase entry, or if any
  compose service other than `supabase-copy` receives the secret key.
