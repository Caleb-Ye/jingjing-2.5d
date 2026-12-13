/* Small deterministic controller for contact-first grabbing. Coordinates are world pixels. */
(function(root){
 class GrabMotion {
  constructor(){this.reset();}
  reset(){this.state='idle';this.target=null;this.time=0;this.hand={x:0,y:0};this.initialized=false;this.launch=null;}
  begin(target,hand){this.startedAt=null;this.leapt=false;this.origin={...hand};this.target=target;this.state='reach';this.time=0;this.hand={...hand};this.initialized=true;}
  cancel(){this.target=null;this.state='idle';this.time=0;this.launch=null;}
  moveToward(point,speed,dt){const dx=point.x-this.hand.x,dy=point.y-this.hand.y,d=Math.hypot(dx,dy),k=d?Math.min(1,speed*dt/d):1;this.hand.x+=dx*k;this.hand.y+=dy*k;return d;}
  step(dt,contact,carry,weightSpeed=1){this.time+=dt;
   if(this.state==='reach'){const t=Math.min(1,this.time/.32),ease=t*t*(3-2*t);
    const arc=Math.min(26,Math.abs(contact.x-this.origin.x)*.12)*Math.sin(Math.PI*t);
    this.moveToward({x:this.origin.x+(contact.x-this.origin.x)*ease,y:this.origin.y+(contact.y-this.origin.y)*ease-arc},720,dt);if(this.time>=.24&&Math.hypot(this.hand.x-contact.x,this.hand.y-contact.y)<1){this.state='lift';this.time=0;return 'contact';}}
   else if(this.state==='lift'){this.moveToward(carry,230*weightSpeed,dt);if(this.time>.32&&Math.hypot(this.hand.x-carry.x,this.hand.y-carry.y)<5){this.state='hold';this.time=0;}}
   else if(this.state==='hold')this.moveToward(carry,520*weightSpeed,dt);
   return null;
  }
 }
 root.GrabMotion=GrabMotion;
})(globalThis);
