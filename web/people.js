import * as THREE from 'three';
import { Batch, shadow, half, canvas, texture } from './shapes.js';
import { Panels, Rig, Sculpt, puppet, tint } from './sculpt.js';
import { clamp } from '../sim/rng.js';
import * as streets from '../sim/city.js';
import { door } from '../sim/game.js';

export const ground = streets.heightAt ?? (() => 0);
export const complexions = { gogo:'#b76943', vendor:'#96442d', clerk:'#995037', preacher:'#743a29', nurse:'#ad593d', student:'#ab5733' };
const gold='#ffbd27';

function headwear(model, id, detail) {
  const cloth=outfits[id];
  if(id==='gogo'||id==='vendor') {
    const tilt=id==='gogo'?.15:-.2;
    const knot=id==='gogo'?1:-1;
    const band=id==='gogo'?'#e274b2':'#a32449';
    model.oval(cloth,0,.231,-.046,.585,.372,.577,0,0,-tilt);
    model.oval(tint(cloth,.74),-.066*knot,.328,-.078,.403,.23,.442,0,0,.36*knot);
    model.oval(band,0,.206,-.023,.607,.183,.6,0,0,tilt);
    model.oval(cloth,0,.182,-.018,.602,.127,.591,-.045,0,-tilt);
    model.oval(gold,0,.216,-.014,.605,.043,.591,0,0,-tilt);
    for(const side of [-1,1]) {
      model.oval(cloth,.156*knot+side*.066,.337,.115,.129,.246,.165,.32,0,-side*.79);
      model.oval(gold,side*.254,-.069,.067,.046,.047,.039);
      if(id==='gogo') model.gem(gold,side*.254,-.115,.067,.06,.083,.041);
      else model.oval(gold,side*.254,-.116,.067,.037,.084,.037);
    }
    model.gem(gold,.156*knot,.297,.21,.091,.109,.074);
    if(detail) for(let index=-5;index<=5;index++) {
      const angle=index*.23;
      model.gem(index%2?gold:cream,.297*Math.sin(angle),.19-.295*Math.sin(angle)*tilt,.294*Math.cos(angle)-.018,.037,.048,.025,0,angle);
    }
  } else if(id==='student') {
    model.oval(dark,0,.132,-.098,.53,.352,.405);
    model.oval(cloth,0,.214,-.023,.561,.297,.546,0,0,.11);
    model.oval('#a41f37',.049,.154,.191,.551,.046,.444,-.04,.32,.11);
    model.oval(cloth,.049,.165,.191,.558,.046,.444,-.04,.32,.11);
    model.gem(gold,-.015,.247,.24,.098,.105,.024);
    model.oval(gold,-.025,.359,-.02,.051,.031,.051);
    if(detail) for(const side of [-1,1]) model.cord('#ad243b',[[side*.167,.17,.188],[side*.126,.302,.14],[-.025,.361,-.02]],.004);
  } else if(id==='nurse') {
    model.oval(dark,0,.131,-.091,.546,.402,.464);
    model.oval(dark,.16,.269,-.177,.313,.32,.309);
    for(const side of [-1,1]) model.oval(cream,.245*side,-.061,.059,.038,.04,.036);
    model.post(cream,0,.216,.007,.532,.146,.569,24,.035);
    model.box('#128a6c',0,.226,.292,.113,.029,.018);
    model.box('#128a6c',0,.226,.292,.029,.108,.019);
    if(detail) for(let index=-3;index<=3;index++) model.oval('#342035',index*.062,.178,.134-index*index*.011,.117,.117,.138);
  } else {
    model.oval(dark,0,.15,-.085,.52,.303,.458);
    if(id==='clerk') {
      for(let index=-3;index<=3;index++) model.oval(dark,index*.06,.209+index*.011,.135-index*index*.011,.132,.161,.141);
      if(detail) for(let index=-4;index<=4;index++) model.oval('#352032',index*.05,.238+index*.009,.118-index*index*.007,.087,.128,.149);
    } else for(const side of [-1,1]) model.oval('#817182',side*.223,.081,-.064,.072,.148,.214);
  }
}

const dark='#252033', cream='#fff2ce';
export const outfits={ gogo:'#9c4baf',vendor:'#ff7a24',clerk:'#5185ab',preacher:'#363749',nurse:'#25afa9',student:'#e64c44' };
const colors=['#e54b39','#e3a032','#17a398','#f37752','#5288ad','#cf608c','#695193','#e7eee0'];
const stature={gogo:.89,clerk:1.03,preacher:1.07,student:.97,nurse:.94,vendor:.96};
const people=new Map();
const sides=[-1,1];

export function streetLook(rider) {
  return rider.persona?1:(rider.look??rider.seed??0)%24;
}

export function passengerColors(id,look) {
  const skin=complexions[id]||['#93492e','#6e3525','#b8643b','#633426','#a95131'][look%5];
  return {skin,shirt:outfits[id]||colors[look%colors.length]};
}

export const cast={
  gogo:     {pace:.92, lean:-.07, jaw:1.09, eyes:.83, smile:.47, width:1.015, rest:.23, reach:.42},
  vendor:   {pace:1.24, lean:.1, jaw:1.12, eyes:1, smile:.24, width:1.035, rest:.08, reach:.13},
  nurse:    {pace:.75, lean:-.055, jaw:.91, eyes:.76, smile:.25, width:.97, rest:.47, reach:.36},
  clerk:    {pace:1.17, lean:.035, jaw:.85, eyes:.96, smile:.04, width:.921, rest:.24, reach:.51},
  student:  {pace:1.35, lean:.075, jaw:.95, eyes:1.07, smile:.76, width:.968, rest:.16, reach:.26},
  preacher: {pace:.88, lean:.025, jaw:1.055, eyes:.91, smile:.48, width:1.019, rest:.12, reach:.66},
};

