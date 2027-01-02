reel({dur:13,fields:{line1:'One screen',line2:'runs the studio.',caption1:'Every post, one calendar.',caption2:'Every gate, visible.',caption3:'Nothing ships without you.',closer1:'Run it like',closer2:'a director.',keyword:'MAP'},draw(t,f){
  stage(t,{floor:1440,light:.65});
  const dash=p=>{const old=p,w=980,h=620,box=(x,y,bw,bh,c='#1d1d1d',r=18)=>{p.fillStyle=c;p.beginPath();p.roundRect(x,y,bw,bh,r);p.fill()},tx=(s,x,y,sz,c=C.white,wt=600)=>{p.fillStyle=c;p.font=`${wt} ${sz}px Inter`;p.textAlign='left';p.fillText(s,x,y)};
    box(0,0,w,h,'#0d0d0d',30);box(20,18,w-40,58);['Home','Calendar','Boards','Approvals'].forEach((s,i)=>{if(i===Math.min(3,Math.floor(t/2.6)))box(200+i*170,26,150,42,C.orange,21);tx(s,230+i*170,54,22,i===Math.min(3,Math.floor(t/2.6))?'#000':C.smoke,800)});
    tx('Trinity',40,55,26,C.white,800);tx('Good morning, Dani',24,132,36,C.white,800);
    box(24,160,300,200);tx('Posts this week (sample)',44,196,19,C.smoke);tx(String(Math.round(12*ease(seg(t,1,3)))),44,300,90,C.white,800);
    box(344,160,612,200);tx('Reach (sample)',364,196,19,C.smoke);p.strokeStyle=C.orange;p.lineWidth=5;p.beginPath();const k=seg(t,1.4,4.5);for(let i=0;i<=40*k;i++){const x=370+i*14,y=330-i*2.6-Math.sin(i*.7)*18;i?p.lineTo(x,y):p.moveTo(x,y)}p.stroke();
    for(let d=0;d<7;d++){const x=24+d*135;box(x,382,122,214);tx(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][d],x+14,414,19,C.smoke);if(d%2===0){const a=seg(t,2.5+d*.25,3+d*.25);p.globalAlpha=a;box(x+8,428,106,150,d===4?C.orange:'#33302c',12);tx(d===6?'Carousel':'Reel',x+20,556,18,d===4?'#000':C.white,800);p.globalAlpha=1}}};
  const fade=1-seg(t,9.8,10.3);g.save();g.globalAlpha=fade;
  title([f.line1,f.line2],340,t,.2,{size:112,accent:1});
  const open=ease(seg(t,.4,1.8)),zoom=ease(seg(t,4.2,5.4))-ease(seg(t,8.4,9.6)),rot=lerp(-.55,0,open)+Math.sin(t*.5)*.08*(1-zoom),sc=lerp(.8,1,open)*lerp(1,1.1,zoom);
  const px=W/2+lerp(0,Math.sin((t-4.2)*.8)*60,zoom);
  panel('dash',980,620,dash,px,1000,rot,sc,open,false);
  g.globalAlpha=fade*open*(1-zoom);g.fillStyle='#2a2927';g.beginPath();g.moveTo(40,1322);g.lineTo(1040,1322);g.lineTo(1070,1366);g.lineTo(10,1366);g.closePath();g.fill();rr(440,1326,200,14,7,'#111');g.globalAlpha=fade;
  [[f.caption1,2.4,4.8],[f.caption2,5,7.4],[f.caption3,7.6,9.8]].forEach(([s,a,b])=>{if(t>=a&&t<b){g.save();g.globalAlpha=fade*(1-seg(t,b-.25,b));title([s],1600,t,a,{size:62});g.restore()}});
  g.restore();endCard(t,10.2,f);
}});
