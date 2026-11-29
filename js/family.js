/* js/family.js — "My People" for Zayn's Play & Learn (v3).
   Real family faces + their names, spoken in a grown-up's own voice once recorded.

   PRIVACY: family photos never leave this device. They live ONLY in IndexedDB
   'zayn-family' → store 'people' as small (≤600px, center-cropped) JPEG Blobs.
   No network, no localStorage, and image data is never logged.

   Talks to the app only through window.ZApp
   (contract: docs/superpowers/specs/2026-11-29-zayn-v3-big-kid.md).

   Registers:
     theme   'people'        (My People — items keyed 'people-<id>', first in the strip)
     face    hook            (it.photo → <img class="photoface">)
     mode    'family'        (kid screen #family: one big face at a time)
     screen  'familyAdmin'   (grown-up manager, opened from ⚙️ → Family photos)
     rec key 'people-its'    ("It's…" — said before a name; parents can record it)
   Exposes window.ZFamily = { list(), count(), ready, openAdmin() } and emits ZApp 'family' {count}. */
(function(){
  'use strict';
  const Z = window.ZApp;
  if(!Z) return;

  const DB_NAME='zayn-family', STORE='people';
  const THEME_ID='people', KEY_PREFIX='people-', ITS_KEY='people-its';
  const MAX_SIDE=600, JPEG_Q=0.85, NAME_MAX=24;
  const CHIPS=['Mama','Baba','Zayn','Layla','Dado','Dadi','Nana','Nani','Grandpa','Grandma'];
  // fallback emoji (recorder list + any module that shows it.e instead of the photo face)
  const EMOJI={mama:'👩',baba:'👨',zayn:'👦',layla:'👶',dado:'👴',dadi:'👵',nana:'👴',nani:'👵',grandpa:'👴',grandma:'👵'};
  const TAPES=['#FFC23B','#26B6C6','#F377AC','#5DBE6E','#9482F0','#FF7A59'];
  const TILTS=[-2.2,1.8,-1.3,2.4,-1.8,1.2];
  const MODE_ICO='👨‍👩‍👧‍👦';
  const SVG_L='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.2 4.6 7.4 12l7.8 7.4" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SVG_R='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.8 4.6 16.6 12l-7.8 7.4" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SVG_HEART='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.3 4.3 2.6.1.2.4.2.5 0 .7-1.3 2.1-2.6 4.3-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>';

  let people=[];              // sorted by order: {id,name,rel,order,photo:Blob,createdTs}
  const urls={}, urlBlob={};  // id → objectURL of the photo (and the Blob it was made from)
  let loaded=false, itsAdded=false, stripDirty=false;
  let ready=Promise.resolve();

  /* ------------------------------------------------------------------ helpers */
  const $=(sel,root)=>(root||document).querySelector(sel);
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cleanName=s=>String(s||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,NAME_MAX);
  const byOrder=(a,b)=>(a.order-b.order)||(a.createdTs-b.createdTs);
  const keyOf=p=>KEY_PREFIX+p.id;
  const onScreen=id=>{ const s=document.getElementById(id); return !!(s&&s.classList.contains('on')); };
  const reduced=()=>{ try{ return matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return false; } };
  const secure=()=>!!(Z.rec&&Z.rec.secure);
  function rid(){
    const a='abcdefghijkmnpqrstuvwxyz23456789'; let s='';
    try{ const b=new Uint8Array(6); crypto.getRandomValues(b); b.forEach(x=>{ s+=a[x%a.length]; }); }
    catch(e){ for(let i=0;i<6;i++) s+=a[Math.floor(Math.random()*a.length)]; }
    return people.some(p=>p.id===s) ? rid() : s;
  }
  function relFor(name){   // "Nani Amina" → 'nani'; free names → ''
    const words=String(name||'').toLowerCase().split(/\s+/);
    const hit=CHIPS.find(c=>words.includes(c.toLowerCase()));
    return hit?hit.toLowerCase():'';
  }
  const emojiFor=p=>EMOJI[p.rel]||EMOJI[relFor(p.name)]||'😊';
  function revoke(u){ try{ if(u) URL.revokeObjectURL(u); }catch(e){} }

  /* ------------------------------------------------------------------ storage (IndexedDB only) */
  let _db=null, _dbP=null;
  function db(){
    if(_db) return Promise.resolve(_db);
    if(_dbP) return _dbP;
    _dbP=new Promise(res=>{
      let r; try{ r=indexedDB.open(DB_NAME,1); }catch(e){ res(null); return; }
      r.onupgradeneeded=()=>{ try{ const d=r.result; if(!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE,{keyPath:'id'}); }catch(e){} };
      r.onsuccess=()=>{ _db=r.result; try{ _db.onversionchange=()=>{ try{ _db.close(); }catch(e){} _db=null; }; }catch(e){} res(_db); };
      r.onerror=()=>res(null); r.onblocked=()=>res(null);
    }).then(d=>{ _dbP=null; return d; });
    return _dbP;
  }
  function txDone(tx){ return new Promise((ok,no)=>{ tx.oncomplete=()=>ok(true); tx.onerror=()=>no(tx.error); tx.onabort=()=>no(tx.error); }); }
  async function dbAll(){
    const d=await db(); if(!d) return [];
    try{ return await new Promise(ok=>{ const rq=d.transaction(STORE,'readonly').objectStore(STORE).getAll();
      rq.onsuccess=()=>ok(rq.result||[]); rq.onerror=()=>ok([]); }); }catch(e){ return []; }
  }
  async function dbPut(p){
    const d=await db(); if(!d) return false;
    const rec={id:p.id,name:p.name,rel:p.rel||'',order:p.order,photo:p.photo,createdTs:p.createdTs};
    const put=async r=>{ const tx=d.transaction(STORE,'readwrite'); tx.objectStore(STORE).put(r); await txDone(tx); };
    try{ await put(rec); return true; }catch(e){}
    // fallback for engines that refuse Blobs in IndexedDB: keep the bytes instead
    try{ const buf=await new Response(p.photo).arrayBuffer();
      await put(Object.assign({},rec,{photo:null,photoBuf:buf,photoType:p.photo.type||'image/jpeg'})); return true; }
    catch(e){ return false; }
  }
  async function dbDel(id){
    const d=await db(); if(!d) return false;
    try{ const tx=d.transaction(STORE,'readwrite'); tx.objectStore(STORE).delete(id); await txDone(tx); return true; }catch(e){ return false; }
  }
  function normalize(r){
    if(!r||!r.id) return null;
    let photo=r.photo;
    if(!(photo instanceof Blob) && r.photoBuf){ try{ photo=new Blob([r.photoBuf],{type:r.photoType||'image/jpeg'}); }catch(e){ photo=null; } }
    if(!(photo instanceof Blob)) return null;
    return {id:String(r.id), name:cleanName(r.name)||'Someone', rel:r.rel||'', order:+r.order||0, photo, createdTs:+r.createdTs||0};
  }
  function requestPersist(){ try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(()=>{}); }catch(e){} }

  /* photo → ≤600px square JPEG, center-cropped (portrait shots crop a little high: faces live up there) */
  async function toSquareJpeg(blob){
    const url=URL.createObjectURL(blob);
    try{
      const img=new Image();
      await new Promise((ok,no)=>{ const t=setTimeout(()=>no(new Error('timeout')),20000);
        img.onload=()=>{ clearTimeout(t); ok(); }; img.onerror=()=>{ clearTimeout(t); no(new Error('decode')); }; img.src=url; });
      const w=img.naturalWidth, h=img.naturalHeight; if(!w||!h) throw new Error('empty image');
      const s=Math.min(w,h), sx=(w-s)/2, sy=h>w?(h-s)*0.3:(h-s)/2, out=Math.min(MAX_SIDE,s);
      const c=document.createElement('canvas'); c.width=c.height=out;
      const x=c.getContext('2d'); x.imageSmoothingEnabled=true; try{ x.imageSmoothingQuality='high'; }catch(e){}
      x.fillStyle='#fff'; x.fillRect(0,0,out,out); x.drawImage(img,sx,sy,s,s,0,0,out,out);
      const jpg=await new Promise(res=>c.toBlob(res,'image/jpeg',JPEG_Q));
      c.width=c.height=0;
      if(!jpg) throw new Error('encode failed');
      return jpg;
    } finally { revoke(url); }
  }

  /* ------------------------------------------------------------------ data → app */
  function syncUrls(){
    const live=new Set(people.map(p=>p.id));
    Object.keys(urls).forEach(id=>{ if(!live.has(id)){ revoke(urls[id]); delete urls[id]; delete urlBlob[id]; } });
    people.forEach(p=>{ if(!urls[p.id]||urlBlob[p.id]!==p.photo){ revoke(urls[p.id]);
      try{ urls[p.id]=URL.createObjectURL(p.photo); urlBlob[p.id]=p.photo; }catch(e){ urls[p.id]=''; } } });
  }
  function ensureUnlocked(){
    // module themes aren't in ZM.THEME_STAGE, so the adaptive strip would show 'people' as 🔒 — mark it unlocked
    try{ const m=Z.model(); if(m&&m.unlocks&&!m.unlocks[THEME_ID]){ m.unlocks[THEME_ID]=true; Z.save(); return true; } }catch(e){}
    return false;
  }
  function refreshTheme(){
    try{
      const had=Z.themes().some(t=>t.id===THEME_ID);
      if(!people.length){ if(had){ Z.removeTheme(THEME_ID); markStrip(); } }
      else{
        ensureUnlocked();
        Z.addTheme({ id:THEME_ID, name:'My People',
          icon:`<img class="ph" src="${esc(urls[people[0].id])}" alt="">`,
          items:people.map(p=>({ w:p.name, photo:urls[p.id], k:p.id, rel:p.rel||'', e:emojiFor(p), proper:true })) }, {first:true});
        if(!itsAdded){ itsAdded=true;
          Z.addRecKeys([{key:ITS_KEY, w:"It's… (said before a family name)", e:'💬', group:'Phrases Zayn hears'}]); }
        markStrip();
      }
    }catch(e){ console.warn('family theme', e); }
    updateModeTile();
    try{ Z.emit('family',{count:people.length}); }catch(e){}
  }
  // the core only rebuilds the home theme strip while home is showing; remember to redo it on the next visit
  function markStrip(){ stripDirty=!onScreen('home'); }
  function onHomeShown(){
    const relocked=people.length?ensureUnlocked():false;
    if(!stripDirty&&!relocked) return;
    stripDirty=false;
    if(people.length){ refreshTheme(); return; }
    // last person was deleted while away: add+remove an empty placeholder so the core redraws the strip without it
    try{ Z.addTheme({id:THEME_ID,name:'My People',icon:'',items:[]}); Z.removeTheme(THEME_ID); }catch(e){}
  }
  /* Apple now draws the family emoji as grey silhouettes — once real faces exist, the
     home tile shows the first one instead (our own tile only; falls back to the emoji). */
  function updateModeTile(){
    try{
      const ico=document.querySelector('.mode[data-ext="family"] .ico'); if(!ico) return;
      const u=people.length?urls[people[0].id]:'';
      ico.innerHTML=u?`<img class="fam-tileph" src="${esc(u)}" alt="">`:MODE_ICO;
    }catch(e){}
  }
  async function loadPeople(){
    const recs=await dbAll();
    people=recs.map(normalize).filter(Boolean).sort(byOrder);
    syncUrls(); loaded=true; refreshTheme();
  }
  async function renumber(){
    const changed=[]; people.forEach((p,i)=>{ if(p.order!==i){ p.order=i; changed.push(p); } });
    await Promise.all(changed.map(dbPut));
  }
  async function savePerson(o){   // {id?, name, photo?} → person | null
    const name=cleanName(o.name); if(!name) return null;
    let p=o.id?people.find(q=>q.id===o.id):null;
    if(p){
      const next=Object.assign({},p,{name, rel:relFor(name)}); if(o.photo) next.photo=o.photo;
      if(!await dbPut(next)) return null;
      Object.assign(p,next);
    } else {
      if(!o.photo) return null;
      p={ id:rid(), name, rel:relFor(name), order:people.length?Math.max(...people.map(q=>q.order))+1:0, photo:o.photo, createdTs:Date.now() };
      if(!await dbPut(p)) return null;
      people.push(p);
    }
    people.sort(byOrder); syncUrls(); refreshTheme(); requestPersist();
    return p;
  }
  async function deletePerson(id){
    if(!await dbDel(id)) return false;
    try{ if(Z.deleteClip) await Z.deleteClip('people-'+id); }catch(e){}   // their recorded name goes too
    people=people.filter(p=>p.id!==id); await renumber(); syncUrls(); refreshTheme();
    return true;
  }
  async function movePerson(id,dir){
    const i=people.findIndex(p=>p.id===id), j=i+dir;
    if(i<0||j<0||j>=people.length) return;
    [people[i],people[j]]=[people[j],people[i]];
    await renumber(); refreshTheme();
  }
  const itemFor=p=>Z.item(keyOf(p))||{key:keyOf(p), w:p.name, photo:urls[p.id], theme:THEME_ID};

  /* ------------------------------------------------------------------ styles */
  function injectCSS(){
    if(document.getElementById('family-css')) return;
    const st=document.createElement('style'); st.id='family-css';
    st.textContent=`
/* photo faces — used by cards, bubbles and any module that calls cardFace() */
.photoface{display:block;width:100%;height:auto;aspect-ratio:1/1;max-height:100%;object-fit:cover;border-radius:20px;
  pointer-events:none;-webkit-user-drag:none;background:#F3E9DA}
.card .photoface{flex:1 1 0;min-height:0;height:auto;aspect-ratio:auto;width:100%;border-radius:calc(var(--r-card) - 12px);
  box-shadow:inset 0 0 0 1px rgba(120,90,40,.06),0 4px 10px rgba(120,90,40,.10)}
.card .photoface+.word{flex:none;padding:4px 0 2px;line-height:1.1}
.mode .fam-tileph{display:block;width:clamp(42px,4.8vw,54px);height:clamp(42px,4.8vw,54px);border-radius:50%;object-fit:cover;
  border:3px solid #fff;box-shadow:0 3px 8px rgba(150,60,30,.28);pointer-events:none}
.bubble .photoface{flex:none;width:80%;height:80%;aspect-ratio:1/1;border-radius:50%;
  box-shadow:0 0 0 5px rgba(255,255,255,.78),0 8px 16px rgba(60,110,170,.25)}

/* ---------- kid screen: My People ---------- */
#family{padding:0;overflow:hidden;--ph:min(60vh,44vw)}
#family .fam-wrap{position:relative;z-index:2;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;
  padding:22px max(22px,env(safe-area-inset-right)) max(22px,env(safe-area-inset-bottom)) max(22px,env(safe-area-inset-left))}
#family .fam-stage{width:100%;height:100%;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;justify-items:center}
#family .fam-stage[hidden],#family .fam-empty[hidden]{display:none}
#family .fam-center{position:relative;display:flex;flex-direction:column;align-items:center;gap:20px}
#family .fam-rays{position:absolute;left:50%;top:calc(var(--ph) / 2 + 20px);width:calc(var(--ph) * 1.95);height:calc(var(--ph) * 1.95);
  transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;z-index:0;
  background:radial-gradient(circle,rgba(255,238,196,.95) 0%,rgba(255,214,150,.55) 34%,rgba(255,214,150,0) 66%)}
#family .fam-rays::before{content:"";position:absolute;inset:0;border-radius:50%;
  background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.6) 0deg 8deg,rgba(255,255,255,0) 8deg 22deg);
  -webkit-mask:radial-gradient(circle,#000 22%,transparent 68%);mask:radial-gradient(circle,#000 22%,transparent 68%);
  animation:famSpin 70s linear infinite}
@keyframes famSpin{to{transform:rotate(360deg)}}
#family .fam-frame{position:relative;z-index:1;border:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;
  padding:20px 20px 0;border-radius:26px;background:linear-gradient(175deg,#FFFFFF 0%,#FFF9EF 100%);
  box-shadow:0 22px 44px rgba(120,90,40,.20),0 6px 14px rgba(120,90,40,.10),var(--lip);
  transform:rotate(var(--tilt,-2deg));transition:transform .25s var(--spring);font-family:var(--font-d)}
#family .fam-tape{position:absolute;top:-17px;left:50%;width:34%;height:38px;border-radius:5px;z-index:2;
  transform:translateX(-50%) rotate(-3deg);opacity:.86;box-shadow:0 2px 5px rgba(0,0,0,.10);
  background:repeating-linear-gradient(45deg,rgba(255,255,255,.28) 0 7px,rgba(255,255,255,0) 7px 14px),var(--tape,#FFC23B)}
#family .fam-photo{display:block;width:var(--ph);height:var(--ph);border-radius:16px;overflow:hidden;background:#F3E9DA;
  box-shadow:inset 0 0 0 1px rgba(120,90,40,.08)}
#family .fam-photo img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none;-webkit-user-drag:none}
#family .fam-name{display:flex;align-items:center;justify-content:center;gap:.28em;min-height:2.05em;max-width:var(--ph);
  font-weight:600;font-size:clamp(30px,6vh,52px);color:var(--ink);line-height:1;padding:6px 4px 4px;white-space:nowrap;overflow:hidden}
#family .fam-name>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#family .fam-name.long{font-size:clamp(24px,4.4vh,38px)}
#family .fam-name svg{width:.62em;height:.62em;color:#FF7A8A;flex:none;filter:drop-shadow(0 2px 2px rgba(255,90,110,.25))}
#family .fam-frame.in-next{animation:famInNext .6s var(--spring) both}
#family .fam-frame.in-prev{animation:famInPrev .6s var(--spring) both}
#family .fam-frame.in-start{animation:famInStart .7s var(--spring) both}
#family .fam-frame.boing{animation:famBoing .62s var(--spring)}
@keyframes famInNext{from{opacity:0;transform:translateX(44vw) rotate(14deg) scale(.86)}to{opacity:1;transform:rotate(var(--tilt,-2deg))}}
@keyframes famInPrev{from{opacity:0;transform:translateX(-44vw) rotate(-14deg) scale(.86)}to{opacity:1;transform:rotate(var(--tilt,-2deg))}}
@keyframes famInStart{from{opacity:0;transform:scale(.55) rotate(-8deg)}to{opacity:1;transform:rotate(var(--tilt,-2deg))}}
@keyframes famBoing{0%{transform:rotate(var(--tilt,-2deg)) scale(1)}30%{transform:rotate(calc(var(--tilt,-2deg) * -1.6)) scale(1.07)}
  60%{transform:rotate(var(--tilt,-2deg)) scale(.97)}100%{transform:rotate(var(--tilt,-2deg)) scale(1)}}
#family .fam-dots{display:flex;align-items:center;justify-content:center;gap:10px;min-height:58px;z-index:1;max-width:calc(var(--ph) + 80px);flex-wrap:nowrap}
#family .fam-dot{width:42px;height:42px;border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 3px 8px rgba(120,90,40,.18);
  opacity:.72;transition:all .3s var(--spring);pointer-events:none;flex:none}
#family .fam-dot.on{width:58px;height:58px;opacity:1;border-color:#FFC23B;box-shadow:0 0 0 4px rgba(255,194,59,.35),0 4px 10px rgba(120,90,40,.2)}
#family .fam-pip{width:14px;height:14px;border-radius:50%;background:rgba(120,90,40,.22);transition:all .3s var(--spring);flex:none}
#family .fam-pip.on{width:22px;height:22px;background:#FFB23B}
#family .fam-arrow{width:clamp(120px,11.5vw,144px);height:clamp(120px,11.5vw,144px);border:none;border-radius:50%;cursor:pointer;
  display:grid;place-items:center;color:#fff;z-index:2;touch-action:none;
  background:linear-gradient(160deg,#FFB07A,#FF7F6B);box-shadow:var(--shadow),var(--lip);transition:transform .18s var(--spring)}
#family .fam-prev{background:linear-gradient(160deg,#79D9E3,#26B6C6)}
#family .fam-arrow svg{width:46%;height:46%;filter:drop-shadow(0 3px 3px rgba(0,0,0,.16))}
#family .fam-arrow.press{transform:scale(.86)}
#family .fam-arrow.nudge{animation:famNudge 1.3s ease-in-out 2}
#family .fam-prev.nudge{animation-name:famNudgeL}
@keyframes famNudge{0%,100%{transform:translateX(0)}30%{transform:translateX(14px) scale(1.06)}60%{transform:translateX(-3px)}}
@keyframes famNudgeL{0%,100%{transform:translateX(0)}30%{transform:translateX(-14px) scale(1.06)}60%{transform:translateX(3px)}}
#family .fam-fx{position:fixed;inset:0;pointer-events:none;z-index:8;overflow:hidden}
#family .fam-ht{position:absolute;line-height:1;animation:famHeart 1.45s cubic-bezier(.2,.7,.3,1) both;filter:drop-shadow(0 4px 6px rgba(0,0,0,.15))}
@keyframes famHeart{0%{opacity:0;transform:translate(-50%,0) scale(.3)}15%{opacity:1;transform:translate(-50%,-34px) scale(1.12)}
  100%{opacity:0;transform:translate(calc(-50% + var(--dx,0px)),-270px) scale(.9) rotate(14deg)}}
/* empty state — never a dead end */
#family .fam-empty{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center;padding:0 16px}
#family .fam-chick{border:none;background:none;cursor:pointer;padding:0;touch-action:none}
#family .fam-chick img{display:block;width:clamp(190px,32vh,290px);height:auto;pointer-events:none;
  filter:drop-shadow(0 16px 22px rgba(120,90,40,.22));animation:famFloat 3.4s ease-in-out infinite}
#family .fam-chick.boing img{animation:famChick .55s var(--spring)}
@keyframes famFloat{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-14px) rotate(2deg)}}
@keyframes famChick{0%{transform:scale(1)}40%{transform:scale(1.14) rotate(-6deg)}100%{transform:scale(1)}}
#family .fam-emptycard{background:var(--surface);border-radius:30px;box-shadow:var(--shadow),var(--lip);padding:24px 32px 26px;max-width:min(600px,88vw)}
#family .fam-emptyh{font-family:var(--font-d);font-weight:700;font-size:clamp(28px,4.6vh,40px);color:var(--green-deep);line-height:1.1}
#family .fam-emptyp{font-size:clamp(16px,2.2vh,19px);color:var(--muted);font-weight:700;margin:8px 0 16px;line-height:1.4}
#family .fam-addhold{font-family:var(--font-d);font-weight:600;font-size:17px;border:none;border-radius:999px;padding:14px 24px;cursor:pointer;
  background:var(--green-soft);color:var(--green-deep);box-shadow:inset 0 0 0 2px rgba(46,158,107,.3);touch-action:none}
@media (orientation:portrait){
  #family{--ph:min(52vh,74vw)}
  #family .fam-wrap{padding-top:max(94px,calc(env(safe-area-inset-top) + 84px))}
  #family .fam-stage{height:auto;grid-template-columns:1fr 1fr;grid-template-areas:"c c" "p n";row-gap:26px;align-content:center}
  #family .fam-center{grid-area:c} #family .fam-prev{grid-area:p} #family .fam-next{grid-area:n}
}
@media (prefers-color-scheme:dark){ #family .fam-rays{opacity:.4} }
@media (prefers-reduced-motion:reduce){ #family .fam-rays::before,#family .fam-chick img{animation:none} }

/* ---------- grown-up screen: Family photos ---------- */
#familyAdmin{background:var(--bg);z-index:35;gap:12px;overflow:hidden}
#familyAdmin .rectop h2{flex:1;font-size:clamp(20px,4.4vw,28px);color:var(--green-deep)}
#familyAdmin .fa-addbtn{padding:13px 22px;font-size:16px;box-shadow:var(--shadow-sm),var(--lip)}
#familyAdmin .fa-addbtn[hidden]{display:none}
#familyAdmin .fa-scroll{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;
  display:flex;flex-direction:column;gap:14px;padding:2px 4px 48px 2px}
#familyAdmin .fa-note b{color:var(--green-deep)}
#familyAdmin .fa-warn{font-size:14px;line-height:1.5;color:#7a5200;background:#FFF1CC;border-radius:14px;padding:10px 14px}
#familyAdmin .fa-msg{font-size:14px;line-height:1.5;color:#fff;background:#c0392b;border-radius:14px;padding:10px 14px}
#familyAdmin [hidden]{display:none}
#familyAdmin .fa-panel{display:grid;grid-template-columns:auto 1fr;gap:22px;align-items:start;background:var(--surface);border-radius:26px;
  box-shadow:var(--shadow-sm),var(--lip);padding:20px;animation:popin .45s var(--spring) both}
#familyAdmin .fa-photo{position:relative;display:grid;place-items:center;width:clamp(160px,18vw,208px);aspect-ratio:1/1;border-radius:24px;
  overflow:hidden;cursor:pointer;color:var(--muted);font-family:var(--font-d);font-weight:600;font-size:15px;text-align:center;line-height:1.25;
  background:#FBF6EE;border:3px dashed #E2D3BC;transition:transform .16s var(--spring)}
#familyAdmin .fa-photo:active{transform:scale(.97)}
#familyAdmin .fa-photo.has{border:none;box-shadow:var(--shadow-sm)}
#familyAdmin .fa-photo input{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
#familyAdmin .fa-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#familyAdmin .fa-phempty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px}
#familyAdmin .fa-cam{font-size:40px;line-height:1}
#familyAdmin .fa-change{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);background:rgba(30,25,20,.6);color:#fff;
  font-size:13px;padding:5px 12px;border-radius:999px;white-space:nowrap;backdrop-filter:blur(4px)}
#familyAdmin .fa-form{display:flex;flex-direction:column;gap:10px;min-width:0}
#familyAdmin .fa-ptitle{font-family:var(--font-d);font-weight:700;font-size:22px;color:var(--green-deep)}
#familyAdmin .fa-lbl{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-top:2px}
#familyAdmin .fa-input{font-family:var(--font-d);font-size:22px;font-weight:500;color:var(--ink);background:#FBF7F0;border:2px solid #EADFCB;
  border-radius:16px;padding:12px 16px;width:100%;max-width:440px;outline:none;
  touch-action:manipulation;-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}
#familyAdmin .fa-input:focus{border-color:var(--green);background:#fff;box-shadow:0 0 0 4px rgba(46,158,107,.15)}
#familyAdmin .fa-chips{display:flex;flex-wrap:wrap;gap:8px}
#familyAdmin .fa-chip{border:none;border-radius:999px;padding:9px 15px;font-family:var(--font-d);font-weight:600;font-size:15px;cursor:pointer;
  background:#F3EEE6;color:#6f665a;transition:transform .15s var(--spring),background .15s}
#familyAdmin .fa-chip:active{transform:scale(.92)}
#familyAdmin .fa-chip.on{background:var(--green);color:#fff;box-shadow:0 3px 8px rgba(46,158,107,.3)}
#familyAdmin .fa-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
#familyAdmin .fa-actions .rbtn{padding:13px 28px;font-size:16px}
#familyAdmin .fa-status{font-size:14px;font-weight:700;color:#c0392b}
#familyAdmin .fa-status.ok{color:var(--green)}
#familyAdmin .fa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(224px,1fr));gap:16px;align-items:start}
#familyAdmin .fa-card{background:var(--surface);border-radius:24px;box-shadow:var(--shadow-sm),var(--lip);padding:12px;display:flex;
  flex-direction:column;gap:9px;animation:popin .45s var(--spring) both}
#familyAdmin .fa-card.fresh{animation:famFresh .9s var(--spring) both}
@keyframes famFresh{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.04);opacity:1;box-shadow:0 0 0 6px rgba(46,158,107,.35)}100%{transform:scale(1)}}
#familyAdmin .fa-cph{position:relative;aspect-ratio:1/1;border-radius:18px;overflow:hidden;background:#F3E9DA}
#familyAdmin .fa-cph img{display:block;width:100%;height:100%;object-fit:cover;-webkit-user-drag:none}
#familyAdmin .fa-ord{position:absolute;top:8px;left:8px;min-width:32px;height:32px;padding:0 8px;border-radius:16px;background:rgba(255,255,255,.94);
  font-family:var(--font-d);font-weight:700;color:var(--green-deep);display:grid;place-items:center;font-size:15px;box-shadow:0 2px 6px rgba(0,0,0,.12)}
#familyAdmin .fa-cname{font-family:var(--font-d);font-weight:600;font-size:22px;color:var(--ink);line-height:1.1;overflow-wrap:anywhere;padding:0 2px}
#familyAdmin .fa-voice{font-size:13px;font-weight:700;color:var(--muted);padding:0 2px;margin-top:-4px}
#familyAdmin .fa-voice.mine{color:var(--green)}
#familyAdmin .fa-row{display:flex;gap:8px}
#familyAdmin .fa-row .rbtn{flex:1;padding:11px 8px;font-size:14px}
#familyAdmin .rbtn[disabled]{opacity:.4;cursor:default}
#familyAdmin .fa-ib{flex:1;height:44px;border:none;border-radius:14px;background:#F6F1E8;font-size:17px;color:var(--ink);cursor:pointer;
  font-family:var(--font-d);font-weight:700;transition:transform .15s var(--spring)}
#familyAdmin .fa-ib:active{transform:scale(.9)}
#familyAdmin .fa-ib[disabled]{opacity:.3;cursor:default}
#familyAdmin .fa-confirm{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#FDECEA;color:#8e2a1f;border-radius:14px;
  padding:10px;font-weight:800;font-size:15px}
#familyAdmin .fa-confirm span{flex:1 1 100%}
#familyAdmin .fa-confirm .rbtn{flex:1;padding:10px 8px}
#familyAdmin .fa-yes{background:#c0392b}
#familyAdmin .fa-none{text-align:center;color:var(--muted);font-weight:700;padding:8px 0 0}
@media (max-width:640px){ #familyAdmin .fa-panel{grid-template-columns:1fr} #familyAdmin .fa-photo{margin:0 auto} }
`;
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------------ face hook */
  function faceHook(it, withWord){
    if(!it||!it.photo) return null;
    return `<img class="photoface" src="${esc(it.photo)}" alt="" draggable="false">`+
      (withWord?`<div class="word">${esc(it.w)}</div>`:'');
  }

  /* ------------------------------------------------------------------ kid mode: #family */
  const kid={ on:false, idx:0, seen:{}, done:false, navT:0, sayT:null, idleT:null, doneT:null, sw:null };
  let K={};   // element refs

  function buildKidScreen(){
    const sec=Z.registerScreen('family', `
      <div class="fam-wrap">
        <div class="fam-stage" id="famStage" hidden>
          <button class="fam-arrow fam-prev" id="famPrev" aria-label="Previous person">${SVG_L}</button>
          <div class="fam-center">
            <div class="fam-rays" aria-hidden="true"></div>
            <button class="fam-frame" id="famFrame" aria-label="Family photo">
              <span class="fam-tape" aria-hidden="true"></span>
              <span class="fam-photo"><img id="famImg" alt="" draggable="false"></span>
              <span class="fam-name"><span id="famName"></span>${SVG_HEART}</span>
            </button>
            <div class="fam-dots" id="famDots" aria-hidden="true"></div>
          </div>
          <button class="fam-arrow fam-next" id="famNext" aria-label="Next person">${SVG_R}</button>
        </div>
        <div class="fam-empty" id="famEmpty" hidden>
          <button class="fam-chick" id="famChick" aria-label="Chick"><img src="${esc(Z.mascot)}" alt=""></button>
          <div class="fam-emptycard">
            <div class="fam-emptyh">Let's meet your family!</div>
            <div class="fam-emptyp">Grown-ups: hold ⚙️ → Family photos to add faces</div>
            <button class="fam-addhold" id="famAddHold">📷 Grown-ups: hold here to add faces</button>
          </div>
        </div>
      </div>
      <div class="fam-fx" id="famFx" aria-hidden="true"></div>`, {home:true});
    K={ sec, stage:$('#famStage',sec), empty:$('#famEmpty',sec), frame:$('#famFrame',sec), img:$('#famImg',sec), name:$('#famName',sec),
        dots:$('#famDots',sec), prev:$('#famPrev',sec), next:$('#famNext',sec), fx:$('#famFx',sec), chick:$('#famChick',sec), addHold:$('#famAddHold',sec) };

    const press=(btn,dir)=>btn.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation();
      btn.classList.add('press'); setTimeout(()=>btn.classList.remove('press'),160); go(dir); },{passive:false});
    press(K.prev,-1); press(K.next,1);
    K.frame.addEventListener('pointerdown',e=>{ e.preventDefault(); tapFace(); },{passive:false});
    K.chick.addEventListener('pointerdown',e=>{ e.preventDefault(); tapChick(); },{passive:false});
    Z.makeHold(K.addHold,1500,()=>openAdmin('family'));
    // swipe anywhere on the screen: left = next, right = back
    sec.addEventListener('pointerdown',e=>{ if(!kid.sw) kid.sw={id:e.pointerId,x:e.clientX,y:e.clientY,used:false}; });
    sec.addEventListener('pointermove',e=>{ const s=kid.sw; if(!s||s.used||e.pointerId!==s.id) return;
      const dx=e.clientX-s.x, dy=e.clientY-s.y;
      if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.2){ s.used=true; go(dx<0?1:-1); } });
    const end=e=>{ if(kid.sw&&e.pointerId===kid.sw.id) kid.sw=null; };
    sec.addEventListener('pointerup',end); sec.addEventListener('pointercancel',end);
  }

  function kidStart(){
    kid.on=true; kid.idx=0; kid.seen={}; kid.done=false; kid.sw=null; clearKidTimers();
    K.stage.hidden=true; K.empty.hidden=true;
    Z.show('family');
    if(loaded) renderKid('start'); else ready.then(()=>{ if(kid.on) renderKid('start'); });
  }
  function kidStop(){ kid.on=false; kid.sw=null; clearKidTimers(); if(K.fx) K.fx.innerHTML=''; }
  function clearKidTimers(){ clearTimeout(kid.sayT); clearTimeout(kid.idleT); clearTimeout(kid.doneT); kid.sayT=kid.idleT=kid.doneT=null; }

  function renderKid(how){
    if(!kid.on) return;
    const empty=!people.length;
    K.stage.hidden=empty; K.empty.hidden=!empty;
    if(empty){ clearKidTimers(); return; }
    if(kid.idx>=people.length) kid.idx=0;
    const i=kid.idx, p=people[i];
    if(urls[p.id]) K.img.src=urls[p.id]; else K.img.removeAttribute('src');
    K.name.textContent=p.name; K.name.parentNode.classList.toggle('long',p.name.length>10); K.frame.setAttribute('aria-label',p.name);
    K.frame.style.setProperty('--tilt',TILTS[i%TILTS.length]+'deg');
    K.frame.style.setProperty('--tape',TAPES[i%TAPES.length]);
    const cls=how==='next'?'in-next':how==='prev'?'in-prev':'in-start';
    K.frame.classList.remove('in-next','in-prev','in-start','boing'); void K.frame.offsetWidth; K.frame.classList.add(cls);
    renderDots();
    clearTimeout(kid.sayT);
    kid.sayT=setTimeout(()=>{ if(kid.on) Z.sayItem(itemFor(p)); }, how==='start'?480:260);
    kid.seen[p.id]=(kid.seen[p.id]||0)+1;
    if(!kid.done && people.every(q=>(kid.seen[q.id]||0)>=2)){
      kid.done=true; clearTimeout(kid.doneT);
      kid.doneT=setTimeout(()=>{ if(kid.on) Z.complete('family'); },1900);
    }
    armIdle();
  }
  function renderDots(){
    const n=people.length;
    if(n<2){ K.dots.innerHTML=''; return; }
    K.dots.innerHTML = n<=9
      ? people.map((p,i)=>`<img class="fam-dot${i===kid.idx?' on':''}" src="${esc(urls[p.id]||'')}" alt="">`).join('')
      : people.map((p,i)=>`<span class="fam-pip${i===kid.idx?' on':''}"></span>`).join('');
  }
  function go(dir){
    if(!kid.on||!people.length) return;
    const t=Date.now(); if(t-kid.navT<200) return; kid.navT=t;
    kid.idx=(kid.idx+dir+people.length)%people.length;
    Z.tone(dir>0?440:520,0.09,'sine',0.11); Z.tone(dir>0?660:390,0.13,'sine',0.10,0.06);
    Z.unit('family');
    renderKid(dir>0?'next':'prev');
  }
  function tapFace(){
    if(!kid.on||!people.length) return;
    const p=people[kid.idx];
    K.frame.classList.remove('in-next','in-prev','in-start','boing'); void K.frame.offsetWidth; K.frame.classList.add('boing');
    Z.tone(784,0.12,'triangle',0.11); Z.tone(1046,0.16,'triangle',0.10,0.08);
    Z.sparkleAt(K.frame); hearts();
    sayIts(p);
    Z.unit('family', keyOf(p));
    armIdle();
  }
  /* "It's Mama!" — one utterance when nothing is recorded; otherwise "It's" (clip or voice) then the name */
  function sayIts(p){
    clearTimeout(kid.sayT);
    const it=itemFor(p), hasIts=Z.hasClip(ITS_KEY), hasName=Z.hasClip(it.key);
    if(!hasIts&&!hasName){ Z.speak(`It's ${p.name}!`); return; }
    if(hasIts) Z.playClip(ITS_KEY); else Z.speak("It's");
    kid.sayT=setTimeout(()=>{ if(kid.on) Z.sayItem(it); }, hasIts?900:650);
  }
  function hearts(){
    if(reduced()||!K.fx||K.fx.childElementCount>24) return;
    const r=K.frame.getBoundingClientRect(), H=['💛','❤️','🧡','💗','💜','💚'];
    for(let i=0;i<5;i++){
      const s=document.createElement('span'); s.className='fam-ht'; s.textContent=H[Math.floor(Math.random()*H.length)];
      s.style.left=Math.round(r.left+r.width*(0.18+Math.random()*0.64))+'px';
      s.style.top=Math.round(r.top+r.height*(0.30+Math.random()*0.25))+'px';
      s.style.fontSize=Math.round(38+Math.random()*30)+'px';
      s.style.setProperty('--dx',Math.round((Math.random()-.5)*170)+'px');
      s.style.animationDelay=(i*70)+'ms';
      K.fx.appendChild(s); setTimeout(()=>s.remove(),1800);
    }
  }
  function tapChick(){
    K.chick.classList.remove('boing'); void K.chick.offsetWidth; K.chick.classList.add('boing');
    Z.tone(1250,0.07,'sine',0.12); Z.tone(1560,0.09,'sine',0.11,0.08); Z.tone(1320,0.08,'sine',0.10,0.18);
    Z.sparkleAt(K.chick); Z.sayPhrase('hi','Hi Zayn!'); Z.unit('family');
  }
  function armIdle(){
    clearTimeout(kid.idleT);
    if(K.next) K.next.classList.remove('nudge');
    kid.idleT=setTimeout(()=>{ if(!kid.on||people.length<2) return;
      K.next.classList.remove('nudge'); void K.next.offsetWidth; K.next.classList.add('nudge'); armIdle(); },6500);
  }

  /* ------------------------------------------------------------------ grown-up screen: #familyAdmin */
  const adm={ from:'rec', editId:null, blob:null, prevURL:null, busy:false, recKey:null, recT:null, starting:false, confirmId:null, freshId:null };
  let A={};

  function buildAdminScreen(){
    const sec=Z.registerScreen('familyAdmin', `
      <div class="rectop">
        <button class="iconbtn small" id="faBack" aria-label="Back">←</button>
        <h2>👨‍👩‍👧 Family photos</h2>
        <button class="rbtn fa-addbtn" id="faAdd">＋ Add someone</button>
      </div>
      <div class="fa-scroll" id="faScroll">
        <div class="recnote fa-note">🔒 <b>Photos stay on this iPad only.</b> They are never uploaded. Zayn sees each face in
          <b>My People</b> and hears the name — in your voice once you record it.</div>
        <div class="fa-warn" id="faWarn" hidden>🎙️ Recording needs the installed app or an https link. Until then Zayn hears the iPad's voice say each name.</div>
        <div class="fa-msg" id="faMsg" role="status" hidden></div>
        <div class="fa-panel" id="faPanel" hidden>
          <label class="fa-photo" id="faPhoto">
            <input type="file" accept="image/*" id="faFile">
            <img id="faPrev" alt="" hidden>
            <span class="fa-phempty" id="faPhEmpty"><span class="fa-cam">📷</span>Take or choose<br>a photo</span>
            <span class="fa-change" id="faChange" hidden>Change photo</span>
          </label>
          <div class="fa-form">
            <div class="fa-ptitle" id="faTitle">Add someone Zayn loves</div>
            <label class="fa-lbl" for="faName">Name Zayn calls them</label>
            <input class="fa-input" id="faName" type="text" maxlength="${NAME_MAX}" autocomplete="off" autocorrect="off"
              autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="e.g. Mama">
            <div class="fa-chips" id="faChips">${CHIPS.map(c=>`<button class="fa-chip" type="button" data-chip="${c}">${c}</button>`).join('')}</div>
            <div class="fa-actions">
              <button class="rbtn fa-save" id="faSave" type="button">Save</button>
              <button class="rbtn ghost" id="faCancel" type="button">Cancel</button>
              <span class="fa-status" id="faStatus" role="status"></span>
            </div>
          </div>
        </div>
        <div class="fa-grid" id="faGrid"></div>
      </div>`, {home:false});
    A={ sec, back:$('#faBack',sec), add:$('#faAdd',sec), scroll:$('#faScroll',sec), warn:$('#faWarn',sec), msg:$('#faMsg',sec),
        panel:$('#faPanel',sec), photo:$('#faPhoto',sec), file:$('#faFile',sec), prev:$('#faPrev',sec), phEmpty:$('#faPhEmpty',sec),
        change:$('#faChange',sec), title:$('#faTitle',sec), name:$('#faName',sec), chips:$('#faChips',sec), save:$('#faSave',sec),
        cancel:$('#faCancel',sec), status:$('#faStatus',sec), grid:$('#faGrid',sec) };

    A.back.addEventListener('click',()=>closeAdmin());
    A.add.addEventListener('click',()=>{ Z.pop(); openPanel(null); });
    A.cancel.addEventListener('click',()=>{ closePanel(); });
    A.save.addEventListener('click',()=>{ doSave(); });
    A.name.addEventListener('input',()=>{ markChips(); setStatus(''); });
    A.name.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); try{ A.name.blur(); }catch(_){} } });
    A.chips.addEventListener('click',e=>{ const b=e.target.closest('[data-chip]'); if(!b) return;
      A.name.value=b.dataset.chip; markChips(); setStatus(''); Z.pop(); });
    A.file.addEventListener('change',()=>{ onFile(); });
    A.grid.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b||b.disabled) return;
      const card=b.closest('[data-id]'); if(card) cardAction(card.dataset.id,b.dataset.act,b); });
  }

  function openAdmin(from){
    adm.from=from==='family'?'family':'rec';
    if(onScreen('family')) kidStop();
    A.warn.hidden=secure(); showMsg('');
    adm.confirmId=null;
    renderGrid();
    if(!people.length) openPanel(null); else closePanel();
    Z.show('familyAdmin');
    try{ A.scroll.scrollTop=0; }catch(e){}
    ready.then(()=>{ if(onScreen('familyAdmin')){ renderGrid(); if(!people.length&&A.panel.hidden) openPanel(null); } });
  }
  function closeAdmin(){
    stopAdminRec(); closePanel();
    if(adm.from==='family') Z.openMode('family'); else (Z.openRec ? Z.openRec() : Z.show('rec'));
  }
  function showMsg(t){ A.msg.textContent=t||''; A.msg.hidden=!t; }
  function setStatus(t,ok){ A.status.textContent=t||''; A.status.classList.toggle('ok',!!ok); }
  function markChips(){ const v=A.name.value.trim().toLowerCase();
    A.chips.querySelectorAll('[data-chip]').forEach(b=>b.classList.toggle('on',b.dataset.chip.toLowerCase()===v)); }
  function setPreview(url){
    A.prev.hidden=!url; A.phEmpty.hidden=!!url; A.change.hidden=!url; A.photo.classList.toggle('has',!!url);
    if(url) A.prev.src=url; else A.prev.removeAttribute('src');
  }
  function openPanel(editId){
    const p=editId?people.find(q=>q.id===editId):null;
    adm.editId=p?p.id:null; adm.blob=null; revoke(adm.prevURL); adm.prevURL=null;
    A.title.textContent=p?`Edit ${p.name}`:(people.length?'Add someone Zayn loves':'Add the first face Zayn loves');
    A.name.value=p?p.name:''; markChips(); setStatus('');
    setPreview(p?urls[p.id]:null);
    A.save.textContent=p?'Save changes':'Save';
    A.panel.hidden=false; A.add.hidden=true;
    A.panel.style.animation='none'; void A.panel.offsetWidth; A.panel.style.animation='';
    try{ A.scroll.scrollTo({top:0,behavior:reduced()?'auto':'smooth'}); }catch(e){}
  }
  function closePanel(){
    if(!A.panel) return;
    A.panel.hidden=true; A.add.hidden=false;
    adm.editId=null; adm.blob=null; revoke(adm.prevURL); adm.prevURL=null;
    try{ A.file.value=''; }catch(e){}
    setPreview(null); setStatus('');
  }
  async function onFile(){
    const f=A.file.files&&A.file.files[0]; if(!f) return;
    adm.busy=true; setStatus('Getting the photo ready…',true);
    try{
      const jpg=await toSquareJpeg(f);
      adm.blob=jpg; revoke(adm.prevURL); adm.prevURL=URL.createObjectURL(jpg); setPreview(adm.prevURL); setStatus('');
      if(!A.name.value.trim()) try{ A.name.focus(); }catch(e){}
    }catch(e){ setStatus("That photo couldn't be opened — try another one."); }
    finally{ adm.busy=false; try{ A.file.value=''; }catch(e){} }
  }
  async function doSave(){
    if(adm.busy) return;
    const name=cleanName(A.name.value);
    if(!name){ setStatus('Type a name, or tap one of the names above.'); try{ A.name.focus(); }catch(e){} return; }
    if(!adm.editId&&!adm.blob){ setStatus('Add a photo first — tap the 📷 square.'); return; }
    adm.busy=true; A.save.disabled=true; setStatus('Saving…',true);
    const wasNew=!adm.editId;
    const p=await savePerson({id:adm.editId, name, photo:adm.blob});
    adm.busy=false; A.save.disabled=false;
    if(!p){ setStatus("Couldn't save on this iPad (storage may be full or in private browsing)."); return; }
    adm.freshId=wasNew?p.id:null;
    closePanel(); renderGrid(); Z.chime();
    if(wasNew){ const c=A.grid.querySelector(`[data-id="${p.id}"]`); if(c) try{ c.scrollIntoView({block:'nearest',behavior:reduced()?'auto':'smooth'}); }catch(e){} }
  }

  function cardHTML(p,i,n){
    const key=keyOf(p), mine=Z.hasClip(key), recing=adm.recKey===key, conf=adm.confirmId===p.id, sec=secure();
    return `<div class="fa-card${adm.freshId===p.id?' fresh':''}" data-id="${esc(p.id)}">
      <div class="fa-cph"><img src="${esc(urls[p.id]||'')}" alt="" draggable="false"><span class="fa-ord">${i+1}</span></div>
      <div class="fa-cname">${esc(p.name)}</div>
      <div class="fa-voice${mine?' mine':''}">${mine?'🎙️ Your voice ✓':'🔈 iPad voice for now'}</div>
      <div class="fa-row">
        <button class="rbtn rec${recing?' recording':''}" type="button" data-act="rec"${sec?'':' disabled'}>${recing?'■ Stop':'🎙️ Record'}</button>
        <button class="rbtn ghost" type="button" data-act="play">▶︎ Play</button>
      </div>
      <div class="fa-row fa-tools"${conf?' hidden':''}>
        <button class="fa-ib" type="button" data-act="up" aria-label="Move earlier"${i===0?' disabled':''}>▲</button>
        <button class="fa-ib" type="button" data-act="down" aria-label="Move later"${i===n-1?' disabled':''}>▼</button>
        <button class="fa-ib" type="button" data-act="edit" aria-label="Edit">✏️</button>
        <button class="fa-ib" type="button" data-act="del" aria-label="Delete">🗑️</button>
      </div>
      ${conf?`<div class="fa-confirm" role="alert"><span>Delete ${esc(p.name)}?</span>
        <button class="rbtn fa-yes" type="button" data-act="yes">Yes, delete</button>
        <button class="rbtn ghost" type="button" data-act="no">No</button></div>`:''}
    </div>`;
  }
  function renderGrid(){
    if(!A.grid) return;
    A.grid.innerHTML = people.length ? people.map((p,i)=>cardHTML(p,i,people.length)).join('') : '';
    adm.freshId=null;
  }
  async function cardAction(id,act){
    const p=people.find(q=>q.id===id); if(!p) return;
    showMsg('');
    if(act==='rec') return toggleRec(p);
    if(act==='play'){ Z.sayKey(keyOf(p), p.name); return; }
    if(act==='edit'){ stopAdminRec(); openPanel(id); return; }
    if(act==='del'){ adm.confirmId=id; renderGrid(); return; }
    if(act==='no'){ adm.confirmId=null; renderGrid(); return; }
    if(act==='yes'){ if(adm.confirmId!==id) return; adm.confirmId=null; stopAdminRec();
      if(adm.editId===id) closePanel();
      const ok=await deletePerson(id); if(!ok) showMsg("Couldn't delete that photo — please try again.");
      renderGrid(); if(!people.length) openPanel(null); return; }
    if(act==='up'||act==='down'){ await movePerson(id, act==='up'?-1:1); Z.pop(); renderGrid(); }
  }
  async function toggleRec(p){
    if(!secure()||!Z.rec||adm.starting) return;          // one mic start at a time (permission prompt)
    const key=keyOf(p);
    if(adm.recKey){ const was=adm.recKey; stopAdminRec(); if(was===key) return; }
    adm.recKey=key; renderGrid();
    let ok=false; adm.starting=true;
    try{ ok=await Z.rec.startRec(key,()=>{ if(adm.recKey===key){ adm.recKey=null; clearTimeout(adm.recT); }
      renderGrid(); Z.chime(); }); }catch(e){ ok=false; }
    finally{ adm.starting=false; }
    if(!ok){ if(adm.recKey===key) adm.recKey=null; renderGrid();
      showMsg('The microphone is blocked. Allow the mic for this app in Settings, then try again.'); return; }
    if(adm.recKey!==key){ try{ Z.rec.stopRec(); }catch(e){} return; }   // left the screen while the mic was starting
    clearTimeout(adm.recT); adm.recT=setTimeout(()=>{ if(adm.recKey===key) stopAdminRec(); },6000);   // names are short
  }
  function stopAdminRec(){
    clearTimeout(adm.recT); adm.recT=null;
    if(adm.recKey){ adm.recKey=null; try{ Z.rec.stopRec(); }catch(e){} renderGrid(); }
  }

  /* ------------------------------------------------------------------ boot */
  function boot(){
    injectCSS();
    Z.registerFace(faceHook);
    buildKidScreen();
    buildAdminScreen();
    Z.registerMode({ id:'family', group:'play', label:'My People', ico:MODE_ICO,
      color:'linear-gradient(160deg,#FFB07A,#FF7F6B)', start:kidStart, stop:kidStop, again:kidStart });
    Z.addGrownupTile({ id:'family', ico:'👨‍👩‍👧', label:'Family photos', open:()=>openAdmin('rec') });
    Z.on('show', d=>{
      const id=d&&d.id;
      if(id!=='familyAdmin') stopAdminRec();
      if(id!=='family'&&kid.on&&id!=='familyAdmin') { /* celebration overlay keeps #family on; other screens mean we left */ kidStop(); }
      if(id==='home') onHomeShown();
    });
    window.ZFamily={
      list:()=>people.map(p=>({ id:p.id, name:p.name, rel:p.rel||'', order:p.order, createdTs:p.createdTs, key:keyOf(p), url:urls[p.id]||null })),
      count:()=>people.length,
      get ready(){ return ready; },
      openAdmin:()=>openAdmin('rec'),
    };
    ready=loadPeople().catch(e=>{ loaded=true; console.warn('family load', e); });
  }

  try{ boot(); }catch(e){ try{ console.warn('family.js', e); }catch(_){} }

})();
