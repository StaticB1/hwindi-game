import * as THREE from 'three';
import { Batch, half, shadow, canvas, texture } from './shapes.js';
import { SIZE } from '../sim/agents.js';
import { heightAt } from '../sim/city.js';
import { Panels, Sculpt, tint } from './sculpt.js';
import { rng } from '../sim/rng.js';
import { passengerColors, streetLook } from './people.js';

const ink = '#19192c', rubber = '#262337', chrome = '#bbcfdb', white = '#fff5d9', glass = '#20364c';
const yellow = '#ffaf13', orange = '#ff521c', teal = '#04ad9c';
const fleet = ['#d33b32', '#388f99', '#f1e6c8', '#516296', '#f8ac36', '#bad1cd', '#7d435f'];
const wraps=new Map();

function gradient(brush,height,...stops) {
  const fill=brush.createLinearGradient(0,0,0,height);
  stops.forEach((color,index)=>fill.addColorStop(index/(stops.length-1),color));
  return fill;
}

function tile(brush,left,top,width,height,draw) {
  brush.save();brush.translate(left,top);
  brush.beginPath();brush.rect(0,0,width,height);brush.clip();
  draw();brush.restore();
}

function polygon(brush,color,...points) {
  brush.beginPath();
  for(const point of points) brush.lineTo(...point);
  brush.closePath();brush.fillStyle=color;brush.fill();
}

function lettering(brush,text,left,top,size,width,color,outline=0) {
  brush.font=`italic 900 ${size}px "Barlow Condensed",sans-serif`;
  brush.textAlign='center';brush.lineJoin='round';
  if(outline) {
    brush.strokeStyle=ink;brush.lineWidth=outline;
    brush.strokeText(text,left,top,width);
  }
  brush.fillStyle=color;brush.fillText(text,left,top,width);
}

function reflection(brush,width,height,seed,driver=false) {
  const random=rng(seed);
  brush.fillStyle=gradient(brush,height,'#20243e','#487697','#80b5c3','#43546a','#151d37');
  brush.fillRect(0,0,width,height);
  for(let left=-5;left<width;) {
    const roof=height*(.31+random()*.31),span=width*(.03+random()*.09);
    brush.fillStyle='#263555a9';brush.fillRect(left,roof,span,height);
    brush.fillRect(left+span*.22,roof-6,span*.45,7);
    brush.fillStyle='#a8dde351';brush.fillRect(left+3,roof+4,span*.7,2);
    left+=span+2;
  }
  brush.fillStyle='#151d3466';brush.fillRect(0,height*.57,width,height*.43);
  brush.fillStyle='#95e0ed70';brush.fillRect(0,height*.58,width,3);
  for(let left=width*.12;left<width;left+=width*.28) {
    brush.save();brush.translate(left,height*.83);
    brush.fillStyle='#171c32a8';brush.beginPath();brush.roundRect(-height*.108,-height*.18,height*.216,height*.376,12);brush.fill();
    brush.restore();
  }
  if(driver) {
    brush.fillStyle='#172037';brush.beginPath();brush.ellipse(137,141,39,49,0,0,Math.PI*2);brush.fill();
    brush.beginPath();brush.ellipse(136,224,91,55,0,0,Math.PI*2);brush.fill();
    brush.lineWidth=10;brush.strokeStyle='#0e182c';brush.beginPath();brush.arc(132,220,60,Math.PI,Math.PI*2);brush.stroke();
    brush.fillStyle='#845456a6';brush.beginPath();brush.ellipse(137,147,32,34,0,0,Math.PI*2);brush.fill();
    brush.fillStyle='#18233b';brush.fillRect(99,123,76,15);
  }
  for(let index=0;index<4;index++) {
    const left=width*(random()*.28+index*.27),span=height*(random()*.21+.11);
    polygon(brush,'#c7f5ff21',[left,0],[left+span,0],[left+span-height*.53,height],[left-height*.53,height]);
    polygon(brush,'#c7f5ff35',[left+span+6,0],[left+span+12,0],[left+span+12-height*.53,height],[left+span+6-height*.53,height]);
  }
  brush.fillStyle='#1b183841';brush.fillRect(0,0,width,9);
  brush.fillStyle='#def4ea85';brush.fillRect(0,10,width,3);
}

