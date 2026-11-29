/* =====================================================================
   js/hands.js — "Little Hands" for Zayn's Play & Learn (v3)
     • Shape Sorter  — mode 'sorter', screen #sorter
     • Feed Me!      — mode 'feed',   screen #feed
   Built for an 18–24-month-old: TAP is the primary path (tap a piece, then
   its hole · tap a food and it flies into the mouth); dragging is a bonus.
   No fail states — a wrong try is a gentle boing and the piece floats home.
   Plugs in ONLY through window.ZApp
   (contract: docs/superpowers/specs/2026-11-29-zayn-v3-big-kid.md).
   ===================================================================== */
(function(){
  'use strict';
  var Z = window.ZApp;
  if(!Z || typeof Z.registerScreen!=='function' || typeof Z.registerMode!=='function') return;

  /* ------------------------------------------------------------------
     small helpers
     ------------------------------------------------------------------ */
  const reduced = () => { try{ return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){ return false; } };
  const D = ms => reduced() ? Math.min(ms, 90) : ms;          // animation length (reduced motion → near-instant)
  const rnd = (a,b) => a + Math.random()*(b-a);
  const pickOne = a => a[Math.floor(Math.random()*a.length)];
  function mix(a){ try{ const r=Z.shuffle(a); if(Array.isArray(r)) return r; }catch(e){}
    const b=a.slice(); for(let i=b.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [b[i],b[j]]=[b[j],b[i]]; } return b; }
  function choose(items, n){ let out=[]; try{ out=(Z.smartPick(items, n)||[]).filter(x=>items.includes(x)); }catch(e){ out=[]; }
    mix(items).forEach(it=>{ if(out.length<n && !out.includes(it)) out.push(it); }); return out.slice(0,n); }
  function rectC(el){ const r=el.getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height, r}; }
  function retrigger(el, cls){ if(!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  // retrigger a one-shot CSS animation class and take it off again afterwards, so state classes never pile up
  function flash(life, el, cls, ms){ if(!el) return; retrigger(el, cls); if(life) life.later(()=>el.classList.remove(cls), ms); }
  function mastery(themeId){ try{ const m=Z.model(); const t=m && m.themes && m.themes[themeId];
    return (t && typeof t.mastery==='number') ? t.mastery : 0; }catch(e){ return 0; } }
  function shade(hex, p){ const m=/^#?([0-9a-f]{6})$/i.exec(hex||''); if(!m) return hex;
    const n=parseInt(m[1],16), t=p<0?0:255, a=Math.abs(p);
    const c=[n>>16&255, n>>8&255, n&255].map(v=>Math.round(v+(t-v)*a));
    return '#'+((1<<24)|(c[0]<<16)|(c[1]<<8)|c[2]).toString(16).slice(1); }
  function safe(fn){ return function(){ try{ return fn.apply(this, arguments); }catch(e){ try{ console.warn('[hands]', e); }catch(_){} } }; }

  /* one "life" per running set: every timer / animation / listener is
     registered here so stop() can tear the whole set down in one call */
  function makeLife(){
    const timers=new Set(), anims=new Set(), offs=[];
    return {
      later(fn, ms){ const t=setTimeout(()=>{ timers.delete(t); safe(fn)(); }, Math.max(0, ms|0)); timers.add(t); return t; },
      cancel(t){ if(t){ clearTimeout(t); timers.delete(t); } },
      anim(el, kf, opts){ if(!el || typeof el.animate!=='function') return null;
        try{ const a=el.animate(kf, opts); anims.add(a); a.onfinish=()=>anims.delete(a); a.oncancel=()=>anims.delete(a); return a; }catch(e){ return null; } },
      listen(target, ev, fn, opt){ if(!target) return; const h=safe(fn); target.addEventListener(ev, h, opt);
        offs.push(()=>target.removeEventListener(ev, h, opt)); },
      clear(){ timers.forEach(clearTimeout); timers.clear();
        anims.forEach(a=>{ try{ a.cancel(); }catch(e){} }); anims.clear();
        offs.splice(0).forEach(f=>{ try{ f(); }catch(e){} }); },
    };
  }

  /* speech queue — speaking cancels the previous utterance, so every line
     we say is given its own slot, at least ~800 ms after the last one */
  const voice = { next:0, spoke:0, timers:new Set() };
  function say(fn, gap){
    const now=Date.now(), at=Math.max(now, voice.next); voice.next=at+(gap||800);
    const t=setTimeout(()=>{ voice.timers.delete(t); voice.spoke=Date.now(); safe(fn)(); }, at-now);
    voice.timers.add(t);
  }
  function hush(){ voice.timers.forEach(clearTimeout); voice.timers.clear(); voice.next=voice.spoke+800; }
  const sayIt = (it, gap) => { if(it) say(()=>Z.sayItem(it), gap||950); };
  const sayK  = (key, text, gap) => say(()=>Z.sayKey(key, text), gap||850);

  /* ------------------------------------------------------------------
     sound effects (WebAudio via ZApp.tone — no files; volumes ≤ 0.2)
     ------------------------------------------------------------------ */
  const T = (f,d,type,v,w) => { try{ Z.tone(f, d, type, Math.min(v, 0.2), w||0); }catch(e){} };
  const sfx = {
    thunk(){ T(900,.03,'triangle',.06,0); T(170,.10,'sine',.2,0); T(112,.16,'sine',.2,.035); T(74,.24,'sine',.18,.075); },
    boing(soft){ const v=soft?.08:.12; [240,410,290,370,310,345].forEach((f,i)=>T(f,.09,'sine',v,i*.045)); },
    lift(){ T(560,.07,'triangle',.12,0); T(840,.09,'triangle',.11,.05); },
    knock(){ T(390,.05,'triangle',.14,0); T(300,.06,'triangle',.12,.08); },
    whoosh(){ T(430,.08,'triangle',.07,0); T(620,.08,'triangle',.07,.05); T(860,.10,'triangle',.06,.10); },
    crunch(at){ T(118,.06,'sine',.12,at); for(let i=0;i<5;i++) T(170+Math.random()*320,.03,'square',.045,at+i*.028+Math.random()*.01); },
    munch(){ sfx.crunch(0); sfx.crunch(.3); sfx.crunch(.6); },
    gulp(){ [0,.32].forEach(t=>{ T(330,.08,'sine',.16,t); T(215,.11,'sine',.16,t+.07); }); },
    rumble(){ T(70,.22,'sawtooth',.05,0); T(58,.26,'sawtooth',.05,.17); T(76,.2,'sawtooth',.04,.38); },
    sparkle(){ [784,988,1175].forEach((f,i)=>T(f,.12,'triangle',.09,i*.06)); },
    pop(){ try{ Z.pop(); }catch(e){} },
  };

  /* ------------------------------------------------------------------
     styles — injected once, every selector scoped to #sorter / #feed
     ------------------------------------------------------------------ */
  const CSS = `
/* shared */
#sorter .hx-say,#feed .hx-say{position:absolute;top:max(16px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));z-index:20}
#sorter button,#feed button{outline:none;-webkit-appearance:none;appearance:none;font:inherit;color:inherit}

/* ===== SHAPE SORTER ===== */
#sorter{--hs:clamp(160px,27vmin,240px);overflow:hidden}
#sorter .hs-stage{position:relative;z-index:2;flex:1;min-height:0;display:grid;
  grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:clamp(16px,2.6vw,34px);padding:60px 4px 4px}
#sorter .hs-boxwrap{position:relative;z-index:2;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0}
#sorter .hs-box{position:relative;display:flex;flex-direction:column;align-items:center;max-width:100%;
  padding:clamp(28px,4.2vmin,46px);border-radius:54px;margin-bottom:26px;
  background:
    radial-gradient(120% 80% at 30% 0%,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),
    repeating-linear-gradient(174deg,rgba(150,85,30,0) 0 26px,rgba(150,85,30,.07) 26px 28px,rgba(150,85,30,0) 28px 58px),
    linear-gradient(180deg,#F8D3A0 0%,#EEBB78 52%,#E3A862 100%);
  box-shadow:0 24px 0 #C4843F,0 24px 0 1px rgba(150,90,30,.35),0 40px 46px rgba(120,80,30,.30),
    inset 0 4px 0 rgba(255,255,255,.65),inset 0 -10px 22px rgba(150,90,30,.18)}
#sorter .hs-box.in{animation:hs-boxin .7s var(--spring) backwards}
#sorter .hs-box.bump{animation:hs-bump .34s ease}
#sorter .hs-box.dance{animation:hs-dance .9s ease-in-out}
#sorter .hs-peg{position:absolute;width:18px;height:18px;border-radius:50%;
  background:radial-gradient(circle at 35% 30%,#FFF3DC 0,#E6B57A 45%,#B87635 100%);box-shadow:0 2px 0 rgba(140,80,25,.35)}
#sorter .hs-peg.p1{top:16px;left:16px}#sorter .hs-peg.p2{top:16px;right:16px}
#sorter .hs-peg.p3{bottom:16px;left:16px}#sorter .hs-peg.p4{bottom:16px;right:16px}
#sorter .hs-holes{display:flex;flex-wrap:wrap;justify-content:center;align-content:center;gap:clamp(16px,2.8vmin,30px)}
#sorter .hs-hole{position:relative;width:var(--hs);height:var(--hs);border:none;background:none;padding:0;cursor:pointer;
  border-radius:30%;touch-action:none}
#sorter .hs-hole.in{animation:hs-in .6s var(--spring) var(--d,0s) backwards}
#sorter .hs-hole svg{width:100%;height:100%;display:block;overflow:visible;transition:transform .25s var(--spring),filter .2s}
#sorter .hs-hole.hover svg{transform:scale(1.07);filter:drop-shadow(0 0 12px rgba(255,255,255,.95))}
#sorter .hs-hole.hint svg{animation:hs-glow 1.6s ease-in-out}
#sorter .hs-hole.no{animation:hs-no .5s ease}
#sorter .hs-hole.boop svg{animation:hs-boop .45s var(--spring)}
#sorter .hh-fill{opacity:0;transform:scale(.55);transform-box:fill-box;transform-origin:50% 50%;
  transition:opacity .15s ease,transform .5s var(--spring)}
#sorter .hs-hole.filled .hh-fill{opacity:1;transform:scale(1)}
#sorter .hs-tray{position:relative;z-index:3;min-width:0;min-height:0;border-radius:48px;
  background:linear-gradient(170deg,rgba(255,255,255,.82),rgba(255,244,226,.86));
  box-shadow:inset 0 8px 18px rgba(120,90,40,.13),inset 0 -3px 0 rgba(255,255,255,.8),0 2px 0 rgba(255,255,255,.7);
  outline:3px dashed rgba(214,170,112,.42);outline-offset:-14px}
#sorter .hs-piece{position:absolute;left:0;top:0;width:calc(var(--hs)*.96);height:calc(var(--hs)*.96);
  cursor:grab;touch-action:none;will-change:transform;z-index:1}
#sorter .hs-pc{width:100%;height:100%;filter:drop-shadow(0 10px 9px rgba(120,90,40,.26));
  transition:transform .25s var(--spring),filter .2s}
#sorter .hs-piece.in .hs-pc{animation:hs-in .6s var(--spring) var(--d,0s) backwards}
#sorter .hs-pc svg{width:100%;height:100%;display:block;overflow:visible}
#sorter .hs-piece.hop .hs-pc{animation:hs-hop .7s var(--spring)}
#sorter .hs-piece.sel{z-index:6}
#sorter .hs-piece::before{content:"";position:absolute;inset:-12%;border-radius:50%;pointer-events:none;opacity:0;transform:scale(.6);
  background:radial-gradient(closest-side,rgba(255,236,150,.95),rgba(255,214,90,.55) 55%,rgba(255,214,90,0));
  transition:opacity .2s ease,transform .35s var(--spring)}
#sorter .hs-piece.sel::before{opacity:1;transform:scale(1)}
#sorter .hs-piece.sel .hs-pc{transform:translateY(-14px) scale(1.1);animation:hs-wig 1.2s ease-in-out infinite;
  filter:drop-shadow(0 24px 16px rgba(120,90,40,.28))}
#sorter .hs-piece.drag{z-index:10;cursor:grabbing}
#sorter .hs-piece.drag .hs-pc{transform:scale(1.1);filter:drop-shadow(0 26px 18px rgba(120,90,40,.3))}
#sorter .hs-piece.seat{z-index:8;pointer-events:none}
@keyframes hs-in{0%{opacity:0;transform:scale(.4) translateY(30px)}100%{opacity:1;transform:none}}
@keyframes hs-boxin{0%{opacity:0;transform:translateY(40px) scale(.9)}100%{opacity:1;transform:none}}
@keyframes hs-bump{0%,100%{transform:none}35%{transform:translateY(6px) scale(1.012,.985)}70%{transform:translateY(-2px)}}
@keyframes hs-dance{0%,100%{transform:none}20%{transform:rotate(-3deg) translateY(-8px)}40%{transform:rotate(3deg)}
  60%{transform:rotate(-2deg) translateY(-6px)}80%{transform:rotate(1.5deg)}}
@keyframes hs-hop{0%,100%{transform:none}35%{transform:translateY(-26px) scale(1.06)}60%{transform:translateY(0) scale(1.04,.95)}}
@keyframes hs-wig{0%,100%{transform:translateY(-16px) scale(1.1) rotate(-5deg)}50%{transform:translateY(-16px) scale(1.1) rotate(5deg)}}
@keyframes hs-no{0%,100%{transform:none}20%{transform:translateX(-12px) rotate(-3deg)}45%{transform:translateX(10px) rotate(3deg)}
  70%{transform:translateX(-6px)}85%{transform:translateX(4px)}}
@keyframes hs-glow{0%,100%{filter:none;transform:none}
  30%,70%{filter:drop-shadow(0 0 10px #fff) drop-shadow(0 0 22px rgba(255,214,90,.95));transform:scale(1.08)}}
@keyframes hs-boop{0%,100%{transform:none}40%{transform:scale(1.1)}}
@media (orientation:portrait){
  #sorter .hs-stage{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);padding-top:72px;gap:clamp(22px,3vh,40px)}
}

/* ===== FEED ME! ===== */
#feed{--as:min(52vh,44vw);overflow:hidden}
#feed .hf-stage{position:relative;z-index:2;flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) auto;
  align-items:center;gap:clamp(12px,2.4vw,30px);padding:64px 4px 4px}
#feed .hf-scene{position:relative;display:grid;place-items:center;min-width:0;min-height:0;height:100%}
#feed .hf-animal{position:relative;width:var(--as);height:var(--as);border:none;background:none;padding:0;cursor:pointer;
  transition:transform .3s var(--spring);touch-action:none}
#feed .hf-animal.open{transform:scale(1.04)}
#feed .hf-glow{position:absolute;inset:-20%;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle,rgba(255,255,255,.96) 0,rgba(255,250,238,.72) 38%,rgba(255,255,255,0) 68%)}
#feed .hf-ground{position:absolute;left:16%;right:16%;bottom:-3%;height:11%;border-radius:50%;pointer-events:none;
  background:radial-gradient(closest-side,rgba(120,90,40,.26),rgba(120,90,40,0))}
#feed .hf-face{position:absolute;inset:0;font-size:calc(var(--as)*.86);transform-origin:50% 80%;
  animation:hf-bob 3.4s ease-in-out infinite;pointer-events:none}
#feed .hf-emoji{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:1em;line-height:1;
  font-family:"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;
  filter:drop-shadow(0 16px 18px rgba(120,90,40,.22))}
#feed .hf-mouth{position:absolute;left:calc(50% + var(--mx,0)*1em);top:calc(50% + var(--my,.2)*1em);
  width:calc(var(--mw,.24)*1em);height:calc(var(--mw,.24)*.8em);transform:translate(-50%,-50%) scale(0);
  border-radius:50% 50% 47% 47%/42% 42% 58% 58%;overflow:hidden;
  background:radial-gradient(ellipse at 50% 28%,#86283A 0,#4C0F1C 72%);
  box-shadow:inset 0 .02em 0 rgba(0,0,0,.35),0 0 0 .012em #5B1A22;transition:transform .2s var(--spring)}
#feed .hf-mouth i{position:absolute;left:16%;right:16%;bottom:-14%;height:56%;border-radius:50% 50% 38% 38%;background:#FF8EA2;
  box-shadow:inset 0 .01em 0 rgba(255,255,255,.4)}
#feed .hf-animal.open .hf-mouth{transform:translate(-50%,-50%) scale(1)}
#feed .hf-cheek{position:absolute;top:calc(50% + var(--my,.2)*1em - .03em);width:.2em;height:.17em;border-radius:50%;
  background:radial-gradient(closest-side,rgba(255,112,138,.6),rgba(255,112,138,0));opacity:0;
  transform:translate(-50%,-50%) scale(.4);transition:opacity .2s,transform .3s var(--spring)}
#feed .hf-cheek.l{left:calc(50% + var(--mx,0)*1em - var(--cw,.25)*1em)}
#feed .hf-cheek.r{left:calc(50% + var(--mx,0)*1em + var(--cw,.25)*1em)}
#feed .hf-animal.enter .hf-face{animation:hf-enter .85s var(--spring) backwards}
#feed .hf-animal.happy .hf-face{animation:hf-happy .65s var(--spring)}
#feed .hf-animal.no .hf-face{animation:hf-no .8s ease-in-out}
#feed .hf-animal.chew .hf-face{animation:hf-chewf .3s ease-in-out 3}
#feed .hf-animal.chew .hf-mouth{animation:hf-chewm .3s ease-in-out 3}
#feed .hf-animal.chew .hf-cheek{opacity:1;transform:translate(-50%,-50%) scale(1.15)}
#feed .hf-think{position:absolute;z-index:3;left:calc(50% + var(--as)*.30);top:calc(50% - var(--as)*.78);
  width:max(130px,calc(var(--as)*.42));height:max(130px,calc(var(--as)*.42));border:none;background:none;padding:0;cursor:pointer;
  opacity:0;transform:scale(.3);transform-origin:0% 100%;transition:opacity .3s,transform .55s var(--spring);touch-action:none}
#feed .hf-think.show{opacity:1;transform:none}
#feed .hf-think.pop .hf-cloud{animation:hf-cloudpop .6s var(--spring)}
#feed .hf-cloud{position:absolute;inset:0;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:radial-gradient(circle at 40% 30%,#fff 0,#FFFBF3 70%,#F6EEDD 100%);box-shadow:var(--shadow-sm),var(--lip)}
#feed .hf-want{font-size:calc(max(130px,calc(var(--as)*.42))*.48);line-height:1;filter:drop-shadow(0 4px 5px rgba(120,90,40,.18))}
#feed .hf-mmm{font-family:var(--font-d);font-weight:700;font-size:clamp(15px,1.8vmin,20px);color:#B07A3A;margin-top:2px}
#feed .hf-dot{position:absolute;border-radius:50%;background:#FFFBF3;box-shadow:var(--shadow-sm),var(--lip)}
#feed .hf-dot.d1{width:30px;height:30px;left:-8px;bottom:-6px}
#feed .hf-dot.d2{width:16px;height:16px;left:-30px;bottom:-30px}
#feed .hf-tray{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:clamp(12px,2vh,20px);
  padding:clamp(14px,2.2vh,22px);border-radius:46px;align-self:center;
  background:linear-gradient(170deg,rgba(255,255,255,.9),rgba(255,246,232,.92));box-shadow:var(--shadow-sm),var(--lip)}
#feed .hf-plate{--ps:clamp(124px,16.5vmin,160px);position:relative;width:var(--ps);height:var(--ps);border:none;border-radius:50%;
  padding:0;cursor:pointer;display:grid;place-items:center;touch-action:none;
  background:radial-gradient(circle at 50% 46%,#fff 0 50%,#EFE4D0 51% 55%,#FFFDF8 56% 100%);
  box-shadow:0 8px 16px rgba(120,90,40,.16),inset 0 -6px 10px rgba(120,90,40,.08),inset 0 3px 0 rgba(255,255,255,.9);
  transition:transform .18s var(--spring)}
#feed .hf-plate:active{transform:scale(.94)}
#feed .hf-food{font-size:calc(var(--ps)*.58);line-height:1;filter:drop-shadow(0 6px 6px rgba(120,90,40,.2));display:block}
#feed .hf-food.in{animation:hf-foodin .55s var(--spring) var(--d,0s) backwards}
#feed .hf-food.hop{animation:hf-foodhop .7s var(--spring)}
#feed .hf-food.jig{animation:hf-jig .4s ease}
#feed .hf-food.land{animation:hf-land .4s var(--spring)}
#feed .hf-fx{position:absolute;inset:0;z-index:15;pointer-events:none;overflow:hidden}
#feed .hf-fly{position:absolute;left:0;top:0;line-height:1;will-change:transform;filter:drop-shadow(0 12px 10px rgba(120,90,40,.25))}
#feed .hf-crumb{position:absolute;left:0;top:0;border-radius:35%;will-change:transform,opacity}
#feed .hf-prog{position:absolute;z-index:6;top:max(18px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);
  display:flex;gap:8px;padding:8px 12px;border-radius:999px;background:var(--surface);box-shadow:var(--shadow-sm),var(--lip)}
#feed .hf-slot{width:44px;height:44px;border-radius:50%;background:#F4EBDC;box-shadow:inset 0 3px 6px rgba(120,90,40,.15);
  display:grid;place-items:center;font-size:28px;line-height:1}
#feed .hf-slot.full{background:#FFF6E2;box-shadow:inset 0 0 0 3px #FFD36B}
#feed .hf-slot.pop{animation:hf-slotpop .55s var(--spring)}
@keyframes hf-bob{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-1.6%) rotate(1.5deg)}}
@keyframes hf-enter{0%{opacity:0;transform:scale(.2) rotate(-18deg)}100%{opacity:1;transform:none}}
@keyframes hf-happy{0%,100%{transform:none}40%{transform:translateY(-7%) scale(1.06)}70%{transform:translateY(0) scale(1.03,.97)}}
@keyframes hf-no{0%,100%{transform:none}18%{transform:rotate(-11deg)}40%{transform:rotate(10deg)}62%{transform:rotate(-7deg)}82%{transform:rotate(4deg)}}
@keyframes hf-chewf{0%,100%{transform:none}50%{transform:scale(1.05,.94)}}
@keyframes hf-chewm{0%,100%{transform:translate(-50%,-50%) scale(.85,.6)}50%{transform:translate(-50%,-50%) scale(.95,.12)}}
@keyframes hf-cloudpop{0%{transform:scale(.6)}60%{transform:scale(1.08)}100%{transform:none}}
@keyframes hf-foodin{0%{opacity:0;transform:scale(.2) rotate(-25deg)}100%{opacity:1;transform:none}}
@keyframes hf-foodhop{0%,100%{transform:none}35%{transform:translateY(-22%) scale(1.12)}65%{transform:scale(1.05,.95)}}
@keyframes hf-jig{0%,100%{transform:none}25%{transform:rotate(-12deg)}60%{transform:rotate(10deg)}}
@keyframes hf-land{0%{transform:scale(1.25)}100%{transform:none}}
@keyframes hf-slotpop{0%{transform:scale(.3)}100%{transform:none}}
@media (orientation:portrait){
  #feed{--as:min(42vh,70vw)}
  #feed .hf-stage{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;padding-top:84px}
  #feed .hf-tray{flex-direction:row;justify-self:center}
}
@media (prefers-color-scheme:dark){
  #sorter .hs-tray{background:linear-gradient(170deg,rgba(255,240,215,.16),rgba(255,240,215,.08));
    box-shadow:inset 0 8px 18px rgba(0,0,0,.25),0 1px 0 rgba(255,255,255,.12);outline-color:rgba(255,214,160,.3)}
  #feed .hf-glow{opacity:.4}
  #feed .hf-tray{background:linear-gradient(170deg,rgba(255,240,215,.18),rgba(255,240,215,.1));box-shadow:0 1px 0 rgba(255,255,255,.12)}
  #feed .hf-ground{background:radial-gradient(closest-side,rgba(0,0,0,.35),rgba(0,0,0,0))}
}
@media (prefers-reduced-motion:reduce){
  #sorter *,#feed *{animation:none!important}
  #feed .hf-animal.open .hf-mouth{transition:none}
}
`;
  function injectCSS(){ if(document.getElementById('hands-css')) return;
    const st=document.createElement('style'); st.id='hands-css'; st.textContent=CSS; document.head.appendChild(st); }

  /* ==================================================================
     SHAPE SORTER
     ================================================================== */
  const SHAPE_KEYS = ['circle','square','triangle','star','heart'];   // the five clearly different silhouettes
  const SHAPE_FALLBACK = {
    circle:  {w:'Circle',   fill:'#3B82E2', svg:'<circle cx="50" cy="50" r="42"/>'},
    square:  {w:'Square',   fill:'#E23B3B', svg:'<rect x="10" y="10" width="80" height="80" rx="10"/>'},
    triangle:{w:'Triangle', fill:'#3FAE5A', svg:'<polygon points="50,10 90,85 10,85"/>'},
    star:    {w:'Star',     fill:'#F4D03F', svg:'<polygon points="50,6 61.8,38 95,38 68.5,58.9 79.4,92 50,72.4 20.6,92 31.5,58.9 5,38 38.2,38"/>'},
    heart:   {w:'Heart',    fill:'#E86FB0', svg:'<path d="M50 86 C18 60 8 36 28 22 C40 14 50 24 50 32 C50 24 60 14 72 22 C92 36 82 60 50 86 Z"/>'},
  };
  function shapePool(){ return SHAPE_KEYS.map(k=>{ let it=null; try{ it=Z.item('shapes-'+k); }catch(e){}
    if(it && it.svg && it.fill) return it;
    return Object.assign({key:'shapes-'+k, shape:k, theme:'shapes'}, SHAPE_FALLBACK[k]); }); }

  let UID=0;
  // a chunky clay piece: darker "thickness" underneath, soft radial body, a glossy highlight
  function pieceSVG(it){ const id='hsg'+(++UID), c=it.fill||'#3B82E2';
    return '<svg viewBox="-8 -8 116 116" aria-hidden="true">'+
      `<defs><radialGradient id="${id}" cx="36%" cy="28%" r="78%"><stop offset="0" stop-color="${shade(c,.5)}"/>`+
      `<stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${shade(c,-.22)}"/></radialGradient>`+
      `<clipPath id="${id}c">${it.svg}</clipPath></defs>`+
      `<g fill="${shade(c,-.38)}" transform="translate(0 7)">${it.svg}</g>`+
      `<g fill="url(#${id})">${it.svg}</g>`+
      `<g clip-path="url(#${id}c)"><ellipse cx="40" cy="18" rx="36" ry="14" fill="#fff" opacity=".3"/></g>`+
      '</svg>'; }
  // a hole cut into the wooden lid: bevelled rim, shadowed pit, and (hidden) the seated piece
  function holeSVG(it){ const id='hsh'+(++UID), c=it.fill||'#3B82E2';
    return '<svg viewBox="-8 -8 116 116" aria-hidden="true">'+
      `<defs><clipPath id="${id}">${it.svg}</clipPath><radialGradient id="${id}g" cx="36%" cy="30%" r="80%">`+
      `<stop offset="0" stop-color="${shade(c,.45)}"/><stop offset=".6" stop-color="${c}"/><stop offset="1" stop-color="${shade(c,-.2)}"/></radialGradient></defs>`+
      `<g fill="#FFEBCB" opacity=".75" transform="translate(0 4)">${it.svg}</g>`+
      `<g fill="#A0632C" transform="translate(0 -1.8)">${it.svg}</g>`+
      `<g fill="#2B1A0F">${it.svg}</g>`+
      `<g clip-path="url(#${id})"><g fill="#4B2E1A" transform="translate(0 11)">${it.svg}</g></g>`+
      `<g class="hh-fill"><g clip-path="url(#${id})"><rect x="-8" y="-8" width="116" height="116" fill="${shade(c,-.5)}"/>`+
      `<g fill="url(#${id}g)" transform="translate(0 6)">${it.svg}</g></g></g>`+
      '</svg>'; }

  const S = { root:null, life:null, sets:0, holes:[], pieces:[], sel:null, done:true, idleN:0, idleT:0, selT:0, relayT:0 };
  const sq = sel => S.root ? S.root.querySelector(sel) : null;

  function sorterScreen(){
    S.root = Z.registerScreen('sorter',
      '<div class="hs-stage">'+
        '<div class="hs-boxwrap"><div class="hs-box">'+
          '<i class="hs-peg p1"></i><i class="hs-peg p2"></i><i class="hs-peg p3"></i><i class="hs-peg p4"></i>'+
          '<div class="hs-holes"></div></div></div>'+
        '<div class="hs-tray"></div>'+
      '</div>'+
      '<button class="iconbtn hx-say" type="button" aria-label="Say it again">🔊</button>');
  }

  function sorterStart(){
    sorterStop();
    S.life=makeLife(); S.done=false; S.sel=null; S.idleN=0;
    Z.show('sorter');
    const n = (S.sets>=1 || mastery('shapes')>0.5) ? 3 : 2;
    const chosen = choose(shapePool(), n);
    const holeOrder = mix(chosen);
    let pieceOrder = mix(chosen);
    if(n>1 && pieceOrder.every((it,i)=>it===holeOrder[i])) pieceOrder=pieceOrder.slice(1).concat(pieceOrder[0]);
    const box=sq('.hs-box'), holesEl=sq('.hs-holes'), tray=sq('.hs-tray');
    holesEl.innerHTML=''; tray.innerHTML='';
    box.classList.remove('bump','dance'); flash(S.life, box, 'in', 800);

    S.holes = holeOrder.map((it,i)=>{
      const b=document.createElement('button'); b.type='button'; b.className='hs-hole';
      const d=0.12+0.08*i; b.style.setProperty('--d', d+'s'); b.setAttribute('aria-label', it.w||'shape'); b.innerHTML=holeSVG(it);
      holesEl.appendChild(b); flash(S.life, b, 'in', d*1000+700);
      const h={it, el:b, filled:false};
      S.life.listen(b,'pointerdown',e=>{ e.preventDefault(); holeTap(h); });
      return h;
    });
    S.pieces = pieceOrder.map((it,i)=>{
      const el=document.createElement('div'); el.className='hs-piece'; el.setAttribute('role','button'); el.setAttribute('aria-label', it.w||'shape');
      const d=0.35+0.1*i; el.style.setProperty('--d', d.toFixed(2)+'s');
      el.innerHTML=`<div class="hs-pc">${pieceSVG(it)}</div>`;
      tray.appendChild(el); flash(S.life, el, 'in', d*1000+700);
      const p={it, el, rot:rnd(-14,14), jx:rnd(-1,1), jy:rnd(-1,1), x:0, y:0, done:false, wrong:false, dragging:false};
      bindPiece(p); return p;
    });
    layoutTray();

    S.life.listen(window,'resize',()=>{ S.life.cancel(S.relayT); S.relayT=S.life.later(layoutTray,140); });
    S.life.listen(sq('.hx-say'),'pointerdown',e=>{ e.preventDefault(); sorterSay(); });
    S.life.listen(box,'pointerdown',e=>{ if(e.target.closest('.hs-hole')) return; e.preventDefault(); boxKnock(); });
    S.life.listen(tray,'pointerdown',e=>{ if(e.target.closest('.hs-piece')) return; e.preventDefault(); trayTap(); });
    idle();
  }

  function sorterStop(){
    if(S.life){ S.life.clear(); S.life=null; }
    hush(); S.done=true; S.sel=null; S.holes=[]; S.pieces=[];
    const h=sq('.hs-holes'), t=sq('.hs-tray'); if(h) h.innerHTML=''; if(t) t.innerHTML='';
  }

  // scatter the pieces over the tray: one slot each along the tray's long side, zig-zagging across
  // the short side, plus a stable random jitter (so they look tossed in, never overlapping)
  function layoutTray(){
    const tray=sq('.hs-tray'); if(!tray || !S.pieces.length) return;
    const r=tray.getBoundingClientRect(); if(!r.width || !r.height) return;
    const n=S.pieces.length, pz=S.pieces[0].el.offsetWidth||160, horiz=r.width>=r.height*1.05, pad=12;
    const along=horiz? r.width : r.height, across=horiz? r.height : r.width, step=along/n;
    const roomA=Math.max(0,(step-pz)/2-pad)*.7, roomX=Math.max(0,(across-pz)/2-pad);
    S.pieces.forEach((p,i)=>{
      const zig = n>1 ? (i%2 ? 1 : -1) : 0;
      const a = step*(i+.5) + p.jx*roomA;
      const b = across/2 + (zig*.55 + p.jy*.35)*roomX;
      const cx=horiz? a : b, cy=horiz? b : a;
      p.x=Math.min(Math.max(pad, cx-pz/2), Math.max(pad, r.width-pz-pad));
      p.y=Math.min(Math.max(pad, cy-pz/2), Math.max(pad, r.height-pz-pad));
      p.el.style.left=p.x+'px'; p.el.style.top=p.y+'px';
      if(!p.done && !p.dragging) rest(p,false);
    });
  }
  function rest(p, spring){
    p.el.style.transition = spring ? `transform ${D(620)}ms var(--spring)` : 'none';
    p.el.style.transform = `translate(0px,0px) rotate(${p.rot.toFixed(1)}deg)`;
  }

  function bindPiece(p){
    const el=p.el; let st=null;
    S.life.listen(el,'pointerdown',e=>{
      if(S.done || p.done || st) return;
      e.preventDefault(); e.stopPropagation();
      try{ el.setPointerCapture(e.pointerId); }catch(_){}
      st={id:e.pointerId, x0:e.clientX, y0:e.clientY, drag:false}; idle();
    });
    S.life.listen(el,'pointermove',e=>{
      if(!st || e.pointerId!==st.id) return; e.preventDefault();
      const dx=e.clientX-st.x0, dy=e.clientY-st.y0;
      if(!st.drag){ if(Math.hypot(dx,dy)<12) return; st.drag=true; dragStart(p); }
      dragMove(p, dx, dy, e);
    });
    const end=(e, cancelled)=>{
      if(!st || e.pointerId!==st.id) return; e.preventDefault();
      const s=st; st=null; try{ el.releasePointerCapture(e.pointerId); }catch(_){}
      if(S.done || p.done) return;
      if(s.drag){ if(cancelled) dropMiss(p,true); else dragDrop(p, e); }
      else if(!cancelled) pieceTap(p);
    };
    S.life.listen(el,'pointerup',e=>end(e,false));
    S.life.listen(el,'pointercancel',e=>end(e,true));
  }

  function dragStart(p){
    if(S.sel) deselect();
    p.dragging=true; p.el.classList.remove('hop'); p.el.classList.add('drag'); p.el.style.transition='none'; sfx.lift();
  }
  function dragMove(p, dx, dy, e){
    p.el.style.transform=`translate(${dx}px,${dy}px) rotate(${(p.rot*.35).toFixed(1)}deg)`;
    const h=holeUnder(p, e); S.holes.forEach(x=>x.el.classList.toggle('hover', x===h));
  }
  // generous snap: the piece's centre within ~half a hole of the hole's centre (or the finger over the hole)
  function holeUnder(p, e){
    const pc=rectC(p.el); let best=null, bd=1e9;
    S.holes.forEach(h=>{ if(h.filled) return; const hc=rectC(h.el);
      const d=Math.hypot(pc.x-hc.x, pc.y-hc.y);
      const finger = e && Math.abs(e.clientX-hc.x)<hc.w*.5 && Math.abs(e.clientY-hc.y)<hc.h*.5;
      if((d<hc.w*.5 || finger) && d<bd){ bd=d; best=h; } });
    return best;
  }
  function dragDrop(p, e){
    p.dragging=false; p.el.classList.remove('drag');
    const h=holeUnder(p, e); S.holes.forEach(x=>x.el.classList.remove('hover'));
    if(!h) return dropMiss(p,true);
    if(h.it.key===p.it.key) return seat(p,h);
    wrongHole(p,h); dropMiss(p,false);
  }
  function dropMiss(p, soft){ p.dragging=false; p.el.classList.remove('drag'); S.holes.forEach(x=>x.el.classList.remove('hover'));
    rest(p,true); sfx.boing(soft); }

  function pieceTap(p){
    idle();
    if(S.sel===p){ sfx.pop(); hush(); sayIt(p.it); armSelHint(p); return; }
    if(S.sel) deselect();
    S.sel=p; p.el.classList.remove('hop'); p.el.classList.add('sel'); sfx.lift(); hush(); sayIt(p.it); armSelHint(p);
  }
  function deselect(){ if(!S.sel) return; S.sel.el.classList.remove('sel'); S.sel=null; if(S.life) S.life.cancel(S.selT); }
  function armSelHint(p){ S.life.cancel(S.selT); S.selT=S.life.later(()=>{ if(S.sel===p && !p.done) hintHole(p); }, 3200); }
  function hintHole(p){ const h=S.holes.find(x=>!x.filled && x.it.key===p.it.key); if(!h) return;
    flash(S.life, h.el, 'hint', 1700); }
  function hopPiece(p, delay){ S.life.later(()=>{ if(p.done || p.dragging || S.sel===p) return;
    flash(S.life, p.el, 'hop', 800); }, delay||0); }

  function holeTap(h){
    idle(); if(S.done){ flash(S.life, h.el, 'boop', 500); sfx.pop(); return; }
    if(h.filled){ flash(S.life, h.el, 'boop', 500); sfx.pop(); hush(); sayIt(h.it); try{ Z.sparkleAt(h.el); }catch(e){} return; }
    if(S.sel){ const p=S.sel; if(p.it.key===h.it.key) seat(p,h); else wrongHole(p,h); return; }
    // nothing lifted yet: the hole names itself and its piece hops — "me!"
    flash(S.life, h.el, 'boop', 500); sfx.pop(); hush(); sayIt(h.it);
    const p=S.pieces.find(x=>!x.done && x.it.key===h.it.key); if(p) hopPiece(p, 120);
  }
  function wrongHole(p, h){
    flash(S.life, h.el, 'no', 560); sfx.boing(false);
    if(!p.wrong){ p.wrong=true; Z.answer('shapes', false); }        // at most ONE miss per piece
    S.life.later(()=>hintHole(p), 650);
  }

  function seat(p, h){
    p.done=true; h.filled=true; if(S.sel===p) deselect(); p.dragging=false;
    p.el.classList.remove('drag','sel','hop'); p.el.classList.add('seat');
    S.holes.forEach(x=>x.el.classList.remove('hover','hint'));
    const tray=sq('.hs-tray').getBoundingClientRect(), pz=p.el.offsetWidth||160, hc=rectC(h.el);
    const tx=hc.x-(tray.left+p.x+pz/2), ty=hc.y-(tray.top+p.y+pz/2), s=(h.el.offsetWidth||hc.w)/pz;
    const t1=D(260), t2=D(170);
    p.el.style.transition=`transform ${t1}ms cubic-bezier(.2,.9,.3,1)`;
    p.el.style.transform=`translate(${tx}px,${ty}px) rotate(0deg) scale(${s.toFixed(3)})`;
    hush();
    S.life.later(()=>{
      p.el.style.transition=`transform ${t2}ms ease-in, opacity ${t2}ms ease-in`;
      p.el.style.transform=`translate(${tx}px,${ty+5}px) rotate(0deg) scale(${(s*.62).toFixed(3)})`; p.el.style.opacity='0';
    }, t1+30);
    S.life.later(()=>{
      sfx.thunk(); h.el.classList.add('filled'); flash(S.life, sq('.hs-box'), 'bump', 400);
      try{ Z.sparkleAt(h.el); }catch(e){}
      p.el.style.visibility='hidden';
      sayIt(h.it, 950);
      Z.unit('sorter', h.it.key); Z.answer('shapes', true);
      if(S.holes.every(x=>x.filled)) sorterFinish();
    }, t1+30+Math.round(t2*.85));
  }

  function sorterFinish(){
    S.done=true; S.sets++; S.life.cancel(S.idleT); S.life.cancel(S.selT);
    S.life.later(()=>{ flash(S.life, sq('.hs-box'), 'dance', 950); sfx.sparkle(); }, 600);
    const wait=Math.max(1400, voice.next-Date.now()+150);         // let the last shape name finish first
    S.life.later(()=>Z.complete('sorter'), wait);
  }

  function boxKnock(){ idle(); sfx.knock(); flash(S.life, sq('.hs-box'), 'bump', 400); }
  function trayTap(){ idle(); if(S.done){ sfx.pop(); return; }
    if(S.sel){ deselect(); sfx.pop(); return; }
    sfx.pop(); S.pieces.forEach((p,i)=>{ if(!p.done) hopPiece(p, i*90); }); }
  function sorterSay(){ idle(); sfx.pop(); if(S.done) return;
    const p=S.sel || S.pieces.find(x=>!x.done); if(!p) return;
    hush(); sayIt(p.it); if(p!==S.sel) hopPiece(p,0); hintHole(p); }

  // gentle nudge when he wanders off: the next piece hops and its hole glows (spoken only the first couple of times)
  function idle(){
    if(!S.life) return; S.life.cancel(S.idleT); if(S.done || S.idleN>=5) return;
    S.idleT=S.life.later(()=>{
      if(S.done) return; const p=S.sel || S.pieces.find(x=>!x.done); if(!p) return;
      if(p!==S.sel) hopPiece(p,0); hintHole(p); sfx.pop();
      if(S.idleN<2){ hush(); sayIt(p.it); }
      S.idleN++; idle();
    }, 9000);
  }

  /* ==================================================================
     FEED ME!
     ================================================================== */
  const GOAL = 5;
  // face emojis only (a body emoji can't be "fed" convincingly). mx/my/mw = mouth centre + width in em of the glyph
  const ANIMALS = [
    {k:'monkey', e:'🐵', w:'Monkey', mx:0,     my:.26, mw:.22, cw:.27},
    {k:'dog',    e:'🐶', w:'Dog',    mx:0,     my:.33, mw:.2,  cw:.25},
    {k:'cat',    e:'🐱', w:'Cat',    mx:0,     my:.27, mw:.16, cw:.27},
    {k:'lion',   e:'🦁', w:'Lion',   mx:0,     my:.25, mw:.18, cw:.24},
    {k:'cow',    e:'🐮', w:'Cow',    mx:0,     my:.33, mw:.22, cw:.3},
    {k:'horse',  e:'🐴', w:'Horse',  mx:-.21,  my:.27, mw:.16, cw:.13},
  ];
  const FOOD_KEYS = ['apple','banana','bread','egg','grapes','cheese','berry','carrot','cookie','orange','milk'];
  const FOOD_FALLBACK = {apple:['🍎','Apple'],banana:['🍌','Banana'],bread:['🍞','Bread'],egg:['🥚','Egg'],grapes:['🍇','Grapes'],
    cheese:['🧀','Cheese'],berry:['🍓','Berry'],carrot:['🥕','Carrot'],cookie:['🍪','Cookie'],orange:['🍊','Orange'],milk:['🥛','Milk']};
  const DRINKS = new Set(['food-milk','food-water']);
  const CRUMBS = {'food-apple':['#E53935','#FFE0B2','#FFF3E0'],'food-banana':['#FFE082','#FFF8E1','#F9D648'],'food-bread':['#D9A35E','#F3D9A4','#B97A3A'],
    'food-egg':['#FFFFFF','#FFD54F','#FFF3C4'],'food-grapes':['#8E44AD','#B784D4','#6C3483'],'food-cheese':['#FFD54F','#FFB300','#FFE9A0'],
    'food-berry':['#E53935','#FF8A80','#7CB342'],'food-carrot':['#FB8C00','#FFB74D','#66BB6A'],'food-cookie':['#C68642','#8D5A2B','#F1C98A'],
    'food-orange':['#FB8C00','#FFCC80','#FFA726'],'food-milk':['#FFFFFF','#E3F2FD','#F5F5F5']};
  function foodPool(){ return FOOD_KEYS.map(k=>{ let it=null; try{ it=Z.item('food-'+k); }catch(e){}
    if(it && it.e) return it; const f=FOOD_FALLBACK[k]; return {key:'food-'+k, e:f[0], w:f[1], theme:'food'}; }); }
  function animalItem(a){ let it=null; try{ it=Z.item('animals-'+a.k); }catch(e){} return it || {key:'animals-'+a.k, e:a.e, w:a.w}; }

  const F = { root:null, life:null, sets:0, level:1, animal:null, last:null, queue:[], plates:[], slots:[], fed:0,
              busy:false, want:null, shown:null, wrong:false, done:true, idleN:0, idleT:0, faceT:0 };
  const fq = sel => F.root ? F.root.querySelector(sel) : null;

  function feedScreen(){
    F.root = Z.registerScreen('feed',
      '<div class="hf-prog" aria-hidden="true"></div>'+
      '<div class="hf-stage">'+
        '<div class="hf-scene">'+
          '<button class="hf-animal" type="button" aria-label="Animal">'+
            '<span class="hf-glow"></span><span class="hf-ground"></span>'+
            '<span class="hf-face"><span class="hf-emoji"></span><span class="hf-cheek l"></span><span class="hf-cheek r"></span>'+
            '<span class="hf-mouth"><i></i></span></span>'+
          '</button>'+
          '<button class="hf-think" type="button" aria-label="What I want">'+
            '<i class="hf-dot d2"></i><i class="hf-dot d1"></i>'+
            '<span class="hf-cloud"><span class="hf-want"></span><span class="hf-mmm">Mmm?</span></span>'+
          '</button>'+
        '</div>'+
        '<div class="hf-tray"></div>'+
      '</div>'+
      '<div class="hf-fx"></div>'+
      '<button class="iconbtn hx-say" type="button" aria-label="Say it again">🔊</button>');
  }

  function nextAnimal(){
    if(!F.queue.length){ F.queue=mix(ANIMALS); if(F.last && F.queue[0]===F.last && F.queue.length>1) F.queue.push(F.queue.shift()); }
    const a=F.queue.shift(); F.last=a; return a;
  }

  function feedStart(){
    feedStop();
    F.life=makeLife(); F.done=false; F.busy=false; F.fed=0; F.wrong=false; F.idleN=0; F.want=null;
    F.level = (F.sets>=2 || mastery('food')>0.5) ? 2 : 1;
    Z.show('feed');

    const a=F.animal=nextAnimal(), face=fq('.hf-face'), btn=fq('.hf-animal');
    fq('.hf-emoji').textContent=a.e; btn.setAttribute('aria-label', a.w);
    face.style.setProperty('--mx', a.mx); face.style.setProperty('--my', a.my);
    face.style.setProperty('--mw', a.mw); face.style.setProperty('--cw', a.cw);
    faceAnim('enter', 900);

    const prog=fq('.hf-prog'); prog.innerHTML=Array.from({length:GOAL},()=>'<span class="hf-slot"></span>').join('');
    F.slots=[...prog.children];

    const foods=choose(foodPool(), F.level>=2 ? 3 : 4);
    buildPlates(foods);
    if(F.level>=2){ F.want=pickOne(foods); }
    showThought(F.want || pickOne(foods), false);
    const think=fq('.hf-think'); think.classList.remove('show','pop');
    F.life.later(()=>{ think.classList.add('show'); flash(F.life, think, 'pop', 650); }, 750);
    F.life.later(()=>sfx.rumble(), 300);

    F.life.later(()=>{
      sayIt(animalItem(a), 1000);
      sayK('feed-hungry','I am hungry!', 1000);
      if(F.level>=2 && F.want){ sayK('feed-want','I want…', 850); sayIt(F.want); }
    }, 450);

    F.life.listen(btn,'pointerdown',e=>{ e.preventDefault(); animalTap(); });
    F.life.listen(think,'pointerdown',e=>{ e.preventDefault(); thinkTap(); });
    F.life.listen(fq('.hx-say'),'pointerdown',e=>{ e.preventDefault(); feedSay(); });
    idle2();
  }

  function feedStop(){
    if(F.life){ F.life.clear(); F.life=null; }
    hush(); F.done=true; F.busy=false; F.plates=[]; F.slots=[];
    const t=fq('.hf-tray'), fx=fq('.hf-fx'), p=fq('.hf-prog'), a=fq('.hf-animal'), th=fq('.hf-think');
    if(t) t.innerHTML=''; if(fx) fx.innerHTML=''; if(p) p.innerHTML='';
    if(a) a.classList.remove('open','enter','happy','no','chew'); if(th) th.classList.remove('show','pop');
  }

  function faceAnim(cls, ms){
    const a=fq('.hf-animal'); if(!a || !F.life) return;
    ['enter','happy','no','chew'].forEach(c=>a.classList.remove(c)); void a.offsetWidth; a.classList.add(cls);
    F.life.cancel(F.faceT); F.faceT=F.life.later(()=>a.classList.remove(cls), ms);
  }
  function setOpen(on){ const a=fq('.hf-animal'); if(a) a.classList.toggle('open', !!on); }
  function showThought(it, pop){ F.shown=it; const w=fq('.hf-want'); if(w) w.textContent=it ? it.e : '';
    if(pop) flash(F.life, fq('.hf-think'), 'pop', 650); }

  function buildPlates(foods){
    const tray=fq('.hf-tray'); tray.innerHTML='';
    F.plates=foods.map((it,i)=>{
      const b=document.createElement('button'); b.type='button'; b.className='hf-plate'; b.innerHTML='<span class="hf-food"></span>';
      tray.appendChild(b);
      const pl={el:b, foodEl:b.firstChild, it:null, away:false, fly:null};
      setPlateFood(pl, it, 0.5+i*0.09); bindPlate(pl); return pl;
    });
  }
  function setPlateFood(pl, it, delay){
    pl.it=it; pl.away=false; pl.foodEl.textContent=it.e; pl.foodEl.style.visibility='';
    pl.el.setAttribute('aria-label', it.w||'food'); pl.foodEl.style.setProperty('--d', (delay||0)+'s'); flash(F.life, pl.foodEl, 'in', (delay||0)*1000+650);
  }
  function restorePlate(pl){ pl.away=false; pl.fly=null; pl.foodEl.style.visibility=''; flash(F.life, pl.foodEl, 'land', 450); }

  function bindPlate(pl){
    const el=pl.el; let st=null;
    F.life.listen(el,'pointerdown',e=>{
      if(st) return; e.preventDefault();
      if(F.done){ flash(F.life, pl.foodEl, 'jig', 450); sfx.pop(); return; }
      try{ el.setPointerCapture(e.pointerId); }catch(_){}
      st={id:e.pointerId, x0:e.clientX, y0:e.clientY, drag:false}; idle2();
    });
    F.life.listen(el,'pointermove',e=>{
      if(!st || e.pointerId!==st.id) return; e.preventDefault();
      const dx=e.clientX-st.x0, dy=e.clientY-st.y0;
      if(!st.drag){ if(Math.hypot(dx,dy)<12 || F.busy || pl.away) return; st.drag=true; foodDragStart(pl); }
      foodDragMove(pl, dx, dy);
    });
    const end=(e, cancelled)=>{
      if(!st || e.pointerId!==st.id) return; e.preventDefault();
      const s=st; st=null; try{ el.releasePointerCapture(e.pointerId); }catch(_){}
      if(s.drag) return foodDrop(pl, cancelled || F.done);   // set already finished → the food just floats home
      if(!F.done && !cancelled) foodTap(pl);
    };
    F.life.listen(el,'pointerup',e=>end(e,false));
    F.life.listen(el,'pointercancel',e=>end(e,true));
  }

  // a flying copy of the food, living in the screen-wide fx layer (screen coords = viewport coords)
  function makeFly(pl){
    const r=pl.foodEl.getBoundingClientRect(), fx=fq('.hf-fx');
    const f=document.createElement('span'); f.className='hf-fly'; f.textContent=pl.it.e;
    f.style.fontSize=getComputedStyle(pl.foodEl).fontSize; fx.appendChild(f);
    const w=f.offsetWidth||r.width, h=f.offsetHeight||r.height, x=r.left+r.width/2, y=r.top+r.height/2;
    f.style.left=(x-w/2)+'px'; f.style.top=(y-h/2)+'px';
    pl.foodEl.style.visibility='hidden'; pl.away=true;
    return {el:f, x, y, dx:0, dy:0};
  }
  function mouthPoint(){
    const a=fq('.hf-animal'), face=fq('.hf-face'), r=a.getBoundingClientRect();
    const fs=parseFloat(getComputedStyle(face).fontSize)||r.width*.86, an=F.animal||{mx:0,my:.2};
    const cx=r.left+r.width/2, cy=r.top+r.height/2;
    return {x:cx+an.mx*fs, y:cy+an.my*fs, cx, cy, R:r.width/2};
  }
  function nearFace(x, y){ const m=mouthPoint(); return Math.hypot(x-m.cx, y-m.cy)<m.R*1.02 || Math.hypot(x-m.x, y-m.y)<m.R*.7; }

  function foodTap(pl){
    idle2();
    if(F.busy || pl.away){ flash(F.life, pl.foodEl, 'jig', 450); sfx.pop(); return; }   // still chewing: a wiggle, not a fail
    F.busy=true; hush();
    const fly=makeFly(pl), m=mouthPoint(), dx=m.x-fly.x, dy=m.y-fly.y;
    const peak=Math.min(dy,0)-Math.max(90, Math.abs(dx)*.35), t=D(600);
    setOpen(true); sfx.whoosh();
    F.life.anim(fly.el,[
      {transform:'translate(0px,0px) scale(1) rotate(0deg)'},
      {transform:`translate(${dx*.5}px,${peak}px) scale(1.2) rotate(${dx>0?18:-18}deg)`, offset:.5},
      {transform:`translate(${dx}px,${dy}px) scale(.8) rotate(0deg)`}],
      {duration:t, easing:'ease-in-out', fill:'forwards'});
    F.life.later(()=>arrive(pl, fly, dx, dy), t);
  }
  function foodDragStart(pl){ pl.fly=makeFly(pl); sfx.lift(); }
  function foodDragMove(pl, dx, dy){
    const f=pl.fly; if(!f) return; f.dx=dx; f.dy=dy;
    f.el.style.transform=`translate(${dx}px,${dy}px) scale(1.15)`;
    if(!F.busy) setOpen(nearFace(f.x+dx, f.y+dy));
  }
  function foodDrop(pl, cancelled){
    const f=pl.fly; if(!f) return;
    if(!cancelled && !F.busy && nearFace(f.x+f.dx, f.y+f.dy)){
      F.busy=true; hush();
      const m=mouthPoint(), dx=m.x-f.x, dy=m.y-f.y, t=D(200);
      setOpen(true);
      F.life.anim(f.el,[{transform:`translate(${f.dx}px,${f.dy}px) scale(1.15)`},{transform:`translate(${dx}px,${dy}px) scale(.8)`}],
        {duration:t, easing:'ease-out', fill:'forwards'});
      F.life.later(()=>arrive(pl, f, dx, dy), t);
    } else {
      if(!F.busy) setOpen(false);
      flyHome(pl, f, f.dx, f.dy, D(480)); sfx.boing(true);
    }
  }
  function flyHome(pl, f, dx, dy, t){
    F.life.anim(f.el,[{transform:`translate(${dx}px,${dy}px) scale(1.1)`},{transform:'translate(0px,0px) scale(1)'}],
      {duration:t, easing:'cubic-bezier(.34,1.4,.64,1)', fill:'forwards'});
    F.life.later(()=>{ f.el.remove(); restorePlate(pl); }, t);
  }

  function arrive(pl, f, dx, dy){
    if(F.level>=2 && F.want && pl.it.key!==F.want.key) return reject(pl, f, dx, dy);
    const t=D(170);
    F.life.anim(f.el,[{transform:`translate(${dx}px,${dy}px) scale(.8)`, opacity:1},{transform:`translate(${dx}px,${dy+8}px) scale(.12)`, opacity:0}],
      {duration:t, easing:'ease-in', fill:'forwards'});
    F.life.later(()=>f.el.remove(), t+20);
    eat(pl);
  }

  function eat(pl){
    const it=pl.it, drink=DRINKS.has(it.key);
    F.fed++; setOpen(false); faceAnim('chew', 950);
    if(drink) sfx.gulp(); else sfx.munch();
    [0,300,600].forEach(ms=>F.life.later(()=>crumbs(it, drink), ms));
    Z.unit('feed', it.key);
    if(F.level>=2 && F.want) Z.answer('food', true);
    const slot=F.slots[F.fed-1]; if(slot){ slot.textContent=it.e; slot.classList.add('full'); flash(F.life, slot, 'pop', 600); }
    sayIt(it, 900); sayK('feed-yum','Yum!');
    F.life.later(()=>{ const nx=nextFood(it); if(nx){ setPlateFood(pl, nx, 0); } else restorePlate(pl); }, 650);
    F.life.later(()=>{
      faceAnim('happy', 700);
      if(F.fed>=GOAL) return feedFinish();
      F.busy=false; nextWant();
    }, 1150);
  }

  function reject(pl, f, dx, dy){
    setOpen(false); faceAnim('no', 850); sfx.boing(false);
    if(!F.wrong){ F.wrong=true; Z.answer('food', false); }          // at most ONE miss per request
    hush(); sayK('feed-nothanks','No, thank you!', 900);
    const t=D(640);
    F.life.anim(f.el,[{transform:`translate(${dx}px,${dy}px) scale(.8)`},
      {transform:`translate(${dx*.5}px,${dy*.5-70}px) scale(1.1)`, offset:.45},{transform:'translate(0px,0px) scale(1)'}],
      {duration:t, easing:'ease-out', fill:'forwards'});
    F.life.later(()=>{ f.el.remove(); restorePlate(pl); }, t);
    F.life.later(()=>{ F.busy=false; if(F.want){ sayIt(F.want); hopWanted(); flash(F.life, fq('.hf-think'), 'pop', 650); } }, 950);
  }

  function nextFood(eaten){
    const onTray=new Set(F.plates.map(p=>p.it && p.it.key)); onTray.add(eaten.key);
    const cands=foodPool().filter(x=>!onTray.has(x.key));
    return cands.length ? choose(cands,1)[0] : null;
  }
  function nextWant(){
    const onTray=F.plates.map(p=>p.it).filter(Boolean);
    if(F.level<2){ showThought(pickOne(onTray), true); return; }
    const cands=onTray.filter(x=>!F.want || x.key!==F.want.key);
    F.want=pickOne(cands.length ? cands : onTray); F.wrong=false;
    showThought(F.want, true); sayIt(F.want);
  }
  function hopWanted(){ const pl=F.plates.find(p=>F.want && p.it && p.it.key===F.want.key && !p.away);
    if(pl) flash(F.life, pl.foodEl, 'hop', 750); }

  function crumbs(it, drink){
    if(reduced() || !F.life) return;
    const m=mouthPoint(), fx=fq('.hf-fx'), cols=CRUMBS[it.key]||['#F5C16C','#E89B4A','#FFF1D6'];
    for(let i=0;i<7;i++){
      const c=document.createElement('span'); c.className='hf-crumb'; const s=rnd(9,17);
      c.style.width=s+'px'; c.style.height=s+'px'; c.style.background=pickOne(cols);
      c.style.left=(m.x-s/2)+'px'; c.style.top=(m.y-s/2)+'px'; if(drink) c.style.borderRadius='50%';
      fx.appendChild(c);
      const vx=rnd(-1,1)*m.R*.55, up=-rnd(30,100), down=rnd(70,150), t=Math.round(rnd(650,950));
      F.life.anim(c,[{transform:'translate(0,0) scale(1)', opacity:1},
        {transform:`translate(${vx*.55}px,${up}px) scale(1) rotate(90deg)`, opacity:1, offset:.38},
        {transform:`translate(${vx}px,${down}px) scale(.5) rotate(200deg)`, opacity:0}],
        {duration:t, easing:'cubic-bezier(.2,.6,.4,1)', fill:'forwards'});
      F.life.later(()=>c.remove(), t+30);
    }
  }

  function feedFinish(){
    F.done=true; F.sets++; F.life.cancel(F.idleT);
    F.life.later(()=>{ faceAnim('happy', 700); sfx.sparkle(); }, 350);
    const wait=Math.max(1200, voice.next-Date.now()+150);
    F.life.later(()=>Z.complete('feed'), wait);
  }

  function animalTap(){
    idle2(); sfx.pop(); faceAnim('happy', 650); if(F.done) return;
    if(!F.busy){ setOpen(true); F.life.later(()=>{ if(!F.busy) setOpen(false); }, 700); }
    hush();
    if(F.level>=2 && F.want){ sayIt(F.want); hopWanted(); } else sayIt(animalItem(F.animal));
  }
  function thinkTap(){
    idle2(); if(F.done) return;
    sfx.pop(); flash(F.life, fq('.hf-think'), 'pop', 650); hush(); sayIt(F.want || F.shown); if(F.want) hopWanted();
  }
  function feedSay(){
    idle2(); sfx.pop(); if(F.done) return; hush();
    if(F.level>=2 && F.want){ sayK('feed-want','I want…', 850); sayIt(F.want); hopWanted(); }
    else sayK('feed-hungry','I am hungry!');
  }
  // idle nudge: tummy rumble, an "aah", the thought bubble bounces (spoken only the first couple of times)
  function idle2(){
    if(!F.life) return; F.life.cancel(F.idleT); if(F.done || F.idleN>=5) return;
    F.idleT=F.life.later(()=>{
      if(F.done) return;
      sfx.rumble(); flash(F.life, fq('.hf-think'), 'pop', 650);
      if(!F.busy){ setOpen(true); F.life.later(()=>{ if(!F.busy) setOpen(false); }, 900); }
      if(F.idleN<2){ hush(); if(F.level>=2 && F.want){ sayIt(F.want); hopWanted(); } else sayK('feed-hungry','I am hungry!'); }
      F.idleN++; idle2();
    }, 9000);
  }

  /* ==================================================================
     register
     ================================================================== */
  function boot(){
    injectCSS();
    sorterScreen(); feedScreen();
    Z.registerMode({ id:'sorter', label:'Shape Sorter', ico:'🔺', group:'think', order:1,
      color:'linear-gradient(160deg,#8FD3FF,#4B9BE8)',
      start:safe(sorterStart), stop:safe(sorterStop), again:safe(sorterStart) });
    Z.registerMode({ id:'feed', label:'Feed Me!', ico:'😋', group:'think', order:2,
      color:'linear-gradient(160deg,#FFC46B,#F59A2F)',
      start:safe(feedStart), stop:safe(feedStop), again:safe(feedStart) });
    if(typeof Z.addRecKeys==='function') Z.addRecKeys([
      {key:'feed-hungry',   w:'I am hungry!',   e:'😋', group:'Little Hands'},
      {key:'feed-want',     w:'I want…',        e:'🤔', group:'Little Hands'},
      {key:'feed-yum',      w:'Yum!',           e:'😋', group:'Little Hands'},
      {key:'feed-nothanks', w:'No, thank you!', e:'🙅', group:'Little Hands'},
    ]);
    window.ZHands = { sorter:()=>Z.openMode('sorter'), feed:()=>Z.openMode('feed') };
  }
  try{ boot(); }catch(e){ try{ console.warn('[hands] boot', e); }catch(_){} }

})();
