// Trinity reel engine. A template calls reel({dur, fields, draw}). draw(t, f) paints one 1080x1920 frame.
const W=1080,H=1920,C={black:'#000',graphite:'#161616',orange:'#FF6A00',white:'#F4F3EF',smoke:'#B3B3B3'};
const cv=document.querySelector('canvas'),g=cv.getContext('2d');cv.width=W;cv.height=H;
const logo=new Image();logo.src=LOGO_SRC;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const ease=x=>1-Math.pow(1-x,3);
const back=x=>{const c=1.6;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const lerp=(a,b,k)=>a+(b-a)*k;
const rnd=i=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s)};
function rr(x,y,w,h,r,fill,stroke,lw=2){g.beginPath();g.roundRect(x,y,w,h,r);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke()}}
function font(size,fam='Inter',weight=500){g.font=`${fam==='Serif'?'italic ':''}${fam==='Archivo'?800:weight} ${size}px ${fam}, sans-serif`}
function text(s,x,y,{size=40,fam='Inter',weight=500,color=C.white,align='center',max=940,alpha=1}={}){
  g.save();g.globalAlpha*=alpha;font(size,fam,weight);const w=g.measureText(s).width;if(w>max)font(size*max/w,fam,weight);
  g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y);g.restore()}
// Headline: lines rise out of a mask, one after another.
function title(lines,y,t,start,{size=108,color=C.white,accent=-1}={}){
  lines.forEach((s,i)=>{const k=ease(seg(t,start+i*.16,start+.7+i*.16)),ly=y+i*size*1.04;
    g.save();g.beginPath();g.rect(0,ly-size,W,size*1.3);g.clip();
    text(s,W/2,ly+(1-k)*size*1.25,{size,fam:i===accent?'Serif':'Archivo',color:i===accent?C.orange:color});g.restore()})}
function mark(x,y,w,alpha=1){if(!logo.width)return;const h=w*logo.height/logo.width;
  g.save();g.globalAlpha*=alpha;g.translate(x,y);g.drawImage(logo,-w/2,-h/2,w,h);g.restore()}
function glow(x,y,r,color,alpha){const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,color);gr.addColorStop(1,'transparent');
  g.save();g.globalAlpha*=alpha;g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);g.restore()}
// Stage: black set, overhead light, floor line, drifting dust.
function stage(t,{floor=1420,light=.5}={}){
  g.fillStyle=C.black;g.fillRect(0,0,W,H);
  glow(W/2,-100,1500,'#34302c',light+.35);glow(W/2,floor+120,760,'#2b2420',.8);
  const f=g.createLinearGradient(0,floor,0,H);f.addColorStop(0,'rgba(244,243,239,.07)');f.addColorStop(.4,'rgba(0,0,0,0)');g.fillStyle=f;g.fillRect(0,floor,W,H-floor);
  for(let i=0;i<70;i++){const x=(rnd(i)*W+Math.sin(t*.4+i)*30),y=((rnd(i+99)*H-t*(8+rnd(i+7)*26))%H+H)%H;
    g.fillStyle=`rgba(244,243,239,${.06+rnd(i+3)*.18})`;g.beginPath();g.arc(x,y,1+rnd(i+5)*2.6,0,7);g.fill()}}
