# Renders every template to videos/<name>.mp4 and a poster.  Needs: pip install playwright, and ffmpeg.
import base64,pathlib,subprocess,sys
from playwright.sync_api import sync_playwright
here=pathlib.Path(__file__).resolve().parent
names=sys.argv[1:] or ['radar','director','toolbelt','command','orbit','shelf']
with sync_playwright() as p:
    b=p.chromium.launch()
    for n in names:
        pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto((here/f'{n}.html').as_uri());pg.wait_for_function('window.DUR',timeout=30000)
        dur=pg.evaluate('DUR')
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-preset','slow','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',str(here/'videos'/f'{n}.mp4')],stdin=subprocess.PIPE)
        for i in range(int(dur*30)):
            u=pg.evaluate("x=>{seek(x);return document.querySelector('canvas').toDataURL('image/jpeg',.93)}",i/30)
            jpg=base64.b64decode(u.split(',')[1]);ff.stdin.write(jpg)
            if i==int(30*2.8):(here/'videos'/f'{n}.jpg').write_bytes(jpg)
        ff.stdin.close();assert ff.wait()==0;print(n,dur,'errors',errs,flush=True);pg.close()
    b.close()
