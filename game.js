(() => {
'use strict';
const canvas=document.querySelector('#game'), ctx=canvas.getContext('2d');
const $=s=>document.querySelector(s), art=new Image(); art.src='assets/whale-motion.png';
// Build a hard-edged sprite mask once, without pixel reads on local file URLs.
const combat=document.createElement('canvas'),sheet=new Image();
combat.width=0;
sheet.onload=()=>{
 const mask=document.createElement('canvas');
 mask.width=combat.width=sheet.width;mask.height=combat.height=sheet.height;
 const m=mask.getContext('2d'),c=combat.getContext('2d');
 m.drawImage(sheet,0,0);m.globalCompositeOperation='destination-in';
 for(let i=0;i<5;i++)m.drawImage(mask,0,0);
 m.globalCompositeOperation='source-over';
 for(let i=0;i<5;i++)m.drawImage(mask,0,0);
 c.drawImage(mask,0,0);c.globalCompositeOperation='source-in';c.drawImage(sheet,0,0);
};
sheet.src='assets/combat.png';
const turns=new Image(),flight=new Image();
turns.src='assets/whale-directions.png';flight.src='assets/flight.png';
const sleeve=new Image();sleeve.src='assets/whale-sleeve.png';
const {FreeSize,themes,readSettings}=GameExperience,settings=readSettings(),power=new FreeSize();
let theme=themes[settings.theme];
let charge=0,charging=false,motion=settings.motion,hudClock=0,quiet=false,collisionChecks=0;
const {SpatialGrid,sweep}=GamePhysics;
const grab=new GrabMotion();let crouch=0,heldImpacts=0,supportBlend=0;
const STREET=1550, G=900, names={...Districts.labels,heli:'军用直升机',tiga:'迪迦',tree:'行道树',wheel:'摩天轮',carousel:'旋转木马',bench:'长椅',parasol:'遮阳伞',balloon:'热气球',ball:'沙滩球',car:'小汽车',bus:'公交车',person:'小人',plane:'飞机',debris:'建筑碎块',lamp:'路灯',sign:'广告牌',tank:'储水罐'};
let cinema=false,baseScale=1;
let W=innerWidth,H=innerHeight,scale=1,ground=650,cam=0,time=0,last=0,paused=true,started=false;
let buildings=[],objects=[],particles=[],broken=0,total=0,shake=0,held=null,hover=null;
let keys={},pointer={x:0,y:0,wx:0,wy:0},samples=[],sound=settings.sound,audio=null,toastUntil=0,planeClock=0;
let fish={idleSince:time,x:650,z:0,vz:0,y:0,vy:0,h:440,w:264,face:1,walk:0,slam:false,cool:0,attack:0,dash:0,land:0,throwPose:0,speed:0,gait:0,pivot:0,settle:0};
const rnd=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function resize(){W=innerWidth;H=innerHeight;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=W*dpr;canvas.height=H*dpr;baseScale=Math.min(H*.48/440,W/490);scale=baseScale;ground=(H-clamp(H*.239,72,320))/scale;ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();
function enableAudio(){
 if(!sound||paused)return;
 try{
  audio??=new HarborSounds(new AudioContext());
  if(audio.ctx.state==='suspended')audio.ctx.resume();
 }catch{audio=null;}
}
function silence(){
 if(!audio)return;
 audio.stop();
 const context=audio.ctx;
 audio=null;
 setTimeout(()=>context.close(),90);
}
function play(name,x=fish.x,volume=1,pitch=1){
 if(sound&&!paused&&audio)audio.play(name,x-fish.x,volume,pitch);
}
function toast(s){$('#toast').textContent=s;toastUntil=time+2;$('#toast').style.opacity=1}
function burst(x,y,color,n=12,force=150,z=fish.z){for(let i=0;i<n;i++)particles.push({x,y,z,vx:rnd(-force,force),vy:rnd(-force,force/2),life:rnd(.3,.9),max:1,color,r:rnd(2,6)})}
function object(type,x,y,vx=0,vy=0){const size={...Districts.sizes,heli:[192,75],tree:[58,88],wheel:[210,260],carousel:[130,108],bench:[52,30],parasol:[62,62],balloon:[80,108],ball:[46,46],car:[34,19],bus:[56,23],person:[8,14],plane:[76,21],debris:[30,28],lamp:[14,48],sign:[52,45],tank:[38,42]}[type];const o={type,x,y,z:fish.z,w:size[0],h:size[1],vx,vy,angle:0,spin:0,age:0,hit:0,color:['#6d8cad','#b5a9bd','#91aaa1','#c5ae95'][Math.floor(rnd(0,4))],cruise:['car','bus'].includes(type)?vx:0,flying:type==='plane',anchored:['lamp','sign','tank'].includes(type),dead:false};objects.push(o);return o}
const loadedStreets=new Set();
const districts=['海风街','蓝湾中心','潮汐大道','鲸落广场','灯塔路','珊瑚商街','白帆港','星沙湾'];
let citySeed=0;
const ruins=new Map(),uprooted=new Set(),damagedRides=new Map();
// Store only floors that have changed. Each bay retains its own load-bearing core.
function floorState(id,i){
 const cells=ruins.get(id)?.[i]||[155,115,115,155];
 return {cells,alive:cells.some(Boolean),direction:1,scar:cells.some((v,j)=>v<(j===0||j===3?155:115))};
}
function bay(b,x){return clamp(Math.floor(4*(x-b.x)/b.w),0,3)}
// Impact effects use the hit's world position, even if the player has moved on.
const contactFx={
 clouds:[], chips:[], rings:[],pause:0,kick:0,dir:0,age:0,
 reset(){this.clouds=[];this.chips=[];this.rings=[];this.pause=this.kick=this.age=0;},
 push(power,dir=0){
  if(!motion)return;
  this.pause=Math.max(this.pause,power===3?.065:power===2?.046:.026);
  this.kick=power;this.age=0;this.dir=dir;
 },
 ground(x,z,size){
  this.rings.push({x,z,size,t:0});
  for(let n=-6;n<=6;n++)this.clouds.push({x:x+n*14,y:-6,z,t:0,v:n*23,s:24+Math.abs(n)*3});
 },
 fracture(x,y,z,dir,glass){
  if(z<fish.z-400||Math.abs(x-fish.x)>1150)return;
  this.clouds.push({x,y,z,t:0,v:dir*68,s:glass?19:32});
  for(let n=0;n<(glass?8:4);n++)this.chips.push({x,y,z,t:0,vx:dir*rnd(40,238),vy:rnd(-180,40),a:rnd(0,6),glass});
  if(glass)play('chime',x,.72);
 },
 tick(dt){
  this.age+=dt;
  this.clouds=this.clouds.slice(-58).filter(o=>(o.t+=dt)<.76);
  this.rings=this.rings.filter(o=>(o.t+=dt)<.64);
  this.chips=this.chips.slice(-145).filter(o=>{
   o.t+=dt;o.x+=o.vx*dt;o.vy+=780*dt;o.y+=o.vy*dt;o.a+=dt*10;
   if(o.y>0){o.y=0;o.vy*=-.34;o.vx*=.56}
   return o.t<.84;
  });
 },
 paint(){
  ctx.save();
  for(const o of this.clouds){
   if(o.z<fish.z-400)continue;
   const [x,y,k]=Quay.point(o.x+o.v*o.t,o.y-29*o.t,o.z);
   const r=(.32+o.t*1.8)*o.s*k;
   ctx.globalAlpha=.7*(1-o.t/.76);
   const g=ctx.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,'#ffedd3');g.addColorStop(.62,'#e3d2b698');g.addColorStop(1,'#c5b69800');
   ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  for(const o of this.chips){
   if(o.z<fish.z-400)continue;
   const [x,y,k]=Quay.point(o.x,o.y,o.z);
   ctx.save();ctx.translate(x,y);ctx.rotate(o.a);ctx.scale(k,k);
   ctx.globalAlpha=1-o.t/.84;ctx.fillStyle=o.glass?(Math.sin(o.a*3)>.1?'#fff':'#86e6ff'):'#966452';
   ctx.beginPath();ctx.moveTo(-4,3);ctx.lineTo(1,-8);ctx.lineTo(4,2);ctx.fill();ctx.restore();
  }
  ctx.restore();
 }
};
function impactBay(b,i,j,amount,force){
 const floor=b.blocks[i];if(!floor?.cells[j]||amount<=0)return;
 if(encounter.firstBreak===null)encounter.firstBreak=time;
 if(!ruins.has(b.id))ruins.set(b.id,{});
 ruins.get(b.id)[i]=floor.cells;
 floor.cells[j]=Math.max(0,floor.cells[j]-amount);
 floor.scar=true;floor.direction=Math.sign(force)||fish.face;
 const w=b.w/4,x=b.x+(j+.5)*w,y=-(i+.5)*30;
 burst(x,y,'#b7ab99',5,85,b.z+44);
 if(floor.cells[j]>0){play('hit',x,.38);return}
 if(Math.abs(fish.x-x)<850)patrol.notice();
 encounter.wreck(b);
 if([1,4,7].includes(b.skin))play('glass',x,.53);
 if(!b.fire&&((Math.floor(b.x)+i+j)%4===0))b.fire={at:time,x,y};
 Quay.explode({x:x-w/2,z:b.z,palette:b.palette,w},i,floor.direction);
 contactFx.fracture(x,y,b.z+44,floor.direction,[1,4,7].includes(b.skin));
 const o=object('debris',x,y,force*.7+rnd(-35,35),rnd(-110,-35));
 Object.assign(o,{z:b.z,w:w-2,h:23,color:b.color,spin:rnd(-4,4),origin:b.id});
 floor.alive=floor.cells.some(Boolean);
 cityLife.incidents++;
 if(cityLife.incidents>=32){
  const key=b.z+'/'+Math.floor(b.x/STREET);
  if(!cityLife.outages.has(key)){
   cityLife.outages.add(key);
   for(const other of buildings)if(other.z===b.z&&Math.floor(other.x/STREET)===Math.floor(b.x/STREET))other.blackout=true;
  }
 }
 if(!floor.alive)broken++;
 shake=Math.max(shake,3);play('break',x);
}
// Damage a tapered swath of the facade once per crossing, not every frame.
function crushWall(b,column,base,dir,mass){
 let count=0;
 for(let i=base;i<Math.min(b.floors,base+Math.ceil(5*mass));i++){
  for(let j=0;j<4;j++){
   const d=Math.hypot((i-base-1.35*mass)/3.25,(j-column)/1.72)/mass;
   if(d>1.13||!b.blocks[i]?.cells[j])continue;
   impactBay(b,i,j,(285-169*d)*Math.sqrt(mass),dir*158*mass);
   count++;
  }
 }
 if(count){play('crush',b.x,.74);shake=Math.max(shake,3*mass);
  if(time-(b.lastShock??-1)>.42){contactFx.push(mass>1.24?2:1,dir);b.lastShock=time}
 }
}
function bodyContact(actor,mass,landing=false){
 const whale=actor===fish,key=whale?'whaleTouch':'heroTouch';
 const r=(whale?55*power.size:49)+(landing?38:0);
 for(const o of objects){
  if(!o.fixture||o.dead||o===held||o===grab.target||Math.abs(o.z-actor.z)>r+12||actor.y<o.y-o.h/2||time<(o.placedUntil??0))continue;
  if((o.type==='track'||o.type==='station')&&whale&&!landing&&mass<1.3)continue;
  if(Math.abs(o.x-actor.x)<o.w*.32+r*.7)breakPark(o,Math.sign(o.x-actor.x)||1);
 }
 for(const b of buildings){
  if(actor.x<b.x-r||actor.x>b.x+b.w+r||actor.z+r<b.z+44||actor.z-r>b.z+132+16*b.style){
   b[key]=0;continue;
  }
  const col=bay(b,actor.x),base=Math.max(0,Math.floor(-actor.y/30)),bit=1<<(col+4*Math.min(6,Math.floor(base/2)));
  if(base>=b.floors||(!landing&&(b[key]&bit)))continue;
  b[key]=(b[key]||0)|bit;
  crushWall(b,col,base,actor.x<b.x+b.w*.5?1:-1,mass);
 }
}
function addStreet(index){
 // Seed the layout by location so a rebuilt street retains its skyline.
 let seed=citySeed^Math.imul(index+1,0x9e3779b1);
 function range(min,max){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return min+(max-min)*seed/4294967296;
 }
 const start=index*STREET,end=start+STREET;
 for(let row=0;row<5;row++){
  const z=row*Quay.step;
  function spawn(...args){const toy=object(...args);toy.z=z;return toy}
  for(let lot=0;lot<3;lot++){
   const l=start+lot*Quay.lot;
   const kind=Quay.zone(l+30,row),district=Quay.district(l+30,row);
   const beacon=index%3===2&&row===1&&lot===0;
   const wheel=index%3===1&&row===3&&lot===0;
   function plant(type,offset,depth=47,pink=false){
    const key=type==='track'?'rail/'+(index*10+Math.floor(offset/155)):[index,row,lot,offset,depth].join('/');
    if(uprooted.has(key))return;
    const o=spawn(type,l+offset,0);
    Object.assign(o,{z:z+depth,y:-o.h/2,anchored:true,fixture:key,pink,dent:damagedRides.get(key)});
   }
   if(row===2&&lot===0){
    for(let k=0;k<10;k++)plant('track',k*155+77.5,23);
   }
   if(district==='station')plant('station',242,38);
   if(district==='shrine'){
    plant('torii',245,48);plant('lantern',147,43);plant('lantern',344,43);
    for(const u of [75,145,377,440])plant('tree',u,116,true);
   }else if(district==='port'){
    plant('crane',153,79);plant('cargo',280,48);plant('cargo',381,48);plant('ship',360,137);
   }else if(district==='bridge'){
    for(const u of [86,258,430])plant('bridge',u,25);
   }else if(district==='rides'){
    plant('coaster',158,42);plant('swingBoat',385,48);
   }else if(wheel){plant('wheel',204,30);plant('carousel',398,40)}
   else if(kind===1||kind===4){
    for(let k=0;k<6;k++)plant('tree',72+k*73,112+(k%2)*24,kind===4);
    for(const x of [76,278,445])plant('tree',x,42,kind===4);
    for(const x of [178,363])plant('bench',x);
   }else if(kind===2){for(let k=0;k<4;k++)plant('parasol',80+k*110,58)}
   else if(!beacon){
    if(district==='homes'){plant('pole',40,39);plant('pole',430,39);plant('vendor',186,31)}
    else if(district==='market'){plant('vendor',43,28);plant('vendor',459,28)}
    else plant('tree',48,65);
   }
   if(beacon){
    const id='light-'+index;
    const blocks=Array.from({length:13},(_,i)=>floorState(id,i));
    buildings.push({id,x:l+341,z,w:88,floors:13,beacon:true,style:0,blocks,palette:0,color:'#ffe0ba'});
   }else if(!kind&&!wheel){
    for(let slot=0;slot<3;slot++){
     const x=l+60+slot*139,w=range(93,123);
     const landmark=district!=='homes'&&district!=='towers'&&slot===1&&lot===(index+row+2)%3;
     const floors=district==='homes'?2+slot%2:district==='towers'?10+slot:landmark?12:Math.floor(range(4,9+row%2));
     const id=row+'-'+index+'-'+lot+'-'+slot;
     const blocks=Array.from({length:floors},(_,i)=>floorState(id,i));
     const family=[[0,6,2,3,5,7],[6,3,2,0,4,7],[1,7,4,3,5,0],[5,2,3,6,7,1],[4,1,7,5,0,6]][row];
     const skin=district==='towers'?[1,4,7][slot]:landmark?(row%2?4:0):family[(index+lot*2+slot)%family.length];
     buildings.push({id,x,z,w,floors,district,landmark,skin,style:(slot+index+row)%4,blocks,palette:Math.floor(range(0,4)),color:theme.blocks[0]});
    }
   }else if(kind>0&&kind<5&&!wheel){
    spawn('ball',l+181,-23);spawn('ball',l+285,-23);
   }
   for(let j=0;j<2;j++){
    const x=l+100+232*j;
    const vehicle=spawn(range(0,1)<.2?'bus':'car',x,-10,range(12,30));
    vehicle.cruise+=20;vehicle.vx=vehicle.cruise;
    if(vehicle.type==='bus')Object.assign(vehicle,{w:68,h:27,y:-13.5});
    for(let k=0;k<2+(lot===0?1:0);k++){
     const p=spawn('person',x+50+18*k,-10,k===1?-13:14);
     Object.assign(p,{z:z+(j?17:-14)+k*4,w:10,h:19,pace:74+Math.random()*48,phase:Math.random()*6,coat:['#d35441','#f4bb4d','#294358','#f3efe5','#448c91'][Math.floor(Math.random()*5)]});
    }
   }
   const lamp=spawn('lamp',l+42,-24);
   lamp.junction=index*3+lot;lamp.row=row;
   if(!kind)spawn(lot%2?'tank':'sign',l+435,-22);
  }
  if(index>=2&&row%2===0){
   const balloon=spawn('balloon',start+670,-260,-22);
   balloon.floating=true;balloon.tint=['#ec8569','#649abe','#d798bf','#68b796'][index%4];
  }
  if(index===0&&row===0)spawn('car',750,-9.5);
 }
 loadedStreets.add(index);
}
// Use the same clock and intersection ID for the light and the queue.
function signalPhase(junction,row){
 const t=(time+junction*3.3+row*2.4)%12;
 return t<6.7?0:t<8?1:2;
}
function airborneType(o){
 return o.type==='plane'||o.type==='heli'||o.type==='balloon';
}
function isVehicle(o){
 return o.type==='car'||o.type==='bus'||airborneType(o);
}
function wreckVehicle(o){
 if(!isVehicle(o)||o.wreck||o===held||o.dead)return;
 const large=o.type==='heli'||o.model===2||o.type==='plane'&&o.lane!=null;
 o.floating=false;
 if(o.rail){o.anchored=false;o.rail=false}
 if(o.type==='balloon'){
  // Once the envelope pops the physics body is the basket.
  burst(o.x,o.y-12,o.tint||'#fc9165',32,207,o.z);
  burst(o.x,o.y-16,'#fff4cf',18,165,o.z);
  o.y+=Math.min(36,-o.y-10);o.w=31;o.h=20;
  o.wreck={at:time,seed:rnd(0,6),heat:0};
  o.hit=time;play('spit',o.x,.86,.76);return;
 }
 o.wreck={at:time,seed:rnd(0,6),heat:large?6:4,large};
 o.flying=false;o.cruise=0;o.braking=false;o.flash=undefined;
 if(o.model||o.type==='plane')delete o.patrol;
 if(airborneType(o)){
  o.wreck.trail=[];o.wreck.facing=o.vx>0?-1:1;
  o.spin=(Math.sign(o.vx)||1)*rnd(1.7,3.2);
 }
 o.hit=time;
 burst(o.x,o.y,'#ffd177',large?22:10,large?230:145,o.z);
 burst(o.x,o.y,'#433c39',large?10:5,110,o.z);
 play('boom',o.x,large?.72:.39,large?.78:1.32);
 shake=Math.max(shake,large?4:1.7);
}
function trafficStep(dt){
 const lanes=[[],[],[],[],[]];
 for(const o of objects){
  if(!o.cruise||o.service!=null||o.patrol||o.dead||o===held||Math.abs(o.x-fish.x)>1100||Math.abs(o.z-fish.z)>850)continue;
  lanes[Math.round(o.z/Quay.step)].push(o);
 }
 for(let row=0;row<lanes.length;row++){
  const lane=lanes[row].sort((a,b)=>b.x-a.x);
  let front=Infinity;
  for(const o of lane){
   const nose=o.x+o.w/2;
   const junction=Math.ceil((nose+58)/Quay.lot);
   const gap=junction*Quay.lot-58-nose;
   const phase=signalPhase(junction,row);
   let space=front-nose-12;
   if(phase===2||(phase===1&&gap>16))space=Math.min(space,gap);
   if(encounter.firstBreak!==null&&Math.abs(o.z-fish.z)<160&&fish.x>nose&&fish.x-nose<300)space=Math.min(space,fish.x-nose-58);
   const target=clamp(space*2,0,o.cruise);
   o.roadSpeed=Math.min(Math.max(0,space/dt),o.vx+clamp(target-o.vx,-96*dt,38*dt));
   o.braking=o.roadSpeed<o.cruise*.72;
   front=o.x-o.w/2;
  }
 }
}
function streamCity(){
 const current=Math.floor(fish.x/STREET);
 const margin=Math.max(2,Math.ceil((W/scale+500)/STREET));
 const first=Math.max(0,current-margin),last=Math.max(3,current+margin);
 let changed=false;
 for(let i=first;i<=last;i++){
  if(loadedStreets.has(i))continue;
  addStreet(i);changed=true;
 }
 // Keep an extra street behind the camera to avoid churn at a boundary.
 for(const i of loadedStreets){
  if(i>=first-1&&i<=last+1)continue;
  loadedStreets.delete(i);changed=true;
 }
 if(!changed)return;
 const visible=x=>loadedStreets.has(Math.floor(x/STREET));
 buildings=buildings.filter(b=>visible(b.x)).sort((a,b)=>a.z-b.z||a.x-b.x);
 objects=objects.filter(o=>o===held||o===grab.target||((o.patrol||o.type==='heli')&&o.flying)||visible(o.x));
 total=broken=0;
 for(const b of buildings){
  b.blackout=cityLife.outages.has(b.z+'/'+Math.floor(b.x/STREET));
  total+=b.floors;
  broken+=b.blocks.filter(block=>!block.alive).length;
 }
}
// Original sprite atlas adapted from the supplied Tiga and GUTS Wing references.
const encounter={
 art:new Image(),
 frames:[[136,5,239,485],[595,9,327,478],[1052,14,445,469],[108,515,306,494],[581,552,360,450],[1045,527,467,205],[1050,695,413,323]],
 reset(){
  this.guard=false;this.resist=false;this.evade=0;this.toss=null;this.life=0;this.recoil=0;this.firstBreak=null;this.impact=null;this.impacts=[];this.reaction=null;this.phase='waiting';this.t=0;this.blocks=new Set();this.hits=0;this.round=0;
  this.z=0;this.run=0;this.beams=[];this.lights=[];this.x=0;this.y=0;this.side=1;
 },
 change(p){this.phase=p;this.t=0;},
 get fighting(){return !this.toss&&grab.target?.type!=='tiga'&&(this.phase==='duel'||this.phase==='return')},
 pickHero(){
  if(!this.fighting||!nearby(this))return null;
  const [x,y,k]=Quay.point(this.x,this.y-200,this.z);
  if(Math.abs(x-pointer.wx)>117*k||Math.abs(y-pointer.wy)>199*k)return null;
  return {type:'tiga',x:this.x,y:this.y-195,z:this.z,w:232,h:292,angle:0,vx:0,vy:0,side:this.side};
 },
 launch(o,vx,vy,hard){
  this.x=o.x;this.z=o.z;this.y=o.y;
  this.recoil=0;this.run=0;this.pose=1;this.beams=this.beams.filter(b=>!b.wide);
  if(hard)play('sweep',o.x);this.toss={vx,vy,hard,age:0,rest:0,dir:Math.sign(vx)||fish.face,hit:new Set()};
 },
 tumble(dt){
  const a=this.toss;
  if(a.rest){
   a.rest+=dt;
   if(a.rest>.98){this.toss=null;this.think=0;this.cycle=0;this.pose=1}
   return;
  }
  a.age+=dt;a.vy+=G*dt;
  this.x+=a.vx*dt;this.y+=a.vy*dt;
  if(this.x<50){this.x=50;a.vx=Math.abs(a.vx)*.35;a.dir=1}
  if(a.hard){
   for(const o of objects){
    if(o.dead||o.wreck||!(o.flying||o.floating||o.fixture)||!nearby(o,this.z))continue;
    if(Math.abs(o.x-this.x)>98+o.w/2||Math.abs(o.y-this.y)>108+o.h/2)continue;
    if(o.fixture){breakPark(o,a.dir);continue}
    wreckVehicle(o);o.vx=a.vx*.42;o.vy=a.vy*.26-62;
   }
   for(const b of buildings){
    if(!nearby(b,this.z)||a.hit.has(b)||this.x+105<b.x||this.x-105>b.x+b.w)continue;
    const i=clamp(Math.floor(-this.y/30),0,b.floors-1);
    if(this.y<-b.floors*30-56||!b.blocks[i].alive)continue;
    a.hit.add(b);a.vx*=.74;
    crushWall(b,a.dir>0?0:3,Math.max(0,i-2),a.dir,1.68);
    play('hit',this.x);shake=7;
   }
  }
  if(this.y<-75)return;
  const x=this.x;
  this.y=0;this.side=x>=fish.x?1:-1;
  if(a.hard){
   this.toss=null;
   contactFx.push(3);contactFx.ground(this.x,this.z,1.15);this.strike(x,-72,140,3,true);
   if(this.phase==='down')return;
   this.toss=a;this.recoil=0;shake=8;
   burst(x,-8,'#ffe2a0',36,295,this.z);play('slam',x,.95,.88);
  }
  a.rest=a.hard?.01:.68;
 },
 paintToss(){
  const a=this.toss;
  if(this.z<fish.z-425)return;
  ctx.save();Quay.transform(this.z);ctx.translate(this.x,0);
  ellipse(0,-3,117,10,'#37447335');
  if(a.rest){
   ctx.scale(this.side,1);
   if(a.rest>=.56){const rise=clamp((a.rest-.56)/.42,0,1);ctx.rotate(-.18*(1-rise));ctx.scale(1,.69+.31*rise)}
   if(a.rest<.56)ctx.drawImage(combat,891,685,439,171,-183,-142,366,144);
   else ctx.drawImage(combat,1416,490,320,370,-136,-311,272,314);
  }else{
   ctx.translate(0,this.y);ctx.scale(a.dir,1);
   ctx.rotate(clamp(a.vy/1300,-.55,.55));
   if(a.hard)for(let i=0;i<4;i++){
    ctx.fillStyle='#fff7dcb5';ctx.fillRect(-239+i*11,-40+i*27,85,4);
   }
   ctx.drawImage(combat,452,552,428,229,-175,-99,350,188);
  }
  ctx.restore();
 },
 get space(){return W/scale;},
 // 每次石化后从零累计，首次复活保留原门槛。
 get revivalBlocks(){return 4+this.round},
 get revivalHits(){return 22+12*this.round},
 position(){
  this.z=fish.z;this.side=fish.x-cam>this.space*.58?-1:1;
  this.x=fish.x+this.side*Math.min(285,this.space*.35);
 },
 wreck(b){
  if(this.phase!=='waiting'&&this.phase!=='stone')return;
  if(this.firstBreak===null)this.firstBreak=time;
  if(this.phase==='waiting')return;
  if(this.blocks.size<this.revivalBlocks)this.blocks.add(b.z+"-"+Math.floor((b.x+b.w/2)/480));
  this.hits++;
 },
 start(){
  this.position();this.dropHeight=ground+90;this.y=-this.dropHeight;this.change('fall');play('wave',this.x,.85,.68);
 },
 fight(){
  this.change(this.round?'return':'duel');this.y=0;this.life=this.round?32:24;this.lastCount=-10;
  this.guard=this.resist=false;this.think=0;this.run=0;this.cycle=0;this.pose=1;this.recoil=0;
  burst(this.x,-12,this.round?'#ffe697':'#bdefff',36,350);shake=9;play('slam',this.x);
 },
 contains(x,y,r=0){
  if(!this.fighting||!nearby(this)||y<this.y-405-r||y>this.y+15+r)return false;
  const front=(this.x-x)*this.side;
  const extended=this.pose===2&&Math.abs(y-this.y+218)<48+r;
  return front>=-115-r&&front<=(extended?163:107)+r;
 },
 strike(x,y,r,n,landing=false){
  if(!landing&&!this.contains(x,y,r))return false;
  // The duel timer controls endurance only. Each separate hit gets its own response.
  const blocked=this.guard&&!landing&&n<3;
  const counted=!blocked&&time-this.lastCount>=2.24;
  if(blocked){n=1;play('steel',this.x,.6,1.34)}
  if(counted){
   this.life=Math.max(0,this.life-1);this.lastCount=time;
  }
  const dir=Math.abs(x-this.x)<18?this.side:Math.sign(this.x-x);
  const high=y<this.y-253,low=y>this.y-125;
  const duration=[0,.15,.21,.32][n];
  const power=Math.max(n,this.recoil>.75?this.reaction.power:0);
  this.reaction={power,dir,high,low,duration,startY:this.y};
  this.recoil=1;this.run=0;this.pose=1;
  contactFx.push(n===3?3:counted?2:1,dir);
  const px=clamp(x,this.x-88,this.x+88),py=clamp(y,this.y-350,this.y-51);
  this.impact={z:this.z,x:px,y:py,t:0,power:n,dir,blocked};
  this.impacts.push(this.impact);
  if(this.impacts.length>7)this.impacts.shift();
  if(counted)this.beams=this.beams.filter(b=>!b.wide);
  burst(px,py,n===3?'#ffb849':'#fff0a5',8+n*4,170+n*60,this.z);
  play('smack',this.x,.87,.98-n*.08);shake=Math.max(shake,3+n*2);
  if(this.life<=0){
   this.guard=this.resist=false;accent(.36);
   fish.cheer=time+1.66;this.change('down');this.blocks.clear();this.hits=0;this.y=0;
   play('break',this.x,1,.62);burst(this.x,-120,'#bac0d1',42,300);
  }
  return true;
 },
 ray(x,y,tx,ty,color,wide=0,z=this.z){
  this.beams.push({x,y,z,tx,ty,tz:fish.z,color,wide,t:0});
  burst(tx,ty,color,wide?20:5,wide?230:96);play('laser',x,wide?.9:.32,wide?.55:1.2);
  if(wide)shake=5;
 },
 wing(o){
  // The two silhouettes overlap vertically in the atlas, so clip along the gap.
  const [x,y,w,h]=this.frames[5+o.lane];
  ctx.save();ctx.scale(o.w/w,o.h/h);ctx.translate(-w/2-x,-h/2-y);
  ctx.beginPath();
  const border=[[1045,744],[1250,744],[1370,693],[1515,693]];
  for(const [a,b] of border)ctx.lineTo(a,b);
  const edge=o.lane?1024:520;ctx.lineTo(1515,edge);ctx.lineTo(1045,edge);
  ctx.closePath();ctx.clip();ctx.drawImage(this.art,x,y,w,h,x,y,w,h);ctx.restore();
 },
 step(dt){
  this.t+=dt;
  if(this.impacts.length){
   this.impacts=this.impacts.filter(hit=>(hit.t+=dt)<.38);
   this.impact=this.impacts.at(-1)??null;
  }
  this.beams=this.beams.filter(b=>(b.t+=dt)<(b.wide?.42:.16));
  if(this.toss){this.tumble(dt);return}
  if(grab.target?.type==='tiga'){
   if(held){this.x=held.x;this.z=held.z;this.y=held.y+195;
    held.angle+=Math.sin(time*15)*dt*2.7;
   }
   return;
  }
  const t=this.t;
  switch(this.phase){
   case 'waiting':if(this.firstBreak!==null&&time-this.firstBreak>=20)this.start();break;
   case 'fall':
    this.y=-this.dropHeight*(1-Math.min(1,t/1.3)**2);
    if(t>=1.3){this.fight();bodyContact(this,1.52,true)}break;
   case 'down':
    if(t>.85)this.change('stone');break;
   case 'stone':
    if(t>3&&this.blocks.size>=this.revivalBlocks&&this.hits>=this.revivalHits){
     this.round++;this.change('light');this.lights=[];
     this.beacon={x:fish.x+fish.face*180,z:fish.z};
     const people=objects.filter(o=>o.type==='person'&&!o.dead&&nearby(o)&&o.x>cam&&o.x<cam+this.space);
     for(let i=0;i<64;i++){
      const p=people[i%people.length];
      this.lights.push({z:p?.z??fish.z,x:p?p.x:cam+rnd(0,this.space),y:p?p.y:-9,delay:i*.036,arc:rnd(80,370)});
     }
     play('rise',fish.x);
    }break;
   case 'light':
    if(t>=4.3){this.start();play('rise',this.x,.84,1.2)}break;
   case 'duel':case 'return':{
    if(this.recoil>0){
     const a=this.reaction;
     this.recoil=Math.max(0,this.recoil-dt/a.duration);
     const u=1-this.recoil,arc=Math.sin(Math.PI*u);
     const distance=[0,9,17,43][a.power];
     this.x=Math.max(45,this.x+a.dir*distance*dt/a.duration*3*this.recoil**2);
     this.y=a.startY*this.recoil-arc*([0,4,11,36][a.power]+(a.low?8:0));
     if(!this.recoil){
      this.y=0;
      burst(this.x,-5,'#f4d6a2',4+a.power*2,76,this.z);
      if(a.power===3)bodyContact(this,1.12);
     }
     break;
    }
    const old=this.cycle,period=this.round?3.65:4.65;
    this.cycle=(old+dt)%period;
    const c=this.cycle;
    this.guard=c>1.75&&c<2.19;
    this.evade=Math.sin(Math.PI*clamp((c-.12)/.53,0,1));
    this.resist=breath?.phase==='inhale'&&nearby(this)&&Math.abs(this.x-fish.x)<560&&fish.face*(this.x-fish.x)>0;
    if(this.resist){
     this.guard=true;
     this.x-=this.side*dt*88;
     this.pose=1;this.y=0;this.run=0;
     if(time>=(this.dustAt||0)){
      burst(this.x,-4,'#dbceba',6,80,this.z);this.dustAt=time+.09;
     }
     break;
    }
    const thrust=Math.sin(Math.PI*clamp((c-.72)/.85,0,1));
    // Walk toward the last observed position in short, independent strides.
    if(t>=(this.think??0)){
     this.think=t+.42;
     if(Math.abs(this.x-fish.x)>56)this.side=Math.sign(this.x-fish.x);
     this.goalX=Math.max(75,fish.x+this.side*Math.min(244,this.space*.33));
     this.goalZ=fish.z;
    }
    const dx=this.goalX-this.x+this.side*(this.evade*90-21*thrust),dz=this.goalZ-this.z;
    const dist=Math.hypot(dx,dz),v=Math.min(this.round?222:164,dist*4);
    const stride=v*dt/(dist||1);
    this.x+=dx*stride;this.z+=dz*stride;
    if(dist>2)bodyContact(this,1.08);
    this.run=Math.abs(dz)>42&&Math.abs(dz)>Math.abs(dx)*.68?Math.sign(dz):0;
    this.y=-Math.min(17,dist*.35)*Math.abs(Math.sin(t*7))-this.evade*36;
    if(!nearby(this)||Math.abs(this.x-fish.x)>465||this.run){this.pose=1;break}
    this.pose=thrust>.16?2:c>2.48&&c<3.3?3:1;
    if(Math.abs(this.x-fish.x)<310&&old<1.09&&c>=1.09){
     burst(fish.x+this.side*90,fish.y-210,'#fff1a9',18,145);play('hit',this.x);shake=3;
    }
    if(old<2.8&&c>=2.8)this.ray(this.x-this.side*72,this.y-218,fish.x,fish.y-fish.h*.52,this.round?'#ffc446':'#68c5ff',1);
    break;
   }
  }
 },
 halo(x,y,r,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fffef3');g.addColorStop(.24,color);g.addColorStop(1,color+'00');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
 },
 paint(){
  if(held?.type==='tiga')return;
  if(this.toss){this.paintToss();return}
  const p=this.phase,t=this.t;
  if(p==='waiting'||!this.art.naturalWidth)return;
  const light=p==='light',fall=p==='fall',down=p==='down';
  if(light){
   const a=this.beacon;
   if(a.z>fish.z-430){
    const [bx,by]=Quay.point(a.x,-130-470*Math.min(1,t/4)**2,a.z);
    for(const s of this.lights){
     const u=(t-s.delay)/1.65;if(u<0||u>1||s.z<fish.z-420)continue;
     const [ox,oy]=Quay.point(s.x,s.y,s.z);
     this.halo(ox+(bx-ox)*u,oy+(by-oy)*u-s.arc*Math.sin(Math.PI*u),14,'#ffcf48');
    }
    this.halo(bx,by,18+144*(t/4.3)**2,'#ffe191');
   }
   if(t>2)return;
  }
  if(this.z<fish.z-430)return;
  const stone=p==='stone'||(down&&t>.38)||light;
  const pose=fall?0:stone?4:this.fighting?this.pose:1;
  const [sx,sy,w,h]=this.frames[pose];
  const H=stone?288:398,W=H*w/h;
  ctx.save();Quay.transform(this.z);ctx.translate(this.x,0);ctx.scale(this.side,1);
  ellipse(0,-3,117,10,'#37447335');
  if(fall){
   const g=ctx.createLinearGradient(-160,0,160,0);
   g.addColorStop(0,'#fffade00');g.addColorStop(.5,fall?'#defcffad':'#ffe68aaa');g.addColorStop(1,'#fffade00');
   ctx.fillStyle=g;ctx.fillRect(-160,-ground-30,320,ground+40);
  }
  ctx.translate(0,this.y);
  if(down&&!stone){ctx.rotate(t*.55);ctx.scale(1,1-t*.65)}
  if(this.fighting){
   if(this.resist){
    for(const foot of [-70,75]){
     for(let j=0;j<3;j++){
      ctx.strokeStyle='#42383a98';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(foot,j*3);ctx.lineTo(foot+80,j*3);ctx.stroke();
     }
    }
    ctx.rotate(.14);
   }else if(this.evade&&!this.recoil)ctx.rotate(this.evade*.11);
   if(this.recoil>0){
    const a=this.reaction,u=1-this.recoil;
    const bend=Math.sin(Math.PI*Math.sqrt(u));
    const tilt=(a.low?-.12:a.high?.21:.12)+a.power*.045;
    ctx.translate(0,-160);ctx.rotate(tilt*bend*a.dir*this.side);ctx.translate(0,160);
    if(u<.32)ctx.filter='brightness(1.42) saturate(.8)';
   }
   ctx.scale(1,1+.012*Math.sin(time*4));
   if(this.round){
    this.halo(0,-206,228,'#ffdf70');
    for(let i=0;i<17;i++){
     const u=(time*.6+i*.173)%1;
     this.halo(Math.sin(i*41)*151,-u*410,5+6*Math.sin(Math.PI*u),'#ffd365');
    }
    ctx.shadowColor='#ffcb39';ctx.shadowBlur=19;}
  }
  if(light)ctx.globalAlpha=Math.max(0,1-t*.5);
  if(this.fighting&&this.run&&!this.recoil&&flight.naturalWidth){
   const k=(this.run>0?2:0)+Math.floor(time*6)%2;
   ctx.drawImage(flight,k*444,0,444,440,-205,-404,410,408);
  }else ctx.drawImage(this.art,sx,sy,w,h,-W/2+(pose===2?34:0),-H,W,H);
  ctx.shadowBlur=0;ctx.filter='none';
  if(stone){
   ctx.strokeStyle=light?'#ffdf83':'#343944';ctx.lineWidth=2;
   for(let j=0;j<5;j++){
    ctx.beginPath();
    const y=-246+j*44;
    for(let n=0;n<=Math.min(7,t*5+j);n++)ctx.lineTo((j%2?-1:1)*(n*7-24),y+n*5+Math.sin(n*5)*6);
    ctx.stroke();
   }
  }
  if(this.fighting&&this.guard){
   ctx.save();ctx.translate(-92,-201);ctx.scale(.44,1);
   const ring=this.round?'#ffda72':'#81edff';
   ellipse(0,0,142,142,this.round?'#ffc94038':'#70eaff33');
   ctx.strokeStyle=ring;ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,142,0,Math.PI*2);ctx.stroke();
   ctx.rotate(time*2);ctx.beginPath();for(let j=0;j<=6;j++)ctx.lineTo(119*Math.cos(j*Math.PI/3),119*Math.sin(j*Math.PI/3));ctx.stroke();
   ctx.restore();
  }
  if(this.fighting&&this.impact&&this.impact.t<.22&&pose===1)this.halo(-4,-203,28,'#71f5ff');
  if(this.fighting&&this.life<=8&&Math.sin(time*12)>0&&pose===1)this.halo(-4,-203,23,'#ff5341');
  if(this.fighting&&this.pose===3){
   const u=clamp((this.cycle-2.48)/.32,0,1);
   this.halo(-72,-218,32+u*46,this.round?'#ffb73f':'#87efff');
   if(this.cycle<2.8){
    ctx.strokeStyle='#e1ffff';ctx.lineWidth=3;ctx.beginPath();
    ctx.arc(-72,-218,89-u*58,0,Math.PI*2);ctx.stroke();
   }
  }
  if(this.fighting&&this.pose===2){
   ctx.save();ctx.globalAlpha=Math.sin(Math.PI*clamp((this.cycle-.72)/.85,0,1));
   for(let i=0;i<3;i++){
    ctx.beginPath();ctx.moveTo(-8,-232+i*14);ctx.lineTo(-145,-226+i*10);
    ctx.lineWidth=5-i;ctx.strokeStyle=i===1?'#fff3d2':'#ffac53';ctx.stroke();
   }
   this.halo(-127,-214,32,'#ffbf5b');ctx.restore();
  }
  ctx.restore();
 },
 effects(){
  ctx.save();ctx.lineCap='round';
  for(const hit of this.impacts){
   if(hit.z<fish.z-425)continue;
   const {power:n,t}=hit,u=t/.38,[x,y,k]=Quay.point(hit.x,hit.y,hit.z);
   if(hit.slap){
    const {start,sy}=hit.slap;
    ctx.save();ctx.globalAlpha=Math.max(0,1-u*1.25);
    ctx.beginPath();ctx.moveTo(start,sy);
    ctx.quadraticCurveTo((start+x)/2,Math.min(y,sy)-56,x,y);
    ctx.quadraticCurveTo((start+x)/2,Math.min(y,sy)+6,start,sy);
    ctx.fillStyle='#71d9ffe6';ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle='#e4fbff';ctx.stroke();ctx.restore();
   }
   const radius=(39+n*12)*Math.min(1,.55+u*3);
   ctx.save();ctx.translate(x,y);ctx.scale(k,k);ctx.globalAlpha=1-u*u;
   // Directional sparks separate the hit point from the moving body.
   ctx.save();ctx.scale(hit.dir,1);
   for(let j=-3;j<=3;j++){
    const angle=j*.36,reach=radius*(.55+1.8*u)*(j%2?1:.76);
    ctx.beginPath();ctx.moveTo(Math.cos(angle)*reach,Math.sin(angle)*reach);
    ctx.lineTo(Math.cos(angle)*(reach+34*(1-u)),Math.sin(angle)*(reach+34*(1-u)));
    ctx.strokeStyle=n===3?'#ffad46':'#b8f7ff';ctx.lineWidth=(1-u)*(n+1);ctx.stroke();
   }
   ctx.restore();
   ctx.strokeStyle=hit.blocked?'#95edff':'#fff7c9';ctx.lineWidth=4*(1-u);
   ctx.beginPath();ctx.arc(0,0,radius*(.35+u*1.35),0,Math.PI*2);ctx.stroke();
   ctx.rotate(.32+u*.42);
   for(const [factor,color] of [[1,'#f68132'],[.83,'#ffdc52'],[.61,'#fffde8']]){
    ctx.beginPath();
    for(let i=0;i<20;i++){
     const a=i*Math.PI/10,d=radius*factor*(i%2?.29:i%4?.68:1)*(1-u);
     ctx.lineTo(d*Math.cos(a),d*Math.sin(a));
    }
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
   }
   ctx.restore();
  }
  for(const b of this.beams){
   ctx.globalAlpha=1-b.t/(b.wide?.42:.16);
   if(b.z<fish.z-450)continue;
   const [ax,ay]=Quay.point(b.x,b.y,b.z),[bx,by]=Quay.point(b.tx,b.ty,b.tz);
   ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);
   ctx.strokeStyle=b.color;ctx.lineWidth=b.wide?29:7;ctx.stroke();
   ctx.strokeStyle='white';ctx.lineWidth=b.wide?12:2.5;ctx.stroke();
   this.halo(bx,by,b.wide?57:21,b.color);
  }
  ctx.restore();
 }
};
encounter.art.src='assets/tiga.png';

const defense={
 atlas:new Image(),
 clips:[[30,27,726,278],[913,38,552,269],[28,340,705,281],[885,340,624,292],[224,649,293,362],[947,646,349,354]],
 reset(){this.teams=[];this.flashes=[];this.next=0;this.convoy=0},
 sprite(id,x,y,w,h){
  if(this.atlas.naturalWidth)ctx.drawImage(this.atlas,...this.clips[id],x-w/2,y-h/2,w,h);
 },
 dispatch(){
  const options=buildings.filter(b=>!b.landmark&&!b.beacon&&([1,2,3,4,5,7].includes(b.skin)||b.style===0)&&!b.fall&&b.blocks.at(-1).cells.every(Boolean)&&
   b.z-fish.z>-180&&b.z-fish.z<415&&Math.abs(b.x-fish.x)>150&&b.x>cam+35&&b.x+b.w<cam+W/scale-35&&!this.teams.some(t=>t.b===b));
  const rank=b=>Math.abs(b.z-fish.z)+Math.abs(Math.abs(b.x+b.w/2-fish.x)-250)+(Math.sign(b.x-fish.x)===fish.face?0:150);
  const b=options.sort((a,b)=>rank(a)-rank(b))[0];
  this.next=time+(b?11:1);
  if(!b)return;
  const x=b.x+b.w/2;
  const side=x>fish.x?1:-1,z=b.z+48,y=-30*b.floors-6;
  const craft=object('heli',x+side*741,y-240);
  Object.assign(craft,{side,z,flying:true,hit:time-1});
  this.teams.push({b,x,z,y,side,craft,start:time,next:time+4.25});
 },
 flash(x,y,z,heavy=false){
  this.flashes.push({x,y,z,heavy,start:time,tx:fish.x+Math.sign(x-fish.x)*rnd(32,79),ty:fish.y-fish.h*rnd(.22,.68),tz:fish.z});
  play(heavy?'boom':'snap',x,heavy?.67:.29,rnd(.88,1.12));
 },
 update(){
  if(encounter.firstBreak!==null&&time-encounter.firstBreak>4&&time>=this.next)this.dispatch();
  this.teams=this.teams.filter(t=>{
   const age=time-t.start,b=t.b;
   const o=t.craft;
   // A detached aircraft belongs to physics. Only landed crew remain on the roof.
   if(o&&(!o.flying||o.dead||!objects.includes(o))){
    t.landed=age>=4.45?2:age>=3.9?1:0;
    t.craft=null;
    if(!t.landed)return false;
   }
   if(age>21||!buildings.includes(b)||Math.abs(t.x-fish.x)>1200){
    if(t.craft)t.craft.dead=true;
    return false;
   }
   if(!t.evacuate&&(b.fall||!b.blocks.at(-1).cells.every(Boolean)))t.evacuate=time;
   if(t.craft){
    const exit=t.evacuate?(time-t.evacuate):Math.max(0,age-5.7)/1.8;
    const drift=Math.max(0,1-age/2)**2+exit**2;
    if(o!==grab.target||age<1.9){
     o.x=t.x+t.side*(21+720*drift);
     o.y=t.y-140-100*drift+Math.sin(age*4)*3;
     if(age>7.6||exit>1.15){o.dead=true;t.craft=null;t.landed=2}
    }
   }
   if(t.evacuate)return !!t.craft;
   if(t.z-fish.z>=-155&&time>=t.next&&Math.abs(t.x-fish.x)<635&&Math.abs(t.z-fish.z)<430){
    t.second=t.landed===1||!t.second;
    this.flash(t.x+(t.second?-17:17)+Math.sign(fish.x-t.x)*14,t.y-18,t.z);
    t.next=time+(t.second?.78:1.77);
   }
   return true;
  });
  this.flashes=this.flashes.filter(a=>{
   const age=time-a.start;
   if(!a.hit&&age>=(a.heavy?.24:.09)){
    a.hit=true;burst(a.tx,a.ty,a.heavy?'#ffb555':'#ffeeb5',a.heavy?12:4,a.heavy?160:72,a.tz);
    if(a.heavy){shake=Math.max(shake,2.6);play('hit',a.tx,.6)}
   }
   return age<(a.heavy?.63:.26);
  });
 },
 roofs(row){
  for(const t of this.teams){
   if(t.b.z!==row*Quay.step||t.z-fish.z < -155)continue;
   const age=time-t.start,y=t.craft?.y??t.y-140;
   ctx.save();Quay.transform(t.z);ctx.translate(t.x,0);
   if(!t.evacuate)for(let i=0;i<(t.landed??2);i++){
    const x=i?17:-17,u=clamp((age-2.1-i*.55)/1.8,0,1);
    const rope=Number(!!t.craft)*clamp((age-1.85)*3,0,1)*clamp((5.55-age)*1.7,0,1);
    if(rope>0){
     rect(x-1,y+21,3.6,(t.y-y-21)*rope,'#fff1c299');
     rect(x,y+21,1.8,(t.y-y-21)*rope,'#20262a');
    }
    if(u<=0)continue;
    ctx.save();ctx.translate(x,(y+21)*(1-u)+t.y*u-15);
    ctx.scale(fish.x>t.x?-1:1,1);
    this.sprite(u===1?4:5,0,0,u===1?25:30,31);ctx.restore();
   }
   ctx.restore();
  }
 },
 effects(){
  ctx.save();ctx.lineCap='round';
  for(const a of this.flashes){
   if(a.z-fish.z < -165||a.tz-fish.z < -180)continue;
   const [x,y]=Quay.point(a.x,a.y,a.z),[tx,ty]=Quay.point(a.tx,a.ty,a.tz);
   const u=(time-a.start)/(a.heavy?.24:.09),r=a.heavy?19:8;
   if(u<1){
    ctx.globalAlpha=1-u;
    ellipse(x,y,r,r*.65,'#ff9c36');ellipse(x,y,r*.57,r*.34,'#fff6be');
    const start=Math.max(0,u-(a.heavy?.18:.36));ctx.globalAlpha=1;
    ctx.beginPath();ctx.moveTo(x+(tx-x)*start,y+(ty-y)*start);ctx.lineTo(x+(tx-x)*u,y+(ty-y)*u);
    ctx.strokeStyle='#ff832498';ctx.lineWidth=a.heavy?7:3;ctx.stroke();
    ctx.strokeStyle='#fff5bf';ctx.lineWidth=a.heavy?3:1.3;ctx.stroke();
   }else{
    ctx.globalAlpha=Math.max(0,1-(u-1)*1.6);
    ellipse(tx,ty,r*u,r*u,'#ff942888');ellipse(tx,ty,r*.68,r*.68,'#fff8d9');
   }
   if(a.heavy){ctx.globalAlpha=Math.max(0,.52-u*.19);for(let i=0;i<4;i++)ellipse(x+Math.sin(i*4)*u*9,y-u*(6+i*4),6+u*6,5+u*5,'#837973')}
  }
  ctx.restore();
 }
};
defense.atlas.src='assets/defense.png';
const patrol={
 activity:0,next:0,last:-10,passes:0,
 reset(){
  defense.reset();this.activity=0;this.next=0;this.last=-10;this.passes=0;
 },
 notice(){
  if(time-this.last>3)this.activity=0;
  this.last=time;this.activity++;
 },
 dispatch(){
  const side=fish.x<600?1:fish.face;
  const start=Math.max(40,fish.x+side*Math.min(485,W/scale*.46));
  const crew=objects.filter(o=>o.patrol&&!o.dead);
  const flyers=crew.filter(o=>o.flying);
  let arrived=false;
  if(crew.filter(o=>o.cruise).length<3){
   for(let i=0;i<2;i++){
    const model=i===0?2:(defense.convoy++%2?3:1);
    const w=[0,79,111,97][model],h=[0,39,44,46][model];
    const rover=object('bus',start+i*side*138,-h/2,-side*64);
    Object.assign(rover,{patrol:['','警備車','戦車','輸送車'][model],model,w,h,nextShot:time+.32+i*.52});
    arrived=true;
   }
  }
  if(flyers.length<2&&objects.filter(o=>o.flying&&!o.dead).length<6){
   const lane=flyers.some(o=>o.lane===0)?1:0;
   const flyer=object('plane',start+side*46,-325-lane*80,-side*166);
   Object.assign(flyer,{patrol:lane?'胜利飞燕二号':'胜利飞燕一号',baseX:Math.max(790,fish.x),baseZ:fish.z,w:lane?117:109,h:lane?76:48,nextShot:time+.38,lane,direction:-side});
   arrived=true;
  }
  if(arrived)play('ready',start,.55,.8);
  this.next=time+6;this.activity=0;
 },
 fly(o,dt){
  // Each sortie crosses a fixed strip. Retarget only at the turn.
  if((o.x-o.baseX)*o.direction>740){
   o.direction*=-1;this.passes++;o.volley=0;
   o.baseX=Math.max(790,fish.x);o.baseZ=fish.z;
   if(Math.abs(o.x-o.baseX)>800)o.direction=Math.sign(o.baseX-o.x);
   o.nextShot=time+.65;
  }
  o.vx+=clamp(o.direction*(245+o.lane*38)-o.vx,-460*dt,460*dt);
  const dz=o.baseZ+Math.sin(o.age*.91)*95-o.z;
  o.vz=clamp(dz*1.7,-192,192);
  o.z=clamp(o.z+o.vz*dt,0,1440);o.x+=o.vx*dt;
  o.y+=(-325-74*o.lane+32*Math.sin(o.age*1.52)-o.y)*Math.min(1,dt*4);
  o.angle=.1*Math.sin(o.age*2.1);
 },
 emit(o){
  const high=o.flying;
  const direction=Math.sign(fish.x-o.x)||1;
  const x=o.x+(high?o.direction*o.w*(o.lane?.44:.27):direction*25),y=o.y+(high?(o.lane?0:12):-12);
  const index=o.volley||0;
  if(high){
   encounter.ray(x,y,fish.x+direction*(index-1)*22,fish.y-fish.h*(.48+.09*index),o.lane?'#ff9658':'#46e6ff',0,o.z);
   o.volley=(index+1)%3;
   o.nextShot=time+(o.volley?.16:.78);
  }else{
   const heavy=o.model===2;
   defense.flash(o.x+direction*o.w*(heavy?.47:.15),o.y-o.h*(heavy?.18:.68),o.z,heavy);
   o.volley=(index+1)%3;
   o.nextShot=time+(heavy?2.04:o.volley?.16:1.92);
  }
  o.flash=time;
 },
 update(dt){
  defense.update();
  if(encounter.firstBreak!==null&&time>=this.next&&time-encounter.firstBreak>2.6)this.dispatch();
  for(const o of objects){
   if(!o.patrol||o===held||o.dead||o===grab.target)continue;
   if(o.flying)this.fly(o,dt);
   else if(o.type==='bus'&&o.cruise&&(o.age>18||Math.abs(o.x-fish.x)>950||Math.abs(o.z-fish.z)>460)){o.dead=true;continue;}
   if(!(o.flying||o.cruise)||o.nextShot>time||Math.abs(o.x-fish.x)>650||!nearby(o))continue;
   if(o.x<cam-15||o.x>cam+W/scale+15)continue;
   this.emit(o);
  }
 },
 paint(o){
  ctx.save();ctx.scale((o.flying?o.direction:o.vx)>0?-1:1,1);
  if(o.type==='bus'){
   if(o.model===2&&o.vx*(fish.x-o.x)<0)ctx.scale(-1,1);
   const recoil=Math.max(0,1-(time-(o.flash??-1))/.23);
   defense.sprite(o.model,recoil*(o.model===2?5:1),Math.sin(o.age*19)*.6,o.w,o.h);
   if(o.model!==2&&o.cruise){
    ctx.save();ctx.translate(5,-o.h*.47);
    if(o.vx*(fish.x-o.x)<0)ctx.scale(-1,1);
    ctx.beginPath();ctx.rect(-18,-18,36,18);ctx.clip();
    defense.sprite(4,0,-2,23,28);ctx.restore();
   }
   if(o.model===1)ellipse(-5,-18,4,2,Math.sin(time*15)>0?'#ff5644':'#772c23');
   ctx.restore();return;
  }else{
   if(o.flying&&flight.naturalWidth&&Math.abs(o.vz)>Math.abs(o.vx)*.48){
    const k=o.lane*2+(o.vz>0?1:0);
    ctx.drawImage(flight,k*444,444,444,444,-o.w*.55,-o.w*.55,o.w*1.1,o.w*1.1);
   }else if(encounter.art.naturalWidth)encounter.wing(o);
   ctx.restore();return;
  }
 }
};
const festival={
 waves:[],blooms:[],cooldowns:{},
 reset(){this.waves=[];this.blooms=[];this.cooldowns={};},
 key(code){
  if(time<(this.cooldowns[code]||0))return;
  if(code==='KeyX'){
   this.cooldowns[code]=time+2.6;
   this.waves.push({z:fish.z,x:fish.x-70*fish.face,dir:fish.face,age:0,hit:new Set()});
   play('splash',fish.x,1.25,.65);
  }else if(code==='KeyB'){
   this.cooldowns[code]=time+5;
   const count=objects.filter(o=>o.floating).length;
   if(count>=12)return;
   for(let j=0;j<Math.min(4,12-count);j++){
    const o=object('balloon',Math.max(65,fish.x+fish.face*(145+j*142)),-265,-fish.face*26);
    o.floating=true;o.baseY=-236-65*(j%3);o.tint=['#f38c71','#71aece','#edb44e','#b38cca'][j];
   }
   play('grow');
  }else if(code==='KeyC'){
   this.cooldowns[code]=time+2.25;
   const palette=['#ffb38e','#ffdf7e','#86e9ff','#ffb6e2','#e2ffac'];
   for(let j=0;j<5;j++){
    this.blooms.push({x:cam+W/scale*(.12+((j*3)%5)*.19),y:-ground*(.66+rnd(0,.19)),age:-j*.36,color:palette[j]});
   }
  }
 },
 tick(dt){
  for(const bloom of this.blooms){
   bloom.age+=dt;
   if(bloom.age>=0&&bloom.age<dt)play('splash',bloom.x,.5,.84);
  }
  this.blooms=this.blooms.filter(b=>b.age<1.55);
  for(const wave of this.waves){
   wave.age+=dt;wave.x+=wave.dir*410*dt;
   if(nearby(encounter,wave.z)&&!wave.hit.has(encounter)&&encounter.strike(wave.x,-72,55,2))wave.hit.add(encounter);
   const height=170*Math.sin(Math.PI*wave.age/2.25);
   for(const o of objects){
    if(!nearby(o,wave.z)||o.dead||o===held||o===grab.target||wave.hit.has(o)||Math.abs(o.x-wave.x)>52||o.y<-height)continue;
    wave.hit.add(o);if(breakPark(o,wave.dir))continue;if(airborneType(o))wreckVehicle(o);activateProp(o);o.flying=false;o.vx=wave.dir*rnd(240,430);o.vy=-rnd(320,565);o.spin=wave.dir*4;
   }
   for(const b of buildings){
    if(!nearby(b,wave.z)||wave.hit.has(b)||Math.abs(wave.x-b.x-b.w/2)>b.w/2)continue;
    wave.hit.add(b);
    for(let i=0;i<Math.floor(height/44);i++)impactBay(b,i,wave.dir>0?0:3,128,wave.dir*160);
   }
  }
  this.waves=this.waves.filter(w=>w.age<2.25);
 },
 toy(o){
  if(o.type==='ball'){
   ellipse(0,0,23,23,'#fff3dc');
   for(let j=0;j<3;j++){
    ctx.rotate(Math.PI*2/3);ctx.fillStyle=['#ef7566','#6cb6cb','#f3bf58'][j];
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,23,0,Math.PI/3);ctx.fill();
   }
   ellipse(0,0,5,5,'#fff7e4');return;
  }
  ctx.strokeStyle='#674d52';ctx.lineWidth=2;
  for(const sign of [-1,1]){
   ctx.beginPath();ctx.moveTo(sign*20,13);ctx.lineTo(sign*10,43);ctx.stroke();
  }
  ellipse(0,-13,39,40,o.tint);ellipse(0,-13,26,40,'#fff3d4');ellipse(0,-13,12,40,o.tint);
  rect(-12,39,24,15,'#b77954','#724838',4);rect(-14,37,28,5,'#edbf7d');
  ellipse(-19,-35,5,7,'#ffffff88');
 },
 sky(width){
  ctx.save();
  if(Math.floor(cam/4200)%6===3){
   for(let i=0;i<52;i++){
    const x=(i*147+time*38)%width,y=(i*91+time*(23+i%11))%ground;
    ellipse(cam+x+13*Math.sin(i+time),-ground+y,4,2,'#ffcede');
   }
  }
  for(const b of this.blooms){
   if(b.age<0)continue;
   const t=b.age/1.55,r=135*(1-(1-t)**3);
   ctx.globalAlpha=1-t*t;ctx.lineCap='round';
   for(let i=0;i<54;i++){
    const angle=i*Math.PI/27,dist=i%2?r:r*.64;
    const dx=Math.cos(angle)*dist,dy=Math.sin(angle)*dist;
    ctx.strokeStyle=i%2?b.color:'#fff4c4';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(b.x+dx*.83,b.y+dy*.83+78*t*t);ctx.lineTo(b.x+dx,b.y+dy+95*t*t);ctx.stroke();
    ellipse(b.x+dx,b.y+dy+95*t*t,2.4,2.4,'#fffade');
   }
  }
  ctx.restore();
 },
 water(){
  for(const w of this.waves){
   if(w.z<fish.z-435)continue;ctx.save();Quay.transform(w.z);ctx.translate(w.x,0);ctx.scale(w.dir,Math.sin(Math.PI*w.age/2.25));
   for(let j=0;j<3;j++){
    ctx.fillStyle=['#3aaac5cc','#6bd7e7cd','#b0f3f3cc'][j];
    ctx.beginPath();ctx.moveTo(-245,0);ctx.bezierCurveTo(-65,-20,-84,-218,45,-152);
    ctx.quadraticCurveTo(-13,-147,58,0);ctx.fill();
    for(let i=0;i<11;i++)ellipse(40-i*9,-155+Math.pow(i-3,2)*1.18,10,7,'#efffffcd');
    ctx.scale(.82,.72);ctx.translate(-54,0);
   }
   ctx.restore();
  }
 }
};
const cityLife={
 reset(){
  this.services=0;this.incidents=0;this.slowdown=0;this.nextTrain=0;this.trains=[];
  this.clock=0;this.rain=0;this.flash=0;this.scars=[];this.nextHorn=0;this.nextRotor=0;
  this.gaps=new Set();this.outages=new Set();this.nextThunder=0;this.route=0;
 },
 crack(){
  this.scars.push({x:fish.x,z:fish.z,at:time,size:power.size});
  if(this.scars.length>16)this.scars.shift();
 },
 line(){
  const dir=this.route++%2?-1:1,fast=dir<0,train={dir,fast,cars:[],speed:fast?196:124};
  const start=dir>0?Math.max(40,fish.x-875):fish.x+950;
  for(let i=0;i<5;i++){
   const o=object('bus',start-dir*i*128,-105,dir*train.speed);
   Object.assign(o,{train:{index:i,dir,fast},rail:true,anchored:true,cruise:0,z:738,w:124,h:36});
   train.cars.push(o);
  }
  this.trains.push(train);this.nextTrain=time+14;
 },
 railStep(dt){
  if(Math.abs(fish.z-720)<500&&time>this.nextTrain&&!this.trains.some(t=>t.cars.some(c=>c.rail&&Math.abs(c.x-fish.x)<1320)))this.line();
  if(!this.trains.length)return;
  const live=new Set(objects);
  for(const train of this.trains){
   for(const o of train.cars){
    if(!o.rail)continue;
    if(o.dead||!live.has(o)||o.wreck||!o.anchored||o===held||Math.abs(o.x-fish.x)>1890||o.x<0&&train.dir<0){
     o.rail=false;if(!live.has(o)||o.x<0||Math.abs(o.x-fish.x)>1890)o.dead=true;
     continue;
    }
    const front=train.cars[o.train.index-1];
    const section=Math.floor(o.x/155),key='rail/'+section;
    if(front&&!front.rail&&!front.dead&&!o.detachAt)o.detachAt=time+.16;
    if(o!==grab.target&&((o.detachAt&&time>=o.detachAt)||uprooted.has(key))){
     o.rail=false;o.anchored=false;o.vy=-rnd(60,130);o.vx=train.dir*train.speed*.86;o.spin=train.dir*rnd(.7,2);
     o.hit=time;o.launched=time;play('steel',o.x,.52);continue;
    }
    if(o.detachAt&&front)o.angle=clamp((o.y-front.y)*train.dir*.004,-.24,.24);
    const braking=train.cars.includes(grab.target);
    o.vx=train.dir*(braking?24:train.speed);o.x+=dt*o.vx;
    if(o.x<0)continue;
    if(o===train.cars[0]&&Math.abs(o.x-fish.x)<620&&Math.abs(fish.z-720)<260&&!train.whistled){
     train.whistled=true;play('train',o.x,.65);
    }
   }
  }
  this.trains=this.trains.filter(t=>t.cars.some(o=>o.rail));
 },
 emergency(){
  const stage=Math.min(3,1+Math.floor(this.incidents/24));
  const dir=fish.x<760?-1:Math.random()<.5?1:-1;
  const z=Math.round(fish.z/360)*360;
  for(let j=0;j<stage;j++){
   const x=fish.x-dir*(610+102*j);
   if(x<12)continue;
   const v=object('bus',x,-15,dir*(116-j*6));
   Object.assign(v,{z,service:j,w:j?60:51,h:30});
  }
  this.services=time+12;
  play('alarm',fish.x-dir*460,.44);
 },
 tick(dt){
  this.clock+=dt;
  this.railStep(dt);
  this.scars=this.scars.filter(s=>time-s.at<25);
  if(encounter.firstBreak!==null&&time>=this.services&&time-encounter.firstBreak>.6)this.emergency();
  if(time>this.nextHorn&&objects.some(o=>o.braking&&nearby(o)&&Math.abs(o.x-fish.x)<290)){
   play('horn',fish.x+136,.23);this.nextHorn=time+rnd(4,8);
  }
  if(time>this.nextRotor&&defense.teams.some(t=>t.craft?.flying&&Math.abs(t.craft.x-fish.x)<680)){
   const craft=defense.teams.find(t=>t.craft?.flying).craft;
   play('rotor',craft.x,.42);this.nextRotor=time+.36;
  }
  const storm=this.weather===1||this.weather===0&&this.clock%102>72;
  this.rain=clamp(this.rain+(storm?1:-1)*dt*.34,0,1);
  this.flash=Math.max(0,this.flash-dt*3);
  if(this.rain>.8&&time>=this.nextThunder){
   this.flash=1;this.nextThunder=time+rnd(7,13);this.bolt=rnd(.18,.82);play('thunder',fish.x,.58);
  }
 },
 weather:0,cycle:true,
 pavement(){
  for(const s of this.scars){
   if(Math.abs(s.z-fish.z)>370||Math.abs(s.x-fish.x)>1250)continue;
   ctx.save();Quay.transform(s.z);ctx.translate(s.x,0);ctx.scale(s.size,s.size*.28);
   ctx.globalAlpha=clamp((25-time+s.at)*.3,0,1);
   for(let j=0;j<11;j++){
    ctx.rotate(2*Math.PI/11);ctx.beginPath();ctx.moveTo(12,0);
    for(let i=1;i<=6;i++)ctx.lineTo(i*(22+7*Math.sin(j*16)),Math.sin(i*j)*11);
    ctx.strokeStyle='#343645bf';ctx.lineWidth=3;ctx.stroke();
   }
   ctx.restore();
  }
 },
 atmosphere(){
  const r=this.rain;
  ctx.save();ctx.scale(scale,scale);
  const w=W/scale,h=H/scale;
  if(this.incidents>30){ctx.fillStyle='rgba(55,36,56,'+Math.min(.1,(this.incidents-30)/1600)+')';ctx.fillRect(0,0,w,h)}
  if(r>0){
   ctx.fillStyle='rgba(27,44,72,'+(.22*r)+')';ctx.fillRect(0,0,w,h);
   const g=ctx.createLinearGradient(0,0,0,h*.48);g.addColorStop(0,'rgba(19,30,48,'+.68*r+')');g.addColorStop(1,'#19274000');
   ctx.fillStyle=g;ctx.fillRect(0,0,w,h*.48);
   ctx.beginPath();ctx.strokeStyle='#caecff69';ctx.lineWidth=1;
   for(let i=0;i<420*r;i++){
    const x=((i*138.35-time*196-cam*.3)%w+w)%w,y=(i*i*17.27+time*(630+i%23*8))%h;
    ctx.moveTo(x,y);ctx.lineTo(x-4,y+14);
   }
   ctx.stroke();
   if(this.flash>0&&motion){
    ctx.globalAlpha=this.flash;ctx.fillStyle='#d8edff32';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#ddefff';ctx.lineWidth=2;ctx.beginPath();
    for(let j=0;j<13;j++)ctx.lineTo(w*this.bolt+Math.sin(j*19.96)*18-j*4,j*h*.023);
    ctx.stroke();
   }
  }
  ctx.restore();
 }
};

