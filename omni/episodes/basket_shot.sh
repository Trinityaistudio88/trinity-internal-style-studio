#!/usr/bin/env bash
# Makes the one LTX shot of episode 1 (Bean on the tipping basket, 10 s) through the studio's own paid queue,
# so the $25 monthly limit applies. Run on the studio's server:  bash basket_shot.sh picture.jpg
# Running it again hands back the same clip; it is never paid for twice.
main() {
set -euo pipefail
ROOT=${STUDIO:-/opt/trinity-omni}
[ -d "$ROOT/deploy" ] || { echo "The studio is not on this computer ($(hostname)). Nothing was done."; exit 1; }
OUT="$PWD/basket.mp4"; T=$(mktemp -d)
if [ $# -ge 1 ]; then cp "$1" "$T/start.jpg"; else picture | base64 -d > "$T/start.jpg"; fi
[ -s "$T/start.jpg" ] || { echo "No picture. Nothing was done."; exit 1; }
cd "$ROOT/deploy"
files=(-f docker-compose.yml); if grep -Eq '^N8N_NETWORK=.+' .env; then files+=(-f docker-compose.n8n.yml); fi
dc() { docker compose --env-file .env "${files[@]}" "$@"; }
dc exec -T gateway sh -c 'mkdir -p "$TRI_DATA/shots" && cat > "$TRI_DATA/shots/basket-start.jpg"' < "$T/start.jpg"
cat > "$T/shot.mjs" <<'JS'
import { join } from 'node:path'
const { Store } = await import(join(process.cwd(), 'src/db.ts'))
const { ask, LTX, payId, rules, spent } = await import(join(process.cwd(), 'src/budget.ts'))
const data = process.env.TRI_DATA ?? 'data', s = new Store(join(data, 'trinity.db'))
const model = 'ltx-2-3-fast' in LTX ? 'ltx-2-3-fast' : 'ltx-2-5-fast'
const input = { image: join(data, 'shots', 'basket-start.jpg'), model, seconds: 10, camera: 'static', prompt: [
  'Soft cinematic 3D animation, warm morning light, locked camera. Keep both characters exactly as drawn.',
  '0-3 s: the tiny furry caramel creature on top of the upside-down laundry basket hops happily, holding the yellow rubber duck high; her big ears bounce with a little delay.',
  '3-5 s: the basket wobbles and starts to tip; her ears fly up, she windmills her free paw and scrambles to stay on top.',
  '5-7 s: the basket rocks back and settles; she freezes, then raises the duck again in a proud victory pose.',
  '7-10 s: the big grey rhino stays heavy and still with his chin on his hand, gives one slow exhausted blink and lets his eyelids droop.',
  'No new characters, no extra limbs or horns, no change of faces, fur or jacket, no text, no steam from the mug.'].join(' ') }
console.log(`Model ${model}: this costs $${(LTX[model] * 10).toFixed(2)}. Spent this month: $${spent(s).toFixed(2)} of $${rules(s).limit}. Waiting for LTX (a few minutes)...`)
const r = await ask(s, 'ltx-video', null, input)
const row = s.get('select status,error from paid_calls where id=?', payId('ltx-video', input))
if (!r?.file) { console.log('NO CLIP: ' + (row?.error ?? 'LTX is not connected or is switched off on this studio')); process.exit(1) }
console.log('CLIP ' + r.file)
JS
dc exec -T gateway node --disable-warning=ExperimentalWarning --input-type=module - < "$T/shot.mjs" | tee "$T/log"
CLIP=$(sed -n 's/^CLIP //p' "$T/log" | tail -1); [ -n "$CLIP" ]
dc cp "gateway:$CLIP" "$OUT" >/dev/null
echo "DONE. The clip is $OUT  (send it back to Claude to put it into the episode)."
}
picture() { echo "Give the picture: bash basket_shot.sh picture.jpg" >&2; return 1; }
main "$@"
