reel({dur:13,fields:{line1:'Describe the shot.',line2:'Trinity directs it.',camera:'Slow push in, 35 mm',light:'One warm window, deep shadow',move:'Rise past the rooftops',closer1:'Your idea,',closer2:'directed.',keyword:'ICON'},draw(t,f){
  stage(t,{floor:1500});
  const city=(k,cam)=>{g.save();g.beginPath();g.roundRect(60,620,960,1000,36);g.clip();
    const s=g.createLinearGradient(0,620,0,1620);s.addColorStop(0,'#050a1c');s.addColorStop(1,'#3a1d10');g.fillStyle=s;g.fillRect(60,620,960,1000);
    glow(780,800,260,'#ffd9a8',.5);g.fillStyle='#fbe9cf';g.beginPath();g.arc(780,800,54,0,7);g.fill();
    [[.35,'#14182e',980],[.65,'#0b0d1a',1150],[1,'#030308',1320]].forEach(([d,col,base],l)=>{for(let i=0;i<11;i++){const w=90+rnd(i+l*20)*90,x=((i*135-cam*220*d+rnd(i*5+l)*40)%1400+1400)%1400-160,top=base-rnd(i+l*9)*280+cam*90*d;
      g.fillStyle=col;g.fillRect(x,top,w,1700-top);g.fillStyle=`rgba(255,190,110,${.25+l*.25})`;for(let r=0;r<12;r++)for(let c=0;c<3;c++)if(rnd(i*31+r*7+c+l)>.62)g.fillRect(x+14+c*(w-28)/3,top+22+r*42,14,20)}});
    g.restore()};
  // original mascot: a small lantern-eyed orb that carries the Trinity mark
  const orb=(x,y,r)=>{glow(x,y,r*2.4,C.orange,.28);const b=g.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);b.addColorStop(0,'#55504b');b.addColorStop(1,'#0b0b0b');g.fillStyle=b;g.beginPath();g.arc(x,y,r,0,7);g.fill();
    const blink=(t%3.1)<.12?.12:1;g.fillStyle=C.white;[-1,1].forEach(s=>{g.beginPath();g.ellipse(x+s*r*.32,y-r*.05,r*.11,r*.17*blink,0,0,7);g.fill()});
    mark(x,y-r*1.6+Math.sin(t*2)*8,r*1.1)};
  if(t<3.6){g.save();g.globalAlpha=1-seg(t,3.2,3.6);
    title([f.line1,f.line2],380,t,.2,{size:98,accent:1});
    const drop=back(seg(t,.4,1.5));g.save();g.translate(W/2,1430);g.scale(1,.28);glow(0,0,420,'#000',1);g.restore();
    orb(W/2+Math.sin(t*1.3)*40,lerp(500,1150,drop)+Math.sin(t*3)*14,190);g.restore()}
  else if(t<7.4){g.save();g.globalAlpha=seg(t,3.6,4)*(1-seg(t,7,7.4));
    title(['The shot sheet'],330,t,3.7,{size:90});
    [['Camera',f.camera],['Light',f.light],['Move',f.move]].forEach(([a,b],i)=>{const s=4.1+i*.8,k=ease(seg(t,s,s+.5)),y=470+i*250;g.save();g.globalAlpha*=k;g.translate((i%2?1:-1)*(1-k)*500,0);
      rr(90,y,900,215,30,C.graphite,'#ffffff1c');text(a,140,y+72,{size:34,align:'left',color:C.orange,weight:800});
      const typed=b.slice(0,Math.ceil(b.length*seg(t,s+.25,s+1)));text(typed+(t<s+1?'|':''),140,y+150,{size:48,align:'left',weight:600,max:800});g.restore()});
    orb(820+Math.sin(t*2)*20,1500,110);g.restore()}
  else{g.save();g.globalAlpha=seg(t,7.4,8)*(1-seg(t,10.4,10.8));
    const cam=ease(seg(t,7.4,10.8));title(['Action.'],420,t,7.6,{size:150});city(1,cam);
    rr(60,620,960,1000,36,null,'#ffffff30');orb(lerp(220,700,cam),lerp(1420,980,cam)+Math.sin(t*3)*16,90);
    text(f.move,W/2,1720,{size:40,color:C.smoke});g.restore()}
  endCard(t,10.8,f);
}});
