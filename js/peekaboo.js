/* js/peekaboo.js — Zayn's Play & Learn v3 module.
   Two modes, plugged in through window.ZApp (contract: docs/superpowers/specs/2026-11-29-zayn-v3-big-kid.md):
     • Peekaboo      (#peek)   — three storybook hiding places (bush · curtain · gift box); tap one,
                                  it whooshes aside: "Peekaboo!" + the word. 6 reveals = a set.
     • Who Says Moo? (#sounds) — Listen (tap an animal → name, then its sound), then a 5-round
                                  "Who says moo moo?" quiz with stars, hint finger and 🔊 replay.
   Exports window.ZSounds = { SOUNDS, fx } so other modules can reuse the animal-sound table.
   No network, no new audio files: new spoken lines go through sayKey + addRecKeys. */
(function(){
'use strict';
const Z = window.ZApp;
if(!Z) return;

/* ===================== animal sound table ===================== */
const SOUND_ROWS = [
  ['dog','Woof woof','🐶'], ['cat','Meow','🐱'], ['cow','Moo moo','🐮'], ['duck','Quack quack','🦆'],
  ['sheep','Baa baa','🐑'], ['horse','Neigh','🐴'], ['lion','Roar','🦁'], ['bird','Tweet tweet','🐦'],
  ['bee','Buzz buzz','🐝'], ['monkey','Ooh ooh ah ah','🐵'], ['elephant','Pawoo','🐘'], ['fish','Blub blub','🐟'],
];
const SOUNDS = {};                                   // 'animals-cow' → {key:'sound-cow', text:'Moo moo'}
SOUND_ROWS.forEach(r=>{ SOUNDS['animals-'+r[0]] = { key:'sound-'+r[0], text:r[1] }; });

/* ===================== small helpers ===================== */
function Timers(){ const s=new Set(); return {
  later(fn,ms){ const id=setTimeout(()=>{ s.delete(id); try{ fn(); }catch(e){ console.warn('peekaboo', e); } }, ms); s.add(id); return id; },
  cancel(id){ if(id!=null){ clearTimeout(id); s.delete(id); } },
  clear(){ s.forEach(id=>clearTimeout(id)); s.clear(); },
  size(){ return s.size; } }; }
const rnd = a => a[Math.floor(Math.random()*a.length)];
const shuffle = a => (Z.shuffle ? Z.shuffle(a) : a.slice());
function retrigger(el, cls){ if(!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

/* ===================== WebAudio flavour (all volumes ≤ 0.2) ===================== */
let bus=null, noiseBuf=null;
function actx(){ try{ return Z.audioCtx ? Z.audioCtx() : null; }catch(e){ return null; } }
function out(){ const c=actx(); if(!c) return null;
  try{ if(c.state!=='running' && c.state!=='closed') c.resume(); }catch(e){}
  if(!bus || bus.context!==c){ try{ bus=c.createGain(); bus.gain.value=1; bus.connect(c.destination); }catch(e){ bus=null; } }
  return bus; }
function killBus(){ if(!bus) return; const b=bus; bus=null;
  try{ const t=b.context.currentTime; b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value,t); b.gain.linearRampToValueAtTime(0,t+0.04); }catch(e){}
  setTimeout(()=>{ try{ b.disconnect(); }catch(e){} }, 90); }
/* one shaped oscillator voice: glide f0→f1(→f2), optional filter, vibrato, tremolo */
function voice(o){ const c=actx(), dst=out(); if(!c||!dst) return;
  try{
    const t0=c.currentTime+(o.at||0), d=o.d||0.2, vol=Math.min(o.vol||0.1,0.2), a=Math.min(o.a||0.02,d*0.5);
    const osc=c.createOscillator(); osc.type=o.type||'sine';
    const f=osc.frequency; f.setValueAtTime(o.f0,t0);
    if(o.f1!=null){ if(o.f2!=null){ f.exponentialRampToValueAtTime(o.f1,t0+d*(o.mid||0.4)); f.exponentialRampToValueAtTime(o.f2,t0+d); }
                    else f.exponentialRampToValueAtTime(o.f1,t0+d); }
    const g=c.createGain(); g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(vol,t0+a);
    g.gain.setValueAtTime(vol,t0+Math.max(a,d*0.6)); g.gain.exponentialRampToValueAtTime(0.0001,t0+d);
    let head=osc;
    if(o.lp||o.bp||o.hp){ const fl=c.createBiquadFilter(); fl.type=o.lp?'lowpass':o.bp?'bandpass':'highpass';
      fl.frequency.value=o.lp||o.bp||o.hp; if(o.q) fl.Q.value=o.q; head.connect(fl); head=fl; }
    if(o.trem){ const tg=c.createGain(), lfo=c.createOscillator(), lg=c.createGain(), dep=o.tremD||0.5;
      tg.gain.value=1-dep/2; lfo.frequency.value=o.trem; lg.gain.value=dep/2; lfo.connect(lg); lg.connect(tg.gain);
      head.connect(tg); head=tg; lfo.start(t0); lfo.stop(t0+d+0.05); }
    if(o.vib){ const lfo=c.createOscillator(), lg=c.createGain(); lfo.frequency.value=o.vib; lg.gain.value=o.vibD||10;
      lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t0); lfo.stop(t0+d+0.05); }
    head.connect(g); g.connect(dst); osc.start(t0); osc.stop(t0+d+0.05);
  }catch(e){} }
/* filtered noise burst (whoosh, rustle, rumble); f0→f1 sweeps the filter */
function noise(o){ const c=actx(), dst=out(); if(!c||!dst) return;
  try{
    if(!noiseBuf || noiseBuf.sampleRate!==c.sampleRate){ noiseBuf=c.createBuffer(1, Math.floor(c.sampleRate*1.2), c.sampleRate);
      const ch=noiseBuf.getChannelData(0); for(let i=0;i<ch.length;i++) ch[i]=Math.random()*2-1; }
    const t0=c.currentTime+(o.at||0), d=o.d||0.3, vol=Math.min(o.vol||0.08,0.2), a=Math.min(o.a||0.03,d*0.5);
    const src=c.createBufferSource(); src.buffer=noiseBuf;
    const fl=c.createBiquadFilter(); fl.type=o.type||'bandpass'; fl.Q.value=o.q||0.9;
    fl.frequency.setValueAtTime(o.f0||800,t0); if(o.f1) fl.frequency.exponentialRampToValueAtTime(o.f1,t0+d);
    const g=c.createGain(); g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(vol,t0+a);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+d);
    src.connect(fl); fl.connect(g); g.connect(dst); src.start(t0); src.stop(t0+d+0.05);
  }catch(e){} }

/* one short, tasteful effect per animal, played with the spoken sound */
const FX = {
  dog(){ [0,0.2].forEach(at=>voice({type:'square',f0:430,f1:170,d:0.13,vol:0.08,lp:1300,a:0.005,at})); },
  cat(){ voice({type:'triangle',f0:520,f1:900,f2:560,mid:0.45,d:0.6,vol:0.1,vib:6,vibD:14,a:0.06}); },
  cow(){ voice({type:'sawtooth',f0:150,f1:122,f2:104,mid:0.5,d:0.85,vol:0.12,lp:650,a:0.14,vib:4,vibD:3}); },
  duck(){ [0,0.19].forEach(at=>voice({type:'sawtooth',f0:640,f1:430,d:0.12,vol:0.08,bp:1300,q:3,a:0.005,at})); },
  sheep(){ voice({type:'sawtooth',f0:420,f1:385,d:0.6,vol:0.09,bp:1100,q:1.4,trem:15,tremD:0.85,a:0.03}); },
  horse(){ voice({type:'sawtooth',f0:1150,f1:720,f2:480,mid:0.35,d:0.7,vol:0.08,bp:1500,q:1.8,vib:21,vibD:70,a:0.03}); },
  lion(){ noise({type:'lowpass',f0:420,f1:180,d:0.9,vol:0.15,a:0.18});
          voice({type:'sawtooth',f0:92,f1:70,d:0.9,vol:0.12,lp:340,vib:11,vibD:7,a:0.18}); },
  bird(){ [0,0.11,0.24,0.33].forEach((at,i)=>voice({type:'sine',f0:2100+i*90,f1:3300+i*120,d:0.07,vol:0.07,a:0.005,at})); },
  bee(){ voice({type:'sawtooth',f0:205,f1:236,f2:198,mid:0.5,d:0.9,vol:0.07,lp:1500,trem:27,tremD:0.6,vib:3,vibD:9,a:0.06}); },
  monkey(){ [[380,720,0],[380,720,0.21],[780,470,0.46],[780,470,0.67]].forEach(([f0,f1,at])=>voice({type:'triangle',f0,f1,d:0.17,vol:0.1,a:0.02,at})); },
  elephant(){ voice({type:'sawtooth',f0:300,f1:640,f2:520,mid:0.3,d:0.8,vol:0.1,bp:1050,q:1.2,vib:7,vibD:22,a:0.04}); },
  fish(){ for(let i=0;i<5;i++) voice({type:'sine',f0:260+Math.random()*120,f1:780+Math.random()*420,d:0.06,vol:0.08,a:0.004,at:i*0.12+Math.random()*0.04}); },
};
function animalFx(itemKey){ const k=String(itemKey||'').replace(/^animals-/,''); if(FX[k]) FX[k](); }
const whoosh = type => { noise({f0:420,f1:2600,d:0.38,vol:0.1,q:0.8,a:0.06});
  if(type==='bush') noise({type:'highpass',f0:3200,d:0.22,vol:0.05,a:0.01,at:0.04});
  if(type==='gift'){ voice({type:'sine',f0:520,f1:1040,d:0.12,vol:0.12,a:0.005}); } };
const rustle = () => { noise({type:'highpass',f0:2600,d:0.16,vol:0.05,a:0.01}); noise({type:'highpass',f0:3000,d:0.14,vol:0.04,a:0.01,at:0.13}); };
const giggle = quiet => { [0,0.12,0.24,0.36].forEach((at,i)=>voice({type:'triangle',f0:1280-i*55,f1:940-i*55,d:0.09,vol:quiet?0.045:0.08,vib:28,vibD:40,a:0.008,at})); };
const boop = () => { Z.tone(392,0.12,'sine',0.11,0); Z.tone(330,0.16,'sine',0.09,0.11); };   // gentle "not that one"

/* window.ZSounds — merge, never clobber a table another module already put there */
try{ const prev=window.ZSounds||{};
  window.ZSounds=Object.assign(prev,{ SOUNDS:Object.assign({}, prev.SOUNDS||{}, SOUNDS), fx:animalFx }); }catch(e){}

/* parent can record over every new spoken line (addRecKeys de-dupes by key) */
try{ Z.addRecKeys([
  {key:'peek-peekaboo', w:'Peekaboo!', e:'🙈', group:'Peekaboo'},
  {key:'sounds-whosays', w:'Who says', e:'🔊', group:'Animal sounds'},
].concat(SOUND_ROWS.map(r=>({key:'sound-'+r[0], w:r[1], e:r[2], group:'Animal sounds'})))); }catch(e){}

/* ===================== styles (scoped to #peek / #sounds) ===================== */
if(!document.getElementById('peek-css')){
  const st=document.createElement('style'); st.id='peek-css';
  st.textContent = `
#peek,#sounds{gap:8px}
#peek .pk-top,#sounds .snd-top{display:flex;align-items:center;gap:12px;z-index:2;min-height:58px;flex:none}
#peek .pk-pad{width:58px;flex:none}
#sounds .snd-pad{width:84px;flex:none}
#peek .prompt b,#sounds .prompt b{color:var(--c-coral);font-weight:700}
#peek .pk-stars,#sounds .snd-stars{z-index:2;margin:0;flex:none;min-height:34px}
/* ---------- PEEKABOO stage ---------- */
#peek .pk-stage{flex:1;min-height:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;align-content:center;justify-content:center;
  --gap:clamp(16px,2.6vw,34px);gap:calc(var(--gap)*.6) var(--gap);margin:0 auto;width:100%;
  --sz:min(29vw, calc((100vh - 170px) / 1.12), 420px)}
@media (orientation:portrait){ #peek .pk-stage{--sz:min(45vw, calc((100vh - 270px) / 2.3), 420px);row-gap:calc(var(--gap)*1.4);max-width:calc(var(--sz)*2 + var(--gap) + 4px)} }
#peek .pk-spot{position:relative;flex:none;width:var(--sz);height:calc(var(--sz)*1.12);border:none;background:none;padding:0;margin:0;
  cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;animation:pkIn .7s var(--spring) both}
#peek .pk-spot:nth-child(2){animation-delay:.09s} #peek .pk-spot:nth-child(3){animation-delay:.18s}
@keyframes pkIn{0%{opacity:0;transform:translateY(40px) scale(.82)}100%{opacity:1;transform:none}}
#peek .pk-wob{position:absolute;inset:0;transform-origin:50% 92%}
#peek .pk-wob.wig{animation:pkWig .5s ease}
@keyframes pkWig{0%,100%{transform:none}20%{transform:rotate(-3.5deg)}45%{transform:rotate(3deg)}70%{transform:rotate(-1.6deg)}}
#peek .pk-ground{position:absolute;left:-7%;right:-7%;bottom:-7%;height:17%;border-radius:50%;
  background:radial-gradient(90% 100% at 50% 20%,#C2EDB8 0%,#98D99A 48%,#79C584 100%);
  box-shadow:0 10px 18px rgba(80,120,50,.16),inset 0 4px 0 rgba(255,255,255,.55),inset 0 -6px 12px rgba(40,100,40,.12)}
#peek .pk-ground::after{content:"";position:absolute;left:14%;right:14%;top:22%;height:30%;border-radius:50%;background:rgba(60,110,40,.16);filter:blur(4px)}
#peek .pk-item{position:absolute;left:13%;top:1%;width:74%;aspect-ratio:1/1;z-index:1;display:grid;place-items:center;pointer-events:none;
  opacity:0;transform:translateY(42%) scale(.62);transition:transform .45s var(--spring),opacity .22s ease}
#peek .pk-item::before{content:"";position:absolute;inset:-10%;border-radius:50%;
  background:radial-gradient(closest-side,rgba(255,255,255,.96),rgba(255,255,255,.78) 52%,rgba(255,255,255,0))}
#peek .pk-face{position:relative;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:visible}
#peek .pk-face.boing{animation:pkBoing .55s var(--spring)}
@keyframes pkBoing{0%{transform:scale(1)}40%{transform:scale(1.16) rotate(-4deg)}100%{transform:scale(1)}}
#peek .pk-face .emoji{font-size:calc(var(--sz)*.5);line-height:1;filter:drop-shadow(0 10px 14px rgba(120,90,40,.22))}
#peek .pk-face img{width:86%;height:86%;object-fit:cover;border-radius:50%;border:6px solid #fff;box-shadow:var(--shadow)}
#peek .pk-face .word{display:none}
#peek .pk-spot.open .pk-item{opacity:1;transform:none;transition:transform .62s var(--spring) .05s,opacity .12s ease}
#peek .pk-cover{position:absolute;inset:0;z-index:2;pointer-events:none}
#peek .pk-cover svg{display:block;width:100%;height:100%}
/* bush: squashes down + spreads, so the friend stands up behind it */
#peek .pk-bush .pk-cover{inset:auto -4% 0 -4%;height:77%;transform-origin:50% 100%;transition:transform .5s var(--spring)}
#peek .pk-bush .pk-cover svg{transform-origin:50% 100%;animation:pkBreathe 3.4s ease-in-out infinite}
@keyframes pkBreathe{0%,100%{transform:none}50%{transform:scale(1.025,.985)}}
#peek .pk-bush.open .pk-cover{transform:scale(1.04,.56)}
#peek .pk-bush.open .pk-item{transform:translateY(17%)}
#peek .pk-bush.hint .pk-item{opacity:1;transform:translateY(14%) scale(.72)}
/* curtain: a little puppet-theatre window, two velvet halves draw aside */
#peek .pk-window{position:absolute;left:5%;right:5%;top:6%;bottom:2%;border-radius:30px;z-index:0;
  background:radial-gradient(120% 80% at 50% 20%,#FFFFFF 0%,#EAF6FF 45%,#FFF1D9 100%);
  border:clamp(6px,.9vw,10px) solid #E3A86E;box-shadow:var(--shadow-sm),inset 0 6px 14px rgba(120,90,40,.10)}
#peek .pk-window::after{content:"";position:absolute;left:0;right:0;bottom:0;height:14%;border-radius:0 0 20px 20px;
  background:linear-gradient(180deg,#F2C892,#E3A86E)}
#peek .pk-curtain .pk-item{top:10%}
#peek .pk-half{position:absolute;top:7%;bottom:6%;width:46%;transition:transform .55s var(--spring);
  background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(255,255,255,0) 30%,rgba(90,20,0,.10)),
    repeating-linear-gradient(90deg,#FF8462 0 7%,#F2694A 7% 13%,#E2553A 13% 16%,#FF9C7E 16% 20%);
  box-shadow:0 8px 16px rgba(150,60,20,.18);border-radius:4px 4px 6px 6px;
  animation:pkSway 4.6s ease-in-out infinite}
#peek .pk-half::after{content:"";position:absolute;left:0;right:0;bottom:-5.5%;height:6%;
  background:radial-gradient(50% 100% at 50% 0,#FFC23B 0 94%,rgba(255,194,59,0) 100%) 0 0/12.5% 100% repeat-x;
  border-top:4px solid #FFC23B}
#peek .pk-half.l{left:5.5%;transform-origin:0 0}
#peek .pk-half.r{right:5.5%;transform-origin:100% 0;animation-delay:-2.3s}
@keyframes pkSway{0%,100%{rotate:0deg}50%{rotate:.8deg}}
#peek .pk-curtain.open .pk-half{transform:scaleX(.17);animation:none}
#peek .pk-curtain.hint .pk-half{transform:scaleX(.86)}
#peek .pk-curtain.hint .pk-item{opacity:1;transform:translateY(10%) scale(.72)}
#peek .pk-rod{position:absolute;left:1%;right:1%;top:3%;height:6.5%;border-radius:999px;z-index:3;
  background:linear-gradient(180deg,#F0BE86 0%,#C98A4E 70%,#A9703C 100%);box-shadow:0 5px 10px rgba(120,70,20,.22),inset 0 3px 0 rgba(255,255,255,.45)}
#peek .pk-rod::before,#peek .pk-rod::after{content:"";position:absolute;top:50%;width:9%;aspect-ratio:1/1;border-radius:50%;transform:translateY(-50%);
  background:radial-gradient(circle at 35% 30%,#FFE59A,#FFC23B 55%,#E09A12);box-shadow:0 3px 6px rgba(120,70,0,.25)}
#peek .pk-rod::before{left:-3%} #peek .pk-rod::after{right:-3%}
/* gift: the lid pops off, the friend jumps out of the box */
#peek .pk-box{position:absolute;left:11%;right:11%;bottom:2%;height:41%;z-index:2;filter:drop-shadow(0 10px 14px rgba(90,60,160,.22))}
#peek .pk-lid{position:absolute;left:6%;right:6%;bottom:39%;height:25%;z-index:3;transform-origin:50% 100%;
  transition:transform .6s var(--spring),opacity .35s ease;filter:drop-shadow(0 6px 8px rgba(90,60,160,.2))}
#peek .pk-gift.open .pk-lid{transform:translate(-6%,-175%) rotate(-20deg) scale(.82);opacity:0}
#peek .pk-gift.open .pk-box{animation:pkBump .5s var(--spring)}
@keyframes pkBump{0%{transform:none}35%{transform:scale(1.06,.9)}100%{transform:none}}
#peek .pk-gift.open .pk-item{transform:translateY(11%)}
#peek .pk-gift.hint .pk-lid{animation:pkLidHop .9s var(--spring)}
#peek .pk-gift.hint .pk-item{opacity:1;transform:translateY(30%) scale(.7)}
@keyframes pkLidHop{0%,100%{transform:none}30%{transform:translateY(-38%) rotate(-7deg)}60%{transform:translateY(-8%) rotate(4deg)}}
/* ---------- WHO SAYS MOO? ---------- */
#sounds .snd-say{width:84px;height:84px;border-radius:28px;font-size:38px;transition:transform .18s var(--spring),opacity .2s}
#sounds .snd-say.off{opacity:0;pointer-events:none}
#sounds .snd-say.ring{animation:sndRing .9s ease}
@keyframes sndRing{0%{box-shadow:var(--shadow-sm),var(--lip),0 0 0 0 rgba(255,122,89,.55)}100%{box-shadow:var(--shadow-sm),var(--lip),0 0 0 22px rgba(255,122,89,0)}}
#sounds .snd-cards{flex:1;min-height:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;align-content:center;justify-content:center;
  --g:clamp(16px,2.4vw,30px);gap:var(--g);margin:0 auto;width:100%}
#sounds .snd-cards.n4{--cs:min(40vw, calc((100vh - 250px) / 2), 400px);max-width:calc(var(--cs)*2 + var(--g) + 4px)}
#sounds .snd-cards.n2{--cs:min(40vw, calc(100vh - 260px), 480px)}
#sounds .snd-cards.n3{--cs:min(29vw, calc(100vh - 260px), 400px)}
@media (orientation:portrait){
  #sounds .snd-cards.n2{--cs:min(60vw, calc((100vh - 290px) / 2), 480px);max-width:calc(var(--cs) + 4px)}
  #sounds .snd-cards.n3{--cs:min(44vw, calc((100vh - 290px) / 2), 400px);max-width:calc(var(--cs)*2 + var(--g) + 4px)}
}
#sounds .card{flex:none;width:var(--cs);height:var(--cs);max-width:none;max-height:none;margin:0;aspect-ratio:auto;touch-action:none}
#sounds .card .emoji{font-size:calc(var(--cs)*.48)}
#sounds .card .word{font-size:calc(var(--cs)*.085)}
#sounds .card.right{box-shadow:0 0 0 8px rgba(255,194,59,.9),0 0 46px 14px rgba(255,194,59,.55),var(--shadow);animation:sndRight .7s ease both}
@keyframes sndRight{0%{transform:scale(1)}30%{transform:scale(1.1) rotate(3deg)}60%{transform:scale(1.03) rotate(-2deg)}100%{transform:scale(1.04)}}
#sounds .card.dim{animation:none;opacity:.3;transform:scale(.92)}
#sounds .snd-bub{position:absolute;top:5%;left:50%;z-index:2;pointer-events:none;white-space:nowrap;
  font-family:var(--font-d);font-weight:700;font-size:calc(var(--cs)*.075);color:#fff;
  background:linear-gradient(160deg,#FF9472,#FF6A43);padding:.28em .8em;border-radius:999px;
  box-shadow:0 6px 14px rgba(200,80,40,.28),inset 0 2px 0 rgba(255,255,255,.4);
  transform:translateX(-50%) scale(0);opacity:0;transition:transform .45s var(--spring),opacity .2s ease}
#sounds .snd-bub.on{transform:translateX(-50%) scale(1);opacity:1}
#sounds .snd-go{position:absolute;right:max(22px,env(safe-area-inset-right));bottom:max(22px,env(safe-area-inset-bottom));z-index:6;
  width:124px;height:124px;border:none;border-radius:50%;cursor:pointer;color:#fff;font-size:54px;line-height:1;padding-left:10px;
  display:grid;place-items:center;background:radial-gradient(circle at 35% 28%,#8BE7A9 0%,#3FBF75 45%,#239A5B 100%);
  box-shadow:var(--shadow),var(--lip);transition:transform .25s var(--spring),opacity .25s ease;touch-action:none}
#sounds .snd-go.off{opacity:0;transform:scale(.4);pointer-events:none}
#sounds .snd-go.ready{animation:sndPulse 1.6s ease-in-out infinite}
@keyframes sndPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
#sounds .snd-hint{position:absolute;left:0;top:0;font-size:84px;line-height:1;pointer-events:none;z-index:7;opacity:0;
  filter:drop-shadow(0 6px 10px rgba(0,0,0,.25));transition:opacity .3s}
#sounds .snd-hint.on{opacity:1;animation:sndBob 1s ease-in-out infinite}
@keyframes sndBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-16px)}}
@media (prefers-color-scheme:dark){ #peek .pk-item::before{opacity:.55} }
@media (prefers-reduced-motion:reduce){
  #peek .pk-bush .pk-cover svg,#peek .pk-half,#sounds .snd-go.ready,#sounds .snd-hint.on{animation:none}
}`;
  document.head.appendChild(st);
}

/* ===================== artwork ===================== */
const BUSH_LUMPS = [[30,122,28],[50,92,30],[80,68,32],[116,62,33],[150,82,31],[172,116,27],[64,120,34],[136,120,34],[100,100,40]];
const BUSH_SVG = `<svg viewBox="0 0 200 170" preserveAspectRatio="none" aria-hidden="true">
  <defs><radialGradient id="pkBushG" gradientUnits="userSpaceOnUse" cx="86" cy="44" r="150"><stop offset="0" stop-color="#9BE29C"/><stop offset=".45" stop-color="#62C171"/><stop offset="1" stop-color="#3E9C55"/></radialGradient></defs>
  <g fill="#3A9550">${BUSH_LUMPS.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r+4}"/>`).join('')}<rect x="6" y="110" width="188" height="60" rx="30"/></g>
  <g fill="url(#pkBushG)">${BUSH_LUMPS.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}<rect x="10" y="112" width="180" height="54" rx="27"/></g>
  <g fill="none" stroke="#3E9C55" stroke-width="3" stroke-linecap="round" opacity=".45"><path d="M58 70 q10 6 12 18"/><path d="M134 66 q-10 6 -12 18"/><path d="M100 92 q-6 10 -2 20"/><path d="M40 108 q8 4 10 14"/><path d="M162 104 q-8 4 -10 14"/></g>
  <g fill="#C8F2C6" opacity=".8"><ellipse cx="72" cy="50" rx="12" ry="6" transform="rotate(-28 72 50)"/><ellipse cx="108" cy="42" rx="12" ry="6" transform="rotate(-14 108 42)"/><ellipse cx="40" cy="76" rx="8" ry="4.5" transform="rotate(-34 40 76)"/><ellipse cx="144" cy="64" rx="8" ry="4.5" transform="rotate(-20 144 64)"/><ellipse cx="22" cy="106" rx="5" ry="3" transform="rotate(-40 22 106)"/></g>
  ${[[60,104,'#F7A8C8'],[124,50,'#FFFFFF'],[152,128,'#F7A8C8'],[98,136,'#FFFFFF'],[34,138,'#FFE08A'],[168,96,'#FFFFFF']].map(([x,y,c])=>
    `<g transform="translate(${x} ${y})"><g fill="${c}"><circle cx="0" cy="-5.5" r="4.6"/><circle cx="5.2" cy="-1.7" r="4.6"/><circle cx="3.2" cy="4.5" r="4.6"/><circle cx="-3.2" cy="4.5" r="4.6"/><circle cx="-5.2" cy="-1.7" r="4.6"/></g><circle r="3.4" fill="#FFC23B"/></g>`).join('')}
