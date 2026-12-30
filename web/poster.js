import { rng } from '../sim/rng.js';

export function workshop(ctx,width,height) {
  const portrait=width<height;
  const unit=portrait?width/935:height/900;
  const center=width*(portrait?.5:.264), floor=height*(portrait?.228:.598);
  ctx.setTransform(unit,0,0,unit,center,floor);
  function rect(color,x,y,w,h) {
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  }
  const wall=ctx.createLinearGradient(0,-430,0,0);
  wall.addColorStop(0,'#28304b');wall.addColorStop(1,'#74566a');
  rect('#161a31',-1800,-1800,4800,3700);
  rect(wall,-1800,-495,4800,495);
  for(let row=-490;row<0;row+=31) {
    rect('#211f3659',-1800,row,4800,2);
    for(let x=-544+(row%2)*46;x<950;x+=92)rect('#1e1c3338',x,row,2,31);
  }
  const light=ctx.createLinearGradient(0,-341,0,-161);
  light.addColorStop(0,'#a1c6cc');light.addColorStop(1,'#ffba75');
  for(const side of [-1,1]) {
    const x=side*289;
    rect('#181b37',x-131,-369,262,207);
    for(let row=0;row<3;row++) for(let pane=0;pane<5;pane++) rect(light,x-123+pane*50,-359+row*65,46,58);
    rect('#171b31',x-139,-164,278,14);
    const post=side*434;
    rect('#1a1c35',post-24,-525,48,525);
    rect('#963f3f',post-19,-474,38,468);
    rect('#f0643f',post-19,-474,6,468);
    for(let index=0;index<9;index++) {
      ctx.save();ctx.translate(post-19,-327+34*index);ctx.transform(1,-.6,0,1,0,0);
      rect('#ffaf30',0,0,38,17);rect('#28233c',0,17,38,17);ctx.restore();
    }
    for(const dx of [-86,86])rect('#18182e',side*221+dx,-650,4,240);
    rect('#12162e',side*221-110,-420,220,20);
    ctx.shadowColor='#ffe399';ctx.shadowBlur=unit*42;
    rect('#fff8c8',side*221-105,-400,210,9);
    ctx.shadowBlur=0;
  }
  rect('#15182c',-1800,-493,4800,30);
  rect('#ff9039',-1800,-116,4800,8);
  rect('#29283e',-1800,-103,4800,96);
  rect('#10142c',-156,-349,312,126);
  rect('#1c3651',-149,-342,298,112);
  ctx.textAlign='center';ctx.font='italic 900 86px "Barlow Condensed"';
  ctx.fillStyle='#ffbf33';ctx.fillText('BAY  14',0,-259);
  const ground=ctx.createLinearGradient(0,0,0,325);
  ground.addColorStop(0,'#876473');ground.addColorStop(.58,'#50425c');ground.addColorStop(1,'#26253e');
  rect(ground,-1800,0,4800,2000);
  rect('#29283c',-1800,-9,4800,16);
  for(let index=-7;index<8;index++) {
    ctx.save();ctx.transform(1,0,index*.4,1,0,0);rect('#281f3940',index*138,0,3,1160);ctx.restore();
  }
  for(const y of [32,92,198,377,650]) rect('#1a1c345e',-1800,y,4800,3);
  for(const y of [216,240]) rect('#faaa38',-1800,y,4800,y===216?11:4);
  rect('#26314b',-399,-134,157,158);
  rect('#dd4735',-395,-127,150,134);
  for(let y=-116;y<0;y+=27){rect('#732f44',-391,y,142,6);rect('#edc794',-365,y,90,4);}
  for(let index=0;index<4;index++){
    rect('#17192f',291,-123+index*36,130,34);
    rect('#37354b',294,-118+index*36,125,7);
  }
}