function busPaint(id,name,base,trim) {
  if(wraps.has(id)) return wraps.get(id);
  const hero=id==='sun',fast=id==='fast',accent=hero?teal:fast?'#ffed4f':'#fa9637';
  const size=hero?1024:512,brush=canvas(size,size);
  brush.scale(size/1024,size/1024);
  brush.fillStyle=ink;brush.fillRect(0,0,1024,1024);
  tile(brush,0,0,512,220,()=>{
    reflection(brush,512,220,284,true);
    brush.fillStyle='#191a2c';brush.fillRect(0,0,512,52);
    lettering(brush,name,256,43,52,365,'#ffda49');
    for(const left of [38,459]) {
      brush.fillStyle=trim;brush.fillRect(left,19,18,18);
      brush.fillStyle=white;brush.fillRect(left+4,23,10,10);
    }
  });
  tile(brush,512,0,512,220,()=>{
    reflection(brush,512,220,214);
    brush.fillStyle='#10193466';brush.fillRect(0,0,512,220);
    brush.translate(256,110);brush.rotate(-.065);
    lettering(brush,name,0,12,109,451,trim,18);
    lettering(brush,name,0,5,109,451,'#ffdb42');
    for(const side of [-1,1]) {
      brush.fillStyle=accent;brush.fillRect(side<0?-226:158,46,68,8);
      brush.fillStyle=white;brush.fillRect(side<0?-201:158,58,43,5);
    }
    lettering(brush,hero?'14  •  CITY RUN':fast?'01  •  EXPRESS':'02  •  LOCAL',0,69,42,281,white,6);
  });
  tile(brush,0,224,1024,172,()=>reflection(brush,1024,172,616));
  tile(brush,0,400,1024,172,()=>{
    brush.fillStyle=gradient(brush,172,white,base,base,base,trim);
    brush.fillRect(0,0,1024,172);
    const slope=hero?1:fast?1.45:.77;
    for(const [offset,band,color] of [[0,16,white],[16,34,trim],[50,9,ink],[60,13,accent]]) {
      const row=offset+17;
      brush.fillStyle=color;brush.beginPath();brush.moveTo(0,row+7);
      brush.bezierCurveTo(476,row-21,520,row+106*slope,813,row);
      brush.lineTo(965,row-68);brush.lineTo(965,row-68+band);brush.lineTo(813,row+band);
      brush.bezierCurveTo(520,row+106*slope+band,476,row-21+band,0,row+band+7);brush.fill();
    }
    for(let index=0;index<3;index++) {
      const left=851+index*46;
      polygon(brush,[ink,white,trim][index],[left,105],[left+52,0],[left+82,0],[left+29,105]);
    }
    brush.fillStyle='#fff3bcaf';brush.fillRect(0,6,1024,4);
    brush.fillStyle='#55263450';brush.fillRect(0,153,1024,5);
    const random=rng(425);
    for(let speck=0;speck<1150;speck++) {
      brush.fillStyle=speck%2?'#76384047':'#fff9d660';
      brush.fillRect(1024*random(),172-119*random()**3,1+random()*5,1+random()*1.6);
    }
  });
  tile(brush,0,576,384,160,()=>{
    brush.fillStyle=gradient(brush,160,base,trim,trim,ink);brush.fillRect(0,0,384,160);
    brush.fillStyle=white;brush.beginPath();brush.arc(192,107,66,Math.PI,Math.PI*2);brush.fill();
    for(let ray=0;ray<=14;ray++) {
      brush.save();brush.translate(192,107);brush.rotate(-Math.PI*ray/14);
      polygon(brush,'#fff6c07d',[67,0],[229,-12],[229,12]);brush.restore();
    }
    const random=rng(293);
    for(let left=0;left<384;left+=18) {
      const top=114-random()*Math.abs(left-193)*.39;
      brush.fillStyle=ink;brush.fillRect(left,top,19,140);
      brush.fillRect(left+3,top-6,10,7);
      brush.fillStyle=white;brush.fillRect(left+4,top+6,6,3);
    }
    brush.fillStyle=accent;brush.fillRect(0,129,384,12);
    brush.fillStyle=white;brush.fillRect(0,145,384,6);
    polygon(brush,ink,[173,104],[211,104],[280,160],[102,160]);
    polygon(brush,white,[191,110],[193,110],[199,151],[185,151]);
    lettering(brush,hero?'14':fast?'01':'02',192,101,73,109,ink);
  });
  tile(brush,400,576,200,104,()=>{
    brush.fillStyle=gradient(brush,104,'#95afc7','#fff3ba','#fffefe','#dec19d');brush.fillRect(0,0,200,104);
    for(let rib=0;rib<200;rib+=12) {brush.fillStyle='#9a809c65';brush.fillRect(rib,0,3,104);}
    brush.fillStyle='#fffadc';brush.fillRect(4,41,192,15);
  });
  tile(brush,608,576,304,76,()=>{
    brush.fillStyle='#ffcd33';brush.fillRect(0,0,304,76);
    brush.lineWidth=3;brush.strokeStyle=ink;brush.strokeRect(5,5,294,66);
    lettering(brush,hero?'HWD • 014':fast?'LANE • 1':'EASY • 2',152,60,67,265,ink);
  });
  tile(brush,0,744,512,272,()=>{
    brush.fillStyle=gradient(brush,272,'#136471','#46acac','#25898a','#1b5867');brush.fillRect(0,0,512,272);
    for(let left=-128;left<640;left+=64) {
      for(let row=0;row<6;row++) {
        const top=row*42+35;
        polygon(brush,row%3?'#122a4944':'#fff2be62',[left,top],[left+32,top-22],[left+64,top],[left+64,top+10],[left+32,top-12],[left,top+10]);
      }
    }
    for(let row=0;row<272;row+=4) {brush.fillStyle='#dff7d62e';brush.fillRect(0,row,512,1);}
    brush.setLineDash([8,5]);brush.strokeStyle='#ffc885';brush.lineWidth=3;brush.strokeRect(7,7,498,258);
  });
  const map=texture(brush);
  const material=new THREE.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.26});
  wraps.set(id,material);
  return material;
}

function wheel(model, side, x, z, radius, hero) {
  const ring = (color, diameter, thickness, offset) => model.post(color, side * (x + offset), radius, z, diameter, thickness, diameter, hero ? 16 : 10, 0, half);
  ring(rubber, radius * 2, .25, 0);
  ring(ink, radius * 1.73, .26, 0);
  ring(chrome, radius * 1.2, .27, 0);
  if (hero) {
    ring(ink, radius * 1.02, .28, 0);
    ring('#909cab', radius * .76, .29, 0);
    ring(yellow, radius * .35, .31, 0);
    for (let index = 0; index < 6; index++) {
      const angle = index * Math.PI / 3;
      model.box(white, side * (x + .142), radius + .146 * Math.cos(angle), z + .146 * Math.sin(angle), .02, .116, .041, angle);
    }
  } else {
    ring('#58617b',radius*.79,.292,0);
    ring(chrome,radius*.39,.313,0);
  }
}

