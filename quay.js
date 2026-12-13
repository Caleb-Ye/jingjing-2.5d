// Camera-space projection. z=0 is shared by the pointer, sprites and physics.
// Roofs, floor slabs, street furniture and rubble have actual depth.
const Quay = (() => {
 let c,cx,eye,f,cam,width,clock,night,angle=1,view=1,flight=[],pulse=0;
 const facades=new Image();
 facades.src='assets/fronts.png';
 // Cut at actual cornices. Downsample once instead of filtering an entire atlas per floor.
 const panels=[];
 facades.onload=()=>{
  const xs=[0,445,887,1331,1774],ys=[[1,121,231,340,443],[1,116,227,337,443],[1,127,236,346,443],[1,127,236,346,443],[444,557,667,778,886],[444,559,669,778,886],[444,562,671,778,886],[444,564,675,785,886]];
  for(let k=0;k<8;k++){
   const x=xs[k%4],w=xs[k%4+1]-x;
   panels[k]=ys[k].slice(0,4).map((y,i)=>{
    const tex=document.createElement('canvas');tex.width=160;tex.height=43;
    const g=tex.getContext('2d');g.imageSmoothingQuality='high';
    g.drawImage(facades,x+3,y+1,w-6,ys[k][i+1]-y-2,0,0,160,43);
    return tex;
   });
  }
 };
 const cornices=['#695951','#275470','#a14b3d','#477d74','#244361','#83483c','#475f7c','#384952'];
 const colors=[
  ['#ffe3b9','#be876d','#d97159','#944838'],
  ['#cbe6e1','#74959b','#358a8b','#326271'],
  ['#ffd7c3','#ad7f85','#d36758','#844452'],
  ['#e1dcf7','#898aaa','#646b9c','#454e78']
 ];
 const dot=(x,y,a,b,col)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()};
 function poly(fill,...pts){
  c.beginPath();for(const p of pts)c.lineTo(p[0],p[1]);c.closePath();c.fillStyle=fill;c.fill();
 }
 function P(x,y,z){
  const k=f/(f+z);
  return [cx+(x-cx)*k,eye+(y-eye)*k];
 }
 function plane(x,y,z,w,d,col){
  poly(col,P(x,y,z),P(x+w,y,z),P(x+w,y,z+d),P(x,y,z+d));
 }
 function wall(x,y,z,w,h,col){
  const [l,t]=P(x,y,z),s=f/(f+z);
  c.fillStyle=col;c.fillRect(l,t,w*s,h*s);
 }
 function side(x,y,z,d,h,col){
  poly(col,P(x,y,z),P(x,y+h,z),P(x,y+h,z+d),P(x,y,z+d));
 }
 function box(x,y,z,w,h,d,face,shade,cap){
  const outer=x+w<cx?x+w:x;
  if(outer===x?x>cx:x+w<cx)side(outer,y,z,d,h,shade);
  if(y>eye)plane(x,y,z,w,d,cap);
  else if(y+h<eye)plane(x,y+h,z,w,d,shade);
  wall(x,y,z,w,h,face);
 }
 let depth=0;
 function begin(ctx,left,span,t,theme,z){
  depth=z;
  c=ctx;cam=left;width=span;clock=t;night=theme==='moon';
  cx=cam+width*.5+angle*315;eye=-680;f=1170;
 }
 const step=360,lot=1550/3;
 const titles=['海风街','湖畔公园','金沙滩','网球场','樱花园'];
 const districts={homes:'青叶住宅区',market:'银座商店街',towers:'新宿高层区',station:'港湾车站',port:'东港码头',bridge:'海湾大桥',shrine:'樱丘神社',rides:'海滨乐园',wheel:'海滨乐园'};
 function district(x,row){
  const n=Math.floor(x/lot)%9;
  if(row===0)return ['market','homes','towers','port','market','bridge','bridge','homes','port'][n];
  if(row===2)return n%3===1?'station':'';
  if(row===3&&n===3)return 'wheel';
  if(row===3&&n===4)return 'rides';
  if(row===4&&n%4===1)return 'shrine';
  if(row===1&&n===1)return 'towers';
  return '';
 }
 function zone(x,row){
  const area=district(x,row);
  if(area)return ['homes','market','towers'].includes(area)?0:area==='port'||area==='bridge'?6:5;
  const n=Math.floor(x/lot);
  if((n+row*2)%4!==3)return 0;
  return 1+(Math.floor(n/4)+[1,0,2,3,0][row]+400)%4;
 }
 function place(x,z){const r=Math.round(z/step);return districts[district(x,r)]||(r===2?'临海高架线':titles[zone(x,r)]||titles[0])}
 function ground(){
  const left=Math.max(-7,Math.floor((cam-width-1600)/lot)),right=Math.ceil((cam+2*width+900)/lot);
  const l=left*lot,w=(right-left)*lot,first=Math.max(0,left),edge=first*lot-48;
  if(depth<370)plane(l,0,-500,w,370-depth,night?'#344c67':'#70b4c3');
  if(depth<350)for(let i=left;i<right;i++)for(let j=0;j<16;j++)
   plane(i*lot+j*29+Math.sin(clock+j)*11,0,-144-depth-12*(j%7),23,2,'#f0ffff9c');
  const water=1669-depth;
  plane(l,0,water,w,85,night?'#344c67':'#70b4c3');
  for(let i=left;i<right;i++)for(let j=0;j<9;j++)
   plane(i*lot+j*53+Math.cos(clock+j)*17,0,water+6+14*(j%5),38,3,'#ffffff99');
  for(let r=4;r>=0;r--){
   const z=r*step-depth;
   if(z < -680)continue;
   if(first===0){
    const sea=c.createLinearGradient(0,P(0,0,1669-depth)[1],0,100);
    sea.addColorStop(0,night?'#254667':'#6eb5c5');sea.addColorStop(1,night?'#173752':'#3e91ad');
    plane(-5400,0,z-130,5400,362,sea);
    for(let j=1;j<=40;j++){
     const x=-65-(j*83%850),d=z-110+j*179%307;
     plane(x,0,d,13+8*Math.sin(clock+j),2,'#e3fdff8c');
    }
    plane(-256,0,z+76,208,34,'#937765');
    for(let j=0;j<14;j++)plane(-256+j*15,0,z+76,2,34,'#c4a48b');
    for(const u of [-119,-214]){
     const t=z+41+4*Math.sin(clock+u);
     const [a,h]=P(u,0,t),k=f/(f+t);
     c.save();c.translate(a,h);c.scale(k,k);
     poly('#304560',[-37,-9],[39,-9],[24,0],[-25,0]);
     poly('#fffae1',[-2,-86],[-2,-13],[-34,-13]);
     poly(r%2?'#c96648':'#efc171',[1,-69],[1,-14],[28,-14]);c.restore();
    }
   }
   plane(edge,0,z-130,right*lot-edge,362,night?'#56617a':'#e4cba9');
   for(let i=first;i<right;i++){
    const x=i*lot,kind=zone(x+50,r);
    plane(x-42,0,z-130,84,361,night?'#414961':'#818da1');
    for(let k=-100;k<210;k+=58)plane(x,0,z+k,3,29,'#ffedb5');
    plane(x+48,0,z-108,lot-96,318,['#c8bdad','#8abf85','#f4d695','#9dcfa7','#adc78e','#d3c1a7',night?'#2c5268':'#539eb3'][kind]);
    if(!kind){
     for(let j=0;j<3;j++){
      const u=x+65+j*139;
      plane(u,0,z+44,114,129,'#b1aaa4');
      plane(u+3,0,z+48,108,120,'#dfcec0');
      plane(u+9,0,z+55,95,26,'#9aa398');
      plane(u+9,0,z+96,95,66,'#b8aaa1');
     }
    }
    if(kind===6){
     plane(x+42,0,z-108,lot-84,318,night?'#2c5268':'#539eb3');
     for(let m=0;m<22;m++)plane(x+66+m*17+Math.cos(clock+m)*5,0,z+35+(m*73)%160,26,3,'#e3f5ff88');
     if(district(x+20,r)==='port')plane(x+47,0,z+28,lot-92,65,'#807e79');
    }
    if(kind===2){
     plane(x+56,0,z+58,lot-114,141,'#56b4c3');
     for(let j=0;j<13;j++)plane(x+66+j*28,0,z+74+37*(j%3)+Math.sin(clock+j)*9,24,4,'#fffadd');
    }
    if(kind===1||kind===4){
     plane(x+lot/2-21,0,z-108,42,318,'#f6dfb3');
     plane(x+48,0,z+96,lot-96,36,'#f6dfb3');
     if(kind===1){
      const [a,b]=P(x+147,0,z+114),k=f/(f+z+114);
      dot(a,b,84*k,39*k,'#eff2cd');dot(a,b,78*k,35*k,'#45adbc');
      dot(a,b,56*k,26*k,'#77ced0');
     }
    }
    if(kind===3){
     plane(x+89,0,z+26,338,165,'#fffde4');plane(x+93,0,z+31,330,155,'#55a9c1');
     for(let j=0;j<3;j++)plane(x+168+j*89,0,z+31,4,155,'#fffde4');
     plane(x+168,0,z+106,178,4,'#fffde4');
    }
   }
   plane(edge,0,z-70,right*lot-edge,96,night?'#3c475e':'#76859a');
   for(let i=first;i<right;i++){
    const x=i*lot;
    for(let j=0;j<7;j++)plane(x+65+j*62,0,z-24,30,3,'#fff2c3');
    for(let j=-58;j<24;j+=14)plane(x+38,0,z+j,26,7,'#f9f6d8');
    plane(x+44,0,z-73,lot-88,4,'#fff4d6');plane(x+44,0,z+24,lot-88,4,'#fff4d6');
   }
  }
 }
 function park(x,kind){
  if(kind===3){
   for(let j=0;j<5;j++)side(x+258,-32+j*6,28,162,2,'#f7f8e8');
   for(let j=0;j<=16;j++)wall(x+258,-32,28+j*10,2,32,'#fafbe8');
  }
 }
 function transform(z){
  const k=f/(f+z-depth);
  c.translate(cx,eye);c.scale(k,k);c.translate(-cx,-eye);
 }
 function point(x,y,z){const dz=z-depth;return [...P(x,y,dz),f/(f+dz)]}
 function shadow(x,y,w,z=0){
  const [a,b]=P(x,0,z);
  dot(a,b,w*Math.max(.28,1+y/900),Math.max(2,w*.115),'#25304c47');
 }
 const shops=['港町食堂','さくら薬局','青葉書店','海風珈琲','みなと銀行','駅前商店','ラーメン','日乃出ホテル'];
 function clad(b,i,distant){
  const x=b.x,y=-(i+1)*30,w=b.w,skin=b.skin,front=panels[skin]?.[(b.floors-1-i)%4];
  if(!front)return;
  const d=88+16*b.style,s=f/(f+44),[l,t]=P(x,y,44),h=30*s+.65;
  const e=x+w<cx?x+w:x;
  if(x>cx||x+w<cx){
   const [u,v]=P(e,y,44),[a,bottom]=P(e,y,44+d);
   if(Math.abs(a-u)>2){
    c.save();c.transform((a-u)/160,(bottom-v)/160,0,h/43,u,v);
    c.drawImage(front,0,0);c.fillStyle=night?'#11233d97':'#25375268';c.fillRect(0,0,160,43);c.restore();
   }
  }
  c.drawImage(front,l,t,w*s,h);
  if(distant||night){
   wall(x,y,44,w,30.5,night?'#172c519c':'#d6e6ed4b');
   if(night&&!b.blackout){
    for(let j=0;j<4;j++)if((j*7+i*11+Math.floor(x))%5<2){
     wall(x+w*(j+.22)/4,y+7,44,w*.135,13,'#ffcb7da8');
     wall(x+w*(j+.22)/4,y+7,44,w*.135,2,'#ffeab0');
    }
   }
  }
  if(!distant&&b.district==='market'&&i===3&&!b.blocks[i].scar){
    c.save();c.translate(l+w*s*.5,t);c.scale(s,s);
    c.fillStyle='#182640';c.fillRect(-43,0,86,29);
    c.fillStyle=night?'#ff6994':'#af284a';c.fillRect(-41,2,82,25);
    c.textAlign='center';c.fillStyle='#ffefdc';c.font='bold 15px "Yu Gothic",sans-serif';
    c.fillText(['東京電気','海の祭り','大特価'][Math.floor(x/139)%3],0,20);c.restore();
  }
  if(!distant&&b.district!=='homes'&&!b.blocks[i].scar){
   const id=(Math.floor(x/139)+skin)%8;
   const color=['#a53328','#126952','#23486d','#674333'][id%4];
   if(i===1){
    c.save();c.translate(l+w*s/2,t+h-6);c.scale(s,s);
    c.fillStyle='#17273888';c.fillRect(-40,-9,82,19);
    c.fillStyle=color;c.fillRect(-41,-11,82,18);
    c.strokeStyle='#ffedc1';c.strokeRect(-40,-10,80,16);
    c.font='bold 12px "Yu Gothic",sans-serif';c.fillStyle='#fff7de';c.textAlign='center';c.fillText(shops[id],0,2);
    c.restore();
   }
   if(i===3&&b.district!=='market'&&id%2===0&&!b.blocks[2].scar){
    c.save();c.translate(l+6,t+2);c.scale(s,s);
    c.fillStyle='#363337';c.fillRect(-6,2,17,55);
    c.fillStyle=night?'#ffedaf':'#fff6dc';c.fillRect(-8,0,17,55);
    c.fillStyle=color;c.font='bold 12px "Yu Gothic",sans-serif';c.textAlign='center';
    [...['営業中','本日特売','喫茶店','駅前通り'][id/2]].forEach((v,j)=>c.fillText(v,0,13+j*13));
    c.restore();
   }
  }
  if(i===0&&!distant){
   const trim=cornices[skin];
   wall(x,y,44,w,30,'#142e4359');
   for(let j=0;j<4;j++){
    const xx=x+j*w/4+2;
    wall(xx,y+9,44,w/4-4,21,'#233746');
    wall(xx+2,y+10,44,w/4-8,15,night?'#ffc477':'#69909e');
    wall(xx+3,y+12,44,w/4-10,3,'#ffeedfbf');
    wall(xx+w/8-2,y+10,44,1.4,18,trim);
   }
   box(x-2,y,33,w+4,7,12,trim,'#353e46','#ead2b5');
   if([0,2,3,6].includes(skin)){
    for(let j=0;j<12;j++)box(x+j*w/12,y+7,27,w/12+.3,4,16,j%2?'#f8e7c7':trim,'#4a4044',j%2?'#fff2d7':trim);
   }else{
    for(let j=0;j<5;j++)wall(x+7+j*4,y+2,33,2,3,'#f4dbab');
    box(x+w*.66,y+5,26,w*.32,3,18,'#555f5d','#212b36','#dcc497');
   }
  }
 }
 function block(b,i){
  const x=b.x,y=-(i+1)*30,w=b.w,d=88+16*b.style;
  const [wallColor,shade,,dark]=colors[b.palette],trim=cornices[b.skin],e=x+w<cx?x+w:x;
  const glass=[1,4,7].includes(b.skin);
  const top=!b.blocks[i+1]?.alive;
  const depth=44;
  box(x,y,depth,w,30.65,d,wallColor,shade,'#fff0d0');
  clad(b,i,false);
  if(!top)return;

  box(x-2,y-5,40,w+4,6,d+7,trim,dark,'#ffefd0');
  plane(x+3,y-5,49,w-6,d-9,'#b5a7a0');
  if(i!==b.floors-1&&b.blocks.slice(i+1).some(v=>v.alive))return;
  const m=x+w/2;
  if(b.district==='homes'){
   poly('#364459',P(x-8,y-4,39),P(m,y-34,40),P(x+w+8,y-4,39));
   poly('#556477',P(m,y-34,40),P(m,y-34,44+d),P(x+w+8,y-4,44+d),P(x+w+8,y-4,39));
   for(let n=0;n<4;n++)wall(x+n*6+8,y-9,38,4,4,'#aab2b1');
   wall(m-10,y-22,38,20,13,night?'#f8d688':'#bfdbde');wall(m-1,y-22,38,2,13,dark);
  }else if(!b.landmark&&b.skin===5){
   for(const offset of [12,w-24]){
    box(x+offset,y-37,92,11,32,15,'#965c4d','#624342','#ebc29d');
    box(x+offset-2,y-39,90,15,4,19,'#593f3e','#332e32','#a58575');
   }
   for(let j=0;j<4;j++)plane(x+12+j*18,y-6,65,14,36,'#507589');
  }else if(!b.landmark&&[2,3].includes(b.skin)){
   box(x+7,y-21,88,32,16,28,'#e5dacf','#807776','#fff3df');
   for(let j=0;j<4;j++){
    box(x+44+j*11,y-11,64,9,6,13,'#9e6553','#595041','#8d9a67');
    dot(...P(x+49+j*11,y-15,70),6,7,j%2?'#396857':'#73a065');
   }
  }else if(!b.landmark&&b.style===0){
   for(let j=0;j<3;j++){
    const u=x+7+j*26;
    box(u,y-14,61,23,9,21,'#b2bdbe','#777e84','#ebdfc5');
    wall(u+3,y-12,61,17,4,'#516776');
   }
   const ax=x+w-13;
   wall(ax,y-43,105,2,39,'#444e59');
   for(let j=0;j<3;j++)wall(ax-7,y-39+j*6,105,16,1.2,'#505d65');
  }else if(b.landmark){
   box(m-23,y-44,58,46,39,49,'#ffe4b1',shade,'#fff4d8');
   const peak=P(m,y-75,83);
   poly(dark,peak,P(m+29,y-43,54),P(m+29,y-43,110),P(m-29,y-43,110));
   poly(trim,peak,P(m-29,y-43,54),P(m+29,y-43,54));
   const [a,h]=P(m,y-25,58);
   dot(a,h,15,15,dark);dot(a,h,12,12,'#fff3ce');
   c.strokeStyle=dark;c.lineWidth=2;c.beginPath();c.moveTo(a-7,h-3);c.lineTo(a,h);c.lineTo(a+2,h-9);c.stroke();
   wall(m,y-91,83,2,17,dark);dot(...P(m,y-92,83),4,4,'#ffbe67');
  }else if(glass){
   box(x+10,y-18,72,w*.54,13,43,'#ced2ca',shade,'#fff4dc');
   for(let l=0;l<4;l++)wall(x+15+l*7,y-15,72,4,7,dark);
  }else{
   const z=depth+4;
   poly(dark,P(x-3,y-5,z),P(m,y-30,z),P(m,y-30,z+d),P(x-3,y-5,z+d));
   poly(dark,P(x+w+3,y-5,z),P(m,y-30,z),P(m,y-30,z+d),P(x+w+3,y-5,z+d));
   poly(trim,P(x-3,y-5,z),P(m,y-30,z),P(x+w+3,y-5,z));
   dot(...P(m,y-15,z),5,5,'#ffe59a');
  }
 }
 function scar(b,i){
  const cells=b.blocks[i].cells,y=-(i+1)*30;
  for(let j=0;j<4;j++){
   const hp=cells[j],w=b.w/4,x=b.x+w*j;
   if(hp>=(j===0||j===3?155:115))continue;
   if(hp===0){
    wall(x,y+1,44,w,28,'#323b44');
    wall(x+2,y+2,44,w-4,21,'#182530');
    // Exposed landings, furniture and copper-coloured reinforcement.
    if((i+j)%3===0){
     for(let n=0;n<6;n++)wall(x+3+n*3,y+20-n*2.6,44,4,2,'#ada79a');
    }else{
     wall(x+5,y+14,44,w-10,2,'#bc8563');
     wall(x+6,y+16,44,2,6,'#786251');wall(x+w-8,y+16,44,2,6,'#786251');
     wall(x+w*.48,y+8,44,7,6,'#648195');
     wall(x+w*.5,y+9,44,5,4,'#b0cfca');
    }
    poly('#626263',P(x,y+1,44),P(x+6,y+8,44),P(x+10,y+3,44),P(x+w-5,y+9,44),P(x+w,y+1,44));
    for(let u=0;u<3;u++)wall(x+3+u*w/4,y+2,44,1.3,7+(u*3+i)%9,'#ab8667');
    poly('#98938b',P(x,y+29,44),P(x+5,y+18,44),P(x+w*.55,y+26,44),P(x+w-5,y+21,44),P(x+w,y+29,44));
   }else{
    wall(x,y,44,w,30,'#30282936');
    if([1,4,7].includes(b.skin)){
     c.strokeStyle='#ccefff';c.lineWidth=.8;c.beginPath();
     for(let n=0;n<7;n++){
      c.moveTo(...P(x+w*.5,y+14,44));c.lineTo(...P(x+w*.5+Math.cos(n*.9)*11,y+14+Math.sin(n*.9)*13,44));
     }
     c.stroke();
    }
    c.strokeStyle='#35363a';c.lineWidth=1.4;c.beginPath();
    for(let k=0;k<6;k++)c.lineTo(...P(x+w*(.21+((j*7+i+k*13)%17)/31),y+6*k,44));
    c.stroke();
   }
  }
 }
 function city(list,theme,traffic,actors,playerX,gaps){
  let drawn=false;
  ground();
  if(night)plane(cam-width-700,0,-440,width*3+1400,2050,"#0f244637");
  for(let row=4;row>=0;row--){
   const z=row*step,dz=z-depth;
   if(dz < -205&&!drawn){actors();drawn=true}
   if(dz < -540)continue;
   c.save();transform(z);
   if(row===0)for(const x of gaps){
    if(x<cam-500||x>cam+width+500)continue;
    plane(x-86,0,-129,172,166,night?'#2c5268':'#539eb3');
    for(let n=0;n<16;n++)plane(x-84+(n*29)%141+5*Math.sin(clock*2+n),0,-120+n*9,21,2,'#caf9fcaa');
    for(const sign of [-1,1])for(let n=0;n<4;n++)plane(x+sign*81-6,0,-62+n*23,13,11,'#555667');
   }
   for(let i=Math.floor((cam-1100)/lot);i<(cam+width+1000)/lot;i++){
    const kind=zone(i*lot+20,row);if(kind)park(i*lot,kind);
   }

  const near=list.filter(b=>b.z===z&&b.x+b.w>cam-400-dz&&b.x<cam+width+400+dz);
  near.sort((a,b)=>Math.abs(b.x+b.w/2-cx)-Math.abs(a.x+a.w/2-cx));
  for(const b of near){
   if(b.blocks[0].alive){
    const count=b.blocks.filter(s=>s.alive).length;
    const reach=count*5;
    poly('#26354c31',P(b.x,0,44),P(b.x+b.w,0,44),P(b.x+b.w+reach,0,44-reach),P(b.x+reach,0,44-reach));
    plane(b.x,0,21,b.w+23,125,'#382e543b');
    box(b.x-6,-6,27,b.w+12,6,150,'#a0908f','#776775','#ffe7c3');
   }

  }
  for(const b of near){
   b.color=colors[b.palette][0];c.save();
   // Lower the cutaway roof only where foreground buildings would hide the player.
   let roof=b.floors;
   if(dz < -205){
    const [x]=P(b.x+b.w*.5,0,70);
    const screenX=cx+(x-cx)*f/(f+dz);
    const gap=Math.max(0,Math.abs(screenX-playerX)-273);
    roof=Math.min(roof,Math.max(2,Math.floor((-dz*.47-54+gap*.68)/30)));
   }
   for(let i=0;i<roof;i++){
    if(b.fall&&i===b.fall.base){
     const [x,y]=P(b.x+b.w/2,-i*30,44);
     c.translate(x,y+b.fall.drop);c.rotate(b.fall.angle);c.translate(-x,-y);
    }
    if(!b.blocks[i].alive)continue;
    if(b.beacon){
     const y=-(i+1)*30,x=b.x+i*1.6,w=b.w-i*3.2,m=b.x+44;
     box(x,y,44,w,31,75,i%3?'#fff3d7':'#d85b48',i%3?'#bead9b':'#9d4951','#f7dfcc');
     if(i%3===2)wall(m-6,y+7,44,12,17,'#426274');
     if(i===12){
      box(m-44,y-7,39,88,9,88,'#3a5267','#31425c','#667699');
      box(m-25,y-48,50,50,41,55,'#fff3a2','#eebc62','#ffd774');
      for(let k=-25;k<=25;k+=25)wall(m+k,y-48,50,3,42,'#394c63');
      poly('#b95348',P(m-38,y-48,50),P(m,y-81,70),P(m+38,y-48,50));
      const span=Math.cos(clock*.95)*495;
      poly('#fff4aa6a',P(m,y-28,50),P(m+span,y-103,50),P(m+span,y+31,50));
     }
    }else if(dz>430){
     const y=-(i+1)*30;
     box(b.x,y,44,b.w,31,96,colors[b.palette][0],colors[b.palette][1],'#fff0d8');
     wall(b.x+6,y+5,44,b.w-12,18,night?'#ffdc91':'#88abb7');
     if(i===b.floors-1){
      box(b.x-2,y-3,40,b.w+4,5,101,'#6e8893','#5c6f7e','#e9e1d5');
      box(b.x+10,y-14,65,34,10,24,'#9eaeb2','#6b7e87','#d2d5cd');
     }
     for(let j=22;j<b.w-6;j+=21)wall(b.x+j,y+5,44,4,18,'#e6e3ce');
    }else block(b,i);
    if(dz>430&&!b.beacon)clad(b,i,true);
    if(b.blackout)wall(b.x,-(i+1)*30,44,b.w,30,'#101c36a8');
    if(b.blocks[i].scar)scar(b,i);
    if(i===roof-1&&roof<b.floors)box(b.x-2,-roof*30-5,42,b.w+4,6,93+b.style*16,'#726278','#665975','#e5cebd');
   }
   c.restore();
   if(!b.blocks[0].alive&&!b.fall){
    for(let n=0;n<11;n++){
     const v=(n*37+Math.floor(b.x))%17;
     box(b.x+n*b.w/12,-v-6,39+n%3*6,b.w*.19,6+v,24,'#726d70','#574f53','#b6ada1');
    }
   }
   if(b.fire&&dz>-200&&dz<700){
    const age=clock-b.fire.at;
    if(age<22){
     const [x,y]=P(b.fire.x,b.blocks.some(q=>q.alive)?b.fire.y:-16,44);
     c.save();c.translate(x,y);c.globalAlpha=Math.min(1,(22-age)/4);
     const opacity=c.globalAlpha;
     for(let j=0;j<12;j++){
      const v=(age*.32+j/12)%1;
      if(v>age*.32)continue;
      c.globalAlpha=opacity*(1-v)*.54;
      dot(v*(42+13*Math.sin(clock+v*7)),-v*159,9+20*v,12+19*v,'#433f44');
     }
     c.globalAlpha=opacity;
     if(age<14){
      const glow=c.createRadialGradient(0,0,2,0,0,night?68:32);
      glow.addColorStop(0,'#ffac38ce');glow.addColorStop(1,'#ff631000');
      c.fillStyle=glow;c.fillRect(-72,-72,144,144);
      for(let j=-2;j<=2;j++){
       const h=22+8*Math.sin(clock*16+j*6.8);
       poly('#ff6e22',[j*5-6,6],[j*5+5,-h],[j*5+7,6]);dot(j*5,0,4,h*.42,'#ffdf64');
      }
     }
     c.restore();
    }
   }
  }
  c.restore();
  traffic(row);
  }
  if(!drawn)actors();
 }
 function front(){
  if(depth>150)return;
  c.save();transform(0);
  const start=Math.floor((cx+(cam-cx)*.82)/90)*90-100;
  for(let x=start;x<cam+width+170;x+=90){
   box(x,-13,-188,90,3,3,'#49647b','#385068','#e9ddcc');
   box(x,-25,-188,90,4,3,'#405a74','#385068','#ffe4bb');
   box(x,-29,-190,5,29,6,'#4e6477','#304360','#faf0ce');
   if((x+100)%450===0){
    box(x-2,-60,-190,8,60,6,'#38556c','#243652','#faf0ce');
    const [a,b]=P(x+2,-65,-188);dot(a,b,10,10,'#445873');dot(a,b,7,7,'#fff1b6');
    if(night)dot(a,b,19,19,'#ffce732c');
   }
  }
  c.restore();
 }
 function explode(b,i,dir){
  pulse=Math.min(1,pulse+.085);
  for(let j=0;j<4;j++){
   flight.push({x:b.x+Math.random()*b.w,y:-30*i-14,z:b.z+44,vx:dir*(Math.random()*210-48),vy:-Math.random()*248,vz:Math.random()*380-246,
    age:0,spin:Math.random()*11-5,r:4+Math.random()*10,pal:b.palette});
  }
  if(flight.length>170)flight.splice(0,flight.length-170);
 }
 function tick(dt){
  pulse*=Math.exp(-3*dt);
  angle+=(view-angle)*(1-Math.exp(-4*dt));
  flight=flight.filter(q=>{
   q.age+=dt;q.x+=q.vx*dt;q.z+=q.vz*dt;q.vy+=760*dt;q.y+=q.vy*dt;
   if(q.y>=0){q.y=0;q.vy*=-.32;q.vx*=.63;q.vz*=.63}
   return q.age<1.8;
  });
 }
 function rubble(o){
  const x=-o.w*.5,y=-o.h*.5,w=o.w,h=o.h,d=7;
  poly('#677487',[x+w,y],[x+w+d,y-d],[x+w+d,y+h-d],[x+w,y+h]);
  poly('#fff2d9',[x,y],[x+d,y-d],[x+w+d,y-d],[x+w,y]);
  c.fillStyle=o.color;c.fillRect(x,y,w,h);
  c.fillStyle='#635b774d';c.fillRect(x,y+h-4,w,4);
  for(let j=5;j<w-10;j+=16){
   c.fillStyle='#648394';c.fillRect(x+j,y+4,11,14);
   c.fillStyle='#b3d7dd';c.fillRect(x+j+1,y+5,9,5);
  }
 }
 function fragments(front){
  for(const q of flight){
   if((q.z<depth)!==front||q.z-depth < -470)continue;
   const [x,y]=P(q.x,q.y,q.z-depth),r=q.r*f/(f+q.z-depth);
   if(x<cam-30||x>cam+width+30)continue;
   const [a,b,t]=colors[q.pal];
   c.save();c.globalAlpha=Math.min(1,(1.8-q.age)*2);
   shadow(q.x,q.y,r,q.z-depth);c.translate(x,y);c.rotate(q.spin*q.age);
   poly(b,[-r,0],[0,-r],[r,0],[r,r*.55],[-r,r*.55]);
   poly(a,[-r,0],[0,-r],[r,0],[0,r*.37]);
   poly(t,[0,r*.37],[r,0],[r,r*.55],[0,r]);c.restore();
  }
 }
 return {district,zone,place,step,lot,point,transform,begin,city,rubble,shadow,front,tick,explode,fragments,
  reset(){flight=[];pulse=0},get pulse(){return pulse},
  switchView(){view=view===0?1:view===1?-1:0;return view}};
})();