function faceSurface(id, map, small) {
  const positions=[], uv=[], indices=[];
  const columns=small?26:72, rows=small?16:48;
  for(let row=0;row<=rows;row++) {
    const height=row/rows*.548-.258;
    const latitude=(height-.016)/.274;
    const radius=Math.max(.0001,1-latitude*latitude)**.413;
    const chin=clamp(-height*5,0,1);
    for(let column=0;column<=columns;column++) {
      const ratio=column/columns*2-1;
      const angle=ratio*1.65+ratio**5*(Math.PI-1.65);
      const left=.253*radius*(1+(cast[id].jaw-1)*chin)*Math.sin(angle);
      const forward=.232*radius*Math.cos(angle)+.048*chin;
      const hill=(across,level,width,depth)=>Math.exp(-(((Math.abs(left)-across)/width)**2+((height-level)/depth)**2));
      const nose=.044*hill(0,-.042,.046,.036)+.02*hill(0,.001,.029,.077);
      const cheeks=.018*hill(.132,-.059,.065,.053)-.009*hill(.094,.013,.061,.041);
      positions.push(left,height,forward+(nose+cheeks)*Math.max(0,Math.cos(angle)));
      uv.push(.5+angle/2.56,.5+height/.56);
      if(column&&row) {
        const tip=row*(columns+1)+column;
        indices.push(tip-columns-2,tip-columns-1,tip-1,tip-columns-1,tip,tip-1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new THREE.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.29});
  return new THREE.Mesh(geometry,material);
}

export function expressionSheet(small=false) {
  const brush=canvas(small?256:512,small?224:448), map=texture(brush);
  if(small) brush.scale(.5,.5);
  map.generateMipmaps=small;
  if(!small) map.minFilter=THREE.LinearFilter;
  map.anisotropy=1;
  let last='';
  function ellipse(color,left,top,width,height,angle=0) {
    brush.beginPath();brush.ellipse(left,top,width,height,angle,0,Math.PI*2);
    brush.fillStyle=color;brush.fill();
  }
  function wash(color,left,top,width,height) {
    brush.save();brush.translate(left,top);brush.scale(width,height);
    const blush=brush.createRadialGradient(0,0,0,0,0,1);
    blush.addColorStop(0,color);blush.addColorStop(1,'transparent');
    brush.fillStyle=blush;brush.fillRect(-1,-1,2,2);brush.restore();
  }
  function stroke(color,width,from,control,to) {
    brush.strokeStyle=color;brush.lineWidth=width;brush.lineCap='round';
    brush.beginPath();brush.moveTo(...from);brush.quadraticCurveTo(...control,...to);brush.stroke();
  }
  function draw(id,blink,gaze,voice,accent,doubt,smile) {
    const frame=[id,Math.round(gaze),Math.round(accent*10),Math.round(blink*15),Math.round(voice*16),Math.round(doubt*10),Math.round(smile*10)].join(':');
    if(frame===last) return;
    last=frame;
    const elder=id==='gogo', lashes=elder||id==='vendor'||id==='nurse';
    brush.fillStyle=complexions[id];brush.fillRect(0,0,512,448);
    wash('#49112288',256,59,260,112);
    wash('#450d2280',256,441,218,100);
    wash('#ffb45e50',246,145,160,85);
    wash('#4f1526b0',256,275,47,21);
    wash('#ffb46a88',251,248,23,14);
    ellipse('#ffd5a478',249,248,8,3,-.25);
    if(elder||id==='preacher') {
      stroke('#51152846',2,[203,130],[249,121],[306,130]);
      stroke('#51152838',2,[215,119],[245,112],[290,119]);
    }
    for(const side of [-1,1]) {
      const center=256+side*81;
      wash(lashes?'#ed4b4571':'#ed4b4549',256+side*126,270,78,45);
      wash('#ffd28c4d',256+side*111,251,49,22);
      wash('#4a1327bb',center,198,77,55);
      ellipse('#551824bd',256+side*17,267,6,3,side*-.32);
      if(elder) {
        stroke('#672c29ac',3,[256+side*50,279],[256+side*82,294],[256+side*76,327]);
        stroke('#78283099',3,[center+side*55,224],[center+side*66,225],[center+side*74,230]);
      }
      if(id==='student'||id==='vendor') for(const [across,down] of [[31,44],[43,50],[50,40]]) ellipse('#6e29248c',center+side*across,215+down,3,2.5);
      brush.save();brush.translate(center,215);brush.scale(side,1);
      const lid=blink*cast[id].eyes*(1-.15*doubt-.2*Math.max(0,smile-.5));
      const lift=7*(1-lid);
      brush.translate(0,lift);
      const upper=8-62*lid, lower=6+39*lid;
      brush.save();
      brush.beginPath();brush.moveTo(-42,5);brush.quadraticCurveTo(-5,upper,45,-1);
      brush.quadraticCurveTo(2,lower,-42,5);brush.closePath();brush.clip();
      brush.fillStyle='#fff2d9';brush.fillRect(-48,-38,100,76);
      const iris=-3+side*gaze;
      ellipse(dark,iris,-2,24,27);
      ellipse('#904124',iris,1,20,22);
      ellipse('#d47937',iris,6,16,16);
      ellipse('#271529',iris,-3,16,21);
      stroke('#34192d55',13,[-42,7],[-5,upper+6],[45,1]);
      ellipse('#fffbeb',iris-side*8,-10,6,6);
      ellipse('#fff7d7',iris+side*9,7,2.6,2.6);
      brush.restore();
      stroke('#541e24',3,[-42,5],[2,lower],[45,-1]);
      stroke(dark,lashes?7:5,[-42,5],[-5,upper],[45,-1]);
      if(lashes) stroke(dark,5,[34,-5*lid],[46,-1],[53,-10]);
      if(elder||id==='nurse') stroke('#5c212680',3,[-22,27],[9,37],[33,22]);
      const brow=-50-accent*10-voice*6-doubt*(side===1?21:-8)-(id==='student'&&side===1?12:0);
      brush.translate(0,brow);brush.rotate(side*.052+doubt*.12+smile*.1);
      brush.beginPath();brush.moveTo(-42,3);brush.quadraticCurveTo(9,-30,51,2);
      brush.quadraticCurveTo(9,-10,-35,lashes?12:17);brush.quadraticCurveTo(-46,15,-42,3);
      brush.fillStyle=elder?'#4c2931':dark;brush.fill();
      brush.restore();
      if(id==='preacher') {
        brush.save();brush.translate(256,287);brush.scale(side,1);
        brush.beginPath();brush.moveTo(0,-1);brush.bezierCurveTo(28,-19,50,6,64,0);
        brush.quadraticCurveTo(45,21,0,7);brush.fillStyle=dark;brush.fill();brush.restore();
      }
    }
    brush.save();brush.translate(256,319);
    const width=52+smile*16-voice*9, open=5+voice*35+Math.max(0,smile)*18;
    const corner=-smile*21, curve=5-voice*15;
    const left=corner+(id==='student'?7:id==='nurse'?4:0),right=corner-(id==='clerk'?5:0);
    wash('#60122899',0,open*.65+11,58,17);
    brush.beginPath();brush.moveTo(-width-4,left);brush.bezierCurveTo(-width*.52,left-1,-16,curve-18,0,curve-9);
    brush.bezierCurveTo(16,curve-18,width*.52,right-1,width+4,right);
    brush.quadraticCurveTo(0,open*1.52+19,-width-4,left);brush.fillStyle=lashes?'#9e3040':'#833336';brush.fill();
    stroke('#ef8c798a',3,[-16,open*.69+10],[0,open*.69+14],[14,open*.69+10]);
    brush.beginPath();brush.moveTo(-width,left);brush.quadraticCurveTo(0,curve,width,right);
    brush.quadraticCurveTo(0,open*1.45,-width,left);brush.closePath();
    brush.fillStyle='#37132a';brush.fill();brush.lineWidth=5;brush.strokeStyle='#551728';brush.stroke();brush.clip();
    if(open>10) stroke(cream,11,[-width*.81,left],[0,curve+7],[width*.81,right]);
    if(open>15) ellipse('#e66970',0,open*.73+2,28,11);
    brush.restore();
    map.needsUpdate=true;
  }
  return {map,draw};
}

export function regularHead(id, sheet) {
  const small=!sheet,skin=complexions[id];
  if(small) {
    sheet=expressionSheet(true);
    sheet.draw(id,1,0,0,0,0,cast[id].smile);
  }
  const head=new THREE.Group(),face=new Sculpt(small?8:18);
  head.add(faceSurface(id,sheet.map,small));
  head.scale.x=cast[id].width;
  headwear(face,id,true);
  const frames=id==='clerk'||id==='preacher'||id==='gogo';
  if(frames) face.cord(dark,[[-.033,.002,.264],[0,.009,.267],[.033,.002,.264]],.008,7);
  for(const side of [-1,1]) {
    face.oval(skin,side*.243,-.004,.014,.095,.145,.09,0,0,side*-.21);
    face.oval(tint(skin,.54),side*.254,-.002,.051,.045,.079,.023,0,side*.41);
    if(frames) {
      const rim=id==='preacher'?'#c68748':dark;
      const lens=[];
      for(let index=0;index<32;index++) {
        const angle=index*Math.PI/16, square=value=>id==='clerk'?Math.sign(value)*Math.abs(value)**.57:value;
        lens.push([side*(.112+.085*square(Math.cos(angle))),.003+.066*square(Math.sin(angle)),.245-.024*square(Math.cos(angle))]);
      }
      face.cord(rim,lens,.008,small?14:32,true,small?4:6);
      face.cord(rim,[[side*.197,.012,.221],[side*.244,.025,.129],[side*.255,.032,.012]],.008);
      face.oval(gold,side*.197,.012,.228,.013,.013,.015);
      if(!small) face.cord('#ffe6ba',lens.slice(4,8),.0026,4);
    }
  }
  face.mesh(head);
  if(small) head.position.set(0,.167,.014);
  return head;
}

const fabrics=new Map();
function textile(id) {
  if(fabrics.has(id)) return fabrics.get(id);
  const brush=canvas(512,256);
  const gogo=id==='gogo', base=outfits[id], edge=gogo?'#592562':'#9c2340';
  brush.fillStyle=base;brush.fillRect(0,0,512,256);
  for(let row=0;row<4;row++) for(let column=0;column<=8;column++) {
    brush.save();brush.translate(column*64+(row%2)*32,32+row*64);
    brush.rotate(Math.PI/4);
    brush.fillStyle=edge;brush.fillRect(-16,-16,32,32);
    brush.fillStyle=gold;brush.fillRect(-11,-11,22,22);
    brush.fillStyle=gogo?'#da5291':'#137e77';brush.fillRect(-7,-7,14,14);
    for(let petal=0;petal<4;petal++) {
      brush.rotate(half);brush.fillStyle=cream;
      brush.beginPath();brush.ellipse(0,23,3,6,0,0,Math.PI*2);brush.fill();
    }
    brush.restore();
  }
  for(let row=0;row<256;row+=3) {brush.fillStyle='#ffdda018';brush.fillRect(0,row,512,1);}
  const map=texture(brush);map.wrapS=THREE.RepeatWrapping;
  const material=new THREE.MeshLambertMaterial({map});
  fabrics.set(id,material);
  return material;
}

export function dress(id, close=false) {
  const geometry=new THREE.CylinderGeometry(1,1,1,close?40:14,close?16:6,true);
  const {position,uv}=geometry.attributes;
  for(let index=0;index<position.count;index++) {
    const angle=uv.getX(index)*Math.PI*2, ratio=uv.getY(index);
    const fold=Math.sin(angle*13+ratio*4)*.007;
    const waist=.023*Math.cos(ratio*Math.PI*2)-.019*ratio;
    const taper=1-.59*Math.max(0,(ratio-.85)/.15)**1.5;
    position.setXYZ(index,position.getX(index)*(.31+waist+fold)*taper,.61+.69*ratio,position.getZ(index)*(.24+waist+fold)*taper);
    uv.setXY(index,uv.getX(index)*(close?1.5:1),ratio);
  }
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,textile(id));
  if(!close) {
    mesh.scale.set(.816,.819,.76);
    mesh.position.y=-.557;
    mesh.receiveShadow=true;
  }
  return mesh;
}

function streetHead(model,id,look,skin,shirt,detail) {
  const hair=look%5===2?'#40243a':dark;
  model.joint('head','chest',0,1.39,0);
  if(id&&detail) return regularHead(id);
  model.at(0,1.557,.014);
  model.oval(skin,0,0,0,.493,.53,.458);
  if(id) headwear(model,id,false);
  else {
    model.oval(hair,0,.137,-.054,.51,.314,.433);
    switch(look%6) {
      case 0:
        model.oval(hair,0,.225,-.147,.413,.398,.391);
        model.post(gold,0,.184,-.121,.421,.04,.398);
        break;
      case 1:
        model.oval(shirt,0,.184,-.013,.55,.355,.483);
        model.oval(cream,0,.153,-.008,.56,.069,.487,0,0,.2);
        model.oval(shirt,-.124,.295,-.014,.29,.208,.241);
        break;
      case 2:
        model.oval(shirt,0,.179,-.027,.544,.278,.501);
        model.oval(dark,0,.141,.204,.466,.043,.278);
        break;
      case 3:
        model.oval(hair,0,.184,-.055,.608,.457,.53);
        break;
      case 4:
        for(const side of sides) model.oval(hair,.206*side,.184,-.126,.227,.244,.26);
        break;
    }
  }
  if(detail) {
    for(const side of sides) {
      model.oval(skin,side*.235,-.009,.006,.084,.122,.085);
      model.oval(cream,side*.087,.008,.214,.088,.055,.022,0,side*.34);
      model.oval(dark,side*.084,.011,.224,.044,.052,.023);
      model.box(dark,side*.086,.063,.205,.084,.013,.017,0,side*.28,side*-.1);
    }
    model.oval(tint(skin,1.18),0,-.036,.223,.063,.04,.047);
    model.cord('#512033',[[-.06,-.091,.206],[0,-.109,.21],[.06,-.091,.206]],.009,5,false,4);
  }
  model.at();
}

function shopperBag(model,side,id,look,detail) {
  const across=side*.407, cloth=id==='vendor'?'#ebac49':colors[(look+3)%8];
  model.joint('bag'+side,'forearm'+side,across,.745,.11);
  model.at(across,0,.11);
  model.profile(cloth,[[.268,.097,.123,0,.7],[.295,.141,.184,0,.8],[.581,.161,.204],[.624,.142,.185]],8);
  model.box(dark,0,.617,0,.239,.013,.281);
  for(const end of sides) model.limb(cloth,[0,.621,end*.136],[0,.747,0],.036,.029,5);
  if(detail) {
    model.post('#c35237',0,.431,0,.351,.043,.359,10);
    model.post(cream,0,.481,0,.357,.024,.362,10);
    for(const end of sides) for(const offset of sides) {
      model.oval(id==='vendor'?'#ec3923':'#85b845',offset*.067,.616,end*.088,.141,.118,.148);
      model.gem('#538042',offset*.067,.677,end*.088,.067,.036,.081);
    }
  }
  model.at();
}

function person(id, look, bags, detail) {
  const model=new Rig(detail?7:5);
  const {skin,shirt}=passengerColors(id,look);
  const skirt=id==='gogo'||id==='vendor'||(!id&&look%3===1);
  const pants=skirt?shirt:['#282944','#354d69','#65405a','#263d4f'][look%4];
  const pack=id==='student'||(!id&&!bags&&look%4===2);
  const print=detail&&(id==='gogo'||id==='vendor');
  const waist=skirt?.247:.213, shoulder=.237+look%3*.012;
  model.joint('hip',null,0,.756,0);
  if(skirt) {
    model.joint('hem','hip',0,.756,0);
    model.profile(shirt,[[.288,.321,.291,0,.66],[.323,.332,.297],[.667,.253,.206],[.81,.211,.162,0,.72]],10);
    model.profile(cream,[[.327,.335,.301],[.363,.325,.294]],10);
    if(detail) for(let index=0;index<10;index++) {
      const angle=index*Math.PI*.2;
      model.gem(gold,.301*Math.sin(angle),.45,.266*Math.cos(angle),.094,.112,.052,0,angle);
    }
  } else {
    model.profile(pants,[[.652,.061,.042,0,.65],[.671,.176,.119,0,.76],[.733,.208,.143],[.798,.193,.149]],10);
    if(detail&&(id==='clerk'||id==='preacher')) {
      model.profile(dark,[[.723,.21,.149],[.769,.216,.164]],10);
      model.box(gold,0,.746,.161,.071,.039,.012);
    }
  }
  model.joint('chest','hip',0,.798,0);
  if(!print) model.profile(shirt,[[.767,waist,.179,0,.62],[.8,waist+.005,.176],[.9,waist-.019,.144],[1.163,shoulder,.173],[1.249,shoulder-.024,.133],[1.294,.082,.089,0,.75]],detail?12:8);
  model.post(skin,0,1.321,0,.157,.195,.17,7);
  if(detail||id) {
    model.post(skirt?gold:cream,0,1.286,0,.237,.034,.19,9);
    if(print) {
      for(let bead=-3;bead<=3;bead++) model.gem(bead%2?gold:cream,.045*bead,1.206+.007*bead*bead,.184-.011*bead*bead,.049,.05,.045);
    } else if(skirt) for(let column=-2;column<=2;column++) {
      const angle=column*.48;
      model.gem(column%2?gold:cream,.22*Math.sin(angle),1.114,.16*Math.cos(angle),.071,.096,.039,0,angle);
    }
    if(id==='clerk') {
      model.box('#c3203c',0,1.092,.171,.054,.301,.039);
      model.gem('#cd2547',0,1.219,.172,.103,.133,.064);
    } else if(id==='preacher') {
      model.box(cream,0,1.256,.134,.107,.083,.038);
      model.box(gold,0,1.067,.179,.018,.127,.016);
      model.box(gold,0,1.092,.179,.081,.018,.016);
    } else if(id==='nurse') {
      model.box(cream,-.114,1.09,.148,.096,.069,.033,0,-.36);
      if(detail) {
        model.cord(dark,[[-.125,1.121,.155],[-.127,1.267,.134],[.012,1.311,-.061],[.145,1.245,.134],[.104,.994,.152]],.012,12,false,4);
        model.post(cream,.104,.981,.162,.069,.026,.069,8,half);
      }
    }
    else if(!skirt&&!bags) {
      model.box(cream,0,1.112,.169,.261,.039,.016);
      model.box(gold,0,1.045,.162,.197,.03,.018);
    }
  }
  if(pack) {
    model.oval('#23395a',0,1.039,-.218,.425,.565,.284);
    model.box('#386287',0,.967,-.334,.326,.197,.093);
    model.box(gold,0,1.029,-.383,.305,.021,.012);
    for(const side of sides) {
      model.limb('#213659',[side*.155,1.255,.096],[side*.132,1.003,.14],.068,.061,6);
      if(detail&&id==='student') {
        model.oval(dark,side*.088,1.209,.171,.104,.112,.069);
        model.oval(gold,side*.088,1.209,.201,.075,.081,.042);
      }
    }
  }
  const portrait=streetHead(model,id,look,skin,shirt,detail);
  for(const side of sides) {
    const lateral=side*.105, shoe=look%2?dark:'#e65239';
    model.joint('thigh'+side,'hip',lateral,.756,0);
    if(!skirt) {
      model.limb(pants,[lateral,.749,0],[lateral,.403,0],.196,.146,7);
      model.oval(pants,lateral,.411,0,.143,.149,.146);
    }
    model.joint('shin'+side,'thigh'+side,lateral,.411,0);
    model.limb(skirt?skin:pants,[lateral,skirt?.376:.417,0],[lateral,.076,0],skirt?.112:.142,.109,7);
    model.joint('foot'+side,'shin'+side,lateral,.066,0);
    model.oval(shoe,lateral,.073,.034,.16,.127,.281);
    model.oval(cream,lateral,.027,.048,.164,.054,.295);
    if(detail) model.box(cream,lateral,.122,.091,.073,.014,.025,.34);
    const elbow=(bags?.367:.313)*side,wrist=(bags?.407:.316)*side;
    model.joint('arm'+side,'chest',side*.205,1.207,0);
    model.oval(shirt,side*.218,1.188,0,.178,.164,.176);
    model.limb(shirt,[side*.21,1.193,0],[elbow,.982,0],.175,.123,7);
    if(detail) model.limb(skirt?gold:tint(shirt,.6),[elbow-side*.013,1.005,0],[elbow,.977,0],.136,.131,7);
    model.joint('forearm'+side,'arm'+side,elbow,.985,0);
    model.limb(skin,[elbow,.998,0],[wrist,.762,.086],.109,.076,7);
    model.oval(skin,wrist,.743,.105,.108,.14,.115,.3);
    if(bags) shopperBag(model,side,id,look,detail);
  }
  return {...model.build(),portrait,shirt:print?dress(id):null};
}

function goat(look) {
  const model=new Rig(8);
  const coat=[cream,'#d98949',cream,'#f6d8aa'][look],mask=look===2?dark:'#8c4930';
  model.joint('body',null,0,.57,0);
  model.oval(coat,0,.57,0,.424,.493,.946);
  model.oval(mask,0,.593,-.246,.409,.468,.418);
  model.oval(coat,0,.699,.303,.317,.508,.299,.39);
  model.post('#c73d36',0,.787,.349,.343,.062,.323,10,.43);
  model.gem(gold,0,.722,.506,.098,.113,.092);
  model.joint('tail','body',0,.66,-.382);
  model.oval(coat,0,.755,-.455,.106,.288,.101,-.63);
  model.joint('head','body',0,.865,.389);
  model.oval(mask,0,.898,.421,.365,.381,.41);
  model.oval(coat,0,.84,.536,.227,.305,.304,.63);
  model.oval(dark,0,.805,.675,.128,.078,.069);
  model.gem(mask,0,.693,.541,.081,.179,.097,-.31);
  for(const side of sides) {
    model.limb('#705149',[side*.075,1.012,.414],[side*.12,1.173,.368],.082,.053,7);
    model.limb('#503445',[side*.12,1.165,.368],[side*.14,1.228,.264],.057,.012,7);
    model.oval(coat,side*.201,.954,.418,.248,.105,.117,0,0,-side*.37);
    model.oval('#cc7f64',side*.211,.947,.441,.192,.067,.08,0,0,-side*.37);
    model.oval(dark,side*.119,.919,.566,.069,.078,.071);
    model.oval(cream,side*.12,.933,.597,.024,.023,.019);
    for(const end of sides) {
      const left=side*.127,forward=end*.267,leg=side+':'+end;
      model.joint('leg'+leg,'body',left,.519,forward);
      model.limb(mask,[left,.546,forward],[left,.274,forward-.027],.133,.078,7);
      model.joint('ankle'+leg,'leg'+leg,left,.28,forward-.027);
      model.limb(coat,[left,.321,forward-.027],[left,.057,forward],.079,.062,7);
      model.oval(dark,left,.05,forward+.012,.093,.105,.132);
    }
  }
  return model.build();
}

function trot(joints,animal,herd,time) {
  const pace=herd.scared>0?1.3:.89;
  const step=herd.u*6.2+animal.id*2;
  const moving=animal.moving?pace:0;
  joints.body.position.y=.57-.052*Math.abs(Math.cos(step))*moving;
  joints.body.rotation.x=.046*moving*Math.cos(step);
  joints.head.rotation.set(.14*Math.sin(time*4+animal.id)+.12*moving,.45*Math.sin(animal.id+time*2),.1*Math.cos(time*3));
  joints.tail.rotation.z=.68*Math.sin(time*9+animal.id);
  for(const side of sides) for(const end of sides) {
    const leg=side+':'+end;
    const lift=Math.max(0,Math.sin(step)*side*end)*moving;
    joints['leg'+leg].rotation.x=Math.cos(step)*side*end*.52*moving-lift*.38;
    joints['ankle'+leg].rotation.x=.84*lift;
  }
}

function stride(actor,rider,time,distance,paused) {
  const joints=actor.mesh.joints, phase=rider.id*2.39;
  const dx=rider.x-actor.x, dz=rider.z-actor.z;
  actor.x=rider.x;actor.z=rider.z;
  const running=rider.state==='coming';
  const moving=!paused&&(rider.moving||rider.v);
  const reach=joints.hem?(running?.294:.222):running?.362:.269;
  if(moving) actor.cycle=(actor.cycle+Math.hypot(dx,dz)/(4*reach*actor.scale))%1;
  const jump=rider.leap>0?Math.sin(rider.leap*Math.PI/1.1):0;
  const sway=Math.sin(time*2.1+phase),cycle=actor.cycle*Math.PI*2;
  const beat=moving?Math.cos(cycle):0;
  const twist=moving?.132*beat:.052*sway;
  const contact=Math.sqrt(.682**2-reach**2);
  const height=moving?contact+(.682-contact)*Math.abs(Math.sin(cycle)):.681+.004*sway;
  const watch=rider.state==='waiting'&&!moving;
  const hail=watch&&distance<23&&!rider.bags&&(rider.slot===0||rider.id%3===1);
  const signal=hail?Math.min(1,Math.max(0,(23-distance)*.27),Math.max(0,1.2+1.5*Math.sin(time*2.3+phase))):0;
  joints.hip.position.y=.066+height+.65*jump;
  if(joints.hem) {
    joints.hem.scale.z=moving?1.36:1;
    joints.hem.rotation.x=moving?-.089-.06*Math.sin(cycle*2):0;
  }
  joints.hip.position.x=moving?.029*Math.sin(cycle):.022*sway;
  joints.chest.rotation.set(running?.23:moving?.084:.016*sway,twist,.035*sway+.27*jump);
  joints.head.rotation.set(.045*Math.sin(time*3+phase)-.11*jump,watch?.36*Math.sin(time*1.3+phase):-.65*twist,.041*sway);
  for(const side of sides) {
    const step=(actor.cycle+(side>0?.5:0))%1;
    const swing=Math.max(0,-Math.sin(step*Math.PI*2));
    const forward=moving?reach*(step<.5?1-4*step:-Math.cos((step-.5)*Math.PI*2)):side*.042;
    const lift=moving?(joints.hem?.09:running?.222:.14)*swing:0;
    const drop=height-lift-jump*(side>0?.21:.1);
    const bend=Math.acos(Math.min(1,Math.hypot(forward,drop)/.69));
    const tilt=-Math.atan2(forward,drop);
    joints['thigh'+side].rotation.x=tilt-bend;
    joints['shin'+side].rotation.x=bend*2;
    joints['foot'+side].rotation.x=-tilt-bend+swing*(moving?.35:0);
    const wave=side===(rider.id%2?1:-1)?signal:0;
    const arm=joints['arm'+side], forearm=joints['forearm'+side];
    arm.rotation.x=-.49*wave-side*beat*(rider.bags?.14:running?.73:.51)+.08*sway;
    arm.rotation.z=side*(.041+jump*1.53+wave*(1.35+.18*sway));
    forearm.rotation.x=rider.bags?-.06:running?-.89:-.24-.18*sway-.2*wave;
    forearm.rotation.z=wave*side*(1.13+.39*Math.sin(time*9+phase));
    if(rider.bags) joints['bag'+side].rotation.x=-arm.rotation.x*.68+.05*sway;
  }
}

export function crowd(scene) {
  const actors=new Map();
  let sunrise;
  function remove(rider,actor) {
    scene.remove(actor.group);
    actor.mesh.skeleton.dispose();
    actors.delete(rider);
  }
  function show(rider,game,time,distance,animal=false) {
    let actor=actors.get(rider);
    const detail=animal||distance<(actor?.detail?28:24);
    if(actor&&actor.detail!==detail) {remove(rider,actor);actor=null;}
    if(!actor) {
      const look=animal?rider.id%4:streetLook(rider);
      const key=animal?`goat:${look}`:`${rider.persona||''}:${look}:${!!rider.bags}:${detail}`;
      if(!people.has(key)) people.set(key,animal?goat(look):person(rider.persona,look,rider.bags,detail));
      const design=people.get(key),group=new THREE.Group(),mesh=puppet(design);
      if(design.portrait) mesh.joints.head.add(design.portrait.clone());
      if(design.shirt) mesh.joints.chest.add(design.shirt.clone());
      const scale=animal?rider.scale:stature[rider.persona]??.929+(look%7)*.022;
      mesh.scale.setScalar(scale);group.add(mesh);
      shadow(group,animal?1:1.34,animal?1.6:.91);
      actor={group,mesh,detail,scale,x:rider.x,z:rider.z,cycle:(rider.id*.38197)%1};
      actors.set(rider,actor);scene.add(group);
    }
    const {group,mesh}=actor;
    const edge=rider.edge!==undefined&&!animal?rider.dir*rider.side*.69:0;
    const east=rider.x+Math.cos(rider.heading)*edge, south=rider.z-Math.sin(rider.heading)*edge;
    group.visible=true;
    group.position.set(east,.045+ground(east,south),south);
    group.rotation.y=rider.heading;
    if(animal) trot(mesh.joints,rider,game.goats,time);
    else {
      let step=0;
      if(rider.state==='coming'||rider.state==='gone') {
        const entrance=door(game.kombi);
        step=Math.max(0,1-Math.hypot(east-entrance.x,south-entrance.z)/.9);
      }
      mesh.position.y=.28*step;
      mesh.rotation.x=.15*step;
      mesh.scale.y=actor.scale*Math.min(1,(93-distance)/16);
      stride(actor,rider,time,distance,!!game.haggle);
    }
  }
  return (game,time,motion)=>{
    sunrise??=scene.children.find(child=>child.seatRiders);
    sunrise?.seatRiders(game.aboard,game.haggle?.pid);
    const animate=motion??sunrise?.motion??1;
    for(const {group} of actors.values()) group.visible=false;
    for(const list of [game.walkers,game.waiting,game.leaving]) for(const rider of list) {
      const distance=Math.hypot(rider.x-game.kombi.x,rider.z-game.kombi.z);
      if(distance<93&&(!game.haggle||distance>3.8)) show(rider,game,time*animate,distance);
    }
    if(game.goats.on) for(const animal of game.goats.herd) show(animal,game,game.t*animate,0,true);
    for(const [rider,actor] of actors) if(!actor.group.visible) remove(rider,actor);
  };
}

const railRed='#cd3933',railBlue='#137784',railSteel='#536276';

function railPaint() {
  const brush=canvas(1024,512);
  const glass=brush.createLinearGradient(0,0,0,192);
  glass.addColorStop(0,'#212944');glass.addColorStop(.38,'#72a6ba');
  glass.addColorStop(.52,'#365573');glass.addColorStop(1,'#141935');
  brush.fillStyle=glass;brush.fillRect(0,0,1024,192);
  for(let index=0;index<4;index++) {
    const left=index*256;
    for(let column=0;column<2;column++) {
      const center=left+65+column*116, up=Math.sin(left+column*5)*13;
      brush.fillStyle='#141932b5';
      brush.beginPath();brush.ellipse(center,105+up,26,34,.16*column,0,Math.PI*2);brush.fill();
      brush.beginPath();brush.ellipse(center,181+up,54,53,0,0,Math.PI*2);brush.fill();
    }
    brush.fillStyle='#acd1db40';
    for(const gap of [0,63]) {
      brush.beginPath();brush.moveTo(left+115+gap,0);brush.lineTo(left+160+gap,0);
      brush.lineTo(left+55+gap,192);brush.lineTo(left+10+gap,192);brush.fill();
    }
    brush.fillStyle='#adc9d2';brush.fillRect(left,44,256,4);
    brush.lineWidth=14;brush.strokeStyle=dark;brush.strokeRect(left,0,256,192);
  }
  brush.fillStyle=dark;brush.fillRect(0,192,1024,128);
  for(let row=0;row<9;row++) {
    brush.fillStyle=railSteel;brush.fillRect(0,197+row*14,512,7);
    brush.fillStyle='#7e8c9f';brush.fillRect(0,197+row*14,512,2);
  }
  for(let left=0;left<=512;left+=64) {brush.fillStyle='#292336';brush.fillRect(left,192,7,128);}
  brush.save();brush.beginPath();brush.rect(512,192,512,128);brush.clip();
  for(let index=0;index<7;index++) {
    const left=516+index*89;
    brush.fillStyle=gold;brush.beginPath();brush.moveTo(left,195);brush.lineTo(left+45,195);
    brush.lineTo(left-2,318);brush.lineTo(left-47,318);brush.fill();
  }
  brush.restore();
  for(const [offset,color] of [[320,railRed],[416,railBlue]]) {
    brush.fillStyle=color;brush.fillRect(0,offset,1024,96);
    brush.fillStyle=cream;brush.font='italic 900 84px "Barlow Condensed",sans-serif';
    brush.fillText('CITY RAIL',186,offset+78,369);
    for(let index=0;index<3;index++) {
      brush.fillStyle=index===1?gold:cream;
      brush.fillRect(10+index*36,offset+16+index*24,155-index*36,14);
    }
    brush.fillStyle=gold;brush.fillText('07',625,offset+78);
    brush.fillStyle=cream;brush.fillRect(786,offset+5,222,86);
    brush.fillStyle=railSteel;brush.fillRect(894,offset+5,7,87);
    brush.fillRect(858,offset+32,13,26);brush.fillRect(921,offset+32,13,26);
  }
  const map=texture(brush);
  return new THREE.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.18});
}

