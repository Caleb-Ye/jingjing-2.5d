/* Broad-phase spatial index and continuous point-versus-box collision. */
(function(root){
 class SpatialGrid {
  constructor(size=120){this.size=size;this.cells=new Map();}
  insert(o,padding=0){const s=this.size;for(let x=Math.floor((o.x-o.w/2-padding)/s);x<=Math.floor((o.x+o.w/2+padding)/s);x++)for(let y=Math.floor((o.y-o.h/2-padding)/s);y<=Math.floor((o.y+o.h/2+padding)/s);y++){const key=x+','+y;if(!this.cells.has(key))this.cells.set(key,[]);this.cells.get(key).push(o);}}
  query(left,top,right,bottom){const result=new Set(),s=this.size;for(let x=Math.floor(left/s);x<=Math.floor(right/s);x++)for(let y=Math.floor(top/s);y<=Math.floor(bottom/s);y++)for(const o of this.cells.get(x+','+y)||[])result.add(o);return result;}
 }
 function sweep(x0,y0,x1,y1,left,top,right,bottom){
  let enter=0,exit=1;
  for(const [start,delta,min,max] of [[x0,x1-x0,left,right],[y0,y1-y0,top,bottom]]){
   if(Math.abs(delta)<1e-9){if(start<min||start>max)return null;continue;}
   let a=(min-start)/delta,b=(max-start)/delta;if(a>b)[a,b]=[b,a];enter=Math.max(enter,a);exit=Math.min(exit,b);if(enter>exit)return null;
  }
  return enter;
 }
 root.GamePhysics={SpatialGrid,sweep};
})(globalThis);
