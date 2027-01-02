reel({dur:13,fields:{product1:'Ember',product2:'Crunch',detail:'Smoked chilli bites, 90 g',price:'$5.50',line1:'Your product',line2:'deserves a stage.',closer1:'Ordinary products.',closer2:'Impossible to ignore.',keyword:'ICON'},draw(t,f){
  stage(t,{floor:1500});
  const leaf=(x,y,s,a,al)=>{g.save();g.translate(x,y);g.rotate(a);g.globalAlpha*=al;g.fillStyle=rnd(s)>.5?'#b3260f':'#d9480f';g.beginPath();g.moveTo(-s,0);g.quadraticCurveTo(0,-s*.55,s,-s*.1);g.quadraticCurveTo(0,s*.45,-s,0);g.fill();g.strokeStyle='#2f5d2a';g.lineWidth=s*.14;g.beginPath();g.moveTo(-s,0);g.lineTo(-s*1.3,-s*.25);g.stroke();g.restore()};
  const jar=(x,y,s,a)=>{g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);
    rr(-170,-250,340,520,70,'rgba(244,243,239,.1)','rgba(244,243,239,.4)',4);
    g.save();g.beginPath();g.roundRect(-158,-200,316,458,60);g.clip();for(let i=0;i<110;i++){g.fillStyle=['#8a2f0d','#c2530f','#e08a2c'][i%3];g.beginPath();g.ellipse(-150+rnd(i)*300,-130+rnd(i+50)*380,34,26,rnd(i+9)*3,0,7);g.fill()}g.restore();
    rr(-150,-305,300,72,18,'#1a1a1a','#ffffff33');rr(-170,-90,340,220,8,C.white);text(f.product1.toUpperCase(),0,0,{size:76,fam:'Archivo',color:C.black,max:300});text(f.product2.toUpperCase(),0,80,{size:76,fam:'Archivo',color:'#b3260f',max:300});
    const sh=g.createLinearGradient(-170,0,170,0);sh.addColorStop(0,'rgba(0,0,0,.45)');sh.addColorStop(.22,'rgba(255,255,255,.28)');sh.addColorStop(.4,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(0,0,0,.5)');rr(-170,-250,340,520,70,sh);g.restore()};
  const fade=1-seg(t,9.8,10.3);g.save();g.globalAlpha=fade;
  if(t<4){g.save();g.globalAlpha*=1-seg(t,3.6,4);title([f.line1,f.line2],330,t,.2,{size:100,accent:1});
    glow(W/2,1030,620,'#b3260f',.45);for(let i=0;i<16;i++){const a=i*.9+t*.5,r=330+rnd(i)*200,k=ease(seg(t,.8,2));leaf(W/2+Math.cos(a)*r*k,1030+Math.sin(a)*r*.75*k,22+rnd(i+2)*34,a+t,k)}
    const d=seg(t,.3,1.2);jar(W/2,lerp(-400,1040,back(d))+Math.sin(t*2)*12,1.25,Math.sin(t*1.4)*.07+(1-d)*.6);g.restore()}
  else{const k=ease(seg(t,4,5.2));g.save();g.globalAlpha*=seg(t,4,4.4);
    title(['The app around it'],270,t,4.2,{size:72});
    g.save();g.translate(0,(1-k)*500);rr(190,360,700,1290,90,'#0b0b0b','#ffffff40',5);rr(220,395,640,760,60,'#3d1008');
    glow(540,700,380,'#d9480f',.5);for(let i=0;i<7;i++)leaf(320+rnd(i+30)*440,500+rnd(i+60)*420+Math.sin(t*2+i)*18,24+rnd(i)*22,i+t*.6,1);
    jar(540,720,.75,Math.sin(t*1.5)*.12);text(f.detail,540,1020,{size:38,weight:800,max:580});
    rr(430,1050,220,72,36,C.white);text(f.price,540,1100,{size:40,fam:'Archivo',color:C.black,max:200});
    const tap=seg(t,6.6,6.9)*(1-seg(t,6.9,7.2));rr(240+tap*8,1195+tap*4,600-tap*16,110-tap*8,55,C.orange);text(t>6.9?'Added to bundle':'Add product',540,1265,{size:40,fam:'Archivo',color:C.black});
    [['New order','2 items, paid',7.3],['New review','5 out of 5',8]].forEach(([a,b,s],i)=>{const q=back(seg(t,s,s+.6));if(!q)return;const x=240+i*310;g.save();g.translate(x+145,1440);g.scale(q,q);rr(-145,-95,290,210,30,C.graphite,'#ffffff22');text(a,0,-20,{size:34,weight:800});text(b,0,32,{size:28,color:C.smoke});text('sample',0,84,{size:22,color:C.smoke});g.restore()});
    g.restore();g.restore()}
  g.restore();endCard(t,10.2,f);
}});