</svg>`;
const BOX_SVG = `<svg viewBox="0 0 170 100" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="pkGiftG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#AE9EF9"/><stop offset="1" stop-color="#7C66E4"/></linearGradient></defs>
  <rect x="2" y="0" width="166" height="98" rx="16" fill="url(#pkGiftG)"/>
  <g fill="#fff" opacity=".32"><circle cx="24" cy="26" r="6"/><circle cx="48" cy="66" r="5"/><circle cx="134" cy="30" r="6"/><circle cx="150" cy="74" r="5"/><circle cx="26" cy="82" r="4"/><circle cx="118" cy="80" r="4"/><circle cx="52" cy="30" r="3.5"/><circle cx="140" cy="52" r="3.5"/></g>
  <rect x="71" y="0" width="28" height="98" fill="#FFC23B"/><rect x="71" y="0" width="8" height="98" fill="#FFDA7A"/>
  <rect x="9" y="3" width="152" height="11" rx="5.5" fill="#5B45C4" opacity=".55"/>
  <rect x="12" y="17" width="146" height="4" rx="2" fill="rgba(255,255,255,.22)"/>
</svg>`;
const LID_SVG = `<svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true">
  <path d="M100 36 C 74 -4, 30 -2, 46 28 C 54 42, 84 42, 100 36 Z" fill="#FFC23B"/><path d="M100 36 C 126 -4, 170 -2, 154 28 C 146 42, 116 42, 100 36 Z" fill="#FFC23B"/>
  <path d="M98 34 C 80 10, 56 8, 58 24" fill="none" stroke="#E5A417" stroke-width="3.5" stroke-linecap="round"/><path d="M102 34 C 120 10, 144 8, 142 24" fill="none" stroke="#E5A417" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M60 14 q8 -6 16 -4" fill="none" stroke="#FFE7A6" stroke-width="3" stroke-linecap="round"/>
  <rect x="3" y="36" width="194" height="40" rx="13" fill="#9482F0"/><rect x="3" y="36" width="194" height="13" rx="6.5" fill="#AE9EF9"/>
  <rect x="86" y="36" width="28" height="40" fill="#FFC23B"/><rect x="86" y="36" width="8" height="40" fill="#FFDA7A"/>
  <circle cx="100" cy="36" r="11" fill="#F5AD1B"/><circle cx="96.5" cy="32.5" r="4" fill="#FFE39A"/>
