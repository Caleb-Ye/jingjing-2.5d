(function(root){
 class FreeSize {
  constructor(){this.reset();}
  reset(){this.active=false;this.size=1;}
  toggle(){this.active=!this.active;}
  tick(dt){this.size+=((this.active?1.28:1)-this.size)*Math.min(1,dt*5);}
 }
 const themes={
  bay:{name:'蓝湾晴日',sky:'#faf9fd',back:'#edf0f6',road:'#e9edf3',blocks:['#c9d5e1','#d6dce7','#c6d6d7','#d8d5e2'],landmark:'#a9bedc',window:'#f0f4f9'},
  sunset:{name:'蜜桃落日',sky:'#fff5ef',back:'#f3e1de',road:'#eadcdb',blocks:['#dec6c0','#e5cfc4','#d5c1cc','#d8c9c3'],landmark:'#c9a7b8',window:'#fff0d7'},
  moon:{name:'月光海岸',sky:'#e5eaf6',back:'#d2daed',road:'#c5d0e4',blocks:['#aabbd5','#b6c2da','#a9bdce','#b9b7d3'],landmark:'#899fca',window:'#f8edd0'}
 };
 function readSettings(){try{const saved=localStorage.getItem('whale-quay-settings-v1');const x=JSON.parse(saved||'{}');return {sound:!saved||x.sound===true,motion:x.motion!==false,theme:themes[x.theme]?x.theme:'bay'};}catch{return {sound:false,motion:true,theme:'bay'};}}
 root.GameExperience={FreeSize,themes,readSettings};
})(globalThis);