function luggage(body,panels) {
  for (const side of [-1, 1]) {
    for (const y of [2.26, 2.43]) body.box(ink, side * .76, y, -.43, .044, .045, 2.75);
    for (const z of [-1.69, -.5, .85]) body.box(ink, side * .76, 2.32, z, .048, .26, .048);
  }
  for (const z of [-1.79, -1.3, -.78, -.29, .22, .49, .94]) body.box(rubber, 0, 2.26, z, 1.54, .05, .055);
  for (const [x, z, width, depth, height, color] of [[0,-1.25,1.4,.93,.49,'#287e85'],[-.31,-.22,.83,1,.64,'#d44522'],[.4,-.3,.56,.8,.49,'#e99139'],[.04,.57,1.32,.58,.38,'#368f9b']]) {
    body.round(color, x, 2.28 + height / 2, z, width, height, depth);
    for (const side of [-1,1]) {
      const strap=x+side*width*.3;
      body.box('#392340',strap,2.29+height/2,z,.055,height+.017,depth+.024);
      body.box('#b87951',strap,2.295+height/2,z,.026,height+.013,depth+.027);
      body.box('#ffc766',strap,2.298+height*.61,z-depth/2-.021,.087,.065,.017);
      body.box(ink,strap,2.298+height*.61,z-depth/2-.033,.056,.032,.013);
    }
    body.box('#efbc73',x,2.38,z+depth/2,.17,.05,.026);
    body.cord('#44283a',[[x-.103,2.27+height,z],[x-.083,2.34+height,z],[x+.084,2.34+height,z],[x+.103,2.27+height,z]],.018,8);
    body.box(white,x+.018,2.286+height,z+.11,.106,.012,.092,0,.23);
    body.box(orange,x+.018,2.296+height,z+.11,.031,.009,.068,0,.23);
    if(z===-1.25) {
      panels.panel([3,747,506,266],[0,2.773,z],1.24,.819,0,-half);
      panels.panel([3,747,506,266],[0,2.53,-1.72],1.23,.404,Math.PI);
    }
  }
}

function conductor(parent) {
  const crew=new THREE.Group(), jersey=new Sculpt(11), face=new Sculpt(15), wave=new Sculpt(10);
  const skin='#a75331', jeans='#334364';
  parent.add(crew);
  jersey.oval(jeans,0,-.289,0,.416,.242,.366);
  for(const side of [-1,1]) {
    const knee=[side*.154,-.511,.099-side*.068];
    jersey.limb(jeans,[side*.094,-.281,0],knee,.203,.155);
    jersey.oval(jeans,...knee,.16,.16,.16);
    jersey.limb(jeans,knee,[side*.177,-.75,-.039],.153,.123);
    jersey.box('#6977a1',side*.177,-.733,-.034,.136,.045,.143,.13);
    jersey.oval(white,side*.175,-.798,.014,.167,.132,.293,.09,side*.21);
    jersey.oval(orange,side*.175,-.835,.014,.168,.045,.304,0,side*.21);
    for(const forward of [.049,.079]) jersey.box(teal,side*.177,-.749,forward,.103,.013,.016,.18,side*.18);
  }
  jersey.profile(teal,[[-.303,.229,.179,0,.6],[-.263,.243,.192],[-.18,.219,.16,.01,.81],[.02,.224,.178,.046],[.157,.26,.189,.082],[.206,.205,.141,.086],[.246,.087,.092,.099,.7]]);
  jersey.post(skin,0,.257,.105,.162,.195,.158,14);
  jersey.post('#0b5b6c',0,.233,.09,.258,.057,.212,16);
  jersey.cord(yellow,[[-.104,.228,.16],[-.08,.162,.263],[.006,.107,.273],[.109,.192,.216],[.1,.242,.105]],.009);
  jersey.oval(yellow,.12,.109,.249,.095,.095,.024,0,.46);
  for(const offset of [-.025,0,.025]) jersey.box(white,.12,.085+offset,.264,.09,.009,.009,0,.46);
  jersey.cord(ink,[[-.195,.203,.066],[-.171,.186,.226],[-.018,.017,.237],[.13,-.128,.167],[.19,-.161,.09]],.032);
  jersey.round('#222843',.089,-.151,.171,.282,.161,.114,0,.24,-.234);
  jersey.box('#697994',.102,-.139,.23,.243,.014,.013,0,.24,-.234);
  jersey.box(yellow,.176,-.176,.222,.023,.055,.014,0,.24,-.234);
  jersey.limb(teal,[.178,.142,.085],[.361,.226,-.003],.19,.137);
  jersey.limb(yellow,[.319,.206,.016],[.348,.22,.001],.156,.146);
  jersey.limb(skin,[.338,.217,.005],[.402,.45,-.171],.124,.079);
  jersey.oval(skin,.346,.224,.008,.134,.137,.136);
  jersey.oval(skin,.404,.468,-.174,.123,.153,.119);
  for(let digit=0;digit<3;digit++) jersey.oval(skin,.38,.441+digit*.036,-.133,.089,.038,.056);
  jersey.mesh(crew);
  face.profile(skin,[[-.223,.039,.062,.046,.64],[-.208,.104,.122,.046,.77],[-.155,.164,.157,.034],[-.067,.202,.186,.014],[.039,.207,.196],[.144,.186,.169],[.193,.107,.122]],22);
  face.oval(ink,0,.114,-.057,.442,.301,.369);
  face.oval(orange,0,.19,-.019,.475,.233,.479,0,0,-.09);
  face.oval('#ad2735',-.017,.144,.19,.463,.047,.335,-.03,-.14,-.089);
  face.oval(orange,-.017,.155,.19,.472,.049,.334,-.03,-.14,-.089);
  face.oval(yellow,0,.222,.21,.085,.085,.018);
  face.oval(yellow,.012,.308,-.016,.047,.027,.046);
  face.oval(skin,0,-.048,.202,.071,.063,.062);
  face.oval('#e58b53',-.008,-.039,.228,.029,.014,.012);
  face.box(ink,0,.023,.224,.057,.026,.019);
  for(const side of [-1,1]) {
    face.oval(skin,side*.203,-.013,.012,.083,.113,.074);
    face.oval(yellow,side*.216,-.049,.036,.029,.029,.029);
    face.round(ink,side*.105,.026,.201,.192,.123,.052,0,side*.34,side*.062);
    face.round('#194761',side*.106,.022,.219,.162,.096,.032,0,side*.34,side*.062);
    face.box('#71d3d3',side*.109-.012,.041,.239+side*.006,.084,.025,.009,0,side*.34,.31);
    face.box(white,side*.11-.034,.043,.242+side*.011,.021,.013,.008,0,side*.34,.31);
    face.line(ink,[side*.192,.043,.174],[side*.212,.033,.001],.021);
  }
  face.cord('#5a1927',[[-.107,-.086,.16],[-.048,-.122,.201],[.046,-.122,.201],[.108,-.081,.162]],.03);
  face.cord(white,[[-.101,-.08,.176],[-.058,-.099,.205],[0,-.106,.213],[.061,-.096,.202],[.106,-.077,.172]],.021);
  face.oval(ink,0,-.189,.172,.101,.05,.038,.27);
  const head=face.mesh(crew);
  head.position.set(0,.459,.138);
  wave.oval(teal,0,0,0,.186,.174,.187);
  wave.limb(teal,[0,0,0],[-.183,-.084,.055],.177,.146);
  wave.limb(yellow,[-.135,-.062,.041],[-.162,-.076,.048],.159,.154);
  wave.oval(skin,-.183,-.084,.055,.131,.132,.128);
  wave.limb(skin,[-.183,-.084,.055],[-.26,.156,.159],.127,.082);
  wave.limb(ink,[-.239,.09,.134],[-.252,.133,.152],.106,.099);
  wave.oval(yellow,-.241,.108,.19,.061,.062,.026);
  wave.oval(skin,-.271,.195,.175,.127,.158,.082,-.26,0,.31);
  for(let digit=0;digit<4;digit++) {
    const across=(digit-1.5)*.033;
    wave.oval(skin,-.297+across,.266+.015*Math.sin(digit),.194,.035,.112,.042,.19,0,.29-across*4.9);
  }
  wave.oval(skin,-.213,.205,.182,.045,.101,.048,0,0,-.79);
  const arm=wave.mesh(crew);arm.position.set(-.198,.143,.089);
  return (open,time,motion,action)=>{
    crew.visible=open>.27;
    if(!crew.visible) return;
    const beat=Math.sin(time*4.6)*motion;
    crew.position.set(action?1.083:.52+.53*open,1.19,.481);
    crew.rotation.set(-.04,action?1.34:1.035,.022*beat,'YXZ');
    head.rotation.set(-.06+.054*beat,.126*Math.sin(time*2.72)*motion-.12,action?.09:-.064);
    arm.rotation.set(action ? (action.typing ? .39 : .19) : .09,action ? .87 : .06,action ? 1.19+.12*beat : -.14+.21*beat,'YXZ');
  };
}

