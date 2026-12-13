(function(root){
 function profile(o){const heavy=['heli','tiga','bus','plane','tank','wheel','carousel','tree'].includes(o.type)||(o.type==='debris'&&o.w*o.h>800);return heavy?{heavy:true,speed:.7,throwScale:.78,mass:1.55}:o.type==='person'?{heavy:false,speed:1.2,throwScale:1.1,mass:.4}:{heavy:false,speed:1,throwScale:1,mass:1};}
 function pickDistance(o,x,y){const dx=x-o.x,dy=y-o.y,c=Math.cos(o.angle||0),s=Math.sin(o.angle||0),lx=dx*c+dy*s,ly=-dx*s+dy*c;return Math.hypot(Math.max(0,Math.abs(lx)-o.w/2),Math.max(0,Math.abs(ly)-o.h/2));}
 root.ToyHandling={profile,pickDistance};
})(globalThis);