function reset(){cityLife.reset();slow=0;keys={};samples=[];scale=baseScale;ground=(H-clamp(H*.239,72,320))/scale;contactFx.reset();uprooted.clear();damagedRides.clear();ruins.clear();Quay.reset();encounter.reset();festival.reset();patrol.reset();breath=null;grab.reset();crouch=0;heldImpacts=0;supportBlend=0;power.reset();charge=0;charging=false;$('#charge-hud').hidden=true;toastUntil=0;shake=0;$('#toast').style.opacity=0;$('#crosshint').style.display='none';buildings=[];objects=[];particles=[];broken=total=0;held=null;hover=null;planeClock=0;fish={idleSince:time,x:650,z:0,vz:0,y:0,vy:0,h:440,w:264,face:1,walk:0,slam:false,cool:0,attack:0,dash:0,land:0,throwPose:0,speed:0,gait:0,pivot:0,settle:0};cam=0;citySeed=Math.floor(Math.random()*4294967296);
loadedStreets.clear();
streamCity();
object('plane',1100,-390,-65);grab.hand=restHand(false);grab.initialized=true;updateBurstUI();updateMap();}
// A broken lower support tips the intact mass above it toward the missing bays.
function tipBuilding(b,dt){
 const top=b.blocks.findLastIndex(q=>q.alive);
 if(!b.topple){
  if(top<3||b.beacon)return false;
  const i=b.blocks.findIndex((q,j)=>j<3&&top-j>=3&&q.cells.filter(Boolean).length<=1);
  if(i<0)return false;
  const q=b.blocks[i],left=q.cells[0]+q.cells[1],right=q.cells[2]+q.cells[3];
  b.topple={base:i,elapsed:0,direction:Math.sign(left-right)||q.direction,top};
  play('steel',b.x,.76);
 }
 const f=b.fall=b.topple,u=clamp((f.elapsed+=dt)/1.08,0,1);
 const h=(f.top-f.base+1)*30;
 f.angle=f.direction*(u*u*1.48+.012*Math.sin(22*u));
 f.drop=u*u*12;
 const center=b.x+b.w*.5,edge=center+f.direction*h*Math.sin(Math.abs(f.angle));
 if(!f.hit&&u>.44){
  const other=buildings.find(t=>t!==b&&t.z===b.z&&!t.topple&&t.blocks.some(q=>q.alive)&&
   (t.x+t.w/2-center)*f.direction>0&&(edge-center)*f.direction+35>Math.abs(t.x+t.w/2-center)-t.w/2);
  if(other){
   f.hit=true;
   const floor=clamp(Math.floor((1-u)*h/60),0,Math.max(0,other.floors-3));
   crushWall(other,f.direction>0?0:3,floor,f.direction,1.36);
   play('crush',edge,.83);shake=Math.max(shake,5);
  }
 }
 if(u<1)return true;
 for(let i=f.base;i<b.floors;i++){
  const q=b.blocks[i];
  if(q.alive){broken++;encounter.wreck(b)}
  q.alive=false;q.scar=true;q.cells.fill(0);ruins.get(b.id)[i]=q.cells;
 }
 for(let i=0;i<10;i++){
  const x=center+(edge-center)*i/10;
  burst(x,-12,'#b8a28d',6,186,b.z+44);
  const p=object('debris',x,-26,f.direction*rnd(25,130),-rnd(60,215));
  Object.assign(p,{z:b.z,color:b.color,origin:b.id,spin:rnd(-3,3)});
 }
 for(const o of objects){
  if(o.dead||o===held||o===grab.target||o.y<-68||Math.abs(o.z-b.z)>80||Math.abs(o.x-(edge+center)/2)>h/2)continue;
  if(o.fixture)breakPark(o,f.direction);
  else if(isVehicle(o))wreckVehicle(o);
 }
 b.fall=b.topple=null;
 if(Math.abs(center-fish.x)<800&&nearby(b)){
  contactFx.ground((center+edge)/2,b.z,1.25);shake=Math.max(shake,9);accent(.19);
 }
 play('collapse',center);return true;
}
function settleBuildings(dt){
 for(const b of buildings){
  if(!ruins.has(b.id)||tipBuilding(b,dt))continue;
  // Adjacent columns bridge a local breach. Only a severed storey loses the deck above.
  const gap=b.blocks.findIndex(q=>!q.alive);
  const base=gap<0?-1:b.blocks.findIndex((q,i)=>i>gap&&q.alive);
  if(base<0){b.fall=null;continue}
  if(b.fall?.base!==base)b.fall={base,elapsed:0,direction:b.blocks[gap].direction};
  const f=b.fall;f.elapsed+=dt;
  const u=clamp((f.elapsed-.12)/.42,0,1);
  f.angle=f.direction*.085*u*u;f.drop=30*u*u;
  if(u<1)continue;
  // Compact a single storey, preserving the damage above it.
  for(let i=gap;i<b.floors-1;i++){
   b.blocks[i]=b.blocks[i+1];ruins.get(b.id)[i]=b.blocks[i].cells;
  }
  const last=b.floors-1;ruins.get(b.id)[last]=[0,0,0,0];b.blocks[last]=floorState(b.id,last);
  burst(b.x+b.w/2,-gap*30,'#c9baa2',22,162,b.z+44);shake=Math.max(4,shake);
  play('slam',b.x,.5);b.fall=null;
 }
}
let slow=0;
function accent(t){if(motion)slow=Math.max(slow,t)}
function followCamera(dt){
 const headroom=fish.h-fish.y;
 const wide=slow>0||fish.sweep||breath||fish.slam||grab.state==='swing'||Math.abs(fish.speed)>215;
 const framing=motion&&nearby(encounter)&&(encounter.toss?.hard||encounter.fighting)&&Math.abs(encounter.x-fish.x)<W/scale*1.3;
 const span=framing?Math.abs(encounter.x-fish.x):0;
 const zoom=motion?Math.min(wide?.927:held?1.042:1,framing?clamp(W/baseScale/(span+455),.78,1):1.042)-Quay.pulse*.04+.024*contactFx.kick*Math.exp(-9*contactFx.age):1;
 const oldWidth=W/scale;
 const target=Math.min(baseScale*zoom,(H-clamp(H*.239,72,320)-16)/headroom);
 scale+=(target-scale)*(1-Math.exp(-6*dt));
 ground=(H-clamp(H*.239,72,320))/scale;
 const width=W/scale;
 cam+=(oldWidth-width)*.5;
 const defaultLead=motion?(cinema?.09:.07)*fish.face:.07;
 const lead=framing?clamp((encounter.x-fish.x)/width*.47,-.24,.24):defaultLead;
 const focus=Math.max(0,fish.x-width*(.5-lead));
 cam=Math.max(0,cam+(focus-cam)*(1-Math.exp(-5*dt)));
 pointer.wx=pointer.x/scale+cam;pointer.wy=pointer.y/scale-ground;
}
function nearby(o,z=fish.z){return Math.abs((o.z??z)-z)<=180}
function damageAt(x,y,r,damage,dir=1,skipRubble=false,noHero=false){r*=power.size;damage*=power.active?1.8:1;let hit=!noHero&&encounter.strike(x,y,r,damage>=185?3:damage>=135?2:1);
 for(const b of buildings){
  if(!nearby(b)||x+r<b.x||x-r>b.x+b.w)continue;
  const width=Math.min(r,damage>=185?92:61);
  for(let i=0;i<b.floors;i++)for(let j=0;j<4;j++){
   const d=Math.hypot((b.x+(j+.5)*b.w/4-x)/width,((i+.5)*30+y)/(width*.84));
   if(d>=1||!b.blocks[i].cells[j])continue;
   hit=true;impactBay(b,i,j,damage*(1-.77*d),dir*150);
  }
 }
 for(const o of objects){
  if(!nearby(o)||o===held||o===grab.target||o.dead||(skipRubble&&o.type==='debris')||(o.part&&o.launched===undefined))continue;
  const d=o.fixture?ToyHandling.pickDistance(o,x,y):Math.hypot(o.x-x,o.y-y)-o.w/2;
  if(d>=r)continue;
  hit=true;
  if(breakPark(o,dir||fish.face,damage>=180||damage===100))continue;
  wreckVehicle(o);activateProp(o);o.vx+=dir*rnd(150,330);o.vy-=rnd(120,330);o.flying=false;o.spin=rnd(-5,5);o.hit=time;
 }
 return hit;
}
function wideSwing(){
 if(paused||!started||breath||charging||!freeToAct()||fish.cool>0||fish.sweep)return;
 fish.sweep={t:0,face:fish.face,item:held};
 fish.cool=.91;fish.depthFace=0;play('sweep',fish.x);
}
$('#sweep').onclick=wideSwing;
function swingTick(dt){
 const a=fish.sweep;
 if(!a)return;
 if(held!==a.item||a.t>=.72){fish.sweep=null;return}
 a.t+=dt;
 if(a.t>=.31&&!a.hit){
  a.hit=true;
  const reach=held?Math.min(198,110+held.w*.45):165;
  const y=fish.y-(held?147:98)*power.size;
  const x=fish.x+a.face*(held?171:98)*power.size;
  let hit=damageAt(x,y,reach,205,a.face,true);
  if(!held){
   hit=damageAt(fish.x-a.face*173*power.size,y,99,185,-a.face,true,true)||hit;
  }
  if(hit){contactFx.push(3,a.face);play('crush',x);accent(.1)}
  burst(x,y,'#a4f7fd',24,275);
 }
}
function swingArt(){
 const a=fish.sweep;
 if(!a)return;
 const t=clamp(a.t/.72,0,1),u=clamp((t-.16)/.62,0,1);
 ctx.save();ctx.translate(fish.x,fish.y);ctx.scale(a.face*power.size,power.size);
 ctx.globalAlpha=Math.sin(Math.PI*u);
 for(let i=0;i<5;i++){
  ctx.strokeStyle=i%2?'#ffffffcb':'#6ee9f7a8';ctx.lineWidth=8-i;
  ctx.beginPath();ctx.ellipse(0,-101+i*9,255+i*12,52+i*3,-.15,Math.PI*(.9-1.1*u),Math.PI*(1.5-1.1*u));ctx.stroke();
 }
 if(!a.item&&u>0&&u<1){
  for(let j=0;j<21;j++){
   const v=clamp(u+.18*Math.sin(j*26),0,1);
   const x=-278*Math.cos(Math.PI*v);
   const y=-78+22*Math.sin(Math.PI*v)-Math.sin(v*Math.PI)*(j%6)*18;
   ellipse(x,y,3+j%4,2+j%3,j%2?'#ffffff':'#96edff');
  }
 }
 ctx.restore();
}
function freeToAct(){return grab.state==='idle'||grab.state==='lift'||grab.state==='hold';}
function jump(){
 if(paused||!started||!freeToAct()||fish.y<-.1||fish.vy<0)return;
 fish.vy=-420;fish.slam=true;play('jump');
}
function attack(auto=false){
 if(fish.sweep)return;
 if(held&&!paused&&['lift','hold'].includes(grab.state)){
  if(held.type!=='tiga'&&!charging){
   const strength=820*ToyHandling.profile(held).throwScale;
   grab.launch={vx:fish.face*strength,vy:-strength*.37,origin:{...grab.hand}};
   grab.state='windup';grab.time=0;
  }else release();
  return;
 }
 if(breath||paused||fish.cool>0||!freeToAct())return;
 const aimed=nearby(encounter)&&(auto?encounter.fighting:encounter.pickHero())&&Math.abs(encounter.x-fish.x)<405*power.size;
 fish.combo=time-(fish.lastPunch??-5)<.87?(fish.combo%3)+1:1;
 fish.lastPunch=time;fish.contact=false;
 fish.cool=fish.combo===3?.56:.41;fish.attack=.41;fish.depthFace=0;
 fish.face=aimed?encounter.side:auto?fish.face:pointer.wx>=fish.x?1:-1;
 fish.punchFace=fish.face;fish.pendingPunch=true;
 fish.attackX=aimed?encounter.x-fish.face*71:fish.x+fish.face*162*power.size;
 fish.attackY=auto?(fish.y-[0,200,166,216][fish.combo]*power.size):clamp(pointer.wy,-390,-20);
 play('throw',fish.x,.78,[0,1.09,1.32,.73][fish.combo]);
}
function connectPunch(){
 fish.pendingPunch=false;
 const x=fish.attackX,y=fish.attackY,lastImpact=encounter.impact;
 const heavy=fish.combo===3;
 fish.contact=damageAt(x,y,heavy?127:102,heavy?215:152,fish.punchFace,true);
 if(!fish.contact)return;
 contactFx.push(heavy?3:1,fish.punchFace);
 if(heavy){accent(.105);play('crush',x);burst(x,y,'#ffb546',28,318)}
 if(encounter.impact!==lastImpact)encounter.impact.slap={start:fish.x+fish.face*87*power.size,sy:fish.y-fish.h*.41};
 burst(x,y,'#b0f7ff',16,210);burst(x,y,'#ffd387',10,184);
 shake=Math.max(shake,heavy?7:3);play('smack',x,.68,heavy?.69:1.07);
}
function drawPunch(){
 if(!fish.attack||fish.pendingPunch)return;
 const u=1-fish.attack/.30,x=fish.attackX,y=fish.attackY,dir=fish.punchFace;
 ctx.save();ctx.translate(x,y);ctx.scale(dir,1);ctx.globalAlpha=Math.max(0,1-u);
 const dx=(fish.x-x)*dir+87*power.size,dy=fish.y-180*power.size-y;
 for(let k=-1;k<=1;k++){
  ctx.beginPath();ctx.moveTo(dx,dy+12*k);ctx.quadraticCurveTo(-68,-62+33*k,22,18*k);
  ctx.quadraticCurveTo(-52,-24+30*k,dx,dy+12*k);
  ctx.fillStyle=k===0?'#edffff':'#48d8f4ca';ctx.fill();
 }
 if(!fish.contact){ctx.restore();return}
 if(fish.combo===3){
  ctx.scale(1.37,1.37);
  for(let j=0;j<14;j++){
   ctx.rotate(Math.PI/7);
   ctx.fillStyle=j%2?'#fff8c1':'#ffb335';ctx.fillRect(47+u*125,0,42*(1-u),3);
  }
 }
 ctx.lineWidth=4;ctx.strokeStyle='#fff6d3';ctx.beginPath();ctx.arc(0,0,28+u*75,0,Math.PI*2);ctx.stroke();
 for(let i=0;i<11;i++){
  ctx.rotate(Math.PI*2/11);
  const len=(i%2?65:100)*(1-u*.65);
  ctx.beginPath();ctx.moveTo(8,-9);ctx.lineTo(len,0);ctx.lineTo(8,9);
  ctx.fillStyle=i%2?'#ff9c35':'#ffe891';ctx.fill();
 }
 ellipse(0,0,23,23,'#fffce7');ctx.restore();
}
function drawLanding(){
 for(const ring of contactFx.rings){
 if(ring.z<fish.z-400)continue;
 const u=ring.t/.64;
 ctx.save();Quay.transform(ring.z);ctx.translate(ring.x,0);ctx.scale(ring.size,ring.size);ctx.globalAlpha=1-u;
 for(let j=0;j<3;j++){
  ctx.strokeStyle=['#3fc2dc','#e9ffff','#ffdda4'][j];ctx.lineWidth=10-j*2;ctx.beginPath();
  ctx.ellipse(0,0,42+(240-j*40)*Math.sqrt(u),9+28*u,0,0,Math.PI*2);ctx.stroke();
 }
 for(let j=-5;j<=5;j++){
  const x=j*(27+21*u);ctx.fillStyle='#e8fafde0';ctx.beginPath();
  ctx.moveTo(x-11,0);ctx.lineTo(x*1.28,-(60+32*Math.cos(j*3))*Math.sin(Math.PI*u));ctx.lineTo(x+11,0);ctx.fill();
 }
 ctx.restore();
 }
}
function updatePointer(e){const r=canvas.getBoundingClientRect();pointer.x=e.clientX-r.left;pointer.y=e.clientY-r.top;pointer.wx=pointer.x/scale+cam;pointer.wy=pointer.y/scale-ground;samples.push({x:pointer.x/scale,y:pointer.y/scale,t:performance.now()});samples=samples.filter(s=>performance.now()-s.t<110);}
function pick(){
 const hero=encounter.pickHero();
 let closest=22,best=null;
 for(const o of objects){
  if(o.dead||o.sink||!nearby(o)||(!o.fixture&&!o.flying&&o.z-fish.z>80))continue;
  const [px,py,k]=Quay.point(o.x,o.y,o.z);
  const edge=ToyHandling.pickDistance(o,o.x+(pointer.wx-px)/k,o.y+(pointer.wy-py)/k);
  if(edge>22)continue;
  const distance=edge+Math.hypot(px-pointer.wx,py-pointer.wy)*.03+(o.type==='track'?8:o.train?-2:0)+(inReach(o)?0:6)+(o.type==='debris'?4:0);
  if(distance<closest){closest=distance;best=o;}
 }
 return hero&&(!best||closest>4)?hero:best;
}
function inReach(o){
 if(o.type==='tiga')return nearby(o)&&Math.abs(o.x-fish.x)<405*power.size;
 if(!nearby(o)||(!o.fixture&&!o.flying&&o.z-fish.z>80))return false;
 const s=power.size;
 if(o.flying)return Math.abs(o.x-fish.x)<=210*s+o.w/2 && o.y>=fish.y-482*s;
 return Math.abs(o.x-fish.x)<210*s&&o.y>fish.y-455*s;
}
canvas.addEventListener('pointermove',updatePointer);
canvas.addEventListener('pointerdown',e=>{if(paused)return;updatePointer(e);if(e.button===2){attack();return;}if(held&&e.button===0){
 canvas.setPointerCapture(e.pointerId);samples=samples.slice(-1);return;
}if(fish.sweep||breath||e.button!==0||grab.state!=='idle')return;canvas.setPointerCapture(e.pointerId);const o=pick();if(o){if(inReach(o)){fish.face=o.x>=fish.x?1:-1;grab.begin(o,restHand(false));samples=[{x:pointer.x/scale,y:pointer.y/scale,t:performance.now()}];}else toast('走近一点，再伸手抓它');}});
function release(e){if(grab.state==='reach'){
 const tap=grab.target?.type==='tiga'&&grab.time<.26;
 grab.cancel();if(tap)attack(true);return;
}if(!held||['windup','swing','place'].includes(grab.state))return;if(e)updatePointer(e);const first=samples[0],end=samples[samples.length-1];let vx=0,vy=0;if(first&&end&&end.t-first.t>8){vx=(end.x-first.x)/((end.t-first.t)/1000);vy=(end.y-first.y)/((end.t-first.t)/1000);}if(charging){const aim=chargedVelocity();vx=aim.vx;vy=aim.vy;}
 if(held.type==='tiga'){
  if(Math.hypot(vx,vy)<160){vx=fish.face*870;vy=-345}
  else if(!charging){vx=(Math.sign(vx)||fish.face)*clamp(Math.abs(vx),590,1280);vy=clamp(vy,-610,115)}
 }
 if(Math.hypot(vx,vy)<160){dropHeld();return;}
 const heft=charging?1:ToyHandling.profile(held).throwScale;grab.launch={vx:clamp(vx*heft,-1800,1800),vy:clamp(vy*heft,-1500,1200),origin:{...grab.hand}};grab.state='windup';grab.time=0;charging=false;charge=0;$('#charge-hud').hidden=true;
}
canvas.addEventListener('pointerup',e=>{if(!paused&&e.button===0)release(e);});canvas.addEventListener('pointercancel',()=>{if(!paused)dropHeld()});canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'){if(!e.repeat)togglePause();return}if(paused)return;keys[e.code]=true;if(!e.repeat&&started&&!paused){festival.key(e.code);if(e.code==='KeyZ')viewpoint();if(e.code==='KeyL')wideSwing()}if(e.code==='KeyR'&&!e.repeat)startGulp();if(e.code==='KeyV'&&!e.repeat&&!paused)toggleCinema();if(e.code==='KeyH'&&!e.repeat)toggleQuiet();if(e.code==='KeyF'&&!e.repeat)activateBurst();if(e.code==='KeyE')dropHeld();if(e.code==='KeyQ'&&held&&!paused&&['lift','hold'].includes(grab.state)){if(!charging)play('charge');charging=true;}if(!e.repeat){if(e.code==='Space')jump();if(e.code==='KeyJ')attack(true);if(e.code==='KeyK')jump()}});
addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>{keys={};saveSettings();if(started&&!paused)togglePause()});
function togglePause(showHelp=false){if(!started)return;paused=!paused;if(paused)silence();else enableAudio();
 if(paused&&grab.state==='reach')grab.cancel();
 samples=[];saveSettings();keys={};$('#pause').textContent=paused?'继续 ▶':'暂停 Ⅱ';if(paused){if(cinema)toggleCinema();showOverlay(showHelp);}else $('#overlay').classList.add('hidden');updateBurstUI();}
