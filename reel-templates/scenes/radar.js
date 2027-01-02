reel({dur:14,fields:{line1:'Trinity watches',line2:'every competitor.',breakdown:'It breaks down why.',board:'Your morning idea board.',closer1:'Study the winners.',closer2:'Never copy them.',keyword:'MAP'},draw(t,f){
  stage(t,{floor:1560});
  const hooks=['I quit editing','3 apps I use','My $0 setup','Stop posting this','Day 1 in public','This one prompt','Founder morning','Why reels flop','Before and after'],win=[0,3,5];
  const card=(x,y,w,h,i,hot,a=1)=>{g.save();g.globalAlpha*=a;rr(x,y,w,h,24,hot?'#241409':C.graphite,hot?C.orange:'#ffffff1c',hot?4:2);
    text(hooks[i],x+w/2,y+h/2,{size:32,weight:700,max:w-30});text('@sample_creator',x+18,y+h-24,{size:21,align:'left',color:C.smoke});
    if(hot){rr(x+w-118,y+16,100,46,23,C.orange);text((18.6-i*1.7).toFixed(1)+'x',x+w-68,y+49,{size:27,fam:'Archivo',color:C.black})}g.restore()};
  if(t<4.4){const out=seg(t,4,4.4);g.save();g.globalAlpha=1-out;
    title([f.line1,f.line2],330,t,.15,{size:96,accent:1});
    const z=lerp(1.12,1,ease(seg(t,0,3)));g.translate(W/2,1080);g.scale(z,z);g.translate(-W/2,-1080);
    for(let i=0;i<9;i++){const k=back(seg(t,.5+i*.09,1.1+i*.09)),x=75+(i%3)*315,y=590+Math.floor(i/3)*345,hot=win.includes(i)&&t>2.2+win.indexOf(i)*.35;
      if(k)card(x,y+(1-k)*220,300,325,i,hot,clamp(k)*(t>2.2&&!win.includes(i)?lerp(1,.35,seg(t,2.2,3)):1))}
    const sy=lerp(560,1640,seg(t,1.3,2.7));if(t>1.3&&t<2.7){const s=g.createLinearGradient(0,sy-90,0,sy);s.addColorStop(0,'transparent');s.addColorStop(1,'rgba(255,106,0,.45)');g.fillStyle=s;g.fillRect(60,sy-90,960,90)}
    g.restore()}
  else if(t<7.6){g.save();g.globalAlpha=seg(t,4.4,4.8)*(1-seg(t,7.2,7.6));
    title([f.breakdown],340,t,4.5,{size:84});
    panel('win',440,700,p=>{const old=g;p.fillStyle='#241409';p.beginPath();p.roundRect(0,0,440,700,34);p.fill();p.strokeStyle=C.orange;p.lineWidth=6;p.stroke();p.fillStyle=C.white;p.textAlign='center';p.font='800 50px Archivo';p.fillText(hooks[0],220,340,390);p.fillStyle=C.orange;p.font='800 74px Archivo';p.fillText('18.6x',220,560)},W/2,840,lerp(-.7,.22,ease(seg(t,4.5,6))),1,1,false);
    [['Hook','Bold claim in the first second',.94],['Format','Talking head, fast captions',.78],['Topic','Saving hours of editing',.86]].forEach((r,i)=>{const k=ease(seg(t,5.4+i*.35,6+i*.35)),y=1250+i*150;g.save();g.globalAlpha*=k;g.translate((1-k)*200,0);
      rr(100,y,880,128,24,C.graphite,'#ffffff1c');text(r[0],135,y+54,{size:28,align:'left',color:C.orange,weight:800});text(r[1],135,y+96,{size:36,align:'left',weight:600});
      g.fillStyle='#ffffff14';g.fillRect(760,y+62,180,10);g.fillStyle=C.orange;g.fillRect(760,y+62,180*r[2]*k,10);g.restore()});
    g.restore()}
  else{g.save();g.globalAlpha=seg(t,7.6,8)*(1-seg(t,10.6,11));
    title([f.board],340,t,7.7,{size:74});
    rr(70,480,940,1000,36,C.graphite,'#ffffff1c');text('Idea board (sample)',120,560,{size:34,align:'left',weight:800});
    ['Bold claim, then proof','Founder morning routine','Building in public, day 1','Tool stack in 20 seconds','The before and after'].forEach((s,i)=>{const k=ease(seg(t,8.1+i*.22,8.7+i*.22)),y=620+i*165;g.save();g.globalAlpha*=k;g.translate(0,(1-k)*90);
      rr(105,y,870,140,22,i?'#0d0d0d':'#241409',i?'#ffffff12':C.orange);text(String(i+1),160,y+88,{size:54,fam:'Archivo',color:i?C.smoke:C.orange});text(s,220,y+84,{size:38,align:'left',weight:600,max:580});
      text((9.8-i*1.6).toFixed(1)+'x',940,y+84,{size:36,align:'right',fam:'Archivo',color:i?C.smoke:C.orange});g.restore()});
    g.restore()}
  endCard(t,11,f);
}});