export function poster(ctx, width, height) {
  const rand = rng(44), portrait = width < height;
  const scale = height / 900, right = width / scale, center = right * (portrait ? .59 : .732);
  const horizon = portrait ? 458 : 568;
  ctx.setTransform(scale,0,0,scale,0,0);
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  function path(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fill();
  }
  function disc(color, x, y, radius) {
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function line(color, x, y, tx, ty, size) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(tx,ty);
    ctx.stroke();
  }
  const sky = ctx.createLinearGradient(0,0,0,horizon);
  for (const [at,color] of [[0,'#168cb2'],[.26,'#52c6d6'],[.53,'#ffdea0'],[.78,'#ffa75e'],[1,'#f66349']]) sky.addColorStop(at,color);
  rect(sky,0,0,right,900);
  const sunX = center + right*.065, sunY = portrait ? 348 : 278;
  const glow = ctx.createRadialGradient(sunX,sunY,90,sunX,sunY,418);
  glow.addColorStop(0,'#fff8ac');
  glow.addColorStop(.58,'#ffcf5977');
  glow.addColorStop(1,'#ff944500');
  rect(glow,0,0,right,horizon);
  disc('#fff6bb',sunX,sunY,portrait?111:173);
  for (let index = 0; index < 28; index++) {
    const x = rand()*right, y = 47+rand()*308, size = 18+rand()*100;
    path('#ffebbfaa',[x-size,y],[x-10,y-3],[x+size*.17,y-size*.1],[x+size,y-13],[x+size*.21,y]);
  }
  function skyline(start, end, floor, factor, dark, light, windows) {
    for (let x=start; x < end;) {
      const w = (18+rand()*56)*factor, h = (42+rand()*173)*factor, y = floor-h;
      const side = x < sunX ? .71 : .24;
      rect(dark,x,y,w,h);
      rect(light,x+w*side,y,w*(1-side),h);
      rect(dark,x+w*.17,y-7,w*.5,8);
      if (rand()>.68) rect(dark,x+w*.29,y-43,2,45);
      for (let row=y+7;row<floor;row+=10*factor) {
        if (rand()>.22) rect(windows,x+3,row,w*side-4,3*factor);
      }
      x+=w+rand()*6;
    }
  }
  skyline(0,right,horizon,.98,'#d67962','#ffc273','#f58c55');
  skyline(0,right,horizon+13,1.12,'#895371','#e67e58','#b35b5c');
  const tower = center-(portrait?135:192);
  path('#63496d',[tower-15,horizon],[tower-5,208],[tower+5,208],[tower+12,horizon]);
  rect('#654870',tower-2,113,4,114);
  rect('#e87750',tower-2,134,4,15);
  for (const [y,w] of [[205,41],[213,53],[225,35],[185,19]]) rect('#664669',tower-w/2,y,w,7);
  skyline(0,right*.54,horizon+26,1.63,'#333051','#9b5064','#5f4668');
  skyline(right*.9,right,horizon+35,1.29,'#44365b','#9c5363','#714463');
  function acacia(x, y, size, dark, lit) {
    const top = y-size;
    path(dark,[x-17,y],[x-4,top+40],[x+5,top+43],[x+14,y]);
    for(let index=0;index<13;index++) {
      const dx = (rand()-.5)*size*1.86, dy = top+Math.abs(dx)*.22+rand()*23;
      line(dark,x,y-size*.51,x+dx,dy,5);
      for(let leaf=0;leaf<16;leaf++) {
        const px=x+dx+(rand()-.5)*size*.52, py=dy-rand()*25;
        disc(lit,px,py-6,13);
        disc(dark,px,py+3,15);
      }
    }
  }
  acacia(right-35,horizon,portrait?120:226,'#242d46','#ba5356');
  acacia(center-right*.29,horizon,156,'#39314e','#ce5961');
  for (const [x,y] of [[right-53,84],[right*.545,328],[right*.35,186]]) {
    rect('#312a48',x-5,y,10,horizon-y+10);
    for(const delta of [14,43]) {
      rect('#312a48',x-38,y+delta,76,6);
      for(const offset of [-31,-12,13,31]) rect('#312a48',x+offset,y+delta-8,4,9);
    }
  }
  for (const offset of [-31,-12,31]) {
    ctx.beginPath();
    ctx.moveTo(right+22,42);
    ctx.lineTo(right-53+offset,92);
    ctx.quadraticCurveTo(right*.749,343+offset,right*.545+offset,337);
    ctx.quadraticCurveTo(right*.435,346+offset,right*.35+offset,195);
    ctx.lineWidth=2;
    ctx.strokeStyle='#352e4b';
    ctx.stroke();
  }
  for(let index=0;index<9;index++) {
    const x = center+right*(rand()*.22-.15), y=76+rand()*105, size=4+rand()*9;
    path('#593753',[x-size,y-3],[x-4,y-3],[x,y],[x+size*.6,y-7],[x+size,y-7],[x,y+4]);
  }
  rect('#353049',0,horizon-10,right,370);
  const road = ctx.createLinearGradient(0,horizon,0,900);
  road.addColorStop(0,'#fb9c66');road.addColorStop(.5,'#854962');road.addColorStop(1,'#27223e');
  rect(road,0,horizon+13,right,360);
  for(let index=0;index<3700;index++) {
    const x=rand()*right,y=horizon+rand()*360;
    rect(index%4?'#381c401a':'#ffd17b40',x,y,rand()*16,rand()*2);
  }
  for (let index=0;index<16;index++) {
    const y = horizon + rand()*345;
    path('#431e4140',[0,y],[right,y-70],[right,y-64],[0,y+rand()*19]);
  }
  path('#ffa94b',[right*.16,900],[right,743],[right,754],[right*.29,900]);
  path('#ffdd8b',[right*.33,900],[right,757],[right,762],[right*.4,900]);
  path('#ffdd8b',[0,693],[right,594],[right,597],[0,706]);
}