function showOverlay(help=false){$('#options').open=false;$('#overlay').classList.toggle('paused-view',!help);$('#overlay h1').innerHTML=help?'怎么玩':'歇一会儿';$('#start').innerHTML='继续游玩 <span>↗</span>';$('#overlay').classList.remove('hidden');}

const punchButton=$('#strike');
punchButton.onpointerdown=e=>{
 if(e.button!==0||paused)return;
 punchButton.setPointerCapture(e.pointerId);
 keys.punchButton=!held;attack(true);
};
punchButton.onlostpointercapture=punchButton.onpointercancel=punchButton.onpointerup=()=>{keys.punchButton=false};
punchButton.onclick=e=>{if(!e.detail)attack(true)};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#options'))$('#options').open=false;});
$('#slam').onclick=()=>jump();
$('#start').onclick=()=>{started=true;paused=false;enableAudio();play('ready');$('#overlay').classList.add('hidden');$('#pause').textContent='暂停 Ⅱ';updateBurstUI();};$('#pause').onclick=()=>togglePause();$('#help').onclick=()=>{if(!paused)togglePause(true);else if(started)showOverlay(true);else $('#overlay').classList.remove('hidden')};$('#reset').onclick=()=>{reset();toast('新城市，新的好心情')};$('#sound').onclick=()=>{sound=!sound;$('#sound').textContent=`声音：${sound?'开':'关'}`;$('#sound').setAttribute('aria-pressed',String(sound));saveSettings();if(sound){enableAudio();play('ready');}else silence()};
function update(dt){time+=dt;contactFx.tick(dt);Quay.tick(dt);power.tick(dt);fish.h=440*power.size;
 if(Math.hypot(fish.speed,fish.vz)>3||fish.attack||fish.slam||grab.state!=='idle'||breath){
  fish.idleSince=time;fish.groom=0;
  if(!fish.attack||fish.cheer-time<1.32)fish.cheer=0;
 }else if(time-(fish.idleSince??0)>7){fish.idleSince=time;fish.groom=time+1.06}
 hudClock+=dt;if(charging&&held){charge=Math.min(1,charge+dt*.8);$('#charge-hud').hidden=false;$('#charge-fill').style.width=`${Math.round(charge*100)}%`;}fish.land=Math.max(0,fish.land-dt);fish.throwPose=Math.max(0,fish.throwPose-dt);fish.cool=Math.max(0,fish.cool-dt);fish.attack=Math.max(0,fish.attack-dt);if(fish.pendingPunch&&fish.attack<=.30)connectPunch();if((keys.KeyJ||keys.punchButton)&&!held&&fish.cool<=0&&grab.state==='idle')attack(true);const dir=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),dash=!!(keys.ShiftLeft||keys.ShiftRight);const canWalk=freeToAct();
