/* Waterfront scenery and individual, destructible shop floors. */
const Harbor = (() => {
  const panorama = new Image();
  panorama.src = 'assets/bluebay.png';
  const bridge=new Image();
  bridge.src='assets/bridge.png';
  const coast=new Image();
  coast.src='assets/seasons.png';
  const facades = ['#e4d5b9', '#d1dcda', '#e3c9bc', '#d8d2da'];
  const trims = ['#536c80', '#63817c', '#946f67', '#67677e'];
  function draw(c, width, ground, height, camera, theme, cycle=0) {
    c.save();
    const position=Math.max(0,camera/4200);
    const sector=Math.floor(position);
    const fraction=Math.min(1,(position-sector)*3);
    const mix=fraction*fraction*(3-2*fraction);
    function landscape(id){
      const image=id===0?panorama:id===1?bridge:coast;
      if(!image.naturalWidth)return;
      const cols=image===coast?2:1;
      const sw=Math.floor(image.width/cols),sh=Math.floor(image.height/cols);
      const sx=cols===2?(id-2)%2*sw:0,sy=id>=4?sh:0;
      const ratio=Math.max(width/(sw-8),ground/(sh-8))*1.09;
      const pan=.5-.42*Math.cos(camera/1670);
      c.drawImage(image,sx+4,sy+4,sw-8,sh-8,(width-(sw-8)*ratio)*pan,ground-(sh-8)*ratio,(sw-8)*ratio,(sh-8)*ratio);
    }
    const scene=sector%6;
    landscape(scene);
    if(mix>0){c.globalAlpha=mix;landscape((scene+1)%6);}
    c.globalAlpha=1;
    const night=(scene===5?1-mix:scene===4?mix:0);
    c.fillStyle='rgba(255,248,230,'+(.16*(1-night))+')';c.fillRect(0,0,width,ground);
    c.fillStyle={bay:'#fff5df0c',sunset:'#f7a76e32',moon:'#37406844'}[theme];
    c.fillRect(0,0,width,ground);
    if(cycle>0&&theme!=='moon'){
      const phase=c.createLinearGradient(0,0,0,ground);
      phase.addColorStop(0,'#0a1637');phase.addColorStop(.65,'#223e67');phase.addColorStop(1,'#274b67');
      c.globalAlpha=cycle*.89;c.fillStyle=phase;c.fillRect(0,0,width,ground);
      c.globalAlpha=.45*Math.sin(cycle*Math.PI);c.fillStyle='#f28852';c.fillRect(0,0,width,ground);
      c.globalAlpha=cycle;c.fillStyle='#fff8cc';
      for(let i=0;i<86;i++)c.fillRect((i*.618%1)*width,(i*i*.133%1)*ground*.36,1.7,1.7);
      c.beginPath();c.arc(width*.27,ground*.15,25,0,Math.PI*2);c.fill();c.globalAlpha=1;
    }
    if(theme!=='bay'){
      const moon=theme==='moon',sky=c.createLinearGradient(0,0,0,ground*.82);
      sky.addColorStop(0,moon?'#091836f5':'#894f758a');
      sky.addColorStop(.45,moon?'#233968d9':'#ff8c6066');
      sky.addColorStop(1,moon?'#4261818a':'#ffdf9390');
      c.fillStyle=sky;c.fillRect(0,0,width,ground);
      if(moon){
       c.fillStyle='#f6fdffcc';
       for(let j=1;j<=95;j++){
        const x=((j*.6180339-camera/23000)%1+1)%1*width;
        const y=(j*j*.1846%1)*ground*.41;
        c.fillRect(x,y,j%4===0?2:1,j%4===0?2:1);
       }
      }
      const px=width*(.25+.086*Math.sin(camera/2200)),py=ground*(moon?.158:.208);
      const glow=c.createRadialGradient(px,py,8,px,py,moon?121:204);
      glow.addColorStop(0,moon?'#c0e6ffb8':'#fffccaf7');glow.addColorStop(1,moon?'#548ad000':'#ffb44500');
      c.fillStyle=glow;c.fillRect(px-210,py-210,420,420);
      c.fillStyle=moon?'#fbf8dc':'#fff6c7';c.beginPath();c.arc(px,py,moon?27:42,0,Math.PI*2);c.fill();
    }
    c.restore();
    return theme==='moon'?1:Math.max(night,cycle);
  }
  return {draw};
})();