// A panel turned around its vertical axis, with real perspective. paint() draws into a w x h box.
const cache={};
function panel(id,w,h,paint,x,y,rot,scale=1,alpha=1,reflect=true){
  const c=cache[id]||(cache[id]=Object.assign(document.createElement('canvas'),{width:w,height:h}));
  const p=c.getContext('2d');p.clearRect(0,0,w,h);paint(p);
  const n=60,F=1600,cos=Math.cos(rot),sin=Math.sin(rot);
  const proj=u=>{const X=(u-.5)*w*scale,z=X*sin,k=F/(F+z);return[x+X*cos*k,k]};
  for(let pass=reflect?1:0;pass>=0;pass--)for(let i=0;i<n;i++){
    const [x0,k0]=proj(i/n),[x1,k1]=proj((i+1)/n),k=(k0+k1)/2,dh=h*scale*k;
    g.save();g.globalAlpha=alpha*(pass?.12:1);
    if(pass){g.translate(0,2*(y+h*scale/2)+16);g.scale(1,-1)}
    g.drawImage(c,i*w/n,0,w/n,h,x0,y-dh/2,x1-x0+1,dh);g.restore()}
}
function endCard(t,start,f){
  const k=ease(seg(t,start,start+.8));if(!k)return;
  g.save();g.globalAlpha=k;stage(t,{light:.7});glow(W/2,760,520,C.orange,.16);
  mark(W/2,760,420*back(seg(t,start+.1,start+1)),1);
  title([f.closer1,f.closer2],1100,t,start+.35,{size:96,accent:1});
  const b=back(seg(t,start+1,start+1.6));g.translate(W/2,1420);g.scale(b,b);
  rr(-300,-62,600,124,62,C.orange);text('Comment '+f.keyword,0,17,{size:50,fam:'Archivo',color:C.black,max:540});
  g.restore();
}
function finish(t,dur){
  const v=g.createRadialGradient(W/2,H/2,H*.28,W/2,H/2,H*.68);v.addColorStop(0,'transparent');v.addColorStop(1,'rgba(0,0,0,.7)');g.fillStyle=v;g.fillRect(0,0,W,H);
  for(let i=0;i<900;i++){g.fillStyle=`rgba(255,255,255,${rnd(i+Math.floor(t*30)*13)*.07})`;g.fillRect(rnd(i*3+Math.floor(t*30))*W,rnd(i*7+Math.floor(t*30))*H,2,2)}
  mark(96,112,70,.95);text('@trinityaibrand',150,124,{size:28,align:'left',color:C.smoke,weight:600});
  g.fillStyle=C.orange;g.fillRect(0,H-8,W*t/dur,8);
  const fade=Math.max(1-seg(t,0,.35),seg(t,dur-.25,dur));if(fade){g.fillStyle=`rgba(0,0,0,${fade})`;g.fillRect(0,0,W,H)}
}
function reel({dur=12,fields,draw}){
  const f={...fields},form=document.querySelector('form');
  for(const k in f){const l=document.createElement('label');l.textContent=k.replace(/([0-9]+)/,' $1');
    const i=document.createElement(k==='keyword'?'select':'input');
    if(k==='keyword')for(const v of ['MAP','ICON'])i.add(new Option(v,v,false,v===f[k]));else i.value=f[k];
    i.oninput=()=>{f[k]=i.value;paint(t)};l.append(i);form.append(l)}
  let t=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,last;
  const scrub=document.querySelector('#scrub'),play=document.querySelector('#play'),save=document.querySelector('#save');scrub.max=dur;
  function paint(x){t=x;g.clearRect(0,0,W,H);draw(x,f);finish(x,dur);scrub.value=x}
  function loop(ms){const d=last?Math.min((ms-last)/1000,.1):0;last=ms;if(playing){let n=t+d;if(n>=dur){n=0;done()}paint(n)}play.textContent=playing?'Pause':'Play';requestAnimationFrame(loop)}
  let rec,done=()=>{};
  play.onclick=()=>playing=!playing;scrub.oninput=()=>{playing=false;paint(+scrub.value)};
  save.onclick=()=>{
    if(!window.MediaRecorder){save.textContent='This browser cannot record';return}
    const type=['video/mp4;codecs=avc1','video/webm;codecs=vp9','video/webm'].find(m=>MediaRecorder.isTypeSupported(m)),parts=[];
    rec=new MediaRecorder(cv.captureStream(30),{mimeType:type,videoBitsPerSecond:12e6});
    rec.ondataavailable=e=>parts.push(e.data);
    rec.onstop=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts,{type}));a.download=document.title.replace(/\W+/g,'-')+(type.includes('mp4')?'.mp4':'.webm');a.click();save.textContent='Download video';save.disabled=false};
    save.textContent='Recording, keep this tab open';save.disabled=true;paint(0);playing=true;rec.start();done=()=>{rec.stop();playing=false;done=()=>{}}};
  Promise.all([...Object.entries(FONT_SRC).map(([n,s])=>new FontFace(n,`url(${s})`,{weight:n==='Inter'?'100 900':n==='Archivo'?'800':'400',style:n==='Serif'?'italic':'normal'}).load().then(x=>document.fonts.add(x))),logo.decode()])
    .then(()=>{window.seek=x=>{playing=false;paint(x)};window.DUR=dur;paint(0);requestAnimationFrame(loop)});
}