const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
const pace=(dash?340:155)/(dir&&forward?Math.SQRT2:1);
const previousZ=fish.z;
fish.vz=canWalk?fish.vz+clamp(forward*pace-fish.vz,-1250*dt,1250*dt):0;
fish.z=clamp(fish.z+fish.vz*dt,0,4*Quay.step);
const dz=fish.z-previousZ;
if(!dz)fish.vz=0;
if(held)held.z=fish.z;
if(grab.target&&!held&&grab.state==='reach'){
 const reachZ=grab.target.z-fish.z;
 fish.z=clamp(fish.z+clamp(reachZ,-195*dt,195*dt),0,4*Quay.step);
}
const oldY=fish.y;
const reversing=dir!==0&&dir!==fish.face;
if(canWalk&&reversing&&Math.abs(fish.speed)<1&&fish.pivot<=0)fish.pivot=.16;
if(fish.pivot>0){
 const before=fish.pivot;fish.pivot=Math.max(0,fish.pivot-dt);
 if(before>.08&&fish.pivot<=.08&&dir)fish.face=dir;
}
const wanted=canWalk&&!reversing&&fish.pivot===0?dir*pace:0;
fish.settle=Math.max(0,fish.settle-dt);
if(!dir&&Math.abs(fish.speed)>1)fish.settle=.12;
fish.speed=canWalk?fish.speed+clamp(wanted-fish.speed,-1250*dt,1250*dt):0;
const oldX=fish.x;
fish.x=Math.max(150,fish.x+fish.speed*dt);
const travel=fish.x-oldX,heading=Math.sign(travel);
const distance=Math.hypot(travel,dz);
const intensity=fish.y===0?Math.min(1,distance/(100*dt)):0;
fish.gait+=(intensity-fish.gait)*Math.min(1,dt*16);
if(distance){
 if(heading)fish.face=heading;
 if(Math.abs(fish.vz)>8){
  fish.depthFace=Math.sign(fish.vz);
  fish.diagonal=Math.abs(fish.speed)>14;
 }else if(Math.abs(fish.speed)>8)fish.depthFace=0;
 const stepLength=84*power.size;
 const previousStep=Math.floor(fish.walk/Math.PI);
 fish.walk=(fish.walk+Math.PI*distance/stepLength+Math.PI*2048)%(Math.PI*2048);
 if(fish.y===0&&Math.floor(fish.walk/Math.PI)!==previousStep){
  play('step',fish.x,dash?1.12:.76,(dash?.93:1)/power.size);
  burst(fish.x+heading*24,-3,'#b9c9e0',4,dash?70:35);
  for(const o of objects)if(o.cruise&&o!==grab.target&&Math.abs(o.z-fish.z)<80&&Math.abs(o.x-fish.x)<170&&o.y>=-o.h/2-.5)o.vy=dash?-86:-54;
 }
if(fish.y===0){for(const o of objects){if(o.fixture||Math.abs(o.z-fish.z)>45||o.type==='debris'||o===held||o===grab.target||o.dead||o.wreck||o.y<-40)continue;if(Math.abs(o.x-fish.x)<32*power.size&&Math.abs(o.vx)<90&&time-(o.stompAt??-1)>.55){wreckVehicle(o);activateProp(o);o.stompAt=time;o.vx=(heading||fish.face)*rnd(33,58);o.vy=-rnd(44,73);o.spin=heading*2;}}}if(dash){fish.dash-=dt;if(fish.dash<=0){damageAt(fish.x+heading*80,-95,85,100,heading,true);fish.dash=.2}}}
fish.vy+=G*dt;fish.y+=fish.vy*dt;if(fish.y>0){fish.y=0;fish.vy=0;if(fish.slam){cityLife.crack();fish.land=.55;bodyContact(fish,1.52*power.size,true);fish.slam=false;contactFx.push(3);contactFx.ground(fish.x,fish.z,power.size);damageAt(fish.x,-30,230,200,fish.face);burst(fish.x,-5,'#bdc9dd',35,350);shake=8;play('slam',fish.x,1,1/power.size);}else if(oldY<0)play('step',fish.x,1.35,.85);}
streamCity();
followCamera(dt);
if(held){grab.hand.x+=travel;grab.hand.y+=fish.y-oldY;}
swingTick(dt);updateGrab(dt);
if(distance>.001||Math.abs(oldX-fish.x)>.01||Math.abs(previousZ-fish.z)>.01)bodyContact(fish,(dash?1.38:1)*power.size);
updateGulp(dt);
settleBuildings(dt);
cityLife.tick(dt);patrol.update(dt);festival.tick(dt);encounter.step(dt);
planeClock+=dt;if(planeClock>9&&objects.filter(o=>o.flying&&!o.dead).length<6){planeClock=0;object('plane',fish.x+W/scale*.7,-rnd(330,465),-rnd(65,100))}
trafficStep(dt);
let grid=null;collisionChecks=0;
const activeCount=objects.length;
for(let index=0;index<activeCount;index++){const o=objects[index];if(o.dead||o===held)continue;

 o.age+=dt;if(pullIntoMouth(o,dt))continue;
 if(cityLife.gaps.size&&o.z<45&&o.y>=-o.h/2-2&&o!==grab.target&&o.cruise&&Quay.district(o.x,0)==='bridge'){
  for(const x of cityLife.gaps)if(Math.abs(o.x-x)<75){
   o.cruise=0;o.sink=time;burst(o.x,-6,'#b9faff',22,157,o.z);play('splash',o.x);break;
  }
 }
 if(o.sink){
  if(time-o.sink>.78)o.dead=true;
  o.angle=(time-o.sink)*1.25;o.y+=dt*42;continue;
 }
 if(o.type==='person'&&o.z<45&&cityLife.gaps.size&&o!==grab.target&&o.y>=-12){
  for(const x of cityLife.gaps)if(Math.abs(o.x-x)<93){
   o.escape=o.x<x?-1:1;o.vx=o.escape*o.pace;
   o.x=x+o.escape*94;o.scared=time+1;break;
  }
 }
 if(o.type==='person'&&o!==grab.target&&o.y>=-o.h/2-1&&Math.abs(o.vy)<45&&Math.abs(o.x-fish.x)<1050){
  const danger=encounter.phase==='duel'&&Math.abs(o.z-encounter.z)<230&&Math.abs(o.x-encounter.x)<Math.abs(o.x-fish.x)?encounter:fish;
  if(Math.abs(o.z-danger.z)<270&&Math.abs(o.x-danger.x)<(cityLife.incidents>10?660:445)&&(encounter.firstBreak!==null||Math.abs(o.x-danger.x)<175)){
   o.scared=time+1.6;o.escape=o.x<danger.x?-1:1;
  }
  const running=o.scared>time;
  const dir=o.x<24?1:running?o.escape:Math.sign(o.vx)||1;
  o.vx+=clamp(dir*(running?o.pace:17)-o.vx,-480*dt,480*dt);
  o.phase+=dt*(running?18:6);o.angle*=Math.exp(-dt*9);o.spin=0;
 }
 if(o.floating){
  if(Math.abs(o.x-fish.x)<1100){o.x+=o.vx*dt;o.y=(o.baseY??-263)+Math.sin(o.age*1.5)*24;}
  continue;
 }
 if(o.service!=null&&o.cruise&&o!==grab.target&&(o.age>17||Math.abs(o.x-fish.x)>1400)){o.dead=true;continue}
 if(isVehicle(o)&&o!==grab.target){
  if(o.wreck){
   if(o.wreck.trail){
    const path=o.wreck.trail;
    if(o.y<-o.h/2-4&&time-o.wreck.at<4&&(!path.length||time-path[0].t>.04)){
     path.unshift({x:o.x,y:o.y,z:o.z,t:time});
    }
    while(path.length&&time-path.at(-1).t>.65)path.pop();
   }
   if(time-o.wreck.at>22){o.dead=true;continue}
   if(o.y>=-o.h/2-.01&&Math.abs(o.vy)<1&&Math.abs(o.vx)<8){
    o.wreck.landed=true;
    o.vx=o.spin=0;o.angle+=(Math.sin(o.wreck.seed)*.095-o.angle)*Math.min(1,dt*9);
    continue;
   }
  }else if(encounter.fighting&&Math.abs(o.z-encounter.z)<53&&Math.abs(o.x-encounter.x)<36&&o.y>=-38&&encounter.y>-18){
   wreckVehicle(o);o.vx=encounter.side*-48;o.vy=-66;
  }
 }
 if(o.type==='heli'&&!o.flying&&!o.wreck)o.rotor=(o.rotor??0)+dt*(o.y<-55?9:0);
 if(o.type==='debris'&&o!==grab.target){
  const away=Math.abs(o.x-fish.x)>1100||Math.abs(o.z-fish.z)>850;
  if(away&&o.age>4){o.dead=true;continue}
  if(o.y>=-o.h/2-.1&&Math.abs(o.vy)<1&&Math.abs(o.vx)<12){
   o.rest=(o.rest||0)+dt;
   if(o.rest>6){o.dead=true;continue}
   if(o.rest>.4)continue;
  }else o.rest=0;
 }
 if(o.anchored||(!o.flying&&(Math.abs(o.x-fish.x)>1100||Math.abs(o.z-fish.z)>850)))continue;if(o.flying){if(o.type==='heli')continue;if(o.patrol){
  // Let a selected plane keep gliding while the hand closes, independent of camera speed.
  if(o===grab.target){o.vx=o.direction*105;o.x+=o.vx*dt;}
  continue;
 }
 o.x+=o.vx*dt;if(o.x<0||o.age>100)o.dead=true;continue}const oldX=o.x,oldY=o.y;o.vy+=G*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.angle+=o.spin*dt;o.x=Math.max(o.x,5);const speed=Math.hypot(o.vx,o.vy);if(o.heroContact&&!encounter.contains(o.x,o.y,o.w*.4+8))o.heroContact=false;
if(!o.heroContact&&nearby(o)&&o!==grab.target&&((time-o.launched<2&&speed>105)||(speed>215&&o.type!=='debris'&&Math.abs(o.vx)>145))&&encounter.strike(o.x,o.y,o.w*.4,2)){
 o.heroContact=true;if(breakPark(o,Math.sign(o.vx)||1))continue;wreckVehicle(o);o.vx*=-.4;o.vy=-140;o.hit=time;o.launched=-10;
}
if(speed>110&&!(o.part&&o.launched===undefined)&&!o.wreck?.wallHit&&!(o.type==='person'&&Math.abs(o.vy)<32&&Math.abs(o.vx)<130)&&time-o.hit>.16&&time-(o.stompAt??-10)>.35){
 const steps=Math.min(20,Math.max(1,Math.ceil(Math.hypot(o.x-oldX,o.y-oldY)/12)));
 let impacted=false;
 for(let step=1;step<=steps&&!impacted;step++){
  const tx=oldX+(o.x-oldX)*step/steps,ty=oldY+(o.y-oldY)*step/steps;
  for(const b of buildings){if(!nearby(b,o.z)||tx+o.w/2<b.x||tx-o.w/2>b.x+b.w)continue;const i=Math.floor(-ty/30);const j=bay(b,tx);if(b.blocks[i]?.cells[j]&&!(o.origin===b.id&&o.launched===undefined)){
   if(o.fixture&&speed>195&&o!==grab.target){
    impactBay(b,i,j,speed*.72,o.vx*.3);
    breakPark(o,Math.sign(o.vx)||1);impacted=true;break;
   }
   if(speed>195)wreckVehicle(o);
   if(o.wreck){
    o.wreck.wallHit=true;
    if(o.type==='heli'||o.type==='plane')crushWall(b,j,Math.max(0,i-1),Math.sign(o.vx)||1,1.04);
   }
   activateProp(o);impactBay(b,i,j,speed*(o.type==='person'?.09:o.type==='debris'?.18:.65),o.vx*.3);o.x=tx;o.y=ty;o.hit=time;o.vx*=-.32;o.vy*=-.25;o.spin+=rnd(-3,3);burst(o.x,o.y,'#9fb2ce',6);play('hit',o.x,Math.min(1,speed/490));impacted=true;break;}}
 }
}
if(o.dead)continue;
if(o.y>-o.h/2){
 if(o.fixture&&o.vy>160&&Math.hypot(o.vx,o.vy)>280&&breakPark(o,Math.sign(o.vx)||1))continue;
 if((o.type==='heli'||o.type==='plane')&&o.vy>265){
  contactFx.ground(o.x,o.z,.7);play('crush',o.x,.6);
  burst(o.x,-8,'#a99884',16,150,o.z);
 }
 if(o.vy>200){if(o.vy>265||Math.abs(o.vx)>280)wreckVehicle(o);activateProp(o);burst(o.x,-5,'#c6cddd',4);if(o.type==='plane')wreckVehicle(o);if(o.vy>450){shake=Math.max(shake,3);play('hit',o.x,.7)}}
 if(o.wreck)o.wreck.landed=true;
 o.y=-o.h/2;o.vy=Math.abs(o.vy)>70?-o.vy*(o.type==='ball'?.83:.24):0;o.vx*=Math.pow(.15,dt);o.spin*=Math.pow(.08,dt);if(o.cruise&&Math.abs(o.vy)<1){o.vx=o.patrol||o.service!=null?o.cruise:(o.roadSpeed??o.cruise);if(o.x<10)o.cruise=Math.abs(o.cruise);}if(Math.abs(o.vx)<12){o.angle*=Math.pow(.02,dt);if(o.type==='person'&&o.scared>time)o.vx=o.escape*15}}
if(!(o.part&&o.launched===undefined)&&Math.hypot(o.vx,o.vy)>280&&time-o.hit>.25){
 let target=null,first=Infinity;
 // A quiet street needs no broad-phase grid. Build it only for fast impacts.
 if(!grid){
  grid=new SpatialGrid(120);
  for(const item of objects)if(!item.dead&&item!==held&&!(item.part&&item.launched===undefined)&&Math.abs(item.x-fish.x)<1330)
   grid.insert(item,Math.min(80,Math.hypot(item.vx,item.vy)*dt));
 }
 const candidates=grid.query(Math.min(oldX,o.x)-o.w/2,Math.min(oldY,o.y)-o.h/2,Math.max(oldX,o.x)+o.w/2,Math.max(oldY,o.y)+o.h/2);
 for(const other of candidates){if(other===grab.target||!nearby(other,o.z)||other===o||other===held||other.dead||time-other.hit<.3)continue;collisionChecks++;
  const t=sweep(oldX,oldY,o.x,o.y,other.x-(o.w+other.w)/2,other.y-(o.h+other.h)/2,other.x+(o.w+other.w)/2,other.y+(o.h+other.h)/2);
  if(t!==null&&t<first&&((other.flying||other.floating)&&Math.hypot(other.vx-o.vx,other.vy-o.vy)>200||Math.hypot(other.vx,other.vy)<speed*.8)){target=other;first=t;}
 }
 if(target){
  const dir=Math.sign(o.vx)||1;
  const shattered=breakPark(o,dir);
  if(breakPark(target,dir)){
   if(!shattered){wreckVehicle(o);o.vx*=-.28;o.vy=-105;o.hit=time}
   continue;
  }
  play('hit',target.x);wreckVehicle(o);wreckVehicle(target);activateProp(o);activateProp(target);target.vx=o.vx*.5;target.vy=o.vy*.4-30;target.hit=time;target.flying=false;target.spin=rnd(-4,4);o.vx*=.45;o.vy*=.45;o.hit=time;burst(target.x,target.y,'#aec4de',5,90);}
}

}
objects=objects.filter(o=>!o.dead);if(objects.length>1650){let excess=objects.length-1650;objects=objects.filter(o=>{if(excess>0&&o.type==='debris'&&o!==held&&o!==grab.target&&o.rest>1){excess--;return false}return true})}
for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=400*dt;p.life-=dt}particles=particles.filter(p=>p.life>0);if(particles.length>500)particles.splice(0,particles.length-500);shake*=Math.pow(.015,dt);if(toastUntil&&time>toastUntil){$('#toast').style.opacity=0;toastUntil=0;}hover=grab.state!=='idle'?null:pick();const h=$('#crosshint');if(hover&&!quiet&&!cinema){h.style.display='block';h.style.left=`${clamp(pointer.x+18,0,W-150)}px`;h.style.top=`${pointer.y-32}px`;h.textContent=`${hover.train?'列车车厢':hover.service!=null?['警车','消防车','救护车'][hover.service]:hover.part?'设施碎片':hover.wreck?'残骸':hover.patrol&&hover.type!=='debris'?hover.patrol:names[hover.type]} · ${inReach(hover)?'按住抓取':'靠近后抓取'}`}else h.style.display='none';if(hudClock>.1){updateBurstUI();updateMap();hudClock=0;}}
function rect(x,y,w,h,fill,stroke,r=Math.min(6,w*.18,h*.25)){ctx.beginPath();ctx.roundRect(x,y,w,h,Math.max(0,r));ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke();}}
function ellipse(x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
function ride(o){return o.type==='wheel'||o.type==='carousel'}
function parkPiece(o,kind,x,y,w,h,color,dir,angle=0){
 const c=Math.cos(o.angle),s=Math.sin(o.angle);
 const p=object('debris',o.x+x*c-y*s,Math.min(-h/2,o.y+x*s+y*c),
  clamp(o.vx*.25,-120,120)+dir*rnd(25,105)+x*1.1+rnd(-60,60),rnd(-205,-45));
 Object.assign(p,{part:kind,w,h,z:o.z,angle:angle+o.angle,spin:rnd(-5,5),color,hit:time});
}
function breakPark(o,dir,heavy=true){
 if(!o.fixture||o.dead||o===held||o===grab.target)return false;
 const iron='#324955',red='#ae4236',ivory='#fff1ce',gold='#d29948';
 const partial=ride(o)&&!heavy&&!o.dent;
 const phase=o.dent?.phase??time*(o.type==='wheel'?.24:1.2);
 const side=o.dent?.side??dir;
 const piece=(kind,x,y,w,h,color,angle)=>parkPiece(o,kind,x,y,w,h,color,dir,angle);
 if(Districts.sizes[o.type]){
  for(let j=0;j<Math.min(9,Math.ceil(o.w/21));j++)
   piece('beam',rnd(-o.w*.3,o.w*.3),rnd(-o.h*.4,o.h*.4),Math.min(o.w,72),9,j%2?iron:gold,rnd(-1,1));
  if(o.type==='track'||o.type==='bridge'){play('steel',o.x);cityLife.incidents+=2}
 }else if(o.type==='wheel'){
  for(let j=0;j<14;j++){
   const a=j*Math.PI/7+phase;
   const damaged=Math.cos(a)*side<-.6;
   if((partial&&!damaged)||(o.dent&&damaged))continue;
   piece('cabin',96*Math.cos(a),-19+96*Math.sin(a),18,16,[red,'#367583',gold][j%3]);
  }
  if(!partial){
   for(let j=0;j<7;j++){
    const a=j*2*Math.PI/7+phase;
    piece('rim',88*Math.cos(a),-25+88*Math.sin(a),82,17,red,a+Math.PI/2);
   }
   for(const sign of [-1,1])piece('beam',sign*35,48,98,8,iron,-sign*1.13);
   piece('beam',0,122,152,11,iron);
  }
 }else if(o.type==='carousel'){
  for(let j=0;j<6;j++){
   const a=phase+j*Math.PI/3,x=Math.sin(a)*48;
   if(partial?x*side>=0:o.dent&&x*side<0)continue;
   piece('horse',x,14+Math.cos(a*2)*6,25,19,j%2?red:ivory);
  }
  if(!partial)piece('beam',0,40,118,14,gold);
 }else if(o.type==='tree'){
  piece('beam',0,17,48,8,'#684932',1.45);
  for(let j=0;j<6;j++)piece('leaf',rnd(-17,17),rnd(-35,-5),19,14,o.pink?'#e996ae':'#5c9552');
 }else if(o.type==='bench'){
  for(let j=0;j<4;j++)piece('beam',0,j*6-11,49,5,j===3?gold:'#ab6848');
 }
 if(!partial&&(o.type==='carousel'||o.type==='parasol')){
  for(let j=0;j<6;j++)piece('cloth',(j-2.5)*o.w/6,-o.h*.32,o.w/4,o.h*.23,j%2?ivory:o.type==='carousel'?red:'#367583');
  piece('beam',0,0,o.h*.8,5,iron,Math.PI/2);
 }
 if(partial){
  o.dent={phase,side,at:time};o.hit=time;
  if(o.anchored)damagedRides.set(o.fixture,o.dent);
 }else{
  if(o.anchored){if(o.type==='bridge')cityLife.gaps.add(o.x);uprooted.add(o.fixture);damagedRides.delete(o.fixture)}
  o.dead=true;
 }
 burst(o.x,o.y,o.type==='tree'?(o.pink?'#ffc2ce':'#91bb6b'):'#ffd796',ride(o)?18:8,170,o.z);
 play(partial||!ride(o)?'break':'crush',o.x,ride(o)?.94:.55);
 if(ride(o)||Districts.sizes[o.type]){
  if(encounter.firstBreak===null)encounter.firstBreak=time;
  if(!partial)encounter.wreck(o);
  patrol.notice();
  shake=Math.max(shake,partial?2:5);contactFx.push(partial?1:2,dir);
 }
 return true;
}
function drawParkPiece(o){
 const w=o.w,h=o.h,iron='#324955';
 switch(o.part){
  case 'cabin':
   rect(-9,-8,18,16,o.color,iron,4);rect(-7,-6,14,7,'#f6ead2',null,2);break;
  case 'rim':
   for(const y of [-5,5]){
    ctx.beginPath();ctx.moveTo(-41,y+6);ctx.quadraticCurveTo(0,y-10,41,y+6);
    ctx.lineWidth=3;ctx.strokeStyle=y<0?o.color:iron;ctx.stroke();
   }
   for(const x of [-35,0,35])rect(x,-6+x*x/175,2,11,iron);
   break;
  case 'horse':
   ellipse(0,0,11,6,o.color);ellipse(8,-6,5,7,'#f6ead2');
   rect(-7,3,3,7,iron);rect(6,3,3,7,iron);break;
  case 'cloth':
   ctx.fillStyle=o.color;ctx.beginPath();ctx.moveTo(-w/2,h/2);ctx.lineTo(-w/4,-h/2);
   ctx.lineTo(w*.38,-h*.32);ctx.lineTo(w/2,h/2);ctx.fill();break;
  case 'leaf':
   ellipse(0,1,10,7,o.color);ellipse(-4,-3,6,5,o.color);ellipse(-4,-5,3,2,'#fff6cc77');break;
  default:
   rect(-w/2,-h/2,w,h,o.color,iron,2);rect(-w/2+2,-h/2+1,w-4,2,'#fff1bc67');
 }
}
function streetProp(o){
 if(o.dent){
  const u=time-o.dent.at;
  ctx.translate(0,o.h/2);ctx.rotate(o.dent.side*(.085+.12*Math.exp(-u*4)*Math.sin(17*u)));ctx.translate(0,-o.h/2);
 }
 const brass='#dbb981',iron='#324955',red='#a04b40',ivory='#f6ead2';
 if(o.type==='tree'){
  rect(-4,-8,8,52,'#664837',null,3);
  rect(-2,-8,2,48,'#ac8059',null,1);
  const hues=o.pink?['#8c5466','#c67f8f','#e99da8','#ffd2ce']:['#264c49','#3f715c','#699362','#abc178'];
  for(let j=0;j<17;j++){
   const a=j*2.4,d=15*Math.sqrt(j/17);
   const x=Math.cos(a)*d,y=-14+Math.sin(a)*d*1.36;
   ellipse(x,y,13,12,hues[0]);ellipse(x-1,y-2,12,11,hues[1]);ellipse(x-3,y-5,9,7,hues[2]);
   ellipse(x-5,y-8,4,3,hues[3]);
  }
 }else if(o.type==='wheel'){
  ctx.translate(0,-25);ctx.strokeStyle=iron;ctx.lineWidth=7;
  ctx.beginPath();ctx.moveTo(-70,153);ctx.lineTo(0,0);ctx.lineTo(70,153);ctx.stroke();
  for(const r of [96,85,37]){
   ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.lineWidth=3;ctx.strokeStyle=r===96?red:iron;ctx.stroke();
  }
  for(let j=0;j<14;j++){
   const a=j*Math.PI/7+(o.dent?.phase??time*.24),x=Math.cos(a)*96,y=Math.sin(a)*96;
   if(o.dent&&Math.cos(a)*o.dent.side<-.6)continue;
   ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x,y);ctx.lineTo(85*Math.cos(a+.22),85*Math.sin(a+.22));
   ctx.strokeStyle=iron;ctx.lineWidth=1.45;ctx.stroke();
   rect(x-9,y-2,18,16,[red,'#367583','#d59d50'][j%3],iron,4);
   rect(x-7,y,14,7,ivory,null,2);
  }
  ellipse(0,0,12,12,iron);ellipse(0,0,8,8,brass);rect(-83,146,166,9,iron);
 }else if(o.type==='bench'){
  for(const x of [-19,16])rect(x,-12,4,27,iron);
  for(let j=0;j<3;j++)rect(-25,-14+j*6,50,5,'#ac6849',null,1);
  rect(-26,4,52,5,brass);
 }else{
  const ride=o.type==='carousel',w=o.w*.5,top=-o.h*.45;
  rect(-3,top,6,o.h*.95,iron);
  if(ride){
   ellipse(0,42,w,11,iron);ellipse(0,38,w,10,brass);
   for(let j=0;j<6;j++){
    const a=(o.dent?.phase??time*1.2)+j*Math.PI/3,x=Math.sin(a)*48,y=14+Math.cos(a*2)*6;
    if(o.dent&&x*o.dent.side<0)continue;
    rect(x-1,-22,3,60,brass);
    ellipse(x,y,11,6,j%2?red:ivory);ellipse(x+8,y-7,5,7,ivory);
    rect(x-7,y+3,3,10,iron);rect(x+6,y+3,3,10,iron);
   }
  }
  for(let i=0;i<10;i++){
   ctx.fillStyle=i%2?ivory:ride?red:'#367583';ctx.beginPath();ctx.moveTo(0,top);
   ctx.lineTo(-w+2*w*i/10,top+w*.46);ctx.lineTo(-w+2*w*(i+1)/10,top+w*.46);ctx.fill();
  }
  rect(-w,top+w*.46,w*2,4,brass);ellipse(0,top,4,4,brass);
 }
}
function streetGlow(x,y,r,tint){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,tint);g.addColorStop(1,'rgba(255,198,105,0)');
 ellipse(x,y,r,r,g);
}
function drawAirliner(o){
  ctx.save();ctx.rotate(-.45);ellipse(0,0,7,22,'#b6c8e1');ctx.restore();
  rect(-o.w/2,-6,o.w,14,'#a6bddb',null,7);rect(-o.w/2+5,-4,o.w*.65,4,'#d9e7f5',null,2);
  ctx.save();ctx.translate(o.w*.36,-6);ctx.rotate(.4);rect(-4,-12,8,16,'#8ea9ce',null,4);ctx.restore();
  for(let x=-o.w*.3;x<o.w*.18;x+=10)rect(x,-2,5,5,'#f5f9fc',null,2.5);
 }
