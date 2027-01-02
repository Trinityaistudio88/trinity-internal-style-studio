reel({dur:13,fields:{line1:'Five tools.',line2:'One studio.',tool1:'Research',tool2:'Brand Brain',tool3:'Storyboard',tool4:'Quality gate',tool5:'Your approval',closer1:'Plug in',closer2:'the system.',keyword:'MAP'},draw(t,f){
  stage(t,{floor:1480});
  const why=['Finds what is breaking out','Keeps your voice and rules','Plans every frame first','Checks before anything ships','Nothing posts without you'];
  const icon=(i,x,y)=>{g.save();g.translate(x,y);g.strokeStyle=C.orange;g.lineWidth=7;g.lineCap='round';g.beginPath();
    if(i===0){g.arc(-6,-6,24,0,7);g.moveTo(12,12);g.lineTo(32,32)}if(i===1){for(let a=0;a<3;a++){g.moveTo(Math.cos(a*2.09)*30+16,Math.sin(a*2.09)*30);g.arc(Math.cos(a*2.09)*14,Math.sin(a*2.09)*14,16,0,7)}}
    if(i===2){for(const[a,b]of[[-34,-30],[4,-30],[-34,6],[4,6]])g.rect(a,b,30,24)}if(i===3){g.moveTo(0,-34);g.lineTo(30,-20);g.lineTo(24,18);g.lineTo(0,34);g.lineTo(-24,18);g.lineTo(-30,-20);g.closePath();g.moveTo(-12,0);g.lineTo(-2,10);g.lineTo(16,-12)}
    if(i===4){g.arc(0,0,32,0,7);g.moveTo(-14,0);g.lineTo(-3,12);g.lineTo(18,-12)}g.stroke();g.restore()};
  const fade=1-seg(t,9.8,10.3);g.save();g.globalAlpha=fade;
  title([f.line1,f.line2],340,t,.15,{size:112,accent:1});
  const spot=Math.min(4,Math.floor((t-2.2)/1.35));
  // dock
  const dk=ease(seg(t,.6,1.4));g.save();g.translate(0,(1-dk)*600+110);
  rr(50,1390,980,190,40,C.graphite,'#ffffff26',3);mark(150,1486,110);text('TRINITY STUDIO',590,1478,{size:52,fam:'Archivo'});
  const n=Array.from({length:5},(_,i)=>t>2.9+i*1.35).filter(Boolean).length;text(n+' of 5 connected',590,1538,{size:32,color:n===5?C.orange:C.smoke,weight:600});g.restore();
  for(const i of [0,1,2,3,4].sort((a,b)=>(a===spot)-(b===spot))){const s=2.2+i*1.35,go=ease(seg(t,s+.7,s+1.15)),rise=back(seg(t,1+i*.12,1.7+i*.12));if(!rise)continue;
    const sx=140+i*200,focus=seg(t,s,s+.35)*(1-seg(t,s+.7,s+1.15));
    const x=lerp(lerp(sx,W/2,ease(focus)),sx,go),y=lerp(lerp(760,830,ease(focus)),1400,go)+(1-rise)*900+(go?0:Math.sin(t*2+i)*12),sc=1+focus*1.5;
    g.save();g.translate(x,y);g.scale(sc,sc);if(focus>.5)glow(0,0,200,C.orange,.25);rr(-82,-96,164,192,26,'#101010',go===1?C.orange:'#ffffff33',3);icon(i,0,-22);text(f['tool'+(i+1)],0,64,{size:23,weight:800,max:146});g.restore()}
  if(spot>=0&&t<9.8){const s=2.2+spot*1.35;g.save();g.globalAlpha*=1-seg(t,s+.65,s+.85);title([f['tool'+(spot+1)]],1170,t,s,{size:84});text(why[spot],W/2,1235,{size:38,color:C.smoke,alpha:seg(t,s+.2,s+.5)});g.restore()}
  g.restore();endCard(t,10.2,f);
}});
