reel({dur:12,fields:{line1:'People scroll.',line2:'Make them stop.',card1:'We design it.',card2:'Then it moves.',card3:'Reels',card4:'Carousels',card5:'Websites',card6:'Launches',closer1:'Got an idea?',closer2:'Send it over.',keyword:'ICON'},draw(t,f){
  stage(t,{floor:1500,light:.8});
  const fade=1-seg(t,8.8,9.3);g.save();g.globalAlpha=fade;
  title([f.line1,f.line2],300,t,.2,{size:104,accent:1});
  const k=ease(seg(t,.4,2)),turn=t*.62+ease(seg(t,6.5,8.8))*2.6,cards=[];
  for(let i=0;i<6;i++){const a=turn+i*Math.PI/3;cards.push({i,x:W/2+Math.sin(a)*430*k,z:Math.cos(a),a})}
  const hub=()=>{glow(W/2,740,330,C.orange,.2);g.beginPath();g.arc(W/2,740,168,0,7);g.fillStyle='#0b0b0b';g.fill();g.lineWidth=9;g.strokeStyle=C.orange;g.beginPath();g.arc(W/2,740,168,-1.57,-1.57+6.283*ease(seg(t,.6,2.2)));g.stroke();mark(W/2,740,240*back(seg(t,.8,1.8)),1)};
  let hubDone=false;
  cards.sort((a,b)=>a.z-b.z).forEach(c=>{if(!hubDone&&c.z>0){hub();hubDone=true}
    const paint=p=>{const gr=p.createLinearGradient(0,0,340,440);gr.addColorStop(0,c.i%2?'#2b2926':'#3a1d08');gr.addColorStop(1,'#0a0a0a');p.fillStyle=gr;p.beginPath();p.roundRect(0,0,340,440,30);p.fill();p.strokeStyle='#ffffff44';p.lineWidth=3;p.stroke();
      p.save();p.translate(170,165);p.strokeStyle=c.i%2?C.white:C.orange;p.lineWidth=8;for(let j=0;j<3;j++){p.beginPath();if(c.i%3===0)p.arc(0,0,35+j*30,t+j,t+j+4.5);if(c.i%3===1)p.rect(-90+j*64,50,44,-60-Math.abs(Math.sin(t*2+j))*90);if(c.i%3===2)p.ellipse(0,0,100,40,j*1.05+t*.5,0,7);p.stroke()}p.restore();
      p.fillStyle=C.white;p.textAlign='center';p.font='800 38px Archivo';p.fillText(f['card'+(c.i+1)],170,372,300)};
    panel('o'+c.i,340,440,paint,c.x,1150+c.z*110*k+(1-k)*(c.i%2?-900:900),-Math.sin(c.a)*.75,.72+(c.z+1)*.22,fade*(.45+(c.z+1)*.275),c.z>.2)});
  if(!hubDone)hub();
  g.restore();endCard(t,9.2,f);
}});