function drawAirTrail(o){
 const path=o.wreck.trail;
 ctx.save();
 for(let i=path.length-1;i>=0;i--){
  const p=path[i],u=(time-p.t)/.65;
  if(u>=1||p.z<fish.z-400)continue;
  const [x,y,k]=Quay.point(p.x+u*14,p.y-u*28,p.z);
  ctx.globalAlpha=.65*(1-u);
  ellipse(x,y,(6+14*u)*k,(6+16*u)*k,i%2?'#39323a':'#726364');
  if(u<.38)ellipse(x,y,5*k,4*k,i%2?'#ffc251':'#ff7636');
 }
 ctx.restore();
}
function drawWreck(o,age){
 if(o.type==='balloon'){
  rect(-13,-5,26,14,'#83513b','#51312d',3);
  rect(-15,-7,30,4,'#f1be7f');
  for(let j=-2;j<=2;j++)ellipse(j*5,-7+2*Math.cos(j*5),6,4,j%2?'#ffebbf':o.tint);
  return;
 }
 const {seed,heat,large}=o.wreck;
 const w=o.w,h=o.h,heli=o.type==='heli';
 const falling=airborneType(o)&&!o.wreck.landed;
 // Preserve the original silhouette under the crushed roof and scorched panels.
 ctx.save();
 if(!falling){ctx.translate(0,h*.5);ctx.transform(1,0,.16,.64,0,-h*.32)}
 if(heli){ctx.scale(o.side,1);defense.sprite(0,0,0,207,79)}
 else if(o.type==='plane'){
  ctx.scale(o.wreck.facing,1);
  if(o.lane!=null&&encounter.art.naturalWidth)encounter.wing(o);
  else drawAirliner(o);
 }
 else if(o.train||o.service!=null)Districts.draw(ctx,o,time,dusk>.4);
 else if(o.model)defense.sprite(o.model,0,0,w,h);
 else drawTraffic(o);
 ctx.restore();
 ctx.save();ctx.translate(0,h*.5);
 if(falling)ctx.scale(w*.45,h*.82);
 else ctx.scale(w,h);
 ctx.beginPath();ctx.moveTo(-.49,-.1);ctx.lineTo(-.47,-.39);
 ctx.lineTo(-.28,-.33);ctx.lineTo(-.18,-.65);ctx.lineTo(.04,-.45);
 ctx.lineTo(.21,-.54);ctx.lineTo(.32,-.29);ctx.lineTo(.5,-.36);
 ctx.lineTo(.46,-.08);ctx.lineTo(.24,-.02);ctx.lineTo(-.1,-.12);ctx.closePath();
 ctx.fillStyle='#231f20cd';ctx.fill();
 ctx.strokeStyle='#967965';ctx.lineWidth=.025;ctx.stroke();
 for(let j=0;j<3;j++){
  ctx.fillStyle='#090f17';ctx.fillRect(-.23+j*.135,-.39,.1,.14);
 }
 ctx.restore();
 if(!airborneType(o))for(const side of [-1,1]){
  ellipse(side*w*.31,h*.39,h*.22,h*.17,'#201f24');
  ellipse(side*w*.31,h*.39,h*.105,h*.08,'#6d6055');
 }
 ctx.save();ctx.rotate(-o.angle);
 const size=(falling?.78:heli?1.65:o.type==='plane'?1.23:large?1.38:o.type==='bus'?1.13:.84)*(.94+.12*Math.cos(seed));
 ctx.scale(size,size);
 const fade=clamp((heat+5-age)/3,0,1);
 if(!falling&&fade>0){
  for(let i=8;i>=0;i--){
   const u=(age*.61+i/9+seed*.13)%1;
   if(u>age*.61)continue;
   const x=u*(15+9*Math.sin(seed+u*6+time*1.4)),y=-u*86;
   ctx.save();ctx.globalAlpha*=fade*(1-u)*.69;
   ellipse(x,y,6+u*13,7+u*14,i%2?'#484146':'#6e6361');
   ctx.restore();
  }
 }
 const fire=clamp(heat-age,0,1);
 if(fire){
  ctx.globalAlpha*=fire;
  streetGlow(0,-8,35+Math.sin(time*19)*4,'#ff7622d4');
  for(let i=-2;i<=2;i++){
   const x=i*5,len=(28-6*Math.abs(i)+6*Math.sin(seed+time*16+i*2))*fire;
   const sway=5*Math.sin(time*11+i);
   ctx.beginPath();ctx.moveTo(x-6,4);ctx.quadraticCurveTo(x-7,-8,x+sway,-len);
   ctx.quadraticCurveTo(x+9,-6,x+4,4);ctx.fillStyle=i%2?'#ff7621':'#ff4421';ctx.fill();
   ellipse(x,-len*.08,3.4,len*.26,'#ffe788');
   const u=(time*1.35+seed+i*.37)%1;
   ellipse(x+u*12,-12-u*33,1,1.8,'#ffbe4e');
  }
 }
 ctx.restore();
}
function drawTraffic(o){
 const w=o.w,h=o.h,bus=o.type==='bus',night=dusk>.4;
 if(!o.cruise&&o.vx<0)ctx.scale(-1,1);
 if(night&&o.cruise){
  const beam=ctx.createLinearGradient(w/2,0,w/2+58,0);
  beam.addColorStop(0,'#ffe9afa8');beam.addColorStop(1,'#ffe9af00');
  ctx.save();ctx.globalAlpha*=dusk;ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(w/2-3,1);ctx.lineTo(w/2+58,0);ctx.lineTo(w/2+58,h*.74);ctx.lineTo(w/2-3,h*.33);ctx.fill();ctx.restore();
 }
 const glass=night?'#ffd889':'#395668';
 if(bus){
  rect(-34,-13,68,24,'#f7efda','#465565',3);
  rect(-31,-16,35,4,'#a4b7bd',null,1);
  rect(-34,1,68,6,'#176b66',null,1);
  rect(-34,6,68,2,'#e0ac50',null,0);
  for(let i=0;i<6;i++)rect(-31+i*8,-10,7,9,glass,null,1);
  rect(18,-10,6,19,'#3a4d55',null,1);rect(26,-10,7,11,glass,null,1);
  rect(-15,-12,24,8,'#242e36',null,1);ctx.fillStyle='#ffe1a0';ctx.font='bold 7px "Yu Gothic",sans-serif';ctx.fillText('港町駅',-13,-5);
 }else{
  rect(-13,-9,22,12,o.color,'#48566a',4);
  rect(-11,-7,8,6,glass,null,1);rect(-1,-7,8,6,glass,null,1);
  rect(-17,-2,34,10,o.color,'#4b5363',3);
  rect(-14,-2,25,1.5,'#ffffff89');rect(-16,6,32,2,'#43505d');
 }
 rect(w/2-4,1,4,3,'#fff4c0');rect(-w/2,1,3,4,o.braking?'#ff3226':'#a02f35');
 if(o.braking&&night)streetGlow(-w/2,3,8,'#ff4727cf');
 for(const x of [-w*.31,w*.31]){ellipse(x,h*.37,4.2,4.2,'#253342');ellipse(x,h*.37,2,2,'#a4afb9')}
}
function drawObject(o){
 if(o.type==='tiga'){
  ctx.save();ctx.translate(o.x,o.y);ctx.scale(fish.face,1);ctx.rotate(o.angle);
  ctx.drawImage(combat,62,451,283,341,-55,-153,244,294);
  ctx.restore();return;
 }
 ctx.save();Quay.transform(o.z);ctx.translate(o.x,o.y);ctx.rotate(o.angle);if(o.sink)ctx.globalAlpha*=clamp(1-(time-o.sink)/.78,0,1);ctx.lineCap='round';ctx.lineJoin='round';
 if(o===hover&&!cinema){ctx.strokeStyle=o===held?'#719cdf':inReach(o)?'#9bb6dd':'#c4cedc';ctx.lineWidth=1.4;ctx.setLineDash([3,5]);ctx.beginPath();ctx.roundRect(-o.w/2-6,-o.h/2-6,o.w+12,o.h+12,7);ctx.stroke();ctx.setLineDash([]);}
 if(o.wreck){
  const age=time-o.wreck.at;
  if(o!==grab.target)ctx.globalAlpha*=clamp(22-age,0,1);
  drawWreck(o,age);
 }
 else if(o.type==='heli'){
  ctx.save();ctx.scale(o.side,1);
  defense.sprite(0,0,0,207,79);
   const spin=o.flying?time*42:o.rotor??0;
   ellipse(-11,-35,108,3,'#24272345');
   ellipse(-11,-35,Math.abs(Math.sin(spin))*108+1,2,'#1b2528');
   ellipse(112,-36,3,2,Math.sin(time*9)>0?'#ff5935':'#731f19');
  ctx.restore();
 }
 else if(o.train||o.service!=null||Districts.sizes[o.type])Districts.draw(ctx,o,time,dusk>.4);
 else if(o.fixture&&o.type!=='debris')streetProp(o);
 else if(o.type==='balloon'||o.type==='ball')festival.toy(o);
 else if(o.patrol&&o.type!=='debris')patrol.paint(o);
 else if(['lamp','sign','tank'].includes(o.type)){drawProp(o);}
 else if(o.type==='person'){
  const run=o.scared>time&&o!==held,step=Math.sin(o.phase||0)*(run?5:2);
  ctx.scale(o.vx<0?-1:1,1);ctx.translate(0,-Math.abs(step)*.24);
  ctx.strokeStyle='#27364a';ctx.lineWidth=2.3;
  for(const side of [-1,1]){
   ctx.beginPath();ctx.moveTo(0,2);ctx.lineTo(side*step*.65+1,6);ctx.lineTo(side*step,9);ctx.stroke();
   ctx.beginPath();ctx.moveTo(1,-3);ctx.lineTo(1-side*step,0);ctx.lineTo(3-side*step,run?-3:2);ctx.stroke();
  }
  ctx.rotate(run?.24:0);rect(-3,-5,6,9,o.coat||o.color,null,2);
  ellipse(0,-7,3,3.3,'#edc39e');ellipse(-.6,-8.5,3.3,2.2,'#352939');
 }
 else if(o.type==='plane')drawAirliner(o);
 else if(o.type==='debris'){
  if(o.rest>4&&o!==grab.target)ctx.globalAlpha*=clamp((6-o.rest)/2,0,1);
  if(o.part)drawParkPiece(o);else Quay.rubble(o);
 }
 else{
  drawTraffic(o);
 }
 ctx.restore();
}
let dusk=0;
function draw(){ctx.clearRect(0,0,W,H);rect(0,0,W,H,theme.sky);ctx.save();ctx.scale(scale,scale);const sw=W/scale;
 const t=cityLife.clock%180;
 const nightCycle=cityLife.cycle&&settings.theme==='bay'?clamp(Math.min((t-54)/39,(180-t)/39),0,1):0;
 dusk=Harbor.draw(ctx,sw,ground,H/scale,cam,settings.theme,nightCycle);const screenShake=motion&&!paused?shake:0;const force=motion&&!paused?contactFx.kick*Math.exp(-12*contactFx.age)*Math.sin(contactFx.age*54):0;
ctx.translate(-cam-force*contactFx.dir*4+screenShake*Math.sin(time*86)*.45,ground+force*3+screenShake*Math.cos(time*115)*.48);
festival.sky(sw);
Quay.begin(ctx,cam,sw,time,dusk>.5?'moon':settings.theme,fish.z);
const scenery=objects.filter(o=>o!==held&&!o.dead&&!o.flying&&!o.patrol&&((o.z-fish.z>32&&o.z-fish.z<770)||(o.z-fish.z < -180&&o.z-fish.z > -530&&o.type!=='debris'))&&o.x>cam-450&&o.x<cam+sw+450);
Quay.city(buildings,theme,row=>{
 defense.roofs(row);
 for(const o of scenery)if(Math.round(o.z/Quay.step)===row){
  const dz=o.z-fish.z;
  if(dz>=-180){drawObject(o);continue}
  const [x,y,k]=Quay.point(o.x,o.y,o.z);
  if(y-o.h*k*.5>H/scale-ground||x<cam-o.w*k||x>cam+sw+o.w*k)continue;
  const clearance=Math.abs(x-fish.x)-o.w*k*.5;
  ctx.save();
  if(y-o.h*k*.5<30)ctx.globalAlpha=clamp((clearance-50)/140,.2,1);
  drawObject(o);ctx.restore();
 }
},()=>{
cityLife.pavement();
Quay.shadow(fish.x,fish.y,116*power.size);
for(const o of objects)if(!o.dead&&o!==held&&Math.abs(o.x-cam-sw/2)<sw*.5+100)if(nearby(o)&&o.z-fish.z<=32)Quay.shadow(o.x,o.y,o.w*.62,o.z-fish.z);
Quay.fragments(false);
for(const o of objects)if(o.wreck?.trail?.length&&o!==held)drawAirTrail(o);
for(const o of objects)if(o.type==='debris'&&o!==held&&o.z-fish.z<=32&&nearby(o)&&o.x>cam-100&&o.x<cam+sw+100)drawObject(o);
for(const o of objects)if(o.flying&&o.z>fish.z+24&&o.z<fish.z+800&&o.x>cam-260&&o.x<cam+sw+260&&o!==held)drawObject(o);
encounter.paint();
drawFish();swingArt();
drawGulp();
festival.water();
defense.effects();encounter.effects();

if(held&&charging&&!cinema)drawTrajectory();
drawPunch();
for(const o of objects)if(o.type!=='debris'&&(o.flying?o.z>fish.z-380&&o.z<=fish.z+24:(o.patrol||o.z-fish.z<=32)&&nearby(o))&&o.x>cam-260&&o.x<cam+sw+260&&o!==held)drawObject(o);if(held)drawObject(held);if(grab.state!=='idle')drawGrip();
for(const p of particles){if(p.z<fish.z-375)continue;const [x,y,k]=Quay.point(p.x,p.y,p.z);ctx.globalAlpha=Math.min(1,p.life*2);ellipse(x,y,p.r*.65*k,p.r*.65*k,p.color)}ctx.globalAlpha=1;},fish.x,cityLife.gaps);contactFx.paint();Quay.fragments(true);Quay.front();ctx.restore();cityLife.atmosphere();}

