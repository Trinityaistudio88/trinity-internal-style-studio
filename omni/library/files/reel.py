#!/usr/bin/env python3
"""Turn a real website into a 9:16 laptop-mockup reel. Needs: playwright (chromium), ffmpeg."""
import argparse, base64, shutil, subprocess, sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

W, H, SITE_W, SITE_H = 1080, 1920, 1440, 900

STAGE = """<!doctype html><meta charset=utf-8><style>
html,body{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:Inter,Arial,sans-serif}
body{background:linear-gradient(180deg,#b9b0a5 0%,#8f857a 58%,#4a2c1c 58.2%,#26150d 100%)}
body:before{content:'';position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,#fff3 42%,transparent 55%)}
#cam{position:absolute;inset:0;transform-origin:50% 48%}
#lid{position:absolute;left:70px;top:590px;width:940px;padding:18px 18px 22px;box-sizing:border-box;background:#0c0c0e;border-radius:28px 28px 6px 6px;box-shadow:0 30px 80px #0008}
#screen{display:block;width:904px;height:565px;border-radius:6px;background:#000}
#base{position:absolute;left:20px;top:1195px;width:1040px;height:46px;background:linear-gradient(#d8d9dc,#77797f);border-radius:4px 4px 34px 34px;box-shadow:0 45px 60px #0009}
#notch{position:absolute;left:450px;top:1195px;width:180px;height:14px;background:#6b6d72;border-radius:0 0 14px 14px}
#hook{position:absolute;top:230px;left:60px;right:60px;text-align:center;font-size:52px;font-weight:800;line-height:1.5;color:#fff;white-space:pre-line}
#hook span{background:#000;padding:6px 18px;border-radius:14px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
</style><div id=cam><div id=lid><img id=screen></div><div id=base></div><div id=notch></div></div><div id=hook><span></span></div>"""

def ease(t):
    """Smoothstep: the reel must start and end at rest so it loops cleanly."""
    return t * t * (3 - 2 * t)

def plan(frames, max_scroll):
    """Per frame: (scroll position in px, camera zoom)."""
    if frames < 2 or max_scroll < 0:
        raise ValueError("need at least 2 frames and a non-negative scroll range")
    return [(round(ease(i / (frames - 1)) * max_scroll), 1 + 0.07 * ease(i / (frames - 1))) for i in range(frames)]

def check_url(url):
    if urlparse(url).scheme not in ("http", "https", "file"):
        raise ValueError(f"unsupported URL: {url}")
    return url

def render(url, out, hook="", seconds=8.0, fps=30, screens=4.0):
    check_url(url)
    if not (1 <= seconds <= 60 and 10 <= fps <= 60 and screens > 0):
        raise ValueError("seconds must be 1-60, fps 10-60, screens > 0")
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg is not installed or not on PATH")
    enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps),
        "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", out],
        stdin=subprocess.PIPE)
    ok = False
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
            site = browser.new_page(viewport={"width": SITE_W, "height": SITE_H})
            stage = browser.new_page(viewport={"width": W, "height": H})
            resp = site.goto(url, wait_until="load", timeout=60000)
            if resp is not None and resp.status >= 400:
                raise RuntimeError(f"site returned HTTP {resp.status}")
            site.wait_for_timeout(2500)
            total = site.evaluate("document.documentElement.scrollHeight - innerHeight")
            stage.set_content(STAGE)
            stage.eval_on_selector("#hook span", "(e,t)=>{e.textContent=t;e.hidden=!t}", hook)
            for y, zoom in plan(round(seconds * fps), min(total, int(screens * SITE_H))):
                # "instant" overrides CSS smooth scrolling, which would lag behind the capture
                site.evaluate("y=>new Promise(r=>{scrollTo({top:y,behavior:'instant'});requestAnimationFrame(()=>requestAnimationFrame(r))})", y)
                site.wait_for_timeout(60)
                shot = base64.b64encode(site.screenshot(type="jpeg", quality=92)).decode()
                stage.evaluate("async([s,z])=>{const i=document.querySelector('#screen');i.src=s;await i.decode();document.querySelector('#cam').style.transform=`scale(${z})`}",
                               ["data:image/jpeg;base64," + shot, zoom])
                enc.stdin.write(stage.screenshot(type="jpeg", quality=92))
            browser.close()
        ok = True
    finally:
        enc.stdin.close()
        code = enc.wait()
        if ok and code != 0:
            raise RuntimeError(f"ffmpeg failed with exit code {code}")

def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("url"); a.add_argument("out")
    a.add_argument("--hook", default="")
    a.add_argument("--seconds", type=float, default=8.0)
    a.add_argument("--fps", type=int, default=30)
    a.add_argument("--screens", type=float, default=4.0, help="max viewport heights to scroll")
    n = a.parse_args()
    try:
        render(n.url, n.out, n.hook, n.seconds, n.fps, n.screens)
    except Exception as e:
        sys.exit(f"reel failed: {e}")

if __name__ == "__main__":
    main()
