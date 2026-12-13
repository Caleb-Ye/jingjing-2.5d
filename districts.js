// Local coordinates for street landmarks. The foot of each prop is at y = 0.
const Districts=(()=>{
 const sizes={torii:[126,115],lantern:[22,53],vendor:[32,52],crane:[186,193],cargo:[84,43],ship:[184,76],bridge:[172,166],coaster:[244,156],swingBoat:[153,140],station:[192,147],track:[156,88],pole:[34,119]};
 const labels={torii:'鸟居',lantern:'石灯笼',vendor:'自动售货机',crane:'港口吊机',cargo:'集装箱',ship:'货轮',bridge:'桥梁',coaster:'过山车',swingBoat:'海盗船',station:'车站',track:'高架轨道',pole:'电线杆'};
 const ink='#213646',red='#b54133',milk='#fff0d6',gold='#ecaf48',blue='#287992',iron='#566477';
 function draw(c,o,t,night){
  const w=o.w,h=o.h;
  function box(x,y,w,h,color,r=0){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
  function line(col,size,...points){c.strokeStyle=col;c.lineWidth=size;c.beginPath();for(const p of points)c.lineTo(...p);c.stroke()}
  function poly(col,...points){c.fillStyle=col;c.beginPath();for(const p of points)c.lineTo(...p);c.closePath();c.fill()}
  function text(str,x,y,size,color){c.textAlign='center';c.fillStyle=color;c.font='bold '+size+'px "Yu Gothic",sans-serif';c.fillText(str,x,y)}
  function light(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  function beam(x,y,u,v){line(ink,7,[x,y],[u,v]);line(gold,4,[x,y],[u,v])}
  function boat(x,y,s){
   c.save();c.translate(x,y);c.scale(s,s);
   poly(ink,[-74,-29],[79,-29],[63,-6],[43,0],[-59,0]);box(-58,-8,116,6,red);
   box(-55,-49,32,20,milk);box(-59,-52,40,5,red);
   for(let i=0;i<4;i++)box(-52+i*7,-46,5,6,blue);
   box(-49,-65,11,13,ink);box(-49,-61,11,5,red);
   for(let i=0;i<3;i++)box(-19+i*27,-43,26,14,[red,blue,gold][i]);
   for(let i=-6;i<=6;i++)light(i*10,-19,2,milk);c.restore();
  }
  if(o.train){
   c.scale(o.train.dir,1);
   box(-63,-14,125,27,'#2e3b49',5);
   for(const x of [-43,36]){box(x-9,10,20,7,ink,2);light(x-5,14,4,iron);light(x+6,14,4,iron)}
   const nose=o.train.index===0;
   box(-62,-18,nose?99:124,28,'#f1f2eb',5);
   if(nose){
    c.fillStyle='#f1f2eb';c.beginPath();c.moveTo(27,-18);c.quadraticCurveTo(42,-19,63,4);c.lineTo(61,10);c.lineTo(26,10);c.fill();
    poly(ink,[29,-14],[39,-14],[51,-4],[33,-4]);box(52,2,8,3,'#ffdf83',1);
   }
   box(-62,1,nose?112:124,4,o.train.fast?'#1e65b9':'#158978');
   box(-62,6,nose?118:124,2,o.train.fast?'#60b2dc':gold);
   for(let x=-55;x<(nose?22:57);x+=12)box(x,-12,9,9,night?'#ffd684':ink,2);
   for(const x of [-39,14]){box(x,-16,10,25,'#acbac1',1);box(x+2,-11,6,8,ink)}
   box(-20,-21,28,4,iron,2);text(o.train.fast?'光':'湾',-7,-2,9,milk);return;
  }
  if(o.service!=null){
   if(o.vx<0)c.scale(-1,1);
   const fire=o.service===1,med=o.service===2;
   box(-w/2,-h/2+3,w,h-7,fire?red:'#f3f4ed',4);box(-w/2,-2,w,8,fire?'#892e24':med?red:ink);
   box(w/2-16,-h/2+5,13,9,ink,2);box(-w/2+3,-h/2+5,18,9,fire?iron:ink,1);
   box(-5,-h/2-1,13,5,'#d43535',2);
   if(fire)for(let n=0;n<6;n++)box(-w/2+3,-9+n*2,23,1,milk);
   text(['警視庁','消防','救急'][o.service],-5,6,8,milk);
   for(const x of [-w*.31,w*.32]){light(x,h*.32,5,ink);light(x,h*.32,2,'#c2cad1')}
   if(Math.sin(t*17)>0){light(1,-h/2,10,'#ff4b4859');light(1,-h/2,4,'#ff8d79')}
   return;
  }
  c.translate(0,h/2);
  switch(o.type){
   case 'pole':
    box(-3,-116,6,116,iron);for(const y of [-107,-90]){box(-17,y,34,3,ink);for(let x=-13;x<15;x+=13)box(x,y-6,3,6,milk)}
    box(4,-84,12,20,'#8f969c');box(-4,-28,8,24,gold);for(let j=0;j<4;j++)box(-4,-26+j*6,8,3,ink);
    if(o.anchored){c.strokeStyle='#3135438c';c.lineWidth=1;for(let y of [-106,-91]){c.beginPath();c.moveTo(0,y);c.quadraticCurveTo(195,y+36,390,y);c.stroke()}}break;
   case 'vendor':
    box(-16,-52,32,52,red,3);box(-13,-48,26,25,milk,2);
    for(let n=0;n<12;n++)box(-11+n%4*6,-46+Math.floor(n/4)*8,4,6,[red,blue,iron,gold][(n*7)%5]||red,1);
    box(-10,-10,20,7,ink,2);text('つめたい',0,-15,6,milk);break;
   case 'torii':
    for(const x of [-43,43]){line(red,11,[x,0],[x*.88,-105]);box(x-7,-17,14,17,ink)}
    box(-56,-79,112,7,red);box(-8,-100,16,23,gold);box(-6,-99,12,21,ink);text('光',0,-85,10,milk);
    box(-56,-104,112,8,red);
    poly(ink,[-64,-115],[-27,-109],[27,-109],[64,-115],[58,-104],[-58,-104]);break;
   case 'lantern':
    box(-4,-41,8,41,iron);box(-10,-6,20,6,ink);box(-8,-39,16,14,night?'#ffcf69':milk);poly(ink,[-14,-38],[0,-52],[14,-38]);break;
   case 'ship':boat(0,-3+Math.sin(t*2)*2,1.15);break;
   case 'cargo':
    box(-42,-42,84,42,ink,2);box(-40,-40,80,38,[blue,red,iron][Math.floor(o.z)%3]);
    for(let j=-37;j<40;j+=6)box(j,-37,2,33,'#ffffff40');text('海運',12,-14,14,milk);break;
   case 'crane':
    for(const x of [-68,22])beam(x,0,-22,-142);
    beam(-89,-137,89,-137);beam(-22,-190,-22,-128);
    line(ink,2,[-89,-137],[-22,-190],[89,-137]);box(-65,-142,30,20,gold);box(-58,-139,17,11,ink);
    const arm=52+Math.sin(t)*23;line(ink,2,[arm,-136],[arm,-63]);box(arm-7,-64,14,12,gold);break;
   case 'bridge':
    box(-87,-11,174,12,iron);box(-87,-12,174,4,milk);
    for(const s of [-1,1]){line('#bd5947',5,[0,-154],[s*88,-19]);for(let j=1;j<7;j++)line('#f8d5a7',2,[0,-135+j*11],[s*13*j,-12])}
    box(-8,-165,16,155,red);box(-5,-165,5,154,'#ea8b69');light(0,-166,3,Math.sin(t*4)>0?'#ff3121':milk);break;
   case 'track':
    box(-9,-75,18,75,'#747e87');box(-7,-74,8,73,'#bcc7cd');box(-28,-73,56,13,iron,4);
    box(-79,-84,158,13,ink);box(-79,-83,158,7,'#bcc5c1');box(-79,-88,158,3,iron);
    for(let j=-75;j<78;j+=12)box(j,-88,4,5,ink);break;
   case 'station':
    box(-92,-134,184,12,ink);box(-94,-134,188,4,'#64bba5');
    for(let x=-84;x<90;x+=56)box(x,-126,6,126,iron);
    box(-50,-152,100,26,ink,3);text('青葉みなと駅',0,-134,14,'#fff7e1');break;
   case 'coaster':{
    const point=u=>[u*238-119,-72-52*Math.sin(8*u)-13*Math.sin(17*u)];
    for(let i=0;i<12;i++){const [x,y]=point(i/11);line(iron,4,[x,0],[x,y]);line(iron,2,[x,0],[x+18,y*.65])}
    const p=Array.from({length:55},(_,i)=>point(i/54));line(ink,8,...p);line('#ea6250',5,...p);
    for(let j=0;j<4;j++){const u=(t*.22+j*.065)%1,[x,y]=point(u);c.save();c.translate(x,y);c.rotate(Math.atan2(point(u+.01)[1]-y,2.38));box(-7,-14,15,10,j%2?gold:blue,3);c.restore()}break;
   }
   case 'swingBoat':
    for(const x of [-64,64])beam(x,0,0,-123);
    c.save();c.translate(0,-120);c.rotate(Math.sin(t*1.8)*.78);for(const x of [-34,34])line(iron,3,[0,0],[x,89]);boat(0,109,.76);c.restore();light(0,-120,10,red);break;
  }
 }
 return {draw,sizes,labels}
})();