function locomotive(body,paint,center) {
  body.box(railRed,0,2.26,center-1.33,2.76,2.47,9.81);
  body.box(railRed,0,2.401,center+4.39,3.02,2.769,3.756);
  body.box(cream,0,3.772,center+4.436,3.143,.195,3.94);
  body.box(railSteel,0,3.506,center-1.32,2.894,.188,9.786);
  for(const offset of [-4.85,-2.823,-.796]) {
    body.post(railSteel,0,3.632,center+offset,1.459,.163,1.459,12);
    body.post(dark,0,3.719,center+offset,1.236,.044,1.236,12);
  }
  body.box(railSteel,0,3.775,center+1,.91,.43,.96);
  body.box(dark,0,3.993,center+1,1.03,.097,1.09);
  body.box(dark,0,2.908,center+6.28,2.832,1.167,.08);
  paint.panel([518,196,495,120],[0,.884,center+6.371],2.981,.49);
  for(const side of sides) {
    paint.panel([3,3,250,186],[side*.677,2.912,center+6.327],1.292,1.047);
    body.line(dark,[side*.97,2.408,center+6.353],[side*.276,2.693,center+6.353],.04);
    body.post(dark,side*1.083,1.762,center+6.334,.527,.18,.527,12,half);
    body.post(cream,side*1.083,1.762,center+6.438,.395,.04,.395,12,half);
    body.line(gold,[0,1.363,center+6.314],[side*1.475,2.061,center+6.314],.127);
    body.box(gold,side*1.515,2.028,center+4.375,.038,.136,3.78);
    paint.panel([259,3,250,186],[side*1.517,2.904,center+4.95],1.701,1.063,side*half);
    paint.panel([617,325,133,86],[side*1.521,1.567,center+4.91],1.072,.587,side*half);
    paint.panel([3,326,561,84],[side*1.391,2.141,center-1.546],5.33,.801,side*half);
    paint.panel([6,197,498,116],[side*1.393,3.032,center-1.816],7.819,.709,side*half);
    body.box(gold,side*1.389,1.443,center-1.78,.033,.172,8.87);
    for(const offset of [-5.883,-3.011,.233,2.02]) body.post(railSteel,side*1.489,1.61,center+offset,.063,1.109,.063,6);
    body.box(railSteel,side*1.489,2.144,center-1.935,.079,.081,7.921);
  }
  body.box(dark,0,.736,center+6.498,.706,.392,.254);
}

