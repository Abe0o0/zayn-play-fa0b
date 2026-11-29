/* =====================================================================
   SING-ALONG — js/songs.js  (Zayn's Play & Learn, v3 module)
   Five traditional, public-domain songs: Old MacDonald, Wheels on the Bus,
   Head Shoulders Knees & Toes, If You're Happy and You Know It, Twinkle.
   - Melodies are synthesized with WebAudio on a look-ahead scheduler
     (triangle lead + soft sine bass on the downbeats). Every node goes
     through one master gain, so stop() silences everything instantly.
   - The child taps the big stage picture any time → bounce + sparkle + word.
   - The lyric line is for the grown-up (karaoke highlight, no reading needed).
   Plugs in only through window.ZApp — contract:
   docs/superpowers/specs/2026-11-29-zayn-v3-big-kid.md
   ===================================================================== */
(function(){
'use strict';
const Z = window.ZApp;
if(!Z || typeof Z.registerScreen!=='function' || typeof Z.registerMode!=='function') return;
try{

const SCREEN = 'songs';
const clock = () => ((window.performance && performance.now) ? performance.now() : Date.now()) / 1000;
const reduced = () => { try{ return matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return false; } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const NOTE = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function midi(n){ const m=/^([A-G])([#b]?)(\d)$/.exec(n||''); if(!m) return null;
  return 12*(+m[3]+1) + NOTE[m[1]] + (m[2]==='#'?1:m[2]==='b'?-1:0); }
const hz = m => 440*Math.pow(2,(m-69)/12);
const norm = s => String(s||'').toLowerCase().replace(/[^a-z]/g,'');

/* ---------- spoken words this module invents (a grown-up can record over them) ---------- */
const WORDS = {
  'sound-cow':['Moo moo','🐮'], 'sound-duck':['Quack quack','🦆'], 'sound-sheep':['Baa baa','🐑'],
  'sound-dog':['Woof woof','🐶'], 'sound-horse':['Neigh','🐴'],
  'song-farmer':['Farmer','👨‍🌾'],
  'song-wheels':['Wheels','🛞'], 'song-round':['Round and round','🛞'],
  'song-wipers':['Wipers','🌧️'], 'song-swish':['Swish swish swish','🌧️'],
  'song-horn':['Horn','📯'], 'song-beep':['Beep beep beep','📯'],
  'song-wah':['Wah wah wah','👶'],
  'song-door':['Door','🚪'], 'song-openshut':['Open and shut','🚪'],
  'song-head':['Head','🙂'], 'song-shoulders':['Shoulders','🤷'], 'song-knees':['Knees','🦵'], 'song-toes':['Toes','🦶'],
  'song-hooray':['Hooray!','🙌'],
};
/* say a word: a baked/recorded clip when one exists, else device speech (via ZApp) */
function say(key){ if(!key) return; try{
  const it = Z.item && Z.item(key);
  if(it) Z.sayItem(it); else Z.sayKey(key, WORDS[key] ? WORDS[key][0] : '');
}catch(e){} }
let lastSay = 0;                       // song cues are pre-spaced ≥0.7 s in the data (≥0.8 s even at 🐇)
function songSay(key){ lastSay = clock(); say(key); }
function tapSay(key){ const t=clock(); if(t-lastSay < 0.9) return false; lastSay=t; say(key); return true; }
/* record the tap in the model only for real theme items (keeps the dashboard's interests clean) */
function unit(key){ try{ Z.unit(SCREEN, (key && Z.item && Z.item(key)) ? key : undefined); }catch(e){} }

/* =====================================================================
   SONG DATA. A line is [lyric, melody].
   lyric: words split by spaces, syllables by '/', one syllable per note or '*'.
   melody: NOTE[:beats] (default 1 beat), '~' = same syllable (slur), 'r' = rest,
   '*' = action hit (clap/stomp/hooray), '|' = bar line (ignored).
   {B=G2} bass note · {pic} / {pic=farmer} show picture · {say} / {say=key} speak
   {snd} verse sound · {hl=part} highlight body part · {parade} · {gem}
   ===================================================================== */
const PICS = { farmer:{e:'👨‍🌾', key:'song-farmer'} };

/* Old MacDonald — G major. Intro + 5 animals + finale (all five parade). */
const FARM = [
  {e:'🐮', key:'animals-cow',   snd:'sound-cow',   w:'cow',   s:'moo'},
  {e:'🦆', key:'animals-duck',  snd:'sound-duck',  w:'duck',  s:'quack'},
  {e:'🐑', key:'animals-sheep', snd:'sound-sheep', w:'sheep', s:'baa'},
  {e:'🐶', key:'animals-dog',   snd:'sound-dog',   w:'dog',   s:'woof'},
  {e:'🐴', key:'animals-horse', snd:'sound-horse', w:'horse', s:'neigh'},
];
function oldMac(){
  const OLD = (pre) => ['Old Mac/Don/ald had a farm,', (pre||'')+' {B=G2} G4 G4 G4 D4 | {B=C3} E4 E4 {B=G2} D4:2'];
  const EIO = (b) => ['E-/I-/E-/I-/O!', '{B=D3} B4 B4 A4 A4 | {B=G2} G4:'+b];
  return FARM.map((a,i)=>{
    const last = i===FARM.length-1, L=[];
    if(i===0){ L.push(OLD('{pic=farmer}')); L.push(EIO(3)); }
    L.push([`And on that farm he had a ${a.w},`, 'D4 | {B=G2} G4 G4 G4 D4 | {B=C3} E4 E4 {pic} {say} {B=G2} D4:2']);
    L.push(EIO(3));
    L.push([`With a ${a.s} ${a.s} here and a ${a.s} ${a.s} there,`,
            'D4:.5 D4:.5 | {snd} {B=G2} G4 G4 G4 D4:.5 D4:.5 | {snd} {B=G2} G4 G4 G4:'+(last?2:1)]);
    if(last){ L.push(OLD('{pic=farmer} {parade}')); L.push(EIO(4)); }
    return {dot:a.e, pic:{e:a.e, key:a.key}, snd:a.snd, lines:L};
  });
}

/* Wheels on the Bus — F major. */
const WIPER_HTML = '<span class="sg-ws"><i style="left:14%;top:18%">💧</i><i style="left:62%;top:12%">💧</i>'+
  '<i style="left:36%;top:44%">💧</i><i style="left:78%;top:52%">💧</i><i style="left:20%;top:62%">💧</i>'+
  '<span class="sg-wiper"></span></span>';
const BUSV = [
  {k:'wheels', dot:'🛞', pic:{e:'🛞', key:'song-wheels', fx:'spin'}, w:'wheels', v:'go', a:'round and round,', a2:'round and round, round and round.', snd:'song-round', sfx:'spin'},
  {k:'wipers', dot:'🌧️', pic:{html:WIPER_HTML, key:'song-wipers', fx:'wipers'}, w:'wi/pers', v:'go', a:'swish, swish, swish,', a2:'swish, swish, swish, swish, swish, swish.', snd:'song-swish', sfx:'swish'},
  {k:'horn', dot:'📯', pic:{e:'📯', key:'song-horn'}, w:'horn', v:'goes', a:'beep, beep, beep,', a2:'beep, beep, beep, beep, beep, beep.', snd:'song-beep', sfx:'beep'},
  {k:'babies', dot:'👶', pic:{e:'👶', key:'body-baby'}, w:'ba/bies', v:'go', a:'wah, wah, wah,', a2:'wah, wah, wah, wah, wah, wah.', snd:'song-wah', sfx:'wah'},
  {k:'doors', dot:'🚪', pic:{e:'🚪', key:'song-door', fx:'door'}, w:'doors', v:'go', a:'o/pen and shut,', a2:'o/pen and shut, o/pen and shut.', snd:'song-openshut', sfx:'door', two:true},
];
function bus(){
  return BUSV.map((x,i)=>{
    const last = i===BUSV.length-1;
    const wN = x.w.indexOf('/')>=0 ? 'F4:.5 F4:.5' : 'F4';                 // "wi-pers" / "ba-bies" split the beat
    const a3 = x.two ? 'C5:.5 C5:.5 A4 F4:2' : 'C5 A4 F4:2';               // "o-pen and shut"
    const a2 = x.two ? 'G4:.5 G4:.5 E4 C4:2 | {B=F2} A4:.5 A4:.5 G4 F4' : 'G4 E4 C4:2 | {B=F2} A4 G4 F4';
    const L1 = `The ${x.w} on the bus ${x.v} ${x.a}`;
    return {dot:x.dot, pic:x.pic, snd:x.snd, sfx:x.sfx, lines:[
      [L1, `{pic} C4 | {B=F2} ${wN} F4:.5 F4:.5 {say=go-bus} F4 A4 | {B=F2} ${a3}`],
      [x.a2, `{snd} {B=C3} ${a2}`],
      [L1, `C4 | {B=F2} ${wN} F4:.5 F4:.5 F4 A4 | {B=F2} ${a3}`],
      ['all through the town!', '{B=C3} G4:2 C4 C4 | {B=F2} F4:'+(last?4:3)],
    ]};
  });
}

/* Head, Shoulders, Knees & Toes — C major. 3 verses, the last one faster. */
const PART = {
  head:{e:'🙂', key:'song-head'}, shoulders:{e:'🤷', key:'song-shoulders'}, knees:{e:'🦵', key:'song-knees'},
  toes:{e:'🦶', key:'song-toes'}, eyes:{e:'👀', key:'body-eye'}, ears:{e:'👂', key:'body-ear'},
  mouth:{e:'👄', key:'body-mouth'}, nose:{e:'👃', key:'body-nose'},
};
function head(){
  const v = (rate, all, badge) => {
    const s = k => all ? `{say=song-${k}} ` : '';     // verse 1 names every part once (spaced ≥1.8 s)
    return {dot:['🙆','👀','🐇'][rate>1.1?2:all?0:1], rate, badge, pic:{key:'song-head', fx:'body'}, lines:[
      ['Head, shoul/ders, knees and toes,', `{B=C3} {hl=head} ${s('head')}G4 {hl=shoulders} A4:.5 G4:.5 {hl=knees} F#4:.5 G4:.5 {hl=toes} ${s('toes')}E4`],
      ['knees and toes,', '{B=C3} {hl=knees} G4 G4 {hl=toes} G4:2'],
      ['Head, shoul/ders, knees and toes,', `{B=C3} {hl=head} G4 {hl=shoulders} ${s('shoulders')}A4:.5 G4:.5 {hl=knees} F#4:.5 G4:.5 {hl=toes} E4`],
      ['knees and toes.', `{B=G2} {hl=knees} ${s('knees')}G4 G4 {hl=toes} G4 ~F4:.5`],
      ['And eyes and ears and mouth and nose,', '{hl} E4:.25 ~D4:.25 | {B=C3} {hl=eyes} {say=body-eye} C4 E4 {hl=ears} {say=body-ear} G4:1.5 C5:.5 | '+
                                               '{B=F2} {hl=mouth} {say=body-mouth} D5:.5 ~C5:.5 B4:.5 ~C5:.5 {hl=nose} {say=body-nose} A4:2'],
      ['Head, shoul/ders, knees and toes,', '{B=G2} {hl=head} B4 {hl=shoulders} B4:.5 G4:.5 {hl=knees} A4:.5 B4:.5 {hl=toes} {B=C3} C5'],
      ['knees and toes!', '{B=C3} {hl=knees} C4 C4 {hl=toes} C4:2 | {hl} r:2'],
    ]};
  };
  return [ v(0.9, true), v(1.05, false), v(1.25, false, 'Faster! 🐇') ];
}

/* If You're Happy and You Know It — F major (swung eighths). */
const HAPPYV = [
  {dot:'👏', pic:{e:'👏', key:'actions-clap'}, a:'clap your hands', h:'(clap clap)', hit:'clap'},
  {dot:'👣', pic:{e:'👣', key:'actions-stomp'}, a:'stomp your feet', h:'(stomp stomp)', hit:'stomp'},
  {dot:'🙌', pic:{e:'🙌', key:'song-hooray'}, a:'shout "Hoo/ray!"', h:'(hoo/ray!)', hit:'hooray'},
];
function happy(){
  return HAPPYV.map((x,i)=>{
    const last = i===HAPPYV.length-1, P = `If you're hap/py and you know it, ${x.a} ${x.h}`;
    return {dot:x.dot, pic:x.pic, hit:x.hit, lines:[
      [P, '{pic} C4:.5 C4:.5 | {B=F2} F4:.5 F4:.5 F4:.5 F4:.5 F4:.5 F4:.5 E4:.5 F4:.5 | {B=C3} G4 {say} * *'],
      [P, 'C4:.5 C4:.5 | {B=C3} G4:.5 G4:.5 G4:.5 G4:.5 G4:.5 G4:.5 F4:.5 G4:.5 | {B=F2} A4 * *'],
      ["If you're hap/py and you know it, then your face will sure/ly show it,",
       'F4:.5 F4:.5 | {B=Bb2} Bb4:.5 Bb4:.5 Bb4:.5 Bb4:.5 D5:.5 D5:.5 Bb4:.5 Bb4:.5 | {B=F2} A4:.5 A4:.5 A4:.5 G4:.5 F4:.5 F4:.5'],
      [P, 'A4:.5 A4:.5 | {B=C3} G4:.5 G4:.5 G4:.5 F4:.5 E4:.5 E4:.5 D4:.5 E4:.5 | {B=F2} F4 {say} * *'+(last?' r:1':'')],
    ]};
  });
}

/* Twinkle Twinkle Little Star — C major, sung twice. */
function twinkle(){
  const T1 = (sayStar) => ['Twin/kle, twin/kle, lit/tle star,', `{B=C3} C4 C4 G4 G4 | {B=F2} A4 A4 {B=C3} ${sayStar?'{say} ':''}G4:2`];
  const T2 = ['How I won/der what you are!', '{B=F2} F4 F4 {B=C3} E4 E4 | {B=G2} D4 D4 {B=C3} C4:2'];
  const verse = (first) => ({dot:'⭐', pic:{e:'⭐', key:'nature-star', fx:'star'}, lines:[
    T1(first), T2,
    ['Up a/bove the world so high,', '{B=C3} G4 G4 {B=F2} F4 F4 | {B=C3} E4 E4 {B=G2} D4:2'],
    ['Like a dia/mond in the sky!', '{B=C3} G4 G4 {B=F2} {gem} F4 F4 | {B=C3} E4 E4 {B=G2} D4:2'],
    T1(false), T2,
  ]});
  const a = verse(true), b = verse(false); b.dot='🌙';
  return [a, b];
}

const SONGS = [
  {id:'oldmac',  title:'Old MacDonald',               e:'🐮', mini:'🦆🐑🐶🐴', c1:'#8EDC88', c2:'#3DA55A', st:'farm',  bpm:116, first:PICS.farmer, verses:oldMac()},
  {id:'bus',     title:'Wheels on the Bus',           e:'🚌', mini:'🛞📯👶🚪', c1:'#FFD660', c2:'#F2A022', st:'road',  bpm:116, verses:bus()},
  {id:'head',    title:'Head, Shoulders, Knees & Toes', e:'🙆', mini:'👀👂👄👃', c1:'#FFA286', c2:'#EC6446', st:'body',  bpm:100, verses:head()},
  {id:'happy',   title:"If You're Happy",              e:'👏', mini:'👣🙌😊',   c1:'#F6A3CB', c2:'#DB5895', st:'sunny', bpm:100, verses:happy()},
  {id:'twinkle', title:'Twinkle Twinkle',              e:'⭐', mini:'🌙✨💎',   c1:'#8088F0', c2:'#3B41A5', st:'night', bpm:88, bell:true, verses:twinkle()},
];
const BY_ID = {}; SONGS.forEach(s=>BY_ID[s.id]=s);
const ALIAS = {oldmacdonald:'oldmac', macdonald:'oldmac', farm:'oldmac', wheels:'bus', wheelsonthebus:'bus',
  headshoulders:'head', headshoulderskneesandtoes:'head', body:'head',
  ifyourehappy:'happy', ifyourehappyandyouknowit:'happy', clap:'happy', star:'twinkle', twinkletwinkle:'twinkle'};
function resolve(id){ if(!id) return null; const n=String(id).toLowerCase().replace(/[^a-z0-9]/g,'');
  return BY_ID[n] ? n : (ALIAS[n] && BY_ID[ALIAS[n]] ? ALIAS[n] : null); }

/* ---------- compile a verse: melody tokens → timed events with syllable links ---------- */
function parseMel(str){
  const out=[]; let marks=[];
  String(str).trim().split(/\s+/).forEach(tok=>{
    if(!tok || tok==='|') return;
    if(tok.charAt(0)==='{'){ marks.push(tok.slice(1,-1)); return; }
    let tie=false; if(tok.charAt(0)==='~'){ tie=true; tok=tok.slice(1); }
    const parts=tok.split(':'), n=parts[0], d=parts[1]?parseFloat(parts[1]):1;
    const ev={d:(d>0?d:1), m:null, rest:false, hit:false, tie, marks};
    if(n==='r') ev.rest=true; else if(n==='*') ev.hit=true; else { ev.m=midi(n); if(ev.m==null) ev.rest=true; }
    out.push(ev); marks=[];
  });
  if(marks.length && out.length) out[out.length-1].marks = out[out.length-1].marks.concat(marks);
  return out;
}
function compileVerse(v){
  const lines=[], evs=[]; let beat=0;
  v.lines.forEach((ln,li)=>{
    const words = String(ln[0]).split(/\s+/).filter(Boolean).map(w=>w.split('/'));
    const syl=[]; words.forEach(w=>w.forEach(s=>syl.push(s)));
    let k=0;
    parseMel(ln[1]).forEach(ev=>{
      ev.b=beat; ev.line=li; beat+=ev.d;
      if(!ev.rest && !ev.tie){ ev.syl={i:k, t:norm(syl[k])}; k++; }
      evs.push(ev);
    });
    lines.push({words, n:syl.length, used:k});
  });
  return {lines, evs, beats:beat};
}
SONGS.forEach(s=>{ s.cv = s.verses.map(compileVerse); });

/* =====================================================================
   SYNTH — own master gain per playback so stop() kills every scheduled note.
   ===================================================================== */
let master=null, noiseBuf=null, noiseFor=null;
const live = new Set();
function ac(){ try{ return Z.audioCtx ? Z.audioCtx() : null; }catch(e){ return null; } }
function ensureAudio(){ try{
  let c=ac(); if(!c && Z.unlockAudio){ Z.unlockAudio(); c=ac(); }
  const ua=navigator.userActivation;               // resume only after a real tap (avoids autoplay warnings)
  if(c && c.state!=='running' && c.state!=='closed' && c.resume && (!ua || ua.hasBeenActive)) c.resume().catch(()=>{});   // WebKit also uses 'interrupted'
}catch(e){} }
function newMaster(){ killMaster(); const c=ac(); if(!c) return;
  try{ master=c.createGain(); master.gain.value=1; master.connect(c.destination); }catch(e){ master=null; } }
function killMaster(){
  live.forEach(n=>{ try{ n.onended=null; n.stop(0); }catch(e){} try{ n.disconnect(); }catch(e){} });
  live.clear();
  if(master){ try{ master.gain.cancelScheduledValues(0); master.gain.value=0; }catch(e){} try{ master.disconnect(); }catch(e){} master=null; }
}
function track(src, extra){ live.add(src); src.onended=()=>{ live.delete(src); extra.forEach(x=>{ try{ x.disconnect(); }catch(e){} }); }; }
/* one voice: when = seconds from now; vol ≤ 0.2 */
function osc(type, f, when, dur, vol, att, f2){
  if(!S) return;
  const c=ac(); if(!c || c.state!=='running') return; if(!master) newMaster(); if(!master) return;
  try{
    const t=c.currentTime+Math.max(0,when), a=att||0.012, d=Math.max(dur, a+0.03);
    const o=c.createOscillator(), g=c.createGain();
    o.type=type; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+d);
    g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(Math.min(vol,0.2),t+a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002,Math.min(vol,0.2)*0.5),t+Math.max(a+0.01,d*0.55));
    g.gain.exponentialRampToValueAtTime(0.0001,t+d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t+d+0.03); track(o,[g]);
  }catch(e){}
}
function noise(when, dur, vol, freq, q, freq2){
  if(!S) return;
  const c=ac(); if(!c || c.state!=='running') return; if(!master) newMaster(); if(!master) return;
  try{
    if(!noiseBuf || noiseFor!==c){ const len=Math.floor(c.sampleRate*0.5); noiseBuf=c.createBuffer(1,len,c.sampleRate);
      const d=noiseBuf.getChannelData(0); for(let i=0;i<len;i++) d[i]=Math.random()*2-1; noiseFor=c; }
    const t=c.currentTime+Math.max(0,when);
    const s=c.createBufferSource(), bp=c.createBiquadFilter(), g=c.createGain();
    s.buffer=noiseBuf; bp.type='bandpass'; bp.frequency.setValueAtTime(freq,t); if(freq2) bp.frequency.exponentialRampToValueAtTime(freq2,t+dur);
    bp.Q.value=q||1; g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(Math.min(vol,0.2),t+0.005);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t); s.stop(t+dur+0.02); track(s,[bp,g]);
  }catch(e){}
}
function hitSound(kind, when){
  if(kind==='clap'){ noise(when,.11,.19,1500,.9); noise(when+.014,.09,.13,2400,1.3); }
  else if(kind==='stomp'){ osc('sine',130,when,.26,.2,.004,48); noise(when,.1,.09,320,.7); }
  else if(kind==='hooray'){ osc('triangle',hz(77),when,.22,.12,.01); osc('triangle',hz(81),when+.07,.3,.11,.01); osc('triangle',hz(84),when+.14,.34,.1,.01); }
}
function sylSound(fx, w, when){
  if(fx==='swish' && w==='swish') noise(when,.3,.13,700,1.3,3400);
  else if(fx==='beep' && w==='beep'){ osc('square',587.33,when,.13,.055,.005); osc('square',880,when,.1,.03,.005); }
  else if(fx==='door' && w==='shut'){ osc('sine',170,when,.2,.18,.004,55); noise(when,.07,.08,500,.8); }
  else if(fx==='door' && w==='o') osc('sawtooth',210,when,.22,.025,.03,330);
}

/* =====================================================================
   UI — screen + injected CSS (everything scoped to #songs)
   ===================================================================== */
const CSS = `
#songs{gap:12px;--pic:clamp(140px,40vmin,430px)}
#songs .sg-view{flex:1;display:flex;flex-direction:column;gap:12px;min-height:0;z-index:2;position:relative}
#songs .sg-view[hidden]{display:none}
#songs .sg-head{flex:none;height:58px;display:flex;align-items:center;justify-content:center;padding:0 72px}
#songs .sg-title{font-family:var(--font-d);font-weight:700;font-size:clamp(26px,3.6vw,40px);color:var(--green-deep);letter-spacing:.01em}
#songs .sg-grid{flex:1;min-height:0;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;gap:clamp(14px,2.2vw,26px);padding:2px 0 8px}
#songs .sg-tile{--tw:clamp(190px,27vw,340px);--th:clamp(170px,36vh,310px);position:relative;flex:none;width:var(--tw);height:var(--th);border:none;cursor:pointer;
  color:#fff;border-radius:var(--r-card);background:linear-gradient(160deg,var(--c1),var(--c2));box-shadow:var(--shadow),var(--lip);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:16px 14px;font-family:var(--font-d);overflow:hidden;
  transition:transform .18s var(--spring),box-shadow .15s ease;animation:popin .5s var(--spring) both}
#songs .sg-tile::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(120% 70% at 28% 0%,rgba(255,255,255,.4),rgba(255,255,255,0) 58%)}
#songs .sg-tile:active,#songs .sg-tile.press{transform:scale(.93) translateY(2px);box-shadow:var(--shadow-sm),var(--lip)}
#songs .sg-te{position:relative;font-size:clamp(66px,11vmin,120px);line-height:1;filter:drop-shadow(0 8px 10px rgba(0,0,0,.18));animation:sgfloat 3.2s ease-in-out infinite}
#songs .sg-tile:nth-child(2) .sg-te{animation-delay:-.7s}#songs .sg-tile:nth-child(3) .sg-te{animation-delay:-1.4s}
#songs .sg-tile:nth-child(4) .sg-te{animation-delay:-2.1s}#songs .sg-tile:nth-child(5) .sg-te{animation-delay:-2.8s}
#songs .sg-tt{position:relative;font-weight:700;font-size:clamp(19px,2.2vw,27px);line-height:1.08;text-align:center;text-shadow:0 2px 3px rgba(0,0,0,.2);max-width:96%}
#songs .sg-tm{position:relative;font-size:clamp(16px,2vw,23px);line-height:1;background:rgba(255,255,255,.3);border-radius:999px;padding:6px 12px;letter-spacing:3px;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
#songs .sg-tgo{position:absolute;top:12px;right:12px;width:42px;height:42px;border-radius:50%;background:#fff;color:var(--c2);display:grid;place-items:center;
  font-size:16px;padding-left:3px;box-shadow:0 4px 10px rgba(0,0,0,.16)}
#songs .sg-t-twinkle::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.9;background:
  radial-gradient(circle at 13% 22%,#fff 0 1.7px,transparent 2.6px),radial-gradient(circle at 81% 72%,#fff 0 1.5px,transparent 2.4px),
  radial-gradient(circle at 22% 80%,#fff 0 1.3px,transparent 2.2px),radial-gradient(circle at 66% 14%,#fff 0 1.3px,transparent 2.2px),
  radial-gradient(circle at 90% 40%,#fff 0 1.7px,transparent 2.6px),radial-gradient(circle at 42% 30%,#fff 0 1px,transparent 1.8px)}
@keyframes sgfloat{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-8px) rotate(3deg)}}
/* player */
#songs .sg-top{flex:none;height:58px;display:flex;align-items:center;gap:10px;padding-left:72px}
#songs .sg-dots{flex:1;min-width:0;display:flex;justify-content:center;align-items:center;gap:clamp(6px,1vw,11px)}
#songs .sg-dot{width:44px;height:44px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:23px;line-height:1;background:rgba(255,255,255,.55);
  box-shadow:var(--shadow-sm),var(--lip);opacity:.5;transform:scale(.8);filter:saturate(.35);transition:transform .4s var(--spring),opacity .3s,filter .3s,background .3s}
#songs .sg-dot.done{opacity:.95;filter:none;background:#fff;transform:scale(.86)}
#songs .sg-dot.now{opacity:1;filter:none;background:#fff;transform:scale(1.16);box-shadow:var(--shadow-sm),var(--lip),0 0 0 4px var(--c-sun)}
#songs .sg-ctrl{flex:none;display:flex;align-items:center;gap:8px}
#songs .sg-speed{display:flex;gap:2px;padding:4px;border-radius:999px;background:var(--surface);box-shadow:var(--shadow-sm),var(--lip)}
#songs .sg-speed button{width:44px;height:38px;border:none;border-radius:999px;background:transparent;font-size:21px;line-height:1;cursor:pointer;opacity:.6;
  transition:opacity .2s,background .2s}
#songs .sg-speed button.on{opacity:1;background:var(--green-soft);box-shadow:inset 0 0 0 2px var(--green)}
#songs .sg-stage{position:relative;flex:1;min-height:0;border-radius:36px;overflow:hidden;box-shadow:var(--shadow),var(--lip);background:#EAF6FF;
  touch-action:none;cursor:pointer;isolation:isolate}
#songs .sg-deco{position:absolute;inset:0;pointer-events:none;z-index:0}
#songs .sg-d{position:absolute;font-style:normal;line-height:1;font-size:clamp(34px,6.4vmin,66px);filter:drop-shadow(0 4px 6px rgba(60,40,10,.12))}
#songs .sg-cloud{animation:sgdrift 14s ease-in-out infinite}
#songs .sg-cloud.c2{animation-duration:19s;animation-direction:reverse}
@keyframes sgdrift{0%,100%{transform:translateX(-12px)}50%{transform:translateX(16px)}}
#songs .sg-tap{position:absolute;left:0;right:0;top:0;bottom:0;display:grid;place-items:center;pointer-events:none;z-index:2}
#songs .sg-bounce,#songs .sg-pic{display:grid;place-items:center}
#songs .sg-pic{font-size:var(--pic);line-height:1;filter:drop-shadow(0 16px 18px rgba(60,40,10,.22))}
#songs .sg-em{display:block;line-height:1;font-style:normal}
#songs .sg-em.fx-spin{animation:sgspin 1.8s linear infinite}
#songs .sg-em.fx-star{animation:sgglow 1.9s ease-in-out infinite}
#songs .sg-em.fx-door{transform-origin:18% 50%;transition:transform .32s ease-in-out}
#songs .sg-em.fx-door.open{transform:perspective(700px) rotateY(-56deg)}
@keyframes sgspin{to{transform:rotate(360deg)}}
@keyframes sgglow{0%,100%{transform:scale(1) rotate(-5deg)}50%{transform:scale(1.07) rotate(5deg)}}
/* wipers windshield (sized in em of the picture) */
#songs .sg-ws{position:relative;display:block;width:1.3em;height:.84em;border-radius:.16em .16em .1em .1em;overflow:hidden;
  background:linear-gradient(170deg,#D6F2FF 0%,#9AD3F4 60%,#7CC2EC 100%);box-shadow:inset 0 0 0 .05em #3D4A5C,0 .05em 0 #2B3442}
#songs .sg-ws i{position:absolute;font-size:.14em;font-style:normal;line-height:1}
#songs .sg-wiper{position:absolute;left:50%;bottom:.05em;width:.04em;height:.74em;margin-left:-.02em;background:#2B3442;border-radius:.03em;
  transform-origin:50% 100%;transform:rotate(-60deg);transition:transform .3s ease-in-out}
#songs .sg-wiper::before{content:"";position:absolute;left:-.012em;top:0;width:.064em;height:.5em;background:#4A5568;border-radius:.03em}
#songs .sg-wiper.r{transform:rotate(60deg)}
/* farm */
#songs .sg-stage[data-st="farm"]{background:linear-gradient(180deg,#A6DCFF 0%,#DDF1FF 62%,#EAF7E2 100%)}
#songs .sg-hill{position:absolute;border-radius:50%}
#songs .sg-hill.h1{left:-18%;width:78%;bottom:-30%;height:62%;background:radial-gradient(120% 90% at 50% 0%,#A8E28C 0%,#6CC46A 60%,#58AF5C 100%)}
#songs .sg-hill.h2{right:-20%;width:80%;bottom:-36%;height:66%;background:radial-gradient(120% 90% at 50% 0%,#BCE996 0%,#7FCE6F 60%,#62B963 100%)}
#songs .sg-stage[data-st="farm"] .sg-tap{bottom:6%}
#songs .sg-parade{position:absolute;left:0;right:0;bottom:3%;display:flex;justify-content:center;gap:2.4%;font-size:clamp(38px,7vmin,74px);line-height:1;
  opacity:0;transform:translateY(40%);transition:opacity .4s,transform .5s var(--spring)}
#songs .sg-parade.on{opacity:1;transform:none}
#songs .sg-parade span{display:block;animation:sghop .45s ease-in-out infinite alternate}
@keyframes sghop{from{transform:translateY(0)}to{transform:translateY(-22%)}}
/* road */
#songs .sg-stage[data-st="road"]{background:linear-gradient(180deg,#9FD8FF 0%,#DDF2FF 70%,#EAF7E2 100%)}
#songs .sg-grass{position:absolute;left:0;right:0;bottom:22%;height:11%;background:linear-gradient(180deg,#A2DE86,#6FC265)}
#songs .sg-road{position:absolute;left:0;right:0;bottom:0;height:23%;background:linear-gradient(180deg,#7C818E,#5E6370);box-shadow:inset 0 6px 0 rgba(255,255,255,.18)}
#songs .sg-road::before{content:"";position:absolute;left:0;right:0;top:56%;height:6px;margin-top:-3px;opacity:.9;
  background:repeating-linear-gradient(90deg,#FFD45E 0 38px,transparent 38px 76px)}
#songs .sg-bus{position:absolute;bottom:30%;left:102%;font-style:normal;font-size:clamp(52px,10vmin,104px);line-height:1;
  animation:sgdrive 8s linear infinite;filter:drop-shadow(0 6px 6px rgba(0,0,0,.22))}
@keyframes sgdrive{from{left:102%}to{left:-24%}}
#songs .sg-stage[data-st="road"] .sg-tap{bottom:30%}
/* body */
#songs .sg-stage[data-st="body"]{background:
  radial-gradient(circle at 14% 22%,rgba(255,255,255,.7) 0 9%,transparent 9.5%),radial-gradient(circle at 88% 76%,rgba(255,255,255,.5) 0 12%,transparent 12.5%),
  radial-gradient(circle at 80% 15%,rgba(255,255,255,.45) 0 5%,transparent 5.5%),radial-gradient(circle at 9% 84%,rgba(255,255,255,.4) 0 6%,transparent 6.5%),
  linear-gradient(160deg,#FFEBD9 0%,#FFDCE6 100%)}
#songs .sg-body{display:block;height:calc(var(--pic) * 1.55);width:auto;overflow:visible}
#songs .sg-body .pt{transform-box:fill-box;transform-origin:50% 50%;transition:transform .28s var(--spring)}
#songs .sg-body .pt.on,#songs .sg-body .pt.tap{transform:scale(1.18)}
#songs .sg-body [data-part="eyes"].on,#songs .sg-body [data-part="nose"].on,#songs .sg-body [data-part="eyes"].tap,#songs .sg-body [data-part="nose"].tap{transform:scale(1.5)}
#songs .sg-body .pt.on>:not(g):not(.ck),#songs .sg-body .pt.tap>:not(g):not(.ck){stroke:#FFC23B;stroke-width:4.5px;paint-order:stroke}
#songs .sg-call{position:absolute;right:6%;top:50%;--cs:clamp(110px,19vmin,180px);width:var(--cs);height:var(--cs);margin-top:calc(var(--cs) / -2);border-radius:50%;
  background:#fff;box-shadow:var(--shadow),var(--lip);display:grid;place-items:center;font-size:clamp(58px,10.5vmin,104px);line-height:1;opacity:0;
  transform:scale(.5);transition:opacity .2s,transform .35s var(--spring);z-index:4;pointer-events:none}
#songs .sg-call.on{opacity:1;transform:scale(1)}
/* sunny */
#songs .sg-stage[data-st="sunny"]{background:radial-gradient(circle at 50% 46%,#FFF8D6 0%,#FFE48A 42%,#FFC75A 100%)}
#songs .sg-rays{position:absolute;left:50%;top:46%;width:180vmax;height:180vmax;margin:-90vmax 0 0 -90vmax;
  background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.34) 0deg 10deg,rgba(255,255,255,0) 10deg 24deg);animation:sgspin 48s linear infinite}
/* night */
#songs .sg-stage[data-st="night"]{background:radial-gradient(120% 95% at 50% 8%,#3D4FA0 0%,#212B6B 52%,#111743 100%)}
#songs .sg-tw{position:absolute;color:#FFF3C4;font-style:normal;line-height:1;animation:sgtwk 2.6s ease-in-out infinite;text-shadow:0 0 8px rgba(255,236,170,.8)}
@keyframes sgtwk{0%,100%{opacity:.25;transform:scale(.7)}50%{opacity:1;transform:scale(1.1)}}
#songs .sg-moon{position:absolute;right:7%;top:9%;font-size:clamp(48px,9vmin,92px);font-style:normal;line-height:1;filter:drop-shadow(0 0 18px rgba(255,236,170,.7))}
#songs .sg-stage[data-st="night"] .sg-pic{filter:drop-shadow(0 0 26px rgba(255,214,90,.85)) drop-shadow(0 0 60px rgba(255,214,90,.4))}
/* effects */
#songs .sg-fxl{position:absolute;inset:0;pointer-events:none;z-index:3;overflow:hidden}
#songs .sg-note{position:absolute;font-family:var(--font-d);font-weight:700;font-size:clamp(28px,4.6vmin,46px);line-height:1;
  text-shadow:0 2px 0 rgba(255,255,255,.65);animation:sgnote 1.7s ease-out forwards}
#songs .sg-note.gem{font-size:clamp(44px,8vmin,80px);animation-duration:2.2s}
@keyframes sgnote{0%{opacity:0;transform:translate(0,0) scale(.6)}15%{opacity:1}100%{opacity:0;transform:translate(var(--dx,20px),-170px) scale(1.15) rotate(var(--rot,10deg))}}
#songs .sg-ring{position:absolute;border:6px solid rgba(255,255,255,.95);border-radius:50%;animation:sgring .6s ease-out forwards}
@keyframes sgring{from{opacity:.95;transform:scale(.45)}to{opacity:0;transform:scale(1.5)}}
#songs .sg-badge{position:absolute;top:14px;right:16px;z-index:5;background:#fff;border-radius:999px;padding:8px 16px;font-family:var(--font-d);font-weight:700;
  font-size:20px;color:#E8573A;box-shadow:var(--shadow-sm),var(--lip);opacity:0;transform:translateY(-10px);transition:opacity .3s,transform .4s var(--spring);pointer-events:none}
#songs .sg-badge.on{opacity:1;transform:none}
/* lyric line — for the grown-up */
#songs .sg-lyric{flex:none;height:calc(2.5em + 22px);font-size:clamp(19px,1.6vw + 10px,30px);display:flex;align-items:center;justify-content:center;
  padding:11px 24px;border-radius:26px;background:rgba(255,255,255,.93);box-shadow:var(--shadow-sm),var(--lip);font-family:var(--font-d);font-weight:600;
  line-height:1.24;text-align:center;color:#C4B8A8}
#songs .sg-line{max-width:100%}
#songs .sg-w{white-space:nowrap}
#songs .sg-s.sung{color:var(--ink)}
#songs .sg-s.now{color:#E8573A;background:linear-gradient(transparent 64%,rgba(255,194,59,.6) 64%);border-radius:3px}
@media (orientation:portrait){
  #songs{--pic:clamp(160px,48vmin,480px)}
  #songs .sg-tile{--tw:clamp(190px,43vw,390px);--th:clamp(170px,25.5vh,330px)}
  #songs .sg-body{height:calc(var(--pic) * 1.8)}
  #songs .sg-call{right:5%;top:auto;bottom:5%;margin-top:0}
}
/* the core's gentle night mode darkens the sky; lift our on-background bits to match (cards stay lit) */
@media (prefers-color-scheme:dark){
  #songs .sg-title{color:#EAF6EE}
  #songs .sg-dot{background:rgba(255,255,255,.3)}
  #songs .sg-dot.done,#songs .sg-dot.now{background:#fff}
}
@media (prefers-reduced-motion:reduce){
  #songs .sg-te,#songs .sg-cloud,#songs .sg-bus,#songs .sg-rays,#songs .sg-tw,#songs .sg-em,#songs .sg-parade span,#songs .sg-tile{animation:none !important}
  #songs .sg-note,#songs .sg-ring{display:none}
  #songs .sg-bus{left:7%}
}`;

const BODY_SVG = `<svg class="sg-body" viewBox="0 0 200 340" aria-hidden="true">
<defs>
 <radialGradient id="sgSkin" cx="42%" cy="34%" r="72%"><stop offset="0" stop-color="#FFE3CC"/><stop offset="1" stop-color="#EFAE86"/></radialGradient>
 <linearGradient id="sgShirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5AD6E2"/><stop offset="1" stop-color="#1FA2B2"/></linearGradient>
 <linearGradient id="sgPants" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7280DA"/><stop offset="1" stop-color="#4655A8"/></linearGradient>
</defs>
<rect x="30" y="132" width="24" height="46" rx="12" fill="url(#sgShirt)"/><rect x="33" y="166" width="18" height="54" rx="9" fill="url(#sgSkin)"/>
<circle cx="42" cy="224" r="11" fill="url(#sgSkin)"/>
<rect x="146" y="132" width="24" height="46" rx="12" fill="url(#sgShirt)"/><rect x="149" y="166" width="18" height="54" rx="9" fill="url(#sgSkin)"/>
<circle cx="158" cy="224" r="11" fill="url(#sgSkin)"/>
<rect x="70" y="250" width="24" height="68" rx="12" fill="url(#sgSkin)"/><rect x="106" y="250" width="24" height="68" rx="12" fill="url(#sgSkin)"/>
<path d="M60 222H140V258Q140 266 132 266H107Q100 266 100 259Q100 266 93 266H68Q60 266 60 258Z" fill="url(#sgPants)"/>
<path d="M56 150Q56 128 80 126H120Q144 128 144 150L140 222Q140 232 130 232H70Q60 232 60 222Z" fill="url(#sgShirt)"/>
<rect x="89" y="110" width="22" height="22" rx="8" fill="url(#sgSkin)"/>
<g class="pt" data-part="knees"><circle cx="82" cy="286" r="11" fill="#F0B08C"/><circle cx="118" cy="286" r="11" fill="#F0B08C"/></g>
<g class="pt" data-part="toes"><ellipse cx="78" cy="322" rx="21" ry="12" fill="url(#sgSkin)"/><ellipse cx="122" cy="322" rx="21" ry="12" fill="url(#sgSkin)"/>
 <circle cx="61" cy="327" r="4" fill="#F7C6A6"/><circle cx="68" cy="331" r="3.6" fill="#F7C6A6"/><circle cx="75" cy="333" r="3.4" fill="#F7C6A6"/><circle cx="82" cy="333" r="3.2" fill="#F7C6A6"/><circle cx="89" cy="331" r="3" fill="#F7C6A6"/>
 <circle cx="139" cy="327" r="4" fill="#F7C6A6"/><circle cx="132" cy="331" r="3.6" fill="#F7C6A6"/><circle cx="125" cy="333" r="3.4" fill="#F7C6A6"/><circle cx="118" cy="333" r="3.2" fill="#F7C6A6"/><circle cx="111" cy="331" r="3" fill="#F7C6A6"/></g>
<g class="pt" data-part="shoulders"><circle cx="62" cy="143" r="17" fill="#40C6D4"/><circle cx="138" cy="143" r="17" fill="#40C6D4"/></g>
<g class="pt" data-part="head">
 <g class="pt" data-part="ears"><circle cx="52" cy="74" r="12.5" fill="url(#sgSkin)"/><circle cx="148" cy="74" r="12.5" fill="url(#sgSkin)"/></g>
 <circle cx="100" cy="68" r="50" fill="url(#sgSkin)"/>
 <path d="M50 66Q50 16 100 16Q150 16 150 66Q141 41 114 37Q120 47 108 51Q96 36 70 44Q55 51 50 66Z" fill="#5B3A24"/>
 <circle class="ck" cx="73" cy="93" r="8" fill="#FF8FA0" opacity=".42"/><circle class="ck" cx="127" cy="93" r="8" fill="#FF8FA0" opacity=".42"/>
 <g class="pt" data-part="eyes"><ellipse cx="80" cy="73" rx="6.5" ry="8.5" fill="#3A2A20"/><ellipse cx="120" cy="73" rx="6.5" ry="8.5" fill="#3A2A20"/>
  <circle cx="82.6" cy="69.5" r="2.4" fill="#fff"/><circle cx="122.6" cy="69.5" r="2.4" fill="#fff"/></g>
 <g class="pt" data-part="nose"><ellipse cx="100" cy="87" rx="6.2" ry="4.8" fill="#E3946C"/></g>
 <g class="pt" data-part="mouth"><path d="M84 99Q100 117 116 99Q100 107 84 99Z" fill="#D9534F"/></g>
</g>
</svg>`;

function decoHTML(st){
  if(st==='farm') return '<i class="sg-d sg-cloud" style="left:6%;top:7%">☁️</i><i class="sg-d sg-cloud c2" style="right:9%;top:12%">☁️</i>'+
    '<div class="sg-hill h1"></div><div class="sg-hill h2"></div>'+
    '<i class="sg-d" style="left:3%;bottom:5%">🌻</i><i class="sg-d" style="left:12%;bottom:15%;font-size:clamp(28px,5vmin,52px)">🌳</i>'+
    '<i class="sg-d" style="right:4%;bottom:6%">🌾</i><i class="sg-d" style="right:13%;bottom:16%;font-size:clamp(26px,4.6vmin,48px)">🌻</i>'+
    '<div class="sg-parade"></div>';
  if(st==='road') return '<i class="sg-d sg-cloud" style="left:7%;top:8%">☁️</i><i class="sg-d sg-cloud c2" style="right:11%;top:14%">☁️</i>'+
    '<div class="sg-grass"></div><i class="sg-d" style="left:4%;bottom:27%">🌳</i><i class="sg-d" style="left:15%;bottom:28%;font-size:clamp(26px,4.6vmin,48px)">🌷</i>'+
    '<i class="sg-d" style="right:5%;bottom:27%">🏠</i><i class="sg-d" style="right:17%;bottom:28%;font-size:clamp(26px,4.6vmin,48px)">🌳</i>'+
    '<div class="sg-road"></div><i class="sg-bus">🚌</i>';
  if(st==='sunny') return '<div class="sg-rays"></div><i class="sg-d" style="left:5%;top:7%">🌈</i><i class="sg-d sg-cloud" style="right:7%;top:9%">☁️</i>'+
    '<i class="sg-d" style="left:7%;bottom:7%">🌼</i><i class="sg-d" style="right:6%;bottom:8%">🌼</i>';
  if(st==='night'){ let s='';
    for(let i=0;i<26;i++){ const x=(i*37.7+5)%96, y=(i*23.3)%64+3;
      s+=`<i class="sg-tw" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;animation-delay:${((i%7)*0.37).toFixed(2)}s;font-size:${10+(i%4)*5}px">✦</i>`; }
    return s+'<i class="sg-moon">🌙</i>'; }
  return '';
}

const tilesHTML = SONGS.map((s,i)=>`<button class="sg-tile sg-t-${s.id}" data-song="${s.id}" style="--c1:${s.c1};--c2:${s.c2};animation-delay:${(i*0.06).toFixed(2)}s" aria-label="${esc(s.title)}">`+
  `<span class="sg-tgo" aria-hidden="true">▶</span><span class="sg-te">${s.e}</span><span class="sg-tt">${esc(s.title)}</span><span class="sg-tm" aria-hidden="true">${s.mini}</span></button>`).join('');
const HTML = `
<div class="sg-view sg-pick">
  <div class="sg-head"><span class="sg-title">🎤 Sing-Along</span></div>
  <div class="sg-grid">${tilesHTML}</div>
</div>
<div class="sg-view sg-play" hidden>
  <div class="sg-top">
    <div class="sg-dots"></div>
    <div class="sg-ctrl">
      <div class="sg-speed" role="group" aria-label="Speed"><button data-sp="slow" aria-label="Slower">🐢</button><button data-sp="fast" aria-label="Faster">🐇</button></div>
      <button class="iconbtn small sg-skip" aria-label="Next verse">⏭</button>
      <button class="iconbtn small sg-stop" aria-label="Stop (hold)">⏹</button>
    </div>
  </div>
  <div class="sg-stage">
    <div class="sg-deco"></div>
    <div class="sg-tap"><div class="sg-bounce"><div class="sg-pic"><span class="sg-em"></span></div></div></div>
    <div class="sg-call"></div>
    <div class="sg-badge"></div>
    <div class="sg-fxl"></div>
  </div>
  <div class="sg-lyric"><div class="sg-line"></div></div>
</div>`;

/* ---------- build the screen ---------- */
if(!document.getElementById('songs-css')){
  const st=document.createElement('style'); st.id='songs-css'; st.textContent=CSS; document.head.appendChild(st); }
const sec = Z.registerScreen(SCREEN, HTML);
if(!sec) return;
const q = s => sec.querySelector(s);
const $pick=q('.sg-pick'), $play=q('.sg-play'), $grid=q('.sg-grid'), $dots=q('.sg-dots'), $speed=q('.sg-speed');
const $stage=q('.sg-stage'), $deco=q('.sg-deco'), $bounce=q('.sg-bounce'), $pic=q('.sg-pic'), $em=q('.sg-em');
const $call=q('.sg-call'), $badge=q('.sg-badge'), $fxl=q('.sg-fxl'), $line=q('.sg-line');

/* ---------- speed (grown-up control, remembered per device) ---------- */
let speed='normal';
try{ const v=localStorage.getItem('zayn-songs-speed'); if(v==='slow'||v==='fast') speed=v; }catch(e){}

const speedMul = () => (speed==='slow' ? 0.8 : speed==='fast' ? 1.2 : 1);
function paintSpeed(){ $speed.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.sp===speed)); }
paintSpeed();

/* ---------- small animation helpers (Web Animations, motion-safe) ---------- */
const SPRING='cubic-bezier(.34,1.56,.64,1)';
function anim(el, kf, ms, easing){ if(!el || !el.animate) return null;
  try{ return el.animate(reduced() ? [{opacity:1},{opacity:.7},{opacity:1}] : kf, {duration:ms, easing:easing||'ease-out'}); }catch(e){ return null; } }
const KF = {
  pop:   [{transform:'scale(1)'},{transform:'scale(1.17)',offset:.35},{transform:'scale(.95)',offset:.72},{transform:'scale(1)'}],
  beat:  [{transform:'translateY(0) scale(1,1)'},{transform:'translateY(-3.5%) scale(.97,1.03)',offset:.4},{transform:'translateY(0) scale(1.03,.97)',offset:.78},{transform:'translateY(0) scale(1,1)'}],
  popin: [{transform:'scale(.45) rotate(-12deg)'},{transform:'scale(1.1) rotate(3deg)',offset:.6},{transform:'scale(1) rotate(0)'}],   // never invisible, even if frames stall
  clap:  [{transform:'scale(1)'},{transform:'scale(.76,1.08)',offset:.3},{transform:'scale(1.13)',offset:.62},{transform:'scale(1)'}],
  stomp: [{transform:'translateY(0)'},{transform:'translateY(-15%)',offset:.35},{transform:'translateY(3%) scale(1.1,.9)',offset:.7},{transform:'translateY(0)'}],
  hooray:[{transform:'translateY(0) rotate(0)'},{transform:'translateY(-18%) rotate(-10deg) scale(1.12)',offset:.45},{transform:'translateY(0) rotate(6deg)',offset:.8},{transform:'translateY(0) rotate(0)'}],
  wobble:[{transform:'rotate(0)'},{transform:'rotate(-13deg)',offset:.3},{transform:'rotate(11deg)',offset:.65},{transform:'rotate(0)'}],
  pulse: [{transform:'scale(1)'},{transform:'scale(1.16)',offset:.4},{transform:'scale(1)'}],
  shake: [{transform:'translate(0,0)'},{transform:'translate(-5px,2px)'},{transform:'translate(5px,-2px)'},{transform:'translate(0,0)'}],
};
const T = new Set();                                   // every visual timeout we start (cleared by stop)
function later(fn, ms){ const id=setTimeout(()=>{ T.delete(id); try{ fn(); }catch(e){} }, ms); T.add(id); return id; }
function clearLater(){ T.forEach(id=>clearTimeout(id)); T.clear(); }
function picRect(){ const r=$pic.getBoundingClientRect(), s=$stage.getBoundingClientRect();
  return {x:r.left-s.left+r.width/2, y:r.top-s.top+r.height/2, w:r.width, h:r.height}; }
function floatNote(ch, cls){ if(reduced() || $fxl.childElementCount>10) return;
  const p=picRect(), n=document.createElement('span'); n.className='sg-note'+(cls?' '+cls:''); n.textContent=ch;
  const COL=['#FF7A59','#26B6C6','#9482F0','#5DBE6E','#F377AC','#F4A92B'];
  n.style.left=(p.x+(Math.random()-.5)*p.w*0.9)+'px'; n.style.top=(p.y-p.h*0.15+(Math.random()-.5)*p.h*0.4)+'px';
  n.style.color=COL[Math.floor(Math.random()*COL.length)];
  n.style.setProperty('--dx',((Math.random()-.5)*120).toFixed(0)+'px'); n.style.setProperty('--rot',((Math.random()-.5)*40).toFixed(0)+'deg');
  n.addEventListener('animationend',()=>n.remove()); $fxl.appendChild(n); }
function ring(){ if(reduced()) return; const p=picRect(), r=document.createElement('span'), d=Math.max(80,p.w*0.9);
  r.className='sg-ring'; r.style.cssText=`left:${p.x-d/2}px;top:${p.y-d/2}px;width:${d}px;height:${d}px`;
  r.addEventListener('animationend',()=>r.remove()); $fxl.appendChild(r); }
function sparkleAtPoint(x,y){ const d=document.createElement('div');
  d.style.cssText=`position:fixed;left:${x}px;top:${y}px;width:2px;height:2px;pointer-events:none`;
  document.body.appendChild(d); try{ Z.sparkleAt(d); }catch(e){} d.remove(); }

/* =====================================================================
   PLAYBACK — look-ahead scheduler. Audio is scheduled ~160 ms ahead on the
   AudioContext clock; visuals are queued and fired from the same 25 ms tick.
   ===================================================================== */
const LOOK=0.16, TICK=25;
let S=null;                 // current playback state (null = nothing playing)
let viewSong=null;          // song shown on the stage (for taps)

function spbFor(vi){ const v=S.song.verses[vi]; return 60/(S.song.bpm*speedMul()*((v&&v.rate)||1)); }
function pushVis(t, o){ o.t=t; const a=S.vis; let i=a.length; while(i>0 && a[i-1].t>t) i--; a.splice(i,0,o); }

function playSong(id){
  const song=BY_ID[id]; if(!song) return false;
  stopPlayback();
  ensureAudio();
  showView('play'); setupStage(song);
  S={song, vi:0, i:0, tNext:clock()+0.45, vis:[], timer:null, pic:null, hl:null, cur:-1, lk:'', sylEls:[], beatN:0,
     ended:false, done:false, paused:false, pauseAt:0};
  newMaster();
  setPic(song.first || song.verses[0].pic, true);
  renderLine(0,0);
  pushVis(S.tNext,{verse:0});
  tick();
  return true;
}

function tick(){
  if(!S || S.paused || S.done) return;
  S.timer=null;
  const now=clock();
  try{
    while(!S.ended && S.tNext < now+LOOK){
      const cv=S.song.cv[S.vi];
      if(S.i>=cv.evs.length){
        if(S.vi+1<S.song.cv.length){ S.vi++; S.i=0; pushVis(S.tNext,{verse:S.vi}); continue; }
        S.ended=true; pushVis(S.tNext+0.5,{end:true}); break;
      }
      const ev=cv.evs[S.i++], t=S.tNext, spb=spbFor(S.vi), dur=ev.d*spb, verse=S.song.verses[S.vi];
      schedAudio(ev, verse, t-now, dur, spb);
      pushVis(t,{ev, vi:S.vi, spb});
      for(let b=Math.ceil(ev.b+1e-6); b<ev.b+ev.d-1e-6; b++) pushVis(t+(b-ev.b)*spb,{beat:true, spb});   // keep bouncing through long notes
      S.tNext=t+dur;
    }
    while(S && !S.done && S.vis.length && S.vis[0].t<=now+0.012) fire(S.vis.shift());
  }catch(e){ /* a bad event must never kill the song loop */ }
  if(S && !S.paused && !S.done) S.timer=setTimeout(tick, TICK);
}

function schedAudio(ev, verse, when, dur, spb){
  if(ev.m!=null){ const len=Math.min(dur*0.94, 1.5);
    osc('triangle', hz(ev.m), when, len, 0.15);
    if(S.song.bell) osc('sine', hz(ev.m+12), when, Math.min(len,1.1), 0.035); }
  for(const m of ev.marks){ if(m.slice(0,2)==='B='){ const b=midi(m.slice(2)); if(b!=null){ const bl=Math.min(spb*1.7,1.5); osc('sine', hz(b), when, bl, 0.13, 0.02); osc('sine', hz(b+12), when, bl*0.8, 0.045, 0.02); } } }
  if(ev.hit) hitSound(verse.hit, when);
  if(ev.syl && verse.sfx) sylSound(verse.sfx, ev.syl.t, when);
}

function fire(v){
  if(v.verse!=null){ onVerse(v.verse); return; }
  if(v.end){ finish(); return; }
  if(v.beat){ beat(v.spb); return; }
  const ev=v.ev, verse=S.song.verses[v.vi];
  if(ev.b%1===0) beat(v.spb);
  if(S.lk!==v.vi+':'+ev.line) renderLine(v.vi, ev.line);
  if(ev.syl) markSyl(ev.syl.i);
  for(const m of ev.marks) mark(m, verse);
  if(ev.syl && verse.sfx) sylVis(verse.sfx, ev.syl.t);
  if(ev.hit) hitVis(verse.hit);
}

function mark(m, verse){
  const eq=m.indexOf('='), k=eq<0?m:m.slice(0,eq), val=eq<0?'':m.slice(eq+1);
  if(k==='pic') setPic(val ? PICS[val] : verse.pic);
  else if(k==='say') songSay(val || (verse.pic && verse.pic.key));
  else if(k==='snd') songSay(verse.snd);
  else if(k==='hl') hl(val||null);
  else if(k==='parade') parade();
  else if(k==='gem') floatNote('💎','gem');
}

function onVerse(vi){
  S.cur=vi; setDots(vi);
  const v=S.song.verses[vi];
  if(v.badge){ $badge.textContent=v.badge; $badge.classList.add('on'); later(()=>$badge.classList.remove('on'), 2600); }
}

function beat(spb){
  if(!reduced()) anim($bounce, KF.beat, Math.min(spb*900, 560), 'ease-in-out');
  if((S.beatN++)%2===0) floatNote(Math.random()<.5?'♪':'♫');
}

function finish(){
  if(!S || S.done) return;
  S.done=true; if(S.timer){ clearTimeout(S.timer); S.timer=null; }
  hl(null); setDots(S.song.cv.length); markSyl(1e9);
  try{ Z.complete(SCREEN); }catch(e){}
}

function pause(){ if(!S || S.paused || S.done) return;
  S.paused=true; S.pauseAt=clock(); if(S.timer){ clearTimeout(S.timer); S.timer=null; } killMaster(); }
function resume(){ if(!S || !S.paused) return;
  const shift=clock()-S.pauseAt+0.2; S.paused=false; S.tNext+=shift; S.vis.forEach(v=>{ v.t+=shift; });
  ensureAudio(); newMaster(); tick(); }

function skipVerse(){
  if(!S || S.done) return;
  const next=Math.max(S.cur,0)+1;
  killMaster(); newMaster(); S.vis=[];
  if(next>=S.song.cv.length){ finish(); return; }
  S.vi=next; S.i=0; S.ended=false; S.tNext=clock()+0.25; pushVis(S.tNext,{verse:next});
  if(!S.timer && !S.paused) tick();
}

/* stop everything this module started: scheduler, audio nodes, timers, speech */
function stopPlayback(){
  const wasPlaying = !!(S && !S.done);
  if(S){ if(S.timer) clearTimeout(S.timer); S.vis=[]; S.timer=null; S=null; }
  killMaster(); clearLater();
  if(wasPlaying){ try{ Z.stopAudio && Z.stopAudio(); }catch(e){} }
  try{ $fxl.textContent=''; $call.classList.remove('on'); $badge.classList.remove('on'); }catch(e){}
}

/* ---------- stage + view ---------- */
function showView(v){ $pick.hidden = v!=='pick'; $play.hidden = v!=='play'; }
function setupStage(song){
  viewSong=song;
  $stage.dataset.st=song.st; $stage.dataset.song=song.id;
  $deco.innerHTML=decoHTML(song.st);
  $fxl.textContent=''; $call.classList.remove('on'); $badge.classList.remove('on');
  $dots.innerHTML=song.verses.map(v=>`<span class="sg-dot">${v.dot||'•'}</span>`).join('');
  $em.className='sg-em'; $em.textContent='';
}
function setPic(p, quiet){
  if(!p || !S) return;
  S.pic=p;
  $em.className='sg-em'+(p.fx?' fx-'+p.fx:'');
  if(p.fx==='body'){ if(!$em.querySelector('.sg-body')) $em.innerHTML=BODY_SVG; }
  else if(p.html) $em.innerHTML=p.html; else $em.textContent=p.e;
  if(!quiet) anim($pic, KF.popin, 560, SPRING);
}
function setDots(vi){ Array.prototype.forEach.call($dots.children,(d,i)=>{ d.classList.toggle('done',i<vi); d.classList.toggle('now',i===vi); }); }
function renderLine(vi, li){
  const ln=S.song.cv[vi].lines[li]; S.lk=vi+':'+li; let k=0;
  $line.innerHTML=ln.words.map(w=>'<span class="sg-w">'+w.map(s=>`<span class="sg-s" data-i="${k++}">${esc(s)}</span>`).join('')+'</span>').join(' ');
  S.sylEls=Array.prototype.slice.call($line.querySelectorAll('.sg-s'));
}
function markSyl(i){ if(!S) return; S.sylEls.forEach((el,j)=>{ el.classList.toggle('sung', j<i); el.classList.toggle('now', j===i); }); }
function hl(part){
  if(!S) return; S.hl=part||null;
  $em.querySelectorAll('.pt.on').forEach(g=>g.classList.remove('on'));
  if(part){ const g=$em.querySelector(`[data-part="${part}"]`); if(g) g.classList.add('on');
    if(PART[part]){ $call.textContent=PART[part].e; $call.classList.add('on'); anim($call, KF.pulse, 260); } }
  else $call.classList.remove('on');
}
function parade(){ const p=$deco.querySelector('.sg-parade'); if(!p) return;
  p.innerHTML=FARM.map((a,i)=>`<span style="animation-delay:${(i*0.09).toFixed(2)}s">${a.e}</span>`).join(''); p.classList.add('on'); }
function sylVis(fx, w){
  if(fx==='swish' && w==='swish'){ const wp=$em.querySelector('.sg-wiper'); if(wp) wp.classList.toggle('r'); }
  else if(fx==='beep' && w==='beep'){ anim($pic, KF.pulse, 240); ring(); }
  else if(fx==='door'){ if(w==='o') $em.classList.add('open'); else if(w==='shut') $em.classList.remove('open'); }
  else if(fx==='wah' && w==='wah') anim($pic, KF.wobble, 380);
  else if(fx==='spin' && w==='round') anim($pic, KF.pulse, 260);
}
function hitVis(kind){
  anim($pic, KF[kind]||KF.pulse, kind==='hooray'?480:kind==='stomp'?340:300, kind==='clap'?'ease-out':SPRING);
  if(kind==='stomp') anim($stage, KF.shake, 220);
  try{ Z.sparkleAt($pic); }catch(e){}
}

/* ---------- the child's taps ---------- */
$stage.addEventListener('pointerdown', e=>{
  e.preventDefault();
  ensureAudio();
  if(!S || !viewSong) return;
  let key = S.pic && S.pic.key, at=null;
  if(viewSong.id==='head'){
    const g = e.target && e.target.closest ? e.target.closest('[data-part]') : null;
    const part = g ? g.getAttribute('data-part') : (S.hl || 'head');
    key = PART[part] ? PART[part].key : key;
    const el = g || $em.querySelector(`[data-part="${part}"]`);
    if(el){ el.classList.add('tap'); later(()=>el.classList.remove('tap'), 650); at=el; }
    if(PART[part]){ $call.textContent=PART[part].e; $call.classList.add('on'); anim($call, KF.pulse, 260);
      if(!S.hl) later(()=>{ if(S && !S.hl) $call.classList.remove('on'); }, 1200); }
  }
  anim(q('.sg-tap'), KF.pop, 420, SPRING);
  try{ Z.pop(); }catch(err){}
  if(at){ try{ Z.sparkleAt(at); }catch(err){} } else sparkleAtPoint(e.clientX, e.clientY);
  tapSay(key);
  unit(key);
}, {passive:false});

/* ---------- picker taps ---------- */
$grid.addEventListener('pointerdown', e=>{
  const b = e.target && e.target.closest ? e.target.closest('.sg-tile') : null; if(!b) return;
  e.preventDefault();
  ensureAudio();
  b.classList.add('press'); anim(b, KF.pop, 300, SPRING);
  try{ Z.chime(); }catch(err){}
  unit();
  const id=b.dataset.song;
  later(()=>{ b.classList.remove('press'); if(sec.classList.contains('on') && !$pick.hidden) playSong(id); }, 170);
}, {passive:false});

/* ---------- grown-up controls ---------- */
$speed.addEventListener('pointerdown', e=>{
  const b = e.target && e.target.closest ? e.target.closest('button[data-sp]') : null; if(!b) return;
  e.preventDefault(); speed = speed===b.dataset.sp ? 'normal' : b.dataset.sp; paintSpeed();
  try{ localStorage.setItem('zayn-songs-speed', speed); }catch(err){}
  try{ Z.pop(); }catch(err){}
}, {passive:false});
q('.sg-skip').addEventListener('pointerdown', e=>{ e.preventDefault(); try{ Z.pop(); }catch(err){} skipVerse(); }, {passive:false});
const $stop=q('.sg-stop');
if(Z.makeHold) Z.makeHold($stop, 600, ()=>{ stopPlayback(); showView('pick'); });
else $stop.addEventListener('click', ()=>{ stopPlayback(); showView('pick'); });

/* pause while the app is hidden; never let music outlive the screen */
document.addEventListener('visibilitychange', ()=>{ try{
  if(document.visibilityState==='hidden') pause(); else if(S && S.paused) resume(); }catch(e){} });
try{ Z.on && Z.on('show', d=>{ if(d && d.id!==SCREEN && S) stopPlayback(); }); }catch(e){}

/* ---------- mode contract ---------- */
function start(opts){
  stopPlayback(); ensureAudio(); showView('pick');
  try{ Z.show(SCREEN); }catch(e){}
  const id=resolve(opts && opts.song);
  if(id) playSong(id);
}
function stop(){ stopPlayback(); showView('pick'); }
function again(){ stopPlayback(); showView('pick'); try{ Z.show(SCREEN); }catch(e){} }

Z.registerMode({id:SCREEN, label:'Sing-Along', ico:'🎤', group:'sing',
  color:'linear-gradient(160deg,#FF8FB1 0%,#F2607E 58%,#E0485F 100%)', start, stop, again});
try{ Z.addRecKeys(Object.keys(WORDS).map(k=>({key:k, w:WORDS[k][0], e:WORDS[k][1], group:'Songs'}))); }catch(e){}

window.ZSongs = {
  play(songId){ const id=resolve(songId); if(!id) return false;
    try{ if(Z.activeExt && Z.activeExt()===SCREEN){ Z.show(SCREEN); return playSong(id); }
      return !!Z.openMode(SCREEN, {song:id}); }catch(e){ return false; } },
  list(){ return SONGS.map(s=>s.id); },
};
}catch(e){ try{ console.warn('songs.js: Sing-Along not loaded', e); }catch(_){} }
})();