function passengerWindows(chassis,slider) {
  const brush=canvas(768,256),map=texture(brush);
  const glass=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const fixed=new Panels(glass,768,256),sliding=new Panels(glass,768,256);
  for(const side of [-1,1]) for(const [pane,forward] of [-1.652,-.562,.528].entries()) {
    const door=side>0&&pane===2;
    const panels=door?sliding:fixed;
    panels.panel([pane*256+2,side>0?2:130,252,124],[side*(door?1.059:1.017),1.579,forward],.951,.637,side*half);
  }
  const windows=fixed.mesh(chassis), door=sliding.mesh(slider);
  windows.visible=door.visible=false;
  const previous=[];
  let talking;
  function oval(color,left,top,width,height) {
    brush.fillStyle=color;brush.beginPath();brush.ellipse(left,top,width,height,0,0,Math.PI*2);brush.fill();
  }
  return (riders,atDoor)=>{
    if(talking===atDoor&&previous.length===riders.length&&riders.every((rider,index)=>previous[index]===rider)) return;
    previous.length=0;previous.push(...riders);talking=atDoor;
    windows.visible=door.visible=riders.length>0;
    if(!riders.length) return;
    brush.clearRect(0,0,768,256);
    for(const rider of riders) {
      if(rider.id===atDoor) continue;
      const seat=rider.seat, look=streetLook(rider), id=rider.persona;
      const {shirt,skin}=passengerColors(id,look);
      const pane=Math.floor(seat/2)%3, side=seat%2;
      tile(brush,pane*256,side*128,256,128,()=>{
        brush.translate(side?256:0,0);brush.scale(side?-1:1,1);
        brush.translate(seat<6?75:seat<12?197:135,72+(rider.look??0)%11);
        brush.globalAlpha=.86;
        oval(ink,0,62,58,42);oval(shirt,0,62,54,35);
        oval(skin,0,21,14,15);oval(skin,-5,-3,33,30);oval(skin,-36,1,7,5);
        if(id!=='preacher') oval(ink,10,-17,30,25);
        if(id==='clerk'||!id&&look%6===3) oval(ink,-4,-29,40,22);
        if(id==='nurse'||!id&&look%6===0) oval(ink,29,-36,19,18);
        if(!id&&look%6===4) oval(ink,20,-19,26,24);
        oval(skin,6,0,7,10);
        if(id==='gogo'||id==='vendor'||!id&&look%6===1) {
          oval(shirt,0,-23,42,24);oval(shirt,14,-42,22,13);oval(yellow,0,-17,41,3);
        } else if(id==='student'||!id&&look%6===2) {
          oval(shirt,0,-24,38,16);oval(shirt,-22,-17,38,4);
        } else if(id==='nurse') {
          brush.fillStyle=white;brush.fillRect(-34,-38,70,22);
        }
        if(id==='gogo'||id==='vendor') oval(yellow,5,11,4,7);
        if(id==='clerk'||id==='gogo'||id==='preacher') {
          brush.strokeStyle=id==='preacher'?yellow:ink;brush.lineWidth=4;
          brush.beginPath();brush.ellipse(-29,-4,12,11,0,0,Math.PI*2);
          brush.lineTo(5,-7);brush.stroke();
        }
        oval(ink,-27,-4,5,4);
        brush.globalCompositeOperation='source-atop';
        brush.fillStyle='#1a2d4a91';brush.fillRect(-72,-65,144,132);
        polygon(brush,'#a3d2eb50',[-20,-64],[4,-64],[-49,59],[-69,59]);
      });
    }
    map.needsUpdate=true;
  };
}