export function train(scene) {
  const body=new Batch(),paint=new Panels(railPaint(),1024,512),root=new THREE.Group();
  scene.add(root);
  for(let index=0;index<6;index++) {
    const center=(index-2.5)*13;
    body.box(dark,0,.727,center,2.93,.518,index===5?12.681:12.91);
    body.box(railSteel,0,1.02,center,3.123,.132,12.692);
    for(const side of sides) {
      for(const offset of [-.67,.67]) {
        const axle=center+4.47*side+offset;
        body.post(dark,0,.473,axle,.948,2.925,.948,10,0,half);
        body.post(railSteel,0,.473,axle,.627,2.965,.627,8,0,half);
      }
      body.box(railSteel,0,.473,center+4.47*side,2.987,.171,1.614);
    }
    if(index===5) {locomotive(body,paint,center);continue;}
    body.box(railBlue,0,2.337,center,3.04,2.54,12.579);
    body.box(cream,0,3.634,center,3.164,.213,12.657);
    body.box('#dbc7b9',0,3.763,center,2.49,.131,12.604);
    body.box(gold,0,1.387,center,3.071,.124,12.624);
    body.box(cream,0,3.29,center,3.071,.067,12.624);
    for(const end of sides) {
      body.box(railSteel,0,3.884,center+end*2.162,1.83,.222,2.374);
      body.box(cream,0,2.235,center+end*5.074,3.062,2.326,1.335);
    }
    for(const side of sides) {
      const yaw=side*half;
      for(let pane=-3;pane<=3;pane++) {
        const forward=center+pane*1.678;
        paint.panel([((pane+index+4)%4)*256+2,2,252,188],[side*1.542,2.698,forward],1.422,.987,yaw);
        if(Math.abs(pane)===3) paint.panel([787,421,218,86],[side*1.54,1.631,forward],1.28,1.157,yaw);
      }
      paint.panel([3,419,559,87],[side*1.544,1.838,center],3.116,.499,yaw);
      for(const end of sides) paint.panel([7,197,495,117],[side*1.542,1.81,center+end*3.072],1.985,.4,yaw);
    }
  }
  body.mesh(root);paint.mesh(root);
  return state=>{
    root.visible=!!state;
    if(state) {
      root.position.set(state.x,ground(state.x,state.z),state.z);
      root.rotation.y=half*state.dir;
    }
  };
}