function unroot(o){
 if(o.fixture&&o.anchored){
  if(o.type==='bridge')cityLife.gaps.add(o.x);
  uprooted.add(o.fixture);damagedRides.delete(o.fixture);o.anchored=false;
  burst(o.x,0,o.type==='tree'?'#859b64':'#c2ac94',12,115,o.z);
 }
}
function activateProp(o){
 unroot(o);
 o.floating=false;o.anchored=false;o.cruise=0;
 if(o.type==='tank'&&!o.spent){o.spent=true;burst(o.x,o.y,'#79bedf',28,250);play('splash',o.x);
  for(const other of objects){if(!nearby(other,o.z)||other===o||other===held||other.anchored||other.dead)continue;const distance=Math.hypot(other.x-o.x,other.y-o.y);if(distance<120){other.vx+=(other.x>=o.x?1:-1)*(120-distance)*2;other.vy-=100;}}
 }
}
function drawProp(o){
 if(o.type==='lamp'){
  const night=dusk>.4,phase=signalPhase(o.junction,o.row);
  rect(-6,-24,4,48,'#455361',null,1);rect(-7,15,6,9,'#323b48',null,1);
  rect(-5,-24,21,3,'#647485',null,1);
  rect(9,-24,11,4,night?'#ffebb6':'#c6cacf',null,2);
  if(night&&o.anchored){ctx.save();ctx.globalAlpha*=dusk;streetGlow(14,-21,32,'#ffd47da6');ellipse(12,24,28,6,'#ffe2a428');ctx.restore()}
  rect(-29,-18,27,11,'#e2dfd1','#33414c',3);
  for(let i=0;i<3;i++){
   const x=-24+i*8;
   ellipse(x,-12.5,3.8,3.8,'#2b3540');
   if(i===phase){const color=['#39ecac','#ffc342','#ff5546'][i];ellipse(x,-12.5,2.8,2.8,color);if(night)streetGlow(x,-13,9,color+'95')}
  }
  rect(-7,3,6,2,'#ffe89e');rect(-7,8,6,2,'#ffe89e');
 }
 if(o.type==='sign'){
  rect(-2,-10,4,32,'#546779');rect(-10,19,20,4,'#475362');
  rect(-28,-23,56,31,'#f6f7ed','#224358',4);rect(-27,-22,54,13,'#16685d',null,3);
  ctx.textAlign='center';ctx.font='bold 10px "Yu Gothic",sans-serif';ctx.fillStyle='#fff';ctx.fillText('市営バス',0,-12);
  ctx.fillStyle='#1a3748';ctx.font='bold 11px "Yu Gothic",sans-serif';
  ctx.fillText(['青葉通り','港町駅前','桜公園前','海岸通り'][Math.floor(o.x/500+o.z/360)%4],0,4);
 }
 if(o.type==='tank'){rect(-13,8,3,13,'#839bb5');rect(10,8,3,13,'#839bb5');rect(-19,-21,38,30,o.spent?'#d3dfe9':'#acd7e8',null,9);rect(-15,-18,20,3,'#ffffff80',null,1.5);if(!o.spent){rect(-16,-8,32,14,'#8cc5dd',null,5);ctx.strokeStyle='#d7f0fa';ctx.beginPath();ctx.moveTo(-14,-7);ctx.quadraticCurveTo(-3,-12,5,-7);ctx.quadraticCurveTo(12,-2,15,-7);ctx.stroke();}else{ctx.strokeStyle='#93aabd';ctx.beginPath();ctx.moveTo(0,-21);ctx.lineTo(-5,-10);ctx.lineTo(4,-3);ctx.stroke();}}
}