export function minibus(id = 'sun') {
  const group = new THREE.Group(), chassis = new THREE.Group();
  group.add(chassis);
  const contact=shadow(group, 3.25, 7.2);
  const hero = id === 'sun', fast = id === 'fast';
  const base = hero ? yellow : fast ? '#e73164' : '#22bca0';
  const trim = hero ? orange : fast ? '#833b9c' : '#1d647e';
  const name = hero ? 'SUNRISE' : fast ? 'FAST LANE' : 'NO HURRY';
  const body = new Sculpt(8), door = new Batch(), lamps = new Batch();
  const material=busPaint(id,name,base,trim);
  const paint=new Panels(material), slidingPaint=new Panels(material);
  const wheels=[];
  body.box(ink, 0,.45,0,1.82,.34,4.53);
  body.round(base, 0,.82,0,1.96,.97,4.76);
  body.round(white, 0,1.58,-.091,1.935,1.067,4.49);
  body.round(white, 0,2.087,-.1,1.955,.18,4.52);
  body.round(base, 0,2.01,-.1,1.968,.077,4.54);
  body.round(ink, 0,1.59,2.21,1.85,.88,.12,-.303);
  body.round(glass, 0,1.585,2.244,1.77,.802,.08,-.303);
  paint.panel([3,2,506,215],[0,1.6,2.291],1.739,.774,0,-.303);
  body.round(ink, 0,1.57,-2.328,1.778,.807,.08);
  body.round(glass, 0,1.57,-2.355,1.678,.731,.053);
  paint.panel([515,3,506,214],[0,1.57,-2.387],1.646,.708,Math.PI);
  paint.panel([3,579,378,154],[0,.87,-2.392],1.281,.533,Math.PI);
  body.round(ink,0,.84,2.365,1.87,.407,.08);
  for (let index = 0; index < 4; index++) body.box(chrome,0,.734 + .074 * index,2.417,.92,.024,.025);
  body.post(base,0,.862,2.44,.135,.058,.135,8,half);
  for (const side of [-1, 1]) {
    const front = side === 1;
    body.round(rubber,0,.477,side*2.375,2,.25,.178);
    body.box(chrome,0,.56,side*2.464,1.86,.044,.03);
    body.box(ink,0,.437,side*2.468,.69,.201,.04);
    paint.panel([609,577,302,74],[0,.44,side*2.491],.62,.16,front?0:Math.PI);
    body.box(ink,side*.887,.398,0,.132,.13,4.27);
    for (const z of [-1.55,1.57]) {
      body.post(ink,side*.88,.394,z,.81,.224,.81,14,0,half);
      if(hero) {
        const rim=new Batch().at(0,-.363,0);
        wheel(rim,side,0,0,.363,true);
        const tyre=rim.mesh(group);
        tyre.position.set(side*.89,.363,z);
        tyre.rotation.order='YXZ';
        wheels[(z>0?0:2)+(side===1?0:1)]=tyre;
      } else wheel(body,side,.89,z,.363,false);
    }
    body.round(chrome,side*.682,.863,2.423,.4,.255,.06);
    paint.panel([403,579,194,98],[side*.682,.883,2.461],.337,.174);
    body.box(orange,side*.873,.751,2.456,.066,.115,.027);
    body.box(ink,side*.776,.862,-2.385,.237,.48,.07);
    body.box('#bc1631',side*.776,.893,-2.427,.191,.349,.037);
    body.box(white,side*.776,.856,-2.449,.19,.063,.018);
    lamps.box('#ff3b16',side*.776,.976,-2.461,.18,.117,.023);
    body.line(ink,[side*.836,1.236,2.424],[side*.21,1.34,2.39],.022);
    body.line(ink,[side*.699,1.199,2.419],[side*.51,1.295,2.407],.019);
    body.line(ink,[side*.93,1.47,1.9],[side*1.201,1.596,1.97],.056);
    body.round(ink,side*1.211,1.615,1.97,.195,.325,.14);
    body.box(chrome,side*1.211,1.615,1.897,.154,.235,.018);
    body.box(ink,side*.692,.235,-2.079,.38,.347,.053);
    for (const [index,z] of [-1.652,-.562,.528,1.584].entries()) {
      const sliding = front && index === 2;
      const panel = sliding ? door : body, offset = sliding ? .042 : 0;
      const surface=sliding?slidingPaint:paint;
      if (sliding) {
        body.box(ink,.988,1.201,z,.038,1.585,1.113);
        panel.box(base,1.022,.769,z,.05,.786,1.11);
        panel.box(white,1.022,1.565,z,.05,.831,1.11);
      }
      panel.box(ink,side*(.977+offset),1.579,z,.042,.743,1.044);
      panel.box(glass,side*(1.001+offset),1.579,z,.018,.656,.966);
      surface.panel([(3-index)*256+3,227,250,166],[side*(1.013+offset),1.579,z],.952,.644,side*half);
      panel.box(ink,side*(1.022+offset),1.579,z-.203,.027,.69,.029);
      const span=index===3?1.014:1.086;
      surface.panel([(3-index)*256+(front?2:254),403,front?252:-252,166],[side*(sliding?1.051:.984),.838,z],span,.642,side*half);
      panel.box(tint(base,.53),side*(sliding?1.054:.988),.854,z-span/2,.008,.703,.012);
      if (index >= 2) {
        panel.box(ink,side*(1.007+offset),1.141,z-.321,.042,.049,.216);
        panel.box(chrome,side*(1.031+offset),1.153,z-.323,.017,.017,.172);
      }
    }
    body.box(white,side*.776,.728,-2.451,.161,.024,.013);
    body.box('#ffbe22',side*.776,1.077,-2.451,.157,.032,.013);
    body.box('#ef8090',side*.817,.969,-2.451,.017,.119,.01);
    body.box(chrome,side*.677,1.087,-2.419,.054,.063,.023);
  }
  body.box(ink,0,1.141,-2.396,.489,.051,.038);
  body.box(chrome,0,1.154,-2.421,.428,.017,.018);
  body.box('#d51a39',0,2.053,-2.369,.556,.049,.032);
  lamps.box('#ff4127',0,2.053,-2.391,.511,.04,.018);
  if (hero) {
    luggage(body,paint);
    body.box(ink,1.086,.302,.491,.309,.089,1.09);
    body.box(chrome,1.24,.313,.491,.028,.043,1.074);
    body.post(chrome,1.093,1.232,.051,.046,1.46,.046,10);
    for (const side of [-1,1]) {
      body.line(chrome,[side*.514,.324,2.55],[side*.514,.732,2.55],.052);
      body.line(chrome,[side*.51,.732,2.55],[side*.411,.796,2.55],.052);
    }
    body.box(chrome,0,.796,2.55,.84,.05,.05);
    body.cord(ink,[[-.553,1.806,2.276],[0,1.682,2.303],[.553,1.806,2.276]],.009);
    for (let index = 0; index < 9; index++) body.oval([orange,white,teal,yellow][index%4],(index-4)*.132,1.798 - .123*Math.sin(index*Math.PI/8),2.31,.073,.114,.063);
  } else if(fast) {
    for(const side of [-1,1]) {
      body.box(ink,side*.681,2.221,-2.091,.086,.198,.298,.24);
      body.box(trim,side*.84,2.348,-2.152,.067,.203,.49,.18);
    }
    body.box(base,0,2.319,-2.15,1.79,.075,.386,.136);
    body.box(white,0,2.36,-2.15,1.639,.036,.065,.136);
    for(const across of [-.47,.47]) body.box(trim,across,2.181,0,.233,.018,4.143);
  } else {
    for(const forward of [-1.65,.16]) body.box(ink,0,2.22,forward,1.752,.091,.068);
    for(const side of [-1,1]) {
      body.box(chrome,side*.775,2.223,-.769,.056,.063,2.48);
      body.post(orange,side*.754,2.419,-1.29,.254,.052,.254,10,0,half);
    }
    body.post('#45668a',0,2.419,-1.29,.408,1.474,.408,12,0,half);
    for(const side of [-1,1]) body.post(white,side*.449,2.419,-1.29,.429,.072,.429,12,0,half);
  }
  body.mesh(chassis);
  const slider = door.mesh(chassis), brakes = lamps.mesh(chassis,new THREE.MeshBasicMaterial({ vertexColors: true }));
  paint.mesh(chassis);slidingPaint.mesh(slider);
  if(hero) {
    let seats;
    group.seatRiders=(riders,talking)=>{
      if(!seats&&!riders?.length) return;
      seats??=passengerWindows(chassis,slider);
      seats(riders,talking);
    };
  }
  brakes.name='brakes';
  const crew = hero && conductor(chassis);
  group.pose = (vehicle, open, time, motion, spin=0, roll=0, pitch=0, action) => {
    group.motion=motion;
    if(vehicle.y!=null) {
      group.position.y=.054+vehicle.y;
      contact.position.y=.045+heightAt(vehicle.x,vehicle.z)-vehicle.y;
    }
    for(const [index,tyre] of wheels.entries()) {
      tyre.rotation.x=spin;
      tyre.rotation.y=tyre.position.z>0?-(vehicle.steer||0)*.37:0;
      tyre.position.y=.363+(vehicle.wheels?.[index]?.travel??0);
    }
    slider.position.z = -open * 1.075;
    slider.position.x = open * .06;
    brakes.visible = !!vehicle.braking;
    if (crew) crew(open,time,motion,action);
    chassis.rotation.z = vehicle.roll??0;
    chassis.rotation.x = vehicle.pitch??0;
    chassis.position.y = vehicle.heave??0;
  };
  return group;
}