</svg>`;
function spotHTML(type, i){
  const item = `<div class="pk-item"><div class="pk-face"></div></div>`;
  let cover;
  if(type==='bush') cover = `${item}<div class="pk-cover">${BUSH_SVG}</div>`;
  else if(type==='curtain') cover = `<div class="pk-window"></div>${item}<div class="pk-cover"><div class="pk-half l"></div><div class="pk-half r"></div><div class="pk-rod"></div></div>`;
  else cover = `${item}<div class="pk-cover"><div class="pk-box">${BOX_SVG}</div><div class="pk-lid">${LID_SVG}</div></div>`;
  return `<button class="pk-spot pk-${type}" data-i="${i}" aria-label="Peekaboo"><div class="pk-wob"><div class="pk-ground"></div>${cover}</div></button>`;
}

/* =====================================================================
   MODE A — PEEKABOO
   ===================================================================== */
const PEEK_THEMES = ['animals','home','food'];
const PEEK_EXTRA = ['body-mama','body-baba','body-baby'];
const FALLBACK_ITEM = { e:'🐣', w:'Chick', key:'', theme:'' };
const PK = { T:Timers(), active:false, done:false, spots:[], reveals:0, total:6, lock:false, lockT:null, idleT:null, idleN:0 };
/* timer-based gate (not wall-clock): stays correct however the page's clock behaves */
function peekLock(ms){ PK.lock=true; PK.T.cancel(PK.lockT); PK.lockT=PK.T.later(()=>{ PK.lock=false; }, ms); }

const pkScreen = Z.registerScreen('peek', `
  <div class="pk-top"><div class="pk-pad"></div><div class="prompt pk-prompt"></div><div class="pk-pad"></div></div>
  <div class="stars pk-stars"></div>
  <div class="pk-stage"></div>`);
const pkStage = pkScreen.querySelector('.pk-stage'), pkPrompt = pkScreen.querySelector('.pk-prompt'), pkStars = pkScreen.querySelector('.pk-stars');

function peekPools(){
  let all=[]; try{ all=Z.unlockedItems()||[]; }catch(e){}
  const people = all.filter(it=>it && it.theme==='people');
  let base = all.filter(it=>it && (PEEK_THEMES.indexOf(it.theme)>=0 || PEEK_EXTRA.indexOf(it.key)>=0));
  if(!base.length){ try{ (Z.themes()||[]).forEach(t=>{ if(PEEK_THEMES.indexOf(t.id)>=0) base=base.concat(t.items); }); }catch(e){} }
  return { people, base };
}
function pickPeek(exclude){
  const p=peekPools();
  const first = (p.people.length && Math.random()<0.5) ? p.people : p.base;
  const second = first===p.people ? p.base : p.people;
  let cands = first.filter(it=>!exclude.has(it.key));
  if(!cands.length) cands = second.filter(it=>!exclude.has(it.key));
  if(!cands.length) cands = first.length ? first : second;
  if(!cands.length) return null;
  let pk=[]; try{ pk=Z.smartPick(cands, Math.min(3,cands.length))||[]; }catch(e){}
  return pk[0] || rnd(cands);
}
function assignPeek(s){
  const ex=new Set(); PK.spots.forEach(x=>{ if(x.it && x.it.key) ex.add(x.it.key); });   // others + its own last item
  s.it = pickPeek(ex) || FALLBACK_ITEM;
  const face=s.el.querySelector('.pk-face'); let html='';
  try{ html=Z.cardFace(s.it,false); }catch(e){ html=`<div class="emoji">${s.it.e||'🐣'}</div>`; }
  face.innerHTML=html;
}
function peekStars(){ pkStars.innerHTML=''; for(let i=0;i<PK.total;i++){ const s=document.createElement('span');
  s.className='star'+(i<PK.reveals?' lit':''); s.textContent='⭐'; pkStars.appendChild(s); } }
function peekPrompt(it){
  if(!it){ pkPrompt.innerHTML='Who’s hiding? 🙈'; return; }
  let lab=''; try{ lab=Z.promptLabel(it); }catch(e){ lab=it.w||''; }
  pkPrompt.innerHTML = lab ? `Peekaboo, <b>${lab}</b>!` : 'Peekaboo!';
}
function peekBuild(){
  PK.T.clear(); PK.done=false; PK.reveals=0; PK.lock=false; PK.lockT=null; PK.idleN=0; PK.idleT=null;
  const types=shuffle(['bush','curtain','gift']);
  pkStage.innerHTML = types.map(spotHTML).join('');
  PK.spots = [...pkStage.querySelectorAll('.pk-spot')].map((el,i)=>({ el, type:types[i], it:null, open:false, closing:false, seen:false, hideT:null }));
  PK.spots.forEach(assignPeek);
  peekStars(); peekPrompt(null); peekArmIdle();
}
function peekDown(e){
  if(!PK.active) return;
  const el=e.target && e.target.closest ? e.target.closest('.pk-spot') : null; if(!el) return;
  e.preventDefault();
  const s=PK.spots[+el.dataset.i]; if(s) peekTap(s);
}
function peekWiggle(s){ retrigger(s.el.querySelector('.pk-wob'),'wig'); rustle(); }
function peekTap(s){
  peekArmIdle();
  if(s.open){                                                   // tap the friend again → boing + the word
    retrigger(s.el.querySelector('.pk-face'),'boing'); Z.pop();
    if(!PK.lock){ peekLock(900); Z.sayItem(s.it); }
    if(!PK.done) peekScheduleHide(s, 2600);
    return;
  }
  if(s.closing || PK.done || PK.lock){ peekWiggle(s); return; }   // busy: still answer with sound + motion
  peekOpen(s);
}
function peekOpen(s){
  const it=s.it; s.open=true; s.seen=true; PK.T.cancel(s.hintT);
  s.el.classList.remove('hint'); s.el.classList.add('open');
  whoosh(s.type); peekLock(1900);                            // re-tap speech lands ≥700ms after the word
  PK.T.later(()=>{ try{ Z.sparkleAt(s.el.querySelector('.pk-item')); }catch(e){} }, 200);
  PK.T.later(()=>Z.sayKey('peek-peekaboo','Peekaboo!'), 120);
  PK.T.later(()=>Z.sayItem(it), 1150);                          // ≥700ms after "Peekaboo!"
  PK.T.later(()=>giggle(false), 1950);
  Z.unit('peek', it.key||null);
  PK.reveals++; peekStars(); peekPrompt(it);
  if(PK.reveals>=PK.total){ PK.done=true; PK.T.cancel(PK.idleT); PK.T.later(peekFinish, 2800); }
  else peekScheduleHide(s, 2900);
}
function peekScheduleHide(s, ms){ PK.T.cancel(s.hideT); s.hideT=PK.T.later(()=>peekHide(s), ms); }
function peekHide(s){
  if(!s.open) return;
  s.open=false; s.closing=true; s.el.classList.remove('open');
  Z.tone(620,0.09,'sine',0.07,0); Z.tone(440,0.12,'sine',0.06,0.07);
  PK.T.later(()=>{ s.closing=false; assignPeek(s); if(!PK.spots.some(x=>x.open)) peekPrompt(null); }, 620);
}
function peekFinish(){ PK.T.clear(); PK.done=true; Z.complete('peek'); }
function peekArmIdle(){ PK.T.cancel(PK.idleT); PK.idleN=0; if(!PK.done) PK.idleT=PK.T.later(peekIdle, 6000); }
function peekIdle(){
  if(!PK.active || PK.done) return;
  const closed=PK.spots.filter(s=>!s.open && !s.closing);
  if(closed.length){
    const fresh=closed.filter(s=>!s.seen); const s=rnd(fresh.length?fresh:closed);
    retrigger(s.el,'hint'); retrigger(s.el.querySelector('.pk-wob'),'wig'); rustle();
    if(PK.idleN<3) PK.T.later(()=>giggle(true), 380);
    PK.T.cancel(s.hintT); s.hintT=PK.T.later(()=>s.el.classList.remove('hint'), 1500);
  }
  PK.idleN++; if(PK.idleN<8) PK.idleT=PK.T.later(peekIdle, 6000);
}
function peekStart(){
  peekStop(true); PK.active=true;
  pkScreen.addEventListener('pointerdown', peekDown, {passive:false});
  peekBuild(); Z.show('peek');
}
function peekStop(quiet){
  PK.active=false; PK.T.clear(); PK.idleT=null;
  pkScreen.removeEventListener('pointerdown', peekDown, {passive:false});
  PK.spots.forEach(s=>{ s.open=false; s.closing=false; s.hideT=null; s.hintT=null; });
  if(!quiet) killBus();
}

Z.registerMode({ id:'peek', label:'Peekaboo', ico:'🙈', group:'play', color:'linear-gradient(160deg,#9BE38A,#4DB36A)',
  start:peekStart, stop:()=>peekStop(false), again:peekStart });

/* =====================================================================
   MODE B — WHO SAYS MOO?
   ===================================================================== */
const SD = { T:Timers(), active:false, listened:false, phase:'listen', taps:0, gate:false, round:0, total:5,
             target:null, prevKey:null, lock:false, wrongRec:false, seq:[], hintT:null, toQuiz:false };

const sdScreen = Z.registerScreen('sounds', `
  <div class="snd-top"><div class="snd-pad"></div><div class="prompt snd-prompt"></div>
    <button class="iconbtn snd-say off" aria-label="Hear it again">🔊</button></div>
  <div class="stars snd-stars"></div>
  <div class="snd-cards"></div>
  <button class="snd-go off" aria-label="Play the guessing game">▶</button>
  <div class="snd-hint">👇</div>`);
const sdPrompt=sdScreen.querySelector('.snd-prompt'), sdStars=sdScreen.querySelector('.snd-stars'), sdCards=sdScreen.querySelector('.snd-cards'),
      sdSay=sdScreen.querySelector('.snd-say'), sdGo=sdScreen.querySelector('.snd-go'), sdHint=sdScreen.querySelector('.snd-hint');

function animalPool(){
  let items=[]; try{ const t=(Z.themes()||[]).find(x=>x.id==='animals'); if(t) items=t.items.filter(it=>SOUNDS[it.key]); }catch(e){}
  if(!items.length) items=Object.keys(SOUNDS).map(k=>Z.item(k)).filter(Boolean);
  return items;
}
function animalsMastery(){ try{ const m=Z.model(); return (m && m.themes && m.themes.animals && m.themes.animals.mastery) || 0; }catch(e){ return 0; } }
function seqLater(fn, ms){ const id=SD.T.later(fn, ms); SD.seq.push(id); return id; }
function seqCancel(){ SD.seq.forEach(id=>SD.T.cancel(id)); SD.seq=[]; }
function playSound(it){ const s=it && SOUNDS[it.key]; if(!s) return;
  Z.sayKey(s.key, s.text); animalFx(it.key); retrigger(sdSay,'ring'); }
function sdHideHint(){ SD.T.cancel(SD.hintT); SD.hintT=null; sdHint.classList.remove('on'); }
function sdRender(items, withWord){
  sdCards.className='snd-cards n'+items.length; sdCards.innerHTML='';
  items.forEach(it=>{ const c=document.createElement('button'); c.className='card'; c.dataset.k=it.key;
    let face=''; try{ face=Z.cardFace(it, withWord); }catch(e){ face=`<div class="emoji">${it.e||'❓'}</div>`; }
    c.innerHTML = face + (withWord ? `<div class="snd-bub">${(SOUNDS[it.key]||{}).text||''}!</div>` : '');
    c._it=it; sdCards.appendChild(c); });
}
/* ---- phase 1: Listen ---- */
function sdListen(){
  SD.phase='listen'; SD.taps=0; SD.gate=false; SD.toQuiz=false; seqCancel(); sdHideHint();
  sdStars.style.visibility='hidden'; sdSay.classList.add('off'); sdGo.classList.remove('off','ready');
  sdPrompt.innerHTML='Tap an animal! 👂';
  const pool=animalPool(); let pick=[]; try{ pick=Z.smartPick(pool, Math.min(4,pool.length))||[]; }catch(e){ pick=shuffle(pool).slice(0,4); }
  sdRender(pick, true);
}
function sdListenTap(card){
  const it=card._it; if(!it || SD.gate) return;
  SD.gate=true; SD.T.later(()=>{ SD.gate=false; }, 220);           // mash guard
  seqCancel();
  sdCards.querySelectorAll('.snd-bub.on').forEach(b=>b.classList.remove('on'));
  retrigger(card,'pop'); Z.pop(); Z.sayItem(it); Z.unit('sounds', it.key);
  seqLater(()=>{ playSound(it); const b=card.querySelector('.snd-bub'); if(b) b.classList.add('on');
    seqLater(()=>{ if(b) b.classList.remove('on'); }, 1700); }, 850);
  SD.taps++;
  if(SD.taps>=3) sdGo.classList.add('ready');
  if(SD.taps>=6 && !SD.toQuiz){ SD.toQuiz=true; SD.toQuizT=SD.T.later(()=>sdQuiz(), 2500); }
}
/* ---- phase 2: Who says…? ---- */
function sdQuiz(){
  SD.listened=true; SD.phase='quiz'; SD.round=0; SD.prevKey=null; SD.toQuiz=false; SD.T.cancel(SD.toQuizT); SD.toQuizT=null; seqCancel();
  sdGo.classList.add('off'); sdGo.classList.remove('ready'); sdSay.classList.remove('off'); sdStars.style.visibility='';
  sdRenderStars(); sdNext();
}
function sdRenderStars(){ sdStars.innerHTML=''; for(let i=0;i<SD.total;i++){ const s=document.createElement('span');
  s.className='star'+(i<SD.round?' lit':''); s.textContent='⭐'; sdStars.appendChild(s); } }
function sdNext(){
  SD.lock=false; SD.wrongRec=false; seqCancel(); sdHideHint();
  const pool=animalPool(); if(pool.length<2){ sdPrompt.textContent='🐮'; return; }
  const cands=pool.filter(it=>it.key!==SD.prevKey);
  let t=null; try{ t=(Z.smartPick(cands, Math.min(3,cands.length))||[])[0]; }catch(e){}
  t=t||rnd(cands); SD.target=t; SD.prevKey=t.key;
  const n=Math.min(animalsMastery()>0.5 ? 3 : 2, pool.length);
  const opts=shuffle([t].concat(shuffle(pool.filter(it=>it.key!==t.key)).slice(0,n-1)));
  sdPrompt.innerHTML=`🔊 Who says <b>${SOUNDS[t.key].text.toLowerCase()}</b>?`;
  sdRender(opts, false);
  sdAsk(400);
  SD.hintT=SD.T.later(sdShowHint, 6500);
}
function sdAsk(delay){ seqCancel();
  seqLater(()=>Z.sayKey('sounds-whosays','Who says'), delay);
  seqLater(()=>playSound(SD.target), delay+1000); }          // ≥700ms after "Who says"
function sdShowHint(){
  if(!SD.active || SD.phase!=='quiz' || SD.lock) return;
  const card=[...sdCards.children].find(c=>c._it===SD.target); if(!card) return;
  const r=card.getBoundingClientRect();
  sdHint.style.left=(r.left+r.width/2-42)+'px'; sdHint.style.top=(r.top+Math.max(4,r.height*0.04))+'px';
  sdHint.classList.add('on'); seqCancel(); seqLater(()=>playSound(SD.target), 200);
}
function sdQuizTap(card){
  const it=card._it; if(!it || SD.lock) return;
  if(it===SD.target){
    SD.lock=true; sdHideHint(); seqCancel();
    card.classList.add('right'); Z.chime(); try{ Z.sparkleAt(card); }catch(e){}
    [...sdCards.children].forEach(x=>{ if(x!==card) x.classList.add('dim'); });
    Z.sayItem(it); seqLater(()=>playSound(it), 900);            // name, then its sound again
    Z.answer(it.theme||'animals', true); Z.unit('sounds', it.key);
    SD.round++; sdRenderStars();
    if(SD.round>=SD.total) SD.T.later(sdFinish, 2300); else SD.T.later(sdNext, 2500);
  } else {
    retrigger(card,'wrong'); boop();
    if(!SD.wrongRec){ SD.wrongRec=true; Z.answer(SD.target.theme||'animals', false); }   // at most ONE wrong per round
    seqCancel(); seqLater(()=>playSound(SD.target), 700);      // ≥700ms after any "Who says"
  }
}
function sdFinish(){ SD.T.clear(); SD.seq=[]; sdHideHint(); Z.complete('sounds'); }
function sdDown(e){
  if(!SD.active) return;
  const t=e.target; if(!t || !t.closest) return;
  if(t.closest('.snd-go')){ e.preventDefault(); if(SD.phase==='listen'){ Z.chime(); sdQuiz(); } return; }
  if(t.closest('.snd-say')){ e.preventDefault(); if(SD.phase==='quiz' && SD.target && !SD.lock){ Z.pop(); sdAsk(80); } return; }
  const card=t.closest('.card'); if(!card || !sdCards.contains(card)) return;
  e.preventDefault();
  if(SD.phase==='listen') sdListenTap(card); else sdQuizTap(card);
}
function sdStart(){
  sdStop(true); SD.active=true;
  sdScreen.addEventListener('pointerdown', sdDown, {passive:false});
  if(SD.listened) sdQuiz(); else sdListen();
  Z.show('sounds');
}
function sdStop(quiet){
  SD.active=false; SD.T.clear(); SD.seq=[]; SD.hintT=null; SD.lock=false; SD.gate=false; SD.toQuiz=false;
  sdHint.classList.remove('on');
  sdScreen.removeEventListener('pointerdown', sdDown, {passive:false});
  if(!quiet) killBus();
}

Z.registerMode({ id:'sounds', label:'Who Says Moo?', ico:'🐮', group:'think', color:'linear-gradient(160deg,#FFB3C7,#F07AA0)',
  start:sdStart, stop:()=>sdStop(false), again:sdStart });

})();