let breath=null;
function startGulp(){
 if(paused||!started||breath||fish.cool>0||!freeToAct())return;
 breath={phase:'inhale',elapsed:0,cargo:[],emitted:0};
 play('inhale');
}
$('#gulp').onclick=startGulp;
function mouth(){return localPoint(breath?.phase==='puff'?77:102,-252);}
function pullIntoMouth(o,dt){
 if(!nearby(o)||!breath||breath.phase!=='inhale'||(o.anchored&&!o.rail)||o===held)return false;
 const m=mouth(),dx=m.x-o.x,dy=m.y-o.y,d=Math.hypot(dx,dy);
 if(-dx*fish.face < -50*power.size||d>480*power.size)return false;
 const step=(530+breath.elapsed*530)*power.size*dt;
 if(o.rail){o.rail=false;o.anchored=false}o.rest=0;o.z+=(fish.z-o.z)*Math.min(1,dt*10);o.floating=false;o.flying=false;o.cruise=0;
 if(d<=step+12*power.size){
  // The world removes the object this tick. Keep the actual toy until it is spat out.
  o.dead=true;breath.cargo.push(o);play('gulp',m.x);return true;
 }
 o.x+=dx/d*step;o.y+=dy/d*step;o.angle+=dt*5;
 o.vx=dx/d*140;o.vy=dy/d*140;
 return true;
}
function updateGulp(dt){
 if(!breath)return;
 breath.elapsed+=dt;
 if(breath.phase==='inhale'&&breath.elapsed>=.9){
  play('puff');breath.phase='puff';breath.elapsed=0;
 }else if(breath.phase==='puff'&&breath.elapsed>=.23){
  breath.phase=breath.cargo.length?'spit':'wave';breath.elapsed=0;
  if(breath.phase==='wave')breath.struck=new Set();
  if(breath.phase==='wave')play('wave');
 }else if(breath.phase==='spit'){
  const total=breath.cargo.length,m=mouth(),s=power.size;
  const due=Math.min(total,1+Math.floor(breath.elapsed/Math.min(.075,.5/total)));
  while(breath.emitted<due){
   const o=breath.cargo[breath.emitted++];
   play('spit',m.x,1,ToyHandling.profile(o).heavy?.8:1);
   o.z=fish.z;o.dead=false;o.age=0;o.launched=time;o.x=m.x+fish.face*(o.w*.5+3);o.y=m.y;
   o.vx=fish.speed+fish.face*rnd(690,830)*s;o.vy=rnd(-155,-75)*s;
   o.spin=fish.face*rnd(2,5);o.hit=time-.09;
   objects.push(o);
  }
  if(breath.emitted===total&&breath.elapsed>.2){breath=null;fish.cool=.45;}
 }else if(breath.phase==='wave'){
  const s=power.size,m=mouth(),length=440*s,reach=Math.min(1,breath.elapsed/.55)*length;
  const inside=(x,y,w=0)=>{const along=(x-m.x)*fish.face;
   return along>=-w&&along<=reach+w&&Math.abs(y-m.y)<(30+along/s*.59)*s;};
  if(!breath.struck.has(encounter)&&inside(encounter.x,-210,70)&&encounter.strike(encounter.x,-210,20,2))breath.struck.add(encounter);
  for(const b of buildings)for(let i=0;i<b.floors;i++){
   const block=b.blocks[i];
   if(!nearby(b)||!block.alive||breath.struck.has(block)||!inside(b.x+b.w/2,-(i+.5)*30,b.w/2))continue;
   breath.struck.add(block);impactBay(b,i,fish.face>0?0:3,92,fish.face*160);
  }
  for(const o of objects){
   if(!nearby(o)||o.dead||o===held||breath.struck.has(o)||!inside(o.x,o.y,o.w/2))continue;
   breath.struck.add(o);if(breakPark(o,fish.face,false))continue;if(airborneType(o))wreckVehicle(o);activateProp(o);o.flying=false;o.vx=fish.face*280;o.vy=-160;o.hit=time;
  }
  if(breath.elapsed>=.55){breath=null;fish.cool=.45;}
 }
}
function drawGulp(){
 if(!breath)return;
 const m=mouth(),s=power.size,t=breath.elapsed;
 ctx.save();ctx.translate(m.x,m.y);ctx.scale(fish.face*s,s);
 if(breath.phase==='puff'){
  const pulse=Math.sin(Math.PI*t/.23);
  ctx.strokeStyle='rgba(234,248,252,.85)';ctx.lineWidth=2;
  for(const side of [-1,1]){
   ctx.beginPath();ctx.ellipse(side*(38+3*pulse),-4,4,8,side*.26,-1,1);ctx.stroke();
  }
 }else{
  ctx.lineCap='round';
  if(breath.phase==='inhale'){
   for(let i=0;i<9;i++){
    const f=1-(t*1.4+i/9)%1,x=14+f*330,y=Math.sin(i*2.4)*f*110+f*90;
    ctx.strokeStyle='rgba(235,253,255,.85)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+11,y+3,x+26,y+y*.12);ctx.stroke();
   }
  }else if(breath.phase==='wave'){
   const f=Math.min(1,t/.55),x=f*440;
   ctx.globalAlpha=1-f;ctx.strokeStyle='#d7f6ff';ctx.lineWidth=8;
   ctx.beginPath();ctx.moveTo(x*.78,-20-x*.43);ctx.quadraticCurveTo(x*1.15,0,x*.78,20+x*.43);ctx.stroke();
  }
 }
 ctx.restore();
}
function restHand(back){
 if(fish.cheer>time){
  const u=clamp(Math.min(fish.cheer-time,1.32-(fish.cheer-time))*5,0,1);
  return localPoint(28+u*(69+(back?1:-1)*Math.cos(25*time)*16),-114-121*u);
 }
 if(fish.groom>time&&!back){
  const u=Math.sin(Math.PI*(fish.groom-time)/1.06);
  return localPoint(22+u*26,-114-190*u);
 }
 const swing=Math.cos(fish.walk)*fish.gait*(back?26:-26);
 return localPoint((back?36:16)+swing,-114+Math.abs(swing)*.18);
}
// Source-space ankle centres and sole lines, measured on the four-column sheet.
const ankle=[205,205,214,195,213,189,203,201,194,205,188,205];
const sole=[342,342,339,342,338,340,329,329,343,344,344,344];
function figureFrame(){
 if(breath)return breath.phase==='puff'?11:10;
 if(fish.sweep&&!held)return fish.sweep.t<.24?5:3;
 if(grab.state!=='idle')return crouch>.45?8:9;
 if(fish.y<0||fish.slam)return 7;
 if((fish.cheer>time&&!fish.attack)||fish.groom>time)return 9;
 if(fish.land>.22)return 5;
 if(fish.attack>0)return 4;
 if(fish.throwPose>0)return 3;
 if(fish.pivot>0||fish.settle>0&&Math.abs(fish.speed)<5)return 3;
 if(Math.hypot(fish.speed,fish.vz)>8&&fish.gait>.1){
  const beat=Math.floor(fish.walk/Math.PI*2)%4;
  if(Math.abs(fish.speed)>205)return [6,3,7,5][beat];
  return [2,3,4,5][beat];
 }
 return (time%3.9)<.13?1:0;
}
function drawFigure(frame){
 const tile=362,col=frame%4,row=Math.floor(frame/4);
 const sx=col*tile,sy=row*tile,unit=1.27;
 const foot=sole[frame],origin=ankle[frame];
 // Keep the illustrated shoe and stocking together, giving the lower leg room under the hem.
 const walkingCarry=frame>=9&&Math.hypot(fish.speed,fish.vz)>6;
 const hem=foot-64,legUnit=1.54;
 const top=-hem*unit-64*legUnit;
 ctx.drawImage(art,sx,sy,tile,hem,-origin*unit,top,tile*unit,hem*unit);
 let legFrame=frame;
 if(frame>=9&&fish.y<0)legFrame=7;
 else if(walkingCarry)legFrame=[2,3,4,5][Math.floor(fish.walk/Math.PI*2)%4];
 const legX=legFrame%4*tile,legY=Math.floor(legFrame/4)*tile,legHem=sole[legFrame]-64;
 let shift=0;
 if(legFrame>=2&&legFrame<=5&&fish.pivot===0&&fish.settle===0&&fish.speed!==0){
  // Heel strike and passing have different painted support shoes. Correct their
  // positions so the supporting sole stays on one street coordinate throughout the step.
  const fraction=fish.walk/Math.PI%1;
  const supportX={2:269,3:195,4:276,5:189}[legFrame];
  shift=42-84*fraction-(supportX-ankle[legFrame])*unit;
 }
 ctx.save();ctx.translate(0,-64*legUnit);
 ctx.transform(1,0,shift/(64*legUnit),1,0,0);
 ctx.drawImage(art,legX,legY+legHem,tile,tile-legHem,-ankle[legFrame]*unit,0,tile*unit,(tile-legHem)*legUnit);
 ctx.restore();
}
function shoulder(back=false){
 const frame=figureFrame();
 const x=frame===8?6:frame===10?28:-8;
 return localPoint(x+(back?16:0),frame===8?-157:-210);
}
function drawTurn(){
 const back=fish.depthFace>0,walking=fish.gait>.16;
 const phase=fish.walk/Math.PI,beat=Math.floor(phase*2)%4;
 const diag=fish.diagonal;
 let tile=diag?8+(back?2:0)+(Math.floor(phase)%2):(back?4:0)+(walking?[1,2,3,0][beat]:0);
 if(fish.sweep&&!held){
  const u=fish.sweep.t/.72;
  tile=u<.22?10:u<.78?4:11;
  if(u>.5)ctx.scale(-1,1);
  ctx.rotate(.11*Math.sin(u*Math.PI*2));
 }
 const mid=[208,570,936,1294,200,561,925,1285,201,563,930,1281][tile];
 const sole=[350,350,350,350,711,712,710,711,1076,1070,1074,1070][tile];
 const x=tile%4*362,y=Math.floor(tile/4)*362;
 const bob=walking?Math.abs(Math.sin(phase*Math.PI))*8:0;
 ctx.save();ctx.translate(0,-bob);
 if(!fish.sweep&&!diag&&walking&&beat===3)ctx.scale(-1,1);
 ctx.drawImage(turns,x,y,362,362,(x-mid)*1.285,(y-sole)*1.285,465.17,465.17);
 ctx.restore();
}
function drawFish(){
 const pose=bodyPose(),frame=figureFrame(),rig=frame>=8;
 ctx.save();ctx.translate(fish.x,0);ellipse(0,-2,Math.max(28,61+fish.y*.1),7,'#667da524');ctx.restore();
 if(rig)drawArm(shoulder(true),supportHand(),held!==null,true);
 ctx.save();ctx.translate(pose.x,pose.y);ctx.scale(pose.sx*power.size,pose.sy*power.size);ctx.rotate(pose.angle);
 if(fish.attack&&!rig&&combat.width){
  const n=fish.attack>.34?0:fish.attack>.30?1:fish.attack>.14?2:3;
  const unit=1.045;
  ctx.scale(fish.punchFace/fish.face,1);
  ctx.drawImage(combat,n*443.5,0,443,443,-238*unit,-434*unit,443*unit,443*unit);
 }else if(turns.naturalWidth&&(fish.depthFace||fish.sweep)&&!rig&&!fish.attack&&!fish.throwPose)drawTurn();
 else if(art.complete&&art.naturalWidth)drawFigure(frame);
 ctx.restore();
 if(rig)drawArm(shoulder(),grab.state==='idle'?restHand(false):grab.hand,held!==null,false);
 drawLanding();
}
function detach(vx=0,vy=0){if(held)fish.depthFace=0;if(held?.type==='tiga')encounter.launch({...held,x:held.x+fish.face*60},vx,vy,grab.state==='swing');if(held){if(held.fixture&&grab.state==='place')held.placedUntil=time+.7;held.heroContact=false;if(held.wreck){held.wreck.at=Math.max(held.wreck.at,time-16);held.wreck.wallHit=false;}held.launched=grab.state==='swing'?time:-10;held.vx=vx;held.vy=vy;held.spin=vx/220;held.hit=time-.4;}held=null;grab.cancel();charging=false;charge=0;samples=[];$('#charge-hud').hidden=true;}
function dropHeld(immediate=false){if(held&&fish.y<-.1&&!immediate){detach(fish.speed,fish.vy);return;}if(!held||immediate){detach();return;}grab.state='place';grab.time=0;charging=false;charge=0;$('#charge-hud').hidden=true;}
function bodyPose(){
 const turning=fish.pivot>0?Math.sin(fish.pivot/.16*Math.PI):0;
 const idle=grab.state==='idle'&&!breath&&Math.abs(fish.speed)<3;
 const dip=fish.land>0?Math.sin(fish.land/.55*Math.PI)*.045:0;
 const wind=fish.sweep?.t??0;
 const looking=grab.state==='reach'&&grab.target?.flying&&grab.target.y<fish.y-280;
 const lean=looking?-.075:fish.sweep?-.13*Math.sin(wind*8.73):Math.abs(fish.speed)>205?.072:held&&supportBlend>.2?-.046*supportBlend:breath?(breath.phase==='inhale'?.028:-.015):0;
 return {x:fish.x,y:fish.y,sx:fish.face*(1-turning*.17),
  sy:1-crouch*.11-dip+(idle?Math.sin(time*2)*.003:0),
  angle:crouch*.22+lean+(grab.state==='windup'?-.07:grab.state==='swing'?.12:0)};

}
function localPoint(x,y){const p=bodyPose(),s=power.size;return {x:p.x+(x*Math.cos(p.angle)-y*Math.sin(p.angle))*s*p.sx,y:p.y+(x*Math.sin(p.angle)+y*Math.cos(p.angle))*s*p.sy};}
function limitHand(point){const joint=shoulder(),dx=point.x-joint.x,dy=point.y-joint.y,d=Math.hypot(dx,dy),reach=156*power.size,k=Math.min(1,reach/(d||1));return {x:joint.x+dx*k,y:joint.y+dy*k};}
function gripOffset(o){if(o.type==='tiga')return 9;if(o.type==='wheel')return -28;return o.type==='heli'?7:o.type==='plane'?o.h*.23:-o.h*.3;}
function updateGrab(dt){
 const target=grab.target;supportBlend+=((held&&ToyHandling.profile(held).heavy?1:0)-supportBlend)*Math.min(1,dt*8);
 if(grab.state==='reach'&&target){
  const s=power.size;
  const lead=target.flying?target.vx*.25:0,spacing=(target.type==='tiga'?127:target.type==='wheel'?119:target.flying?58:104)*s;
  const stance=Math.max(150,target.x+lead-fish.face*spacing);
  const shift=clamp(stance-fish.x,-180*dt,180*dt);
  fish.x+=shift;fish.walk+=Math.abs(shift)*Math.PI/(84*s);
  if(Math.abs(shift)>.05)fish.gait=Math.min(1,fish.gait+dt*18);
  if(target.flying&&!grab.leapt&&fish.y===0&&Math.abs(target.x-fish.x)<135*s&&target.y<-328*s){
   const rise=clamp(-target.y-303*s,34*s,180*s);
   fish.vy=-Math.sqrt(2*G*rise);grab.leapt=true;
  }
 }
 const low=grab.state==='reach'&&target?target.y:grab.state==='place'?0:held?grab.hand.y:-220;
 const goal=grab.state==='idle'?0:clamp((low-fish.y+180*power.size)/(180*power.size),0,1);
 crouch+=(goal-crouch)*Math.min(1,dt*9);
 if(grab.state==='idle'){const rest=restHand(false);if(!grab.initialized){grab.hand=rest;grab.initialized=true;}else grab.moveToward(rest,650,dt);return;}
 if(!target||target.dead){detach();return;}
 const [tx,ty]=Quay.point(target.x,target.y+gripOffset(target),target.z);
 const contact={x:tx,y:ty};
 const walking=held&&(Math.hypot(fish.speed,fish.vz)>2||fish.y<0||fish.pivot>0);
 const tuck=fish.pivot>0?Math.abs(Math.cos(fish.pivot/.16*Math.PI)):1;
 const carry=target.type==='tiga'?localPoint(119*tuck,-294):walking?localPoint(87*tuck,-183-18*(1-tuck)):limitHand({x:fish.x+fish.face*clamp((pointer.wx-fish.x)*fish.face,34*power.size,145*power.size),y:Math.min(pointer.wy,fish.y-185*power.size)});
 if(['reach','lift','hold'].includes(grab.state)){
  const follow=fish.pivot>0&&held?3.5:held?ToyHandling.profile(held).speed:1;
  if(fish.sweep&&held){
   const u=clamp(fish.sweep.t/.72,0,1),v=clamp((u-.15)*3.8,0,1);
   const arc=limitHand(localPoint(25+134*v,-320+205*v));
   if(u<.68)grab.moveToward(arc,1360*power.size,dt);
   else grab.moveToward(carry,650*power.size,dt);
  }
  const result=fish.sweep&&held?null:grab.step(dt,limitHand(contact),carry,follow);
  if(result==='contact'){
   if(Math.abs(clamp(target.z,0,4*Quay.step)-fish.z)>7||Math.hypot(grab.hand.x-contact.x,grab.hand.y-contact.y)>5){grab.state='reach';if(time-(grab.startedAt??time)>2.2){grab.cancel();toast('再靠近一点，手才够得到');}return;}
   unroot(target);target.rail=false;if(target.wreck?.trail)target.wreck.trail.length=0;if(target.type==='heli')target.rotor=time*42;target.rest=0;held=target;target.z=fish.z;target.floating=false;target.anchored=false;target.cruise=0;target.flying=false;target.vx=target.vy=0;play('grab',held.x,1,ToyHandling.profile(held).heavy?.74:1);
  }
  if(grab.state==='reach'){grab.startedAt??=time;if(time-grab.startedAt>2.2){grab.cancel();toast('目标跑远了，再靠近一点');}}
 }else if(grab.state==='place'){
  const floorGrip=-held.h/2+gripOffset(held);
  const place=limitHand({x:fish.x+fish.face*82*power.size,y:floorGrip});
  grab.time+=dt;
  grab.moveToward(place,360*power.size,dt);
  if(grab.hand.y>=floorGrip-1||(grab.time>.42&&Math.hypot(grab.hand.x-place.x,grab.hand.y-place.y)<2)){held.x=grab.hand.x;held.y=Math.min(-held.h/2,grab.hand.y-gripOffset(held));play('hit',held.x,.43,1.25);detach();return;}
 }else if(grab.state==='windup'||grab.state==='swing'){
  grab.time+=dt;const v=grab.launch,len=Math.hypot(v.vx,v.vy)||1,back=grab.state==='windup'?-30:85;
  grab.moveToward(limitHand({x:v.origin.x+v.vx/len*back,y:v.origin.y+v.vy/len*back}),grab.state==='windup'?250:950,dt);
  if(grab.state==='windup'&&grab.time>.14){grab.state='swing';grab.time=0;}
  else if(grab.state==='swing'&&grab.time>.12){fish.throwPose=.3;play('throw',held.x);detach(v.vx,v.vy);return;}
 }
 if(held){const oldX=held.x,oldY=held.y;held.x=grab.hand.x;held.y=grab.hand.y-gripOffset(held);if(!fish.sweep)heldCollision(oldX,oldY,dt);held.vx=held.vy=0;held.angle+=(clamp((pointer.wx-held.x)*.001,-.25,.25)-held.angle)*Math.min(1,dt*8);}
}
function drawArm(shoulder,hand,closed,back){
 const s=power.size,dx=hand.x-shoulder.x,dy=hand.y-shoulder.y,d=Math.max(1,Math.hypot(dx,dy)),upper=clamp(d*.57,45*s,82*s),fore=clamp(d*.55,43*s,78*s);
 const along=clamp((d*d+upper*upper-fore*fore)/(2*d),0,upper),bend=Math.sqrt(Math.max(0,upper*upper-along*along));
 const elbow={x:shoulder.x+dx/d*along-dy/d*bend*fish.face,y:shoulder.y+dy/d*along+dx/d*bend*fish.face};
 const angle1=Math.atan2(elbow.y-shoulder.y,elbow.x-shoulder.x);
 const angle2=Math.atan2(hand.y-elbow.y,hand.x-elbow.x);
 const thickness=(back?.067:.074)*s;
 // The shoulder cap is centred on the socket; the two fabric pieces overlap at the elbow.
 if(!sleeve.complete||!sleeve.naturalWidth)return;
 const paint=(point,angle,start,end,pivot,anchor,length)=>{
  ctx.save();ctx.translate(point.x,point.y);ctx.rotate(angle);
  ctx.scale(length/(anchor-pivot),thickness*fish.face);
  ctx.drawImage(sleeve,start,0,end-start,724,start-pivot,-355,end-start,724);
  ctx.restore();
 };
 paint(elbow,angle2,899,2172,1000,1950,Math.hypot(hand.x-elbow.x,hand.y-elbow.y));
 paint(shoulder,angle1,0,1110,321,1000,Math.hypot(elbow.x-shoulder.x,elbow.y-shoulder.y));

}
function supportHand(){const rest=restHand(true);if(!held)return rest;const grip={x:held.x+fish.face*Math.min(26,held.w*.32),y:held.y+Math.min(32,held.h*.25)};return {x:rest.x+(grip.x-rest.x)*supportBlend,y:rest.y+(grip.y-rest.y)*supportBlend};}
function drawGrip(){
 if(!held||!sleeve.naturalWidth)return;
 // Only fingertips curl over the prop; the palm and sleeve stay behind it.
 ctx.save();ctx.translate(grab.hand.x,grab.hand.y);ctx.scale(fish.face*power.size,power.size);
 ctx.drawImage(sleeve,1940,210,202,400,-2,-6,13,17);ctx.restore();
}
function heldCollision(oldX,oldY,dt){
 if(!held||held.type==='tiga'||!['hold','swing'].includes(grab.state))return;
 const dx=held.x-oldX,dy=held.y-oldY,speed=Math.hypot(dx,dy)/dt;if(speed<1)return;
 if(speed>120&&time-(held.swingHit??-10)>.32&&encounter.strike(held.x,held.y,held.w*.5,2)){
  held.swingHit=time;heldImpacts++;
 }
 if(fish.y<0||Math.abs(fish.speed)>2)return;
 let first=Infinity,hit=null;
 for(const b of buildings){if(!nearby(b)||Math.max(oldX,held.x)+held.w/2<b.x||Math.min(oldX,held.x)-held.w/2>b.x+b.w)continue;
  for(let i=0;i<b.floors;i++){if(!b.blocks[i].alive)continue;
   for(let j=0;j<4;j++){
    if(!b.blocks[i].cells[j])continue;
    const t=sweep(oldX,oldY,held.x,held.y,b.x+j*b.w/4-held.w/2,-(i+1)*30-held.h/2,b.x+(j+1)*b.w/4+held.w/2,-i*30+held.h/2);
    if(t!==null&&t>.0001&&t<first){first=t;hit={b,i,j};}
   }}
 }
 if(!hit)return;
 if(speed>100&&time-(held.swingHit??-10)>.22){const strength=ToyHandling.profile(held).mass;impactBay(hit.b,hit.i,hit.j,speed*.48*strength,dx*8);held.swingHit=time;heldImpacts++;burst(held.x,held.y,'#b6cadd',8,95);play('hit',held.x);shake=Math.max(shake,2);}
 if(hit.b.blocks[hit.i].cells[hit.j]){const len=Math.hypot(dx,dy)||1;held.x=oldX+dx*first-dx/len;held.y=oldY+dy*first-dy/len;grab.hand.x=held.x;grab.hand.y=held.y+gripOffset(held);}
}
function chargedVelocity(){const dx=pointer.wx-fish.x,dy=pointer.wy-(fish.y-240*power.size),len=Math.hypot(dx,dy);const strength=(420+charge*1050)*(held?ToyHandling.profile(held).throwScale:1);return {vx:(len>10?dx/len:fish.face)*strength,vy:(len>10?dy/len:-.3)*strength};}
function drawTrajectory(){
 const v=chargedVelocity(),originX=held.x+(held.type==='tiga'?fish.face*60:0);let prevX=originX,prevY=held.y;ctx.save();
 for(let i=1;i<=28;i++){
  const t=i*.045,x=originX+v.vx*t,y=held.y+v.vy*t+.5*G*t*t;let first=Infinity;
  const bottom=held.type==='tiga'?-75:-held.h/2;if(y>=bottom&&y>prevY)first=Math.max(0,(bottom-prevY)/(y-prevY));
  for(const b of buildings){if(!nearby(b)||Math.max(prevX,x)+held.w/2<b.x||Math.min(prevX,x)-held.w/2>b.x+b.w)continue;
   for(let j=0;j<b.floors;j++){if(!b.blocks[j].alive)continue;
    for(let k=0;k<4;k++){
     if(!b.blocks[j].cells[k])continue;
     const hit=sweep(prevX,prevY,x,y,b.x+k*b.w/4-held.w/2,-(j+1)*30-held.h/2,b.x+(k+1)*b.w/4+held.w/2,-j*30+held.h/2);
     if(hit!==null&&hit<first)first=hit;
    }}
  }
  ctx.globalAlpha=Math.max(.2,1-i/32);ctx.fillStyle='#527ed0';
  if(first<=1){const hx=prevX+(x-prevX)*first,hy=prevY+(y-prevY)*first;ctx.globalAlpha=.85;ctx.strokeStyle='#6287c4';ctx.lineWidth=2;ctx.beginPath();ctx.arc(hx,hy,9,0,Math.PI*2);ctx.moveTo(hx-13,hy);ctx.lineTo(hx+13,hy);ctx.moveTo(hx,hy-13);ctx.lineTo(hx,hy+13);ctx.stroke();break;}
  ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();prevX=x;prevY=y;
 }
 ctx.restore();
}