let traffic;
function trafficFinish() {
  if(traffic) return traffic;
  const brush=canvas(512,512);
  brush.scale(.5,.5);
  brush.fillStyle=ink;brush.fillRect(0,0,1024,1024);
  tile(brush,0,0,512,220,()=>reflection(brush,512,220,31,true));
  tile(brush,512,0,512,220,()=>reflection(brush,512,220,42));
  tile(brush,0,224,512,168,()=>reflection(brush,512,168,588));
  for(let index=0;index<28;index++) {
    tile(brush,512+index%7*73,224+Math.floor(index/7)*42,73,42,()=>{
      brush.fillStyle='#ffbd1c';brush.fillRect(0,0,73,42);
      lettering(brush,String(103+index*31),36,34,36,64,ink);
    });
  }
  tile(brush,0,400,512,100,()=>{
    brush.fillStyle=gradient(brush,100,'#73788c',ink,'#394052','#0c1526');brush.fillRect(0,0,512,100);
    for(let row=17;row<=92;row+=19) {
      brush.fillStyle='#c3d3dc';brush.fillRect(111,row,290,5);
    }
    for(const left of [5,401]) {
      brush.fillStyle=gradient(brush,89,'#50738c','#fff5c9','#ffffff','#c2cbd7');brush.fillRect(left,9,106,79);
      brush.fillStyle=orange;brush.fillRect(left<200?5:489,11,18,75);
    }
    brush.fillStyle=chrome;brush.fillRect(230,24,52,51);
    polygon(brush,ink,[256,27],[279,50],[256,73],[233,50]);
  });
  tile(brush,512,400,512,100,()=>{
    for(const left of [4,374]) {
      brush.fillStyle=gradient(brush,95,'#7b1b39','#fe6039','#bf1838','#780f37');brush.fillRect(left,6,134,88);
      brush.fillStyle='#fdd79e';brush.fillRect(left+8,22,118,12);
      brush.fillStyle=white;brush.fillRect(left+18,55,98,17);
    }
  });
  tile(brush,0,512,1024,512,()=>{
    brush.fillStyle=gradient(brush,512,'#c2cdd5','#fff7da','#ffefd1','#cfc6bf');brush.fillRect(0,0,1024,512);
    polygon(brush,teal,[0,386],[1024,298],[1024,450],[0,487]);
    polygon(brush,'#21586b',[0,420],[1024,362],[1024,443],[0,481]);
    brush.fillStyle=orange;brush.beginPath();brush.arc(220,262,161,0,Math.PI*2);brush.fill();
    brush.fillStyle='#ffbc27';brush.beginPath();brush.arc(204,249,132,0,Math.PI*2);brush.fill();
    for(let index=0;index<8;index++) {
      brush.save();brush.translate(204,249);brush.rotate(index*Math.PI/4);
      polygon(brush,'#fff2c9',[0,11],[-31,109],[35,109]);brush.restore();
    }
    brush.fillStyle='#0f8b73';brush.beginPath();brush.ellipse(288,86,92,38,-.41,0,Math.PI*2);brush.fill();
    lettering(brush,'ORCHARD',675,244,174,586,'#1c4f64');
    lettering(brush,'FRESH FRUIT',677,318,77,502,'#c24427');
    for(let left=0;left<1024;left+=32) {
      brush.fillStyle='#2e1e3a21';brush.fillRect(left,0,6,512);
      brush.fillStyle='#ffffff4b';brush.fillRect(left+7,0,4,512);
    }
  });
  const map=texture(brush);
  traffic=new THREE.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.21});
  return traffic;
}

