import { buildings, trees, RAIL_Z } from '../sim/city.js';
import { rng } from '../sim/rng.js';

export function yards(ctx) {
  const rand=rng(928),pick=colors=>colors[Math.floor(rand()*colors.length)];
  function patch(x,z,width,depth,ink) {
    ctx.fillStyle=ink;
    ctx.beginPath();
    for(let index=0;index<9;index++) {
      const angle=index*Math.PI*2/9,scale=.65+rand()*.52;
      ctx.lineTo(x+Math.cos(angle)*width*scale,z+Math.sin(angle)*depth*scale);
    }
    ctx.fill();
  }
  function rect(x,z,width,depth,ink) {
    ctx.fillStyle=ink;ctx.fillRect(x,z,width,depth);
  }
  function grit(count,width,depth,palette) {
    for(let index=0;index<count;index++) rect((rand()-.5)*width,(rand()-.5)*depth,.19+rand()*.52,.12+rand()*.22,pick(palette));
  }
  for(let index=0;index<2600;index++) {
    const x=rand()*680-340,z=rand()*580-290;
    const grass=index%3!==0;
    patch(x,z,4+rand()*12,2+rand()*8,grass?pick(['#849a468c','#aca74baa','#96a3448f']):'#ecb967af');
    patch(x+1,z,5,2,grass?'#737d3952':'#bd6b3e52');
    for(let tuft=0;tuft<7;tuft++) {
      const left=x+rand()*8-4,top=z+rand()*4-2;
      rect(left,top,.23+rand()*.52,.25,grass?'#697134a6':'#94433277');
      rect(left+.14,top-.18,.35,.23,'#ffe08b9c');
    }
  }
  for(const {x,z,w,d,kind,heading,seed} of buildings) {
    ctx.save();ctx.translate(x,z);ctx.rotate(-heading);
    const side=w/2,back=-d/2,front=d/2;
    if(kind==='villa'||kind==='house'||kind==='tuckshop') {
      const garden=kind==='villa';
      patch(0,0,side+7,front+7,garden?'#91a24e':'#e9a761');
      patch(1,front,4.5,4,'#d98651');
      rect(-1.12,front,2.24,9,'#f1bf7d');
      if(garden) for(let tile=0;tile<9;tile++) rect(-.87,front+tile+.1,1.74,.78,'#c39276');
      const rows=seed%3+2;
      for(let row=0;row<rows;row++) {
        const line=back-1.66-row*.94;
        rect(-side+.45,line,w*.61,.78,'#9a593d');
        for(let col=1;col<w*.61;col+=.75) {
          rect(col-side,line+.15,.59,.54,'#50643e');
          rect(col-side+.14,line+.08,.38,.34,rand()>.12?'#93b348':'#f68941');
        }
      }
      for(const offset of [-.85,.85]) rect(side+2+offset,back-2,.53,d+10,'#a658355c');
    } else {
      const shed=kind==='warehouse'||kind==='workshop';
      const width=w+4.4,depth=d+10.6;
      rect(-width/2,back-6.6,width,depth,'#957463');
      for(let left=-width/2;left<width/2;left+=3.6) for(let top=back-6.6;top<front+4;top+=3.6) {
        rect(left+.08,top+.08,Math.min(3.45,width/2-left),Math.min(3.45,front+4-top),pick(['#b69784','#bda08b','#b99a84','#b69986']));
      }
      rect(-side-.6,back-.6,w+1.2,d+1.2,'#67455780');
      rect(-side,front+.68,w,.29,'#edc482');
      for(let left=-side;left<side;left+=1.6) rect(left,front+.68,.77,.29,'#684652');
      rect(-side,back-5.88,w,5.2,shed?'#7d6662':'#867477');
      if(shed) {
        ctx.save();ctx.transform(1,0,-.53,1,0,0);
        for(let stripe=-side;stripe<side-3;stripe+=1.6) rect(stripe+(back-.7)*.53,back-5.72,.48,5,'#ffc258ab');
        ctx.restore();
      } else {
        const bays=Math.floor(w/3);
        for(let bay=0;bay<=bays;bay++) rect(-side+bay*w/bays-.11,back-5.77,.22,4.9,'#ffe4aede');
        rect(-side,back-1.08,w,.24,'#ffe4aede');
      }
      for(let mark=0;mark<6;mark++) patch(rand()*w-side,back-1.4-4*rand(),.3+rand(),rand()*.73,'#432f493d');
      rect(side+.61,front-2.1,.82,1.58,'#483d4c');
      for(let bar=0;bar<5;bar++) rect(side+.61,front-2+bar*.3,.82,.13,'#9c7d73');
      grit(85,width,depth,['#412f441d','#ffdb9e38']);
    }
    ctx.restore();
  }
  for(const tree of trees) {
    patch(tree.x,tree.z,2.5,2.3,'#69513699');
    for(let leaf=0;leaf<12;leaf++) rect(tree.x+rand()*5-2.5,tree.z+rand()*5-2.5,.31,.26,pick(['#dba139','#ea8244','#a7a843']));
  }
  ctx.save();ctx.translate(0,RAIL_Z);
  rect(-350,-3.2,700,6.4,'#936755');
  rect(-350,-2.2,700,4.4,'#6d5761');
  for(const side of [-1,1]) rect(-350,side*4.52,700,1.1,'#edb574');
  grit(10800,700,6.9,['#52435394','#eaa874a8','#d6ad8a8c','#2e2c4257']);
  ctx.restore();
}