function updateMap(){
 const index=Math.floor(fish.x/STREET);
 $('#district').textContent=Quay.place(fish.x,fish.z);
 const m=$('#minimap'),c=m.getContext('2d');
 const span=Math.max(STREET*2,W/scale*1.5);
 const origin=Math.max(0,cam+W/scale/2-span/2);
 const project=x=>(x-origin)*m.width/span;
 c.clearRect(0,0,m.width,m.height);
 const py=z=>m.height-11-z/Quay.step*31;
 c.fillStyle='#ece4d5';c.fillRect(0,0,m.width,m.height);
 for(let r=0;r<5;r++){
  for(let i=Math.floor(origin/Quay.lot);i<(origin+span)/Quay.lot;i++){
   const zone=Quay.zone(i*Quay.lot+30,r);
   c.fillStyle=['#c8d1da','#76bd8a','#eebc6c','#6bb8c2','#ec9fba','#f3ce8a','#5182a4'][zone];
   c.fillRect(project(i*Quay.lot)+3,py(r*360)-10,Quay.lot*m.width/span-6,21);
  }
 }
 for(const b of buildings){
  if(b.x+b.w<origin||b.x>origin+span)continue;
  const remaining=b.blocks.reduce((sum,f)=>sum+f.cells.filter(Boolean).length,0)/(4*b.floors);
  c.fillStyle=remaining===1?'#70859e':remaining>.5?'#bd875c':'#8b6252';
  const h=2+12*remaining;
  c.fillRect(project(b.x),py(b.z)+7-h,b.w*m.width/span,h);
 }
 for(const t of defense.teams){
  if(t.evacuate||!t.craft?.flying)continue;
  const x=project(t.x),y=py(t.z)-2;
  c.fillStyle='#193f47';c.fillRect(x-9,y-3,18,6);c.fillRect(x-3,y-9,6,18);
 }
 if(encounter.phase!=='waiting'&&encounter.phase!=='light'){
   c.fillStyle=['down','stone'].includes(encounter.phase)?'#444764':'#fdc837';
  c.beginPath();c.arc(project(encounter.x),py(encounter.z),8,0,Math.PI*2);c.fill();
 }
 c.fillStyle='#ff6545';c.beginPath();c.arc(project(fish.x),py(fish.z),10,0,Math.PI*2);c.fill();
 c.strokeStyle='#fff';c.lineWidth=4;c.stroke();
}
$('#daycycle').onclick=()=>{
 cityLife.cycle=!cityLife.cycle;
 if(cityLife.cycle){settings.theme='bay';theme=themes.bay;$('#theme').value='bay';saveSettings()}
 $('#daycycle').textContent='昼夜：'+(cityLife.cycle?'流转':'固定');
};
$('#weather').onclick=()=>{
 cityLife.weather=(cityLife.weather+1)%3;$('#weather').textContent='天气：'+['自动','雨天','晴天'][cityLife.weather];
};
$('#motion').onclick=()=>{motion=!motion;$('#motion').textContent=`震屏：${motion?'开':'关'}`;$('#motion').setAttribute('aria-pressed',String(motion));saveSettings();};

function activateBurst(){if(paused||!freeToAct())return;power.toggle();burst(fish.x,fish.y-170,'#81b8e5',12,120);play(power.active?'grow':'shrink');updateBurstUI();}
function updateBurstUI(){
 const active=held?.type==='tiga';
 const label=active?'投出迪迦':held?'投出':'出拳';
 if($('#strikeLabel').textContent!==label)$('#strikeLabel').textContent=label;
 $('#throwHelp').hidden=!held;
 $('#grabInfo').textContent=held?(held.train?'列车车厢':held.part?'设施碎片':held.wreck?'残骸':held.patrol||names[held.type]):'';
 $('#slam').classList.toggle('lit',fish.slam||fish.land>0);
 $('#sweepLabel').textContent=held?'挥击':'甩尾';
 $('#sweep').classList.toggle('lit',!!fish.sweep);
 $('#strike').classList.toggle('lit',fish.attack>0||active);
 $('#burst').disabled=paused;$('#burst').classList.toggle('active',power.active);$('#burst').setAttribute('aria-pressed',String(power.active));$('#burst-label').textContent=power.active?'恢复体型':'变大一点';}
function viewpoint(){
 const v=Quay.switchView();
 $('#view').textContent='视角 · '+(v===0?'正面':v>0?'右斜':'左斜')+' Z';
}
$('#view').onclick=viewpoint;
function toggleCinema(){
 $('#options').open=false;
 cinema=!cinema;
 document.body.classList.toggle('cinema',cinema);
}
$('#cinema').onclick=toggleCinema;
function toggleQuiet(){quiet=!quiet;document.body.classList.toggle('quiet',quiet);$('#quiet-exit').hidden=!quiet;$('#crosshint').style.display='none';}
$('#quiet').onclick=toggleQuiet;$('#quiet-exit').onclick=toggleQuiet;
function saveSettings(){settings.sound=sound;settings.motion=motion;try{localStorage.setItem('whale-quay-settings-v1',JSON.stringify(settings));}catch{}}
$('#theme').value=settings.theme;
cityLife.cycle=settings.theme==='bay';
$('#daycycle').textContent='昼夜：'+(cityLife.cycle?'流转':'固定');
$('#theme').onchange=()=>{settings.theme=$('#theme').value;cityLife.cycle=settings.theme==='bay';$('#daycycle').textContent='昼夜：'+(cityLife.cycle?'流转':'固定');theme=themes[settings.theme];saveSettings();};
$('#burst').onclick=activateBurst;
$('#sound').textContent=`声音：${sound?'开':'关'}`;$('#sound').setAttribute('aria-pressed',String(sound));
$('#motion').textContent=`震屏：${motion?'开':'关'}`;$('#motion').setAttribute('aria-pressed',String(motion));

addEventListener('pagehide',saveSettings);
function frame(stamp){let dt=Math.min((stamp-last)/1000||.016,.067);last=stamp;if(!paused){
 if(slow>0){slow=Math.max(0,slow-dt);dt*=.58}
 const stop=Math.min(dt,contactFx.pause);contactFx.pause-=stop;dt-=stop;
 if(dt<=0){draw();requestAnimationFrame(frame);return}const steps=Math.max(1,Math.ceil(dt/.01667));for(let i=0;i<steps;i++)update(dt/steps);}draw();requestAnimationFrame(frame)}
reset();requestAnimationFrame(frame);
window.__gameDebug={targets:()=>objects.filter(o=>!o.dead&&inReach(o)).map(o=>({type:o.type,x:(Quay.point(o.x,o.y,o.z)[0]-cam)*scale,y:(Quay.point(o.x,o.y,o.z)[1]+ground)*scale})),snapshot:()=>({toss:encounter.toss?.rest?'recover':encounter.toss?'air':null,hero:[encounter.x,encounter.z,encounter.y],planes:objects.filter(o=>o.flying).map(o=>[o.x,o.z]),reaction:encounter.recoil>0&&encounter.fighting,arrival:encounter.firstBreak===null?null:time-encounter.firstBreak,encounter:encounter.phase,wings:objects.filter(o=>o.patrol&&o.flying).map(o=>o.patrol),tides:festival.waves.length,fireworks:festival.blooms.length,passes:patrol.passes,patrolFlights:objects.filter(o=>o.patrol&&o.flying).length,teams:defense.teams.length,patrol:objects.filter(o=>o.patrol).length,flashes:defense.flashes.length,cinema,falling:buildings.filter(b=>b.fall).length,streets:loadedStreets.size,lastBuilding:buildings.at(-1).x,poseFrame:figureFrame(),gulpPhase:breath?.phase??'idle',swallowed:breath?.cargo.length??0,emitted:breath?.emitted??0,grabState:grab.state,heldImpacts,twoHands:supportBlend>.5,heldWeight:held?ToyHandling.profile(held):null,hand:{...grab.hand},heldPosition:held?{x:held.x,y:held.y}:null,broken,total,charge,charging,quiet,landmarks:buildings.filter(b=>b.landmark).length,flying:objects.filter(o=>o.flying).length,objects:objects.length,enlarged:power.active,powerSize:power.size,theme:settings.theme,motion,sound,collisionChecks,props:objects.filter(o=>['lamp','sign','tank'].includes(o.type)).length,splashed:objects.filter(o=>o.spent).length,paused,fish:{...fish,turn:bodyPose().sx},held:held?.type}),reset};
})();

