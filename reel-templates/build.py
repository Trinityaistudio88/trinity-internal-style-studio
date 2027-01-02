# Writes the six template pages from the scene scripts in scenes/.  Run: python3 build.py
import pathlib
here=pathlib.Path(__file__).parent
PAGES={'radar':'Competitor radar','director':'Shot director','toolbelt':'Five tools, one dock','command':'One screen studio','orbit':'Design it, then move it','shelf':'Product app hero'}
CSS='''body{margin:0;background:#000;color:#F4F3EF;font-family:system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:32px;justify-content:center;padding:24px}
canvas{height:min(92vh,170vw);aspect-ratio:9/16;border-radius:18px;border:1px solid #ffffff22}
aside{width:min(360px,100%)}h1{font-size:1.5rem}a{color:#FF6A00}label{display:block;margin:12px 0;text-transform:capitalize;color:#B3B3B3;font-size:.85rem}
input,select{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px;background:#161616;color:#F4F3EF;border:1px solid #ffffff22;border-radius:8px;font:inherit}
button{font:inherit;font-weight:700;padding:12px 18px;border-radius:99px;border:1px solid #F4F3EF55;background:none;color:inherit;cursor:pointer;margin-right:8px}
#save{background:#FF6A00;border-color:#FF6A00;color:#000}#scrub{padding:0;accent-color:#FF6A00;margin:16px 0}'''
for name,label in PAGES.items():
    (here/f'{name}.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trinity reel: {label}</title><style>{CSS}</style></head><body>
<canvas aria-label="{label} reel preview"></canvas>
<aside><p><a href="index.html">All reel templates</a></p><h1>{label}</h1>
<button id="play">Play</button><button id="save">Download video</button>
<input id="scrub" type="range" min="0" step="0.01" aria-label="Timeline"><form onsubmit="return false"></form></aside>
<script src="brand.js"></script><script src="engine.js"></script><script src="scenes/{name}.js"></script></body></html>''')
cards=''.join(f'<a href="{n}.html"><video src="videos/{n}.mp4" poster="videos/{n}.jpg" muted loop playsinline preload="none" onmouseenter="this.play()" onmouseleave="this.pause()"></video><span>{l}</span></a>' for n,l in PAGES.items())
(here/'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trinity reel templates</title><style>body{{margin:0;background:#000;color:#F4F3EF;font-family:system-ui,sans-serif;padding:6vh 5vw}}h1{{font-size:clamp(2rem,6vw,4rem);margin:0}}p{{color:#B3B3B3;max-width:60ch}}a{{color:inherit;text-decoration:none}}
.g{{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:28px;margin-top:32px}}video{{width:100%;aspect-ratio:9/16;border-radius:16px;border:1px solid #ffffff22;display:block}}span{{display:block;margin-top:10px;font-weight:700}}</style></head><body>
<p><a href="../index.html">All pages</a></p><h1>Reel templates</h1><p>Six 9:16 reels. Open one, change the words, then download the video.</p><div class="g">{cards}</div></body></html>''')