function shell(body,color,rows) {
  let previous;
  for(const [height,halfWidth,rear,front,bevel,light] of rows) {
    const across=halfWidth-bevel;
    const ring=[[-across,front],[across,front],[halfWidth,front-bevel],[halfWidth,rear+bevel],
      [across,rear],[-across,rear],[-halfWidth,rear+bevel],[-halfWidth,front-bevel]];
    const shade=tint(color,light);
    const offset=body.positions.length/3;
    for(const [left,forward] of ring) {
      body.positions.push(left,height,forward);
      body.colors.push(shade.r,shade.g,shade.b);
    }
    if(previous) for(let index=0;index<8;index++) {
      const here=offset+index,next=offset+(index+1)%8;
      body.indices.push(here-8,next-8,here,next-8,next,here);
    }
    previous=ring;
  }
  const top=body.positions.length/3-8;
  for(let index=1;index<7;index++) body.indices.push(top,top+index,top+index+1);
}

function cabin(body,paint,color,bottom,top) {
  const [sill,wide,rear,front]=bottom,[roof,narrow,back,nose]=top;
  shell(body,ink,[[...bottom,.082,1],[...top,.068,1]]);
  shell(body,color,[[roof-.019,narrow+.024,back-.041,nose+.041,.067,.68],[roof+.048,narrow-.023,back,nose,.074,1.23],[roof+.073,narrow-.135,back+.081,nose-.064,.059,1.07]]);
  for(const side of [-1,1]) {
    const pane=side===1?[5,4,502,212]:[517,4,502,212];
    const low=side===1?front+.009:rear-.009,high=side===1?nose+.009:back-.009;
    paint.quad(pane,[[-side*(wide-.108),sill,low],[side*(wide-.108),sill,low],[-side*(narrow-.09),roof,high],[side*(narrow-.09),roof,high]]);
    const lower=side*(wide+.008),upper=side*(narrow+.008);
    const frontEdge=front-.106,rearEdge=rear+.106,roofFront=nose-.084,roofRear=back+.084;
    const paneCorner=(level,blend)=>level?[upper,roof,roofFront+(roofRear-roofFront)*blend]:[lower,sill,frontEdge+(rearEdge-frontEdge)*blend];
    const from=side>0?0:1,to=1-from;
    paint.quad([5,229,502,157],[paneCorner(0,from),paneCorner(0,to),paneCorner(1,from),paneCorner(1,to)]);
    for(const blend of [0,.51,1]) body.line(blend===.51?ink:color,paneCorner(0,blend),paneCorner(1,blend),.053);
    body.line(chrome,paneCorner(0,0),paneCorner(0,1),.022);
    body.box(ink,side*(wide+.064),sill+.107,front-.34,.174,.098,.132);
    body.box(chrome,side*(wide+.064),sill+.107,front-.411,.122,.06,.019);
  }
}

