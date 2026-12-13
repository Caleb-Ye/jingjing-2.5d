// Each event mixes a pitched body with filtered air, grit or water.
class HarborSounds {
  constructor(context) {
    this.ctx = context;
    this.last = new Map();
    this.master = context.createGain();
    this.master.gain.value = .7;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -15;
    limiter.knee.value = 9;
    limiter.ratio.value = 8;
    limiter.attack.value = .003;
    limiter.release.value = .16;
    this.master.connect(limiter).connect(context.destination);
    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    // Independent seed keeps audio from changing the city layout.
    let seed = 8791;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = seed / 2147483648 - 1;
    }
  }

  stop() {
    this.last.clear();
    const now = this.ctx.currentTime;
    const old = this.master;
    old.gain.setTargetAtTime(0, now, .008);
    // Disconnect finished tails before re-enabling the mix.
    setTimeout(() => old.disconnect(), 70);
  }

  play(name, distance = 0, strength = 1, pitch = 1, at = this.ctx.currentTime) {
    const gap = {steel:.26,glass:.14,collapse:.44,rotor:.31,train:1,alarm:3,rumble:.27,snap:.09,boom:.25,chime:.14,crush:.18,break:.095, hit:.08, spit:.052, gulp:.07, step:.12}[name] ?? .035;
    if (Math.abs(distance) > 1050 || at - (this.last.get(name) ?? -Infinity) < gap) return;
    this.last.set(name, at);
    const c = this.ctx;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-.86, Math.min(.86, distance / 620));
    pan.connect(this.master);
    const volume = strength / (1 + (distance / 530) ** 2);
    const tune = pitch * (1 + .035 * Math.sin(at * 37));
    const layer = (air, start, end, duration, level, delay = 0, attack = .005) => {
      const t = at + delay;
      const source = air ? c.createBufferSource() : c.createOscillator();
      const envelope = c.createGain();
      let frequency;
      if (air) {
        source.buffer = this.noise;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = .85;
        frequency = filter.frequency;
        source.connect(filter).connect(envelope);
      } else {
        frequency = source.frequency;
        source.connect(envelope);
      }
      frequency.setValueAtTime(start * tune, t);
      frequency.exponentialRampToValueAtTime(end * tune, t + duration);
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(level * volume, t + attack);
      envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
      envelope.connect(pan);
      if (air) source.start(t, (t * 7.31) % .8);
      else source.start(t);
      source.stop(t + duration);
    };
    const tone = (...args) => layer(false, ...args);
    const air = (...args) => layer(true, ...args);
    switch (name) {
      case 'chime':
        air(7300,1750,.27,.13);
        for(let i=0;i<5;i++)tone(2990+i*537,2440+i*476,.14+i*.04,.026,.034*i);
        break;
      case 'train':
        tone(496,443,.78,.09,0,.09);tone(628,562,.75,.067,.02,.08);air(1230,334,.8,.22);break;
      case 'steel':
        air(1194,71,.8,.23);tone(377,124,.51,.085);tone(799,203,.62,.04,.08);break;
      case 'glass':
        air(7150,1330,.42,.22);
        for(let j=0;j<6;j++)tone(2400+503*j,1550+451*j,.21,.032,j*.04);
        break;
      case 'collapse':
        air(314,51,1.12,.62);tone(86,32,1.26,.36);air(670,108,.86,.37,.24);
        air(2100,345,.67,.2,.54);break;
      case 'rotor':
        for(let j=0;j<5;j++){air(266,83,.12,.21,j*.073);tone(82,57,.1,.08,j*.073)}
        break;
      case 'alarm':
        for(let j=0;j<3;j++){tone(510,846,.5,.076,j*.95,.09);tone(846,510,.5,.07,j*.95+.48,.08)}
        break;
      case 'horn':
        tone(398,384,.26,.15);tone(497,485,.23,.09);break;
      case 'thunder':
        air(1800,200,.36,.31);air(216,66,1.17,.54,.18);tone(68,33,1.36,.31,.21);break;
      case 'snap':
        air(5100,690,.09,.47);tone(268,89,.09,.18);air(1800,440,.14,.13,.06);break;
      case 'boom':
        air(3100,190,.23,.55);tone(128,35,.36,.54);air(490,87,.49,.35,.045);break;
      case 'crush':
        tone(165,35,.43,.43);air(870,125,.47,.49);
        tone(81,37,.53,.24,.052);air(4200,410,.21,.3,.093);break;
      case 'sweep':
        air(360,2650,.22,.3,.01,.08);air(1950,105,.44,.26,.17);break;
      case 'smack':
        tone(235,47,.25,.38);tone(96,42,.33,.22,.024);
        air(4200,480,.12,.46);air(950,145,.23,.25,.04);break;
      case 'laser':
        tone(1220,188,.16,.12);tone(1820,450,.095,.06);break;
      case 'rise':
        [392,494,587,784,988,1175,1568].forEach((f,i)=>tone(f,f,1.1,.08,i*.24));
        air(240,2900,2.1,.16);break;
      case 'ready':
        tone(523,523,.28,.09); tone(784,784,.38,.08,.09); break;
      case 'step':
        air(1150,240,.13,.11); tone(142,61,.2,.14,.012); break;
      case 'jump':
        air(290,1500,.24,.19,0,.045); tone(155,350,.24,.085); break;
      case 'slam':
        tone(128,38,.64,.44); air(950,85,.7,.65);
        tone(78,43,.53,.19,.09); air(2700,680,.28,.13,.055); break;
      case 'break':
        air(2450,450,.25,.29); air(430,94,.5,.34,.035);
        for (let i=0;i<4;i++) tone(360+i*131,114+i*42,.1,.066,.044*i);
        break;
      case 'hit':
        air(1750,320,.14,.19); tone(265,77,.2,.17); break;
      case 'grab':
        tone(225,480,.13,.14); tone(460,365,.15,.08,.054); break;
      case 'charge':
        tone(392,523,.18,.07); tone(587,784,.23,.065,.06); break;
      case 'throw':
        air(1850,175,.33,.42,0,.052); tone(330,83,.18,.08); break;
      case 'inhale':
        air(240,1480,1.02,.23,0,.79); air(580,2100,.86,.064,.06,.66); break;
      case 'gulp':
        tone(310,790,.11,.086); tone(480,194,.16,.088,.046); break;
      case 'puff':
        tone(230,97,.19,.17); tone(150,325,.11,.088,.07); break;
      case 'spit':
        air(1310,270,.2,.31); tone(380,92,.19,.18); break;
      case 'wave':
        for(let i=0;i<3;i++) tone(380-i*48,83,.48,.16-i*.025,i*.085,.025);
        air(400,1600,.56,.2,0,.08); break;
      case 'splash':
        air(650,4200,.58,.29,0,.028);
        for(let i=0;i<6;i++) tone(420+90*i,820+150*i,.15,.063,i*.045);
        break;
      case 'grow': case 'shrink':
        for(let i=0;i<3;i++){
          const f=[262,330,392][name==='grow'?i:2-i];
          tone(f*.91,f,.36,.1,i*.074);
        }
        break;
    }
  }
}