function freight(body,paint,width) {
  body.box('#e0e7df',0,1.982,-1.118,width,2.321,4.889);
  for(const side of [-1,1]) {
    paint.panel([6,518,1012,500],[side*(width*.5+.008),2,-1.118],4.741,2.134,side*half);
    for(const height of [.886,3.102]) body.box(chrome,0,height,-1.118,width+.04,.084,4.938);
    body.box('#afbac4',side*.538,1.993,-3.574,1.04,2.162,.049);
    body.box('#dce2df',side*.538,1.993,-3.607,.987,2.094,.03);
    body.box('#5b5f78',side*.278,1.98,-3.637,.051,2.1,.056);
    body.box(ink,side*.278,1.74,-3.668,.218,.052,.032);
    for(const height of [1.26,2.69]) body.box(chrome,side*1.018,height,-3.64,.16,.078,.044);
    body.box(yellow,side*.536,1.083,-3.658,.935,.12,.027);
  }
}

export function car(kind,seed) {
  const group=new THREE.Group(),body=new Batch(),paint=new Panels(trafficFinish());
  const [length,width]=SIZE[kind],truck=kind==='truck',pickup=kind==='pickup',hatch=kind==='hatch';
  const color=fleet[seed%fleet.length],wide=width/2,long=length/2;
  const belt=truck?1.345:pickup?1.112:hatch?1.008:.939;
  const radius=truck?.461:pickup?.382:.333;
  const cabinBase=truck?[belt,wide-.029,1.402,3.526]:pickup?[belt,wide-.071,-.368,1.37]:hatch?[belt,wide-.047,-1.657,1.033]:[belt,wide-.054,-1.512,1.181];
  const cabinTop=truck?[2.427,wide-.104,1.455,3.29]:pickup?[1.779,wide-.185,-.327,.854]:hatch?[1.525,wide-.159,-1.438,.493]:[1.414,wide-.189,-.921,.563];
  const bumper=radius*.92;
  shell(body,color,[[bumper,wide-.096,-long+.106,long-.095,.126,.34],[bumper+.135,wide,-long,long,.129,.75],
    [belt-.176,wide,-long,long,.113,1.07],[belt-.087,wide-.019,-long+.032,long-.039,.11,1.42],[belt,wide-.04,-long+.073,long-.109,.102,.96]]);
  cabin(body,paint,color,cabinBase,cabinTop);
  if(truck) freight(body,paint,width);
  if(pickup) {
    body.box(ink,0,belt+.009,-1.393,width-.263,.024,1.74);
    body.box(tint(color,.74),0,belt+.101,-2.335,width-.11,.218,.099);
    for(const side of [-1,1]) {
      body.box(color,side*(wide-.092),belt+.09,-1.386,.113,.204,1.851);
      body.box(ink,side*(wide-.092),belt+.202,-1.386,.13,.032,1.878);
      body.post(chrome,side*.639,1.429,-.472,.069,.512);
      body.line(chrome,[side*.639,1.68,-.472],[side*.639,1.21,-1.01],.058);
    }
    body.box(chrome,0,1.68,-.472,1.31,.07,.069);
  }
  if(hatch) body.box(color,0,1.539,-1.543,width*.856,.064,.266);
  const fascia=truck?.875:belt-.295;
  const lamps=new Batch();
  const plate=[515+(seed%7)*73,227+(truck?3:pickup?2:hatch?1:0)*42,67,36];
  paint.panel(plate,[0,fascia,-long-.026],.449,.13,Math.PI);
  if(truck) {
    body.box(ink,0,fascia,long+.036,1.02,.496,.074);
    for(let bar=-4;bar<=4;bar++) body.box(chrome,bar*.111,fascia,long+.081,.031,.408,.029);
    body.box(chrome,0,fascia,long+.093,.952,.052,.027);
    body.box(color,0,2.503,3.327,2.164,.109,.365,-.092);
    for(const side of [-1,1]) body.box(orange,side*.969,2.49,3.508,.126,.062,.027);
  }
  if(hatch||pickup) for(const side of [-1,1]) {
    const offset=side*(hatch?.574:.329),lampHeight=hatch?fascia:bumper+.202;
    body.post(ink,offset,lampHeight,long+.065,.266,.099,.266,12,half);
    body.post(hatch?white:yellow,offset,lampHeight,long+.126,.206,.031,.206,12,half);
    if(pickup) body.box(chrome,side*.487,bumper+.236,long+.088,.053,.496,.057);
  }
  for(const side of [-1,1]) {
    const front=side===1;
    const face=front?long+.018:-long-.018;
    paint.panel(front?[3,402,506,96]:[515,402,506,96],[0,fascia,face],width-.191,truck?.34:.205,front?0:Math.PI);
    body.box(ink,0,bumper+.092,side*long,width-.088,.144,.144);
    body.box(chrome,0,bumper+.124,side*(long+.076),width-.235,.032,.014);
    body.box(ink,side*(wide-.015),bumper+.103,0,.066,.099,length*.862);
    const axles=truck?[-2.77,-1.743,2.584]:[-length*.323,length*.323];
    for(const axle of axles) {
      body.post(ink,side*(wide-.055),radius+.027,axle,2*radius+.096,.137,2*radius+.096,12,0,half);
      wheel(body,side,wide-.08,axle,radius,false);
    }
    if(!truck) {
      body.box(tint(color,.58),side*wide,belt-.24,.028,.01,.382,.019);
      body.box(chrome,side*wide,belt-.151,.216,.024,.038,.182);
      if(!pickup) body.box(chrome,side*wide,belt-.151,-1.047,.024,.038,.182);
      body.box(tint(color,1.36),side*wide,belt-.208,0,.022,.023,length*.921);
    }
    lamps.box('#ff342b',side*(width-.191)*.359,fascia,-long-.043,(width-.191)*.228,.127,.027);
  }
  shadow(group,width*1.65,length*1.48);
  body.mesh(group);paint.mesh(group);
  lamps.mesh(group,new THREE.MeshBasicMaterial({vertexColors:true})).name='brakes';
  return group;
}
