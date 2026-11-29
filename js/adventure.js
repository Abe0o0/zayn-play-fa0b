/* js/adventure.js — "Play with Chick": a one-tap guided daily adventure + the wind-down timer.
   Zayn v3 module. Talks to play.html ONLY through window.ZApp
   (contract: docs/superpowers/specs/2026-11-29-zayn-v3-big-kid.md).

   A) Play with Chick — the home hero button starts a 6–7 step session (~8–10 min) built from
      today's seed (dayKey → hashStr → mulberry32) + Zayn's model (favourite theme, working/new
      themes, stage). Steps advance on 'unit' counts or on a celebration (claimed via
      'celebrateClose'); going home ends it quietly.
   B) Wind-down — counts ACTIVE play minutes (a kid screen showing + page visible) into
      model.minutes; after model.sessionMin minutes in one sitting Chick falls asleep over
      everything. Grown-ups hold the 🌙 for 3 s to grant +10 minutes.

   Exposes window.ZAdventure = { start(), active(), playedToday(), resetSitting() }. */
(function () {
  'use strict';
  const Z = window.ZApp;
  if (!Z) return;

  const ZM = Z.ZM || window.ZaynModel || null;
  const NON_KID = new Set(['splash', 'home', 'rec', 'dash', 'familyAdmin', 'stickers']);
  const CORE_MODES = new Set(['tap', 'find', 'match', 'pop', 'music', 'draw', 'trace', 'wall', 'forzayn']);
  const EXTRA_MODES = ['peek', 'sounds', 'sorter', 'feed', 'family'];     // step 5 rotates through these
  const PAUSE_ID = '__adv_pause__';      // unregistered id: ZApp.openMode stops the running mode and returns false
  const SIT_KEY = 'zayn_adv_sitting';
  const SIT_RESET_MS = 30 * 60000;       // 30 min away/hidden = a new sitting
  const TICK_MS = 30000;                 // flush active minutes this often
  const MAX_SEG_MS = 90000;              // a longer gap means timers were frozen (device asleep) — don't count it
  const GRANT_MIN = 10;                  // grown-up 🌙 hold grants this many more minutes
  const DEFAULT_SESSION_MIN = 15;

  /* per-mode look + the spoken cue (each cue is a recordable key 'adv-<id>') */
  const INFO = {
    tap:    { ico: '👆', label: 'Tap & Hear',      bg: 'linear-gradient(160deg,#3FD0DF,#1FA7B6)', cue: 'Tap and hear!' },
    find:   { ico: '🔎', label: 'Find It!',        bg: 'linear-gradient(160deg,#FF9472,#FF6A43)', cue: "Let's find it!" },
    songs:  { ico: '🎤', label: 'Sing-Along',      bg: 'linear-gradient(160deg,#FF8FB1,#E4577F)', cue: "Let's sing and dance!" },
    music:  { ico: '🎹', label: 'Music Keys',      bg: 'linear-gradient(160deg,#FFA26B,#F0763D)', cue: "Let's make music!" },
    pop:    { ico: '🫧', label: 'Bubble Pop',      bg: 'linear-gradient(160deg,#6FC9F7,#3D9BE0)', cue: 'Pop the bubbles!' },
    peek:   { ico: '🙈', label: 'Peekaboo',        bg: 'linear-gradient(160deg,#B9A6FF,#8C72F0)', cue: 'Peekaboo!' },
    sounds: { ico: '🐮', label: 'Who Says Moo?',   bg: 'linear-gradient(160deg,#9BDB7A,#5DBE6E)', cue: 'Who says moo?' },
    sorter: { ico: '🔷', label: 'Shape Sorter',    bg: 'linear-gradient(160deg,#FFD15C,#FCAF2A)', cue: 'Shapes in the box!' },
    feed:   { ico: '🥕', label: 'Feed the Animal', bg: 'linear-gradient(160deg,#FFB27A,#FF8A4C)', cue: 'Feed the animal!' },
    family: { ico: '👨‍👩‍👧', label: 'My People',      bg: 'linear-gradient(160deg,#F7A1C4,#E8709C)', cue: "Let's see your family!" },
    draw:   { ico: '✏️', label: 'Magic Pencil',    bg: 'linear-gradient(160deg,#FFD15C,#FCAF2A)', cue: "Let's draw!" },
    trace:  { ico: '✍️', label: 'Trace It',        bg: 'linear-gradient(160deg,#A99BF7,#8169EE)', cue: "Let's trace!" },
  };
  const DEFAULT_INFO = { ico: '⭐', label: 'Play', bg: 'linear-gradient(160deg,#FFD86B,#FFB938)', cue: 'Next!' };

  const FOOT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22.5V12.5M12 12.5L5.2 4.6M12 12.5V2.2M12 12.5l6.8-7.9" ' +
                   'fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------------- small helpers ---------------- */
  const now = () => Date.now();
  const model = () => { try { return Z.model ? Z.model() : null; } catch (e) { return null; } };
  const warn = (msg, e) => { try { console.warn('adventure: ' + msg, e || ''); } catch (_) {} };
  const visible = () => document.visibilityState !== 'hidden';
  function dayKeyOf(t) {
    if (ZM && ZM.dayKey) return ZM.dayKey(t);
    const d = new Date(t);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dayNum(key) { const t = new Date(key + 'T12:00:00').getTime(); return isFinite(t) ? Math.floor(t / 864e5) : 0; }
  function makeRng(seedStr) {
    if (ZM && ZM.hashStr && ZM.mulberry32) return ZM.mulberry32(ZM.hashStr(seedStr));
    let h = 0; for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
    return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
  }
  function safeModes() { try { return (Z.modes && Z.modes()) || []; } catch (e) { return []; } }
  function familyReady() { try { return !!(window.ZFamily && typeof ZFamily.count === 'function' && ZFamily.count() > 0); } catch (e) { return false; } }
  function celeOn() { const c = document.getElementById('cele'); return !!(c && c.classList.contains('on')); }
  function isKid(id) { return !!id && !NON_KID.has(id) && !/admin$/i.test(id); }
  function say(key, text) { try { Z.sayKey(key, text); } catch (e) {} }
  function el(tag, cls, html) { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  /* the look of a step: read the live home-shelf tile (modules' own icon + colour), else our defaults */
  function stepInfo(id) {
    const base = Object.assign({}, DEFAULT_INFO, INFO[id] || {});
    try {
      const sel = '.mode[data-mode="' + id + '"], .mode.ext[data-ext="' + id + '"]';
      const tile = document.querySelector(sel);
      if (tile) {
        const icoEl = tile.querySelector('.ico');
        const icoHTML = icoEl ? icoEl.innerHTML.trim() : '';
        if (icoHTML) base.icoHTML = icoHTML;
        const label = (tile.textContent || '').replace(icoEl ? icoEl.textContent : '', '').trim();
        if (label) base.label = label;
        const cs = getComputedStyle(tile);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') base.bg = cs.backgroundImage;
        else if (cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) base.bg = cs.backgroundColor;
      }
    } catch (e) {}
    if (!base.icoHTML) base.icoHTML = esc(base.ico);
    return base;
  }
  function themeById(id) { try { return (Z.themes() || []).find(t => t.id === id) || null; } catch (e) { return null; } }

  /* =====================================================================
     PLAN — 6–7 steps, deterministic per day, personalised from the model
     ===================================================================== */
  function pickThemes(m, t, rng) {
    const ids = (Z.themes() || []).map(x => x.id);
    const pick = arr => arr.length ? arr[Math.floor(rng() * arr.length)] : null;
    const stageOf = id => (ZM && ZM.THEME_STAGE && ZM.THEME_STAGE[id]) || 9;
    let unlocked = [];
    try { if (m && ZM) unlocked = ZM.unlockedThemes(m, t).filter(id => ids.includes(id)); } catch (e) {}
    if (!unlocked.length) unlocked = ids.filter(id => stageOf(id) === 1);
    if (!unlocked.length) unlocked = ids.slice(0, 1);
    let interests = [];
    try { if (m && ZM) interests = ZM.topInterests(m, 20).filter(id => unlocked.includes(id)); } catch (e) {}
    const status = id => { try { return (m && ZM) ? ZM.themeStatus(m, id) : 'new'; } catch (e) { return 'new'; } };

    // (1) Tap & Hear — his favourite unlocked theme (or a first-words theme on day one)
    const fav = interests[0] || pick(unlocked.filter(id => stageOf(id) === 1)) || pick(unlocked);
    // (2) Find It — a theme he's working on; else a new one (themes he's met + earliest stage first)
    const working = unlocked.filter(id => status(id) === 'working' && id !== fav);
    let find = pick(working);
    if (!find) {
      const fresh = unlocked.filter(id => status(id) === 'new' && id !== fav);
      if (fresh.length) {
        const score = id => (interests.includes(id) ? 0 : 10) + stageOf(id);
        const best = Math.min.apply(null, fresh.map(score));
        find = pick(fresh.filter(id => score(id) === best));
      }
    }
    if (!find) find = (status(fav) !== 'mastered') ? fav : (pick(unlocked.filter(id => id !== fav)) || fav);
    // (4) Bubble Pop — his second favourite, else something different from the first two
    const pop = interests.find(id => id !== fav && id !== find) || pick(unlocked.filter(id => id !== fav && id !== find)) || fav;
    return { fav, find, pop };
  }

  /* a movement song for step 3 — from the songs module's list if it exposes one */
  function songChoice(dayN) {
    let ids = null;
    try {
      const S = window.ZSongs;
      if (S) {
        const l = typeof S.list === 'function' ? S.list() : (S.songs || S.SONGS || S.list);
        if (Array.isArray(l) && l.length) ids = l.map(x => typeof x === 'string' ? x : (x && (x.id || x.key))).filter(Boolean);
      }
    } catch (e) {}
    if (!ids || !ids.length) return null;
    const moving = ids.filter(id => /head|happy|bus|wheel|clap|jump|dance|hokey|monkey/i.test(id));
    const pool = moving.length ? moving : ids;
    return pool[((dayN % pool.length) + pool.length) % pool.length];
  }

  function buildPlan(t) {
    const m = model();
    const day = dayKeyOf(t), dn = dayNum(day);
    const rng = makeRng('adv:' + day);
    const th = pickThemes(m, t, rng);
    const reg = new Set(safeModes());
    let stage = 1; try { if (m && ZM) stage = ZM.effectiveStage(m, t); } catch (e) {}
    const steps = [];
    steps.push({ id: 'tap', mode: 'tap', theme: th.fav, units: 6, minMs: 40000, maxMs: 150000 });
    steps.push({ id: 'find', mode: 'find', theme: th.find, units: 0, minMs: 0, maxMs: 240000 });
    if (reg.has('songs')) {
      const song = songChoice(dn);
      steps.push({ id: 'songs', mode: 'songs', opts: song ? { song } : {}, units: 0, module: true, minMs: 0, maxMs: 210000 });
    } else {
      steps.push({ id: 'music', mode: 'music', units: 12, songUnit: true, minMs: 40000, maxMs: 150000 });
    }
    steps.push({ id: 'pop', mode: 'pop', theme: th.pop, units: 8, minMs: 40000, maxMs: 120000 });
    const extras = EXTRA_MODES.filter(id => reg.has(id) && (id !== 'family' || familyReady()));
    if (extras.length) {
      const id = extras[((dn % extras.length) + extras.length) % extras.length];
      steps.push({ id, mode: id, units: id === 'peek' ? 5 : 6, module: true, minMs: 30000, maxMs: 180000 });
    }
    steps.push(stage >= 3 ? { id: 'trace', mode: 'trace', units: 2, minMs: 0, maxMs: 240000 }
                          : { id: 'draw', mode: 'draw', units: 5, minMs: 50000, maxMs: 150000 });
    return { day, steps, themes: th, stage };
  }

  /* =====================================================================
     RUNNER
     ===================================================================== */
  let adv = null;            // {plan, idx, phase:'card'|'play', count, reached, el, t:{}, origTheme}
  let stepTimer = null;      // 1 s watchdog while an adventure runs

  function curStep() { return adv && adv.plan.steps[adv.idx]; }
  function clearStepTimers() {
    if (!adv) return;
    ['adv', 'cele'].forEach(k => { clearTimeout(adv.t[k]); adv.t[k] = null; });
  }

  function startAdventure() {
    if (adv || nightOn) return false;
    if (overLimit()) { windDown(); return false; }   // time is already up for this sitting
    let plan;
    try { plan = buildPlan(now()); } catch (e) { warn('plan failed', e); return false; }
    if (!plan || !plan.steps.length) return false;
    let orig = null; try { orig = Z.selTheme() && Z.selTheme().id; } catch (e) {}
    adv = { plan, idx: -1, phase: 'card', count: 0, reached: false, el: 0, t: {}, origTheme: orig };
    clearInterval(stepTimer); stepTimer = setInterval(stepTick, 1000);
    showCard('start', 0);
    return true;
  }

  function runStep(i) {
    if (!adv) return;
    const s = adv.plan.steps[i];
    if (!s) { finish(); return; }
    clearStepTimers();
    adv.idx = i; adv.phase = 'play'; adv.count = 0; adv.reached = false; adv.el = 0;
    if (s.theme) { try { Z.setTheme(s.theme); } catch (e) {} }
    let ok = false;
    try { ok = Z.openMode(s.mode, s.opts || {}) !== false; } catch (e) { warn('could not open ' + s.mode, e); }
    if (!adv) return;                         // the wind-down took over while the game opened
    if (!ok) { advance(); return; }          // module vanished — just move on
    renderStrip(); showStrip(true);
  }

  // the current step is finished → stop the game, show the next card (or the goodbye)
  function advance() {
    if (!adv || adv.phase !== 'play') return;
    adv.phase = 'card'; clearStepTimers(); showStrip(false);
    try { const c = document.getElementById('cele'); if (c) c.classList.remove('on'); } catch (e) {}   // never leave #cele above the card
    try { if (Z.stopActive) Z.stopActive(); else Z.openMode(PAUSE_ID); } catch (e) {}  // stops the running mode (and its sounds); keeps the screen under the card
    const n = adv.idx + 1;
    if (n < adv.plan.steps.length) showCard('next', n);
    else showCard('end', n);
  }

  function maybeAdvance(force) {
    if (!adv || adv.phase !== 'play' || adv.t.adv) return;
    const s = curStep(); if (!s) return;
    if (force || adv.el >= (s.minMs || 0)) {
      // a celebration that pops up in this window owns the next tap (celebrateClose advances) — don't advance under it
      adv.t.adv = setTimeout(() => { if (adv) { adv.t.adv = null; if (!celeOn()) advance(); } }, 1200);
    }
  }

  function stepTick() {
    try {
      if (!adv || adv.phase !== 'play' || !visible() || celeOn() || nightOn) return;
      adv.el += 1000;
      const s = curStep(); if (!s) return;
      if (adv.reached) maybeAdvance(false);
      else if (s.maxMs && adv.el >= s.maxMs) maybeAdvance(true);   // never get stuck on one game
    } catch (e) { warn('tick', e); }
  }

  function restoreTheme(a) { if (a && a.origTheme) { try { Z.setTheme(a.origTheme); } catch (e) {} } }

  function teardown() {
    const a = adv; adv = null;
    if (a) { clearTimeout(a.t.adv); clearTimeout(a.t.cele); clearTimeout(a.t.card); (a.t.say || []).forEach(clearTimeout); }
    clearInterval(stepTimer); stepTimer = null;
    hideCard(true); showStrip(false); restoreTheme(a);
    return a;
  }
  function finish() { teardown(); try { Z.goHome(); } catch (e) { warn('goHome', e); } }   // adv is null first → our 'home' handler ignores it
  function endQuietly() { if (adv) teardown(); }

  /* ---- event wiring for the runner ---- */
  function onUnit(d) {
    if (!adv || adv.phase !== 'play' || !d) return;
    const s = curStep(); if (!s) return;
    const match = d.mode === s.mode || (s.module && d.mode && !CORE_MODES.has(d.mode));
    if (!match) return;
    if (s.songUnit && d.song) { adv.reached = true; maybeAdvance(true); return; }   // Twinkle finished
    if (!s.units) return;
    adv.count++;
    if (adv.count >= s.units) { adv.reached = true; maybeAdvance(false); }
  }
  function onDone() {
    if (!adv || adv.phase !== 'play') return;
    clearTimeout(adv.t.cele);
    if (celeOn()) {
      // the celebration is up — if no one taps it, close it for him so the adventure keeps flowing
      adv.t.cele = setTimeout(() => {
        if (adv && adv.phase === 'play' && celeOn()) { const c = document.getElementById('cele'); if (c) c.click(); }
      }, 7000);
    } else { adv.reached = true; maybeAdvance(true); }   // a module said 'done' without the overlay
  }
  function onCelebrateClose() {
    if (!adv) return;                  // not ours — let the mode's again() run
    if (adv.phase === 'play') { clearStepTimers(); advance(); }
    return true;                        // CLAIM it so the finished game doesn't restart behind our card
  }

  /* =====================================================================
     DOM — transition card, progress strip, night overlay
     ===================================================================== */
  let card, strip, night;
  let cardNext = null, cardShownAt = 0, cardKind = '', cardGen = 0;

  function pathHTML(total, cur, allDone) {
    let h = '';
    for (let i = 0; i < total; i++) {
      const cls = (allDone || i < cur) ? ' done' : i === cur ? ' cur' : '';
      h += '<span class="advfp' + cls + '">' + FOOT_SVG + '</span>';
    }
    return h + '<span class="advgoal' + (allDone ? ' lit' : '') + '">⭐</span>';
  }

  function showCard(kind, n) {
    if (!adv) return;
    const steps = adv.plan.steps, total = steps.length;
    const s = kind === 'end' ? null : steps[n];
    const info = s ? stepInfo(s.id) : null;
    const theme = s && s.theme ? themeById(s.theme) : null;
    let title, chickCls, bubble, label, chip = '';
    let sticker = null;
    if (kind === 'end') {
      sticker = awardSticker();
      title = 'All done! Great playing!';
      chickCls = 'jump';
      bubble = '<div class="acbub" style="background:linear-gradient(160deg,#FFE27A,#FFB938)"><span class="acico">' + esc(sticker || '🌟') + '</span></div>';
      label = sticker ? 'A new sticker!' : 'You did it!';
    } else {
      title = kind === 'start' ? "Let's play, Zayn!" : info.cue;
      chickCls = kind === 'start' ? 'wave' : 'bounce';
      bubble = '<div class="acbub" style="background:' + esc(info.bg) + '"><span class="acico">' + info.icoHTML + '</span></div>';
      label = info.label;
      if (theme) chip = '<span class="acchip"><b>' + esc(theme.icon || '') + '</b>' + esc(theme.name || '') + '</span>';
    }
    card.className = 'on k-' + kind;
    card.innerHTML =
      '<div class="acrays"></div>' + (kind === 'end' ? burstHTML() : '') +
      '<div class="actitle">' + esc(title) + '</div>' +
      '<div class="acrow">' +
        '<div class="acchick ' + chickCls + '"><img src="' + esc(Z.mascot || 'assets/mascot.png') + '" alt="">' +
          (kind === 'start' ? '<span class="achand">👋</span>' : '') + '</div>' +
        '<div class="actrail"><i></i><i></i><i></i></div>' +
        '<div class="acnext"><div class="acbubwrap">' + bubble + '</div>' +
          '<div class="aclabel">' + esc(label) + '</div>' + chip + '</div>' +
      '</div>' +
      '<div class="acpath">' + pathHTML(total, kind === 'end' ? total : n, kind === 'end') + '</div>';
    cardShownAt = now(); cardKind = kind; cardGen++;
    cardNext = kind === 'end' ? finish : () => runStep(n);
    const t = adv.t; (t.say || []).forEach(clearTimeout); t.say = [];
    clearTimeout(t.card);
    if (kind === 'start') {
      try { Z.chime(); } catch (e) {}
      t.say.push(setTimeout(() => { try { Z.sayPhrase('hi', 'Hi Zayn!'); } catch (e) {} }, 200));
      t.say.push(setTimeout(() => say('adv-' + s.id, info.cue), 1600));
      t.card = setTimeout(goCard, 3800);
    } else if (kind === 'next') {
      try { Z.chime(); } catch (e) {}
      t.say.push(setTimeout(() => say('adv-' + s.id, info.cue), 250));
      t.card = setTimeout(goCard, 2400);
    } else {
      try { Z.burstConfetti(); Z.cheer(); } catch (e) {}
      t.say.push(setTimeout(() => { try { Z.burstConfetti(); } catch (e) {} }, 900));
      t.say.push(setTimeout(() => say('adv-alldone', 'All done! Great playing!'), 350));
      t.card = setTimeout(goCard, 4800);
    }
  }
  function goCard() {
    if (!cardNext) return;
    const fn = cardNext, gen = cardGen; cardNext = null;
    if (adv) clearTimeout(adv.t.card);
    try { fn(); } catch (e) { warn('card', e); }   // open the next game UNDER the card…
    if (gen === cardGen) hideCard(false);           // …then fade the card away (unless a new card replaced it)
  }
  function hideCard(instant) {
    if (!card) return;
    cardNext = null;
    if (instant || !card.classList.contains('on')) { card.className = ''; card.innerHTML = ''; return; }
    card.classList.add('out');
    setTimeout(() => { if (card.classList.contains('out')) { card.className = ''; card.innerHTML = ''; } }, 320);
  }
  function burstHTML() {
    const pool = (ZM && ZM.STICKER_POOL) || ['🦄', '🌈', '🚀', '🦖', '🐬', '🦋', '🌟', '🎈', '🐢', '🦁'];
    // stickers explode out of the middle and land in the empty bands above the title and below the path
    const XS = [9, 25, 41, 59, 75, 91];
    let h = '<div class="acburst">';
    for (let i = 0; i < 12; i++) {
      const top = i < 6, x = XS[i % 6] + (i % 2 ? 2 : -2), y = top ? (8 + (i % 3) * 3) : (85 + ((i + 1) % 3) * 3);
      const e = pool[(i * 7 + 3) % pool.length];
      h += '<span style="left:' + x + '%;top:' + y + '%;--fx:' + (50 - x) + 'vw;--fy:' + (50 - y) + 'vh;--rot:' +
           ((i % 2 ? 1 : -1) * (8 + (i % 4) * 6)) + 'deg;--dl:' + (0.04 * i).toFixed(2) + 's">' + e + '</span>';
    }
    return h + '</div>';
  }
  function awardSticker() {
    const m = model();
    if (!m || !ZM || !ZM.awardSticker) return null;
    try {
      const st = ZM.awardSticker(m, now(), Math.random());
      try { Z.saveNow ? Z.saveNow() : Z.save(); } catch (e) {}
      const chip = document.getElementById('stickerCount');
      if (chip && Array.isArray(m.stickers)) chip.textContent = m.stickers.length;
      return st;
    } catch (e) { return null; }
  }

  function renderStrip() {
    if (!strip || !adv) return;
    const total = adv.plan.steps.length, cur = adv.idx;
    let h = '';
    for (let i = 0; i < total; i++) {
      if (i === cur) h += '<img class="advme" src="' + esc(Z.mascot || 'assets/mascot.png') + '" alt="">';
      else h += '<span class="advfp' + (i < cur ? ' done' : '') + '">' + FOOT_SVG + '</span>';
    }
    strip.innerHTML = h + '<span class="advgoal">⭐</span>';
  }
  const LOW_STRIP = new Set(['draw']);       // screens with their own top-centre toolbar → strip sits bottom-centre
  function showStrip(on) {
    if (!strip) return;
    strip.classList.toggle('low', LOW_STRIP.has(curScreen));
    strip.classList.toggle('on', !!on);
  }

  /* =====================================================================
     WIND-DOWN — active minutes per sitting → "Night-night, Chick"
     ===================================================================== */
  let sit = loadSit();
  let curScreen = (document.querySelector('.screen.on') || {}).id || 'splash';
  let segStart = null;       // start of the active segment not yet flushed into the model
  let nightOn = false, lullT = [], lastTwinkle = 0;

  function loadSit() {
    try {
      const o = JSON.parse(localStorage.getItem(SIT_KEY) || 'null');
      if (o && typeof o.active === 'number' && isFinite(o.active) && now() - (+o.lastTs || 0) < SIT_RESET_MS)
        return { active: Math.max(0, o.active), bonus: Math.max(0, +o.bonus || 0), lastTs: +o.lastTs || 0 };
    } catch (e) {}
    return { active: 0, bonus: 0, lastTs: 0 };
  }
  function saveSit() { try { localStorage.setItem(SIT_KEY, JSON.stringify(sit)); } catch (e) {} }
  function resetSit(t) { sit = { active: 0, bonus: 0, lastTs: t || now() }; saveSit(); }

  function counting() { return isKid(curScreen) && visible() && !nightOn; }
  function flush() {
    if (segStart == null) return;
    const t = now(), gap = t - segStart;
    segStart = t;
    if (gap > 0 && gap <= MAX_SEG_MS) {
      const mins = gap / 60000;
      sit.active += mins;
      const m = model();
      if (m && ZM && ZM.addMinutes) { try { ZM.addMinutes(m, t, mins); Z.save(); } catch (e) {} }
    } else if (gap >= SIT_RESET_MS) resetSit(t);
    sit.lastTs = t; saveSit();
  }
  function recount() {
    flush();
    const want = counting();
    if (want && segStart == null) {
      const t = now();
      if (sit.lastTs && t - sit.lastTs >= SIT_RESET_MS) resetSit(t);
      segStart = t; sit.lastTs = t; saveSit();
      checkLimit();
    } else if (!want && segStart != null) segStart = null;
  }
  function baseLimit() {
    const m = model();
    const v = (m && m.sessionMin != null && isFinite(+m.sessionMin)) ? +m.sessionMin : DEFAULT_SESSION_MIN;
    return v > 0 ? v : 0;
  }
  function liveActive() {      // flushed + not-yet-flushed minutes of this sitting
    let v = sit.active;
    if (segStart != null) { const g = now() - segStart; if (g > 0 && g <= MAX_SEG_MS) v += g / 60000; }
    return v;
  }
  function overLimit() { const base = baseLimit(); return !!base && liveActive() >= base + (sit.bonus || 0); }
  let wdPending = false;
  function checkLimit() {
    if (nightOn || wdPending || !counting() || !overLimit()) return;
    // deferred: this can run inside ZApp.show() while a game is still starting up
    wdPending = true;
    setTimeout(() => { wdPending = false; try { if (!nightOn && counting() && overLimit()) windDown(); } catch (e) { warn('wind-down', e); } }, 60);
  }
  function playedToday() {
    const m = model(), k = dayKeyOf(now());
    let v = (m && m.minutes && +m.minutes[k]) || 0;
    if (segStart != null) { const g = now() - segStart; if (g > 0 && g <= MAX_SEG_MS) v += g / 60000; }
    return Math.round(v * 10) / 10;
  }

  function windDown() {
    if (nightOn) return;
    flush();
    nightOn = true; segStart = null;
    endQuietly();                                   // the adventure (if any) ends
    try { if (Z.stopActive) Z.stopActive(); else Z.openMode(PAUSE_ID); } catch (e) {}       // stop the game + its sounds; the night covers the screen
    try { Z.stopAudio && Z.stopAudio(); } catch (e) {}
    night.classList.remove('out'); night.classList.add('on');
    // a soft "yawn" glide, the goodbye, then a quiet slow Twinkle that ends by itself
    try { Z.tone(784, 0.5, 'sine', 0.05, 0.1); Z.tone(659, 0.55, 'sine', 0.045, 0.45); Z.tone(523, 0.9, 'sine', 0.04, 0.85); } catch (e) {}
    lullT.push(setTimeout(() => { if (nightOn) say('adv-byebye', 'All done for now. Bye bye, Zayn!'); }, 1300));
    lullT.push(setTimeout(() => { if (nightOn) lullaby(); }, 5200));
  }
  function dismissNight(grant) {
    if (!nightOn) return;
    nightOn = false;
    stopLullaby();
    try { Z.stopAudio && Z.stopAudio(); } catch (e) {}
    if (grant) { sit.bonus = Math.max(0, liveActive() + GRANT_MIN - baseLimit()); saveSit(); try { Z.chime(); } catch (e) {} }
    night.classList.add('out');
    setTimeout(() => { if (!nightOn) night.classList.remove('on', 'out'); }, 520);
    try { Z.goHome(); } catch (e) {}
    recount();
  }

  /* slow, quiet music-box Twinkle (C5 major) — every note on its own timer so it can be stopped */
  const LULL_F = [523.25, 587.33, 659.25, 698.46, 783.99, 880.00, 987.77];
  const LULL = [[0,1],[0,1],[4,1],[4,1],[5,1],[5,1],[4,2],[3,1],[3,1],[2,1],[2,1],[1,1],[1,1],[0,2],
                [4,1],[4,1],[3,1],[3,1],[2,1],[2,1],[1,2],[4,1],[4,1],[3,1],[3,1],[2,1],[2,1],[1,2],
                [0,1],[0,1],[4,1],[4,1],[5,1],[5,1],[4,2],[3,1],[3,1],[2,1],[2,1],[1,1],[1,1],[0,3]];
  function lullaby() {
    const BEAT = 720; let t = 0;
    LULL.forEach(([i, d], k) => {
      const fade = 1 - 0.45 * (k / LULL.length);            // drifts quieter toward the end
      lullT.push(setTimeout(() => {
        if (!nightOn) return;
        try {
          Z.tone(LULL_F[i], Math.min(2.4, d * BEAT / 1000 * 1.7), 'sine', 0.05 * fade, 0);
          Z.tone(LULL_F[i] * 2, 0.5, 'sine', 0.011 * fade, 0);     // music-box shimmer
          if (d >= 2) Z.tone(LULL_F[i] / 2, d * BEAT / 1000 * 1.4, 'triangle', 0.02 * fade, 0);
        } catch (e) {}
      }, t));
      t += d * BEAT;
    });
  }
  function stopLullaby() { lullT.forEach(clearTimeout); lullT = []; }

  function nightTap(e) {
    if (!nightOn) return;
    if (e.target && e.target.closest && e.target.closest('.an-moonbtn')) return;   // the grown-up button
    try { e.preventDefault(); } catch (_) {}
    const x = e.clientX, y = e.clientY;
    if (!(x >= 0 && y >= 0)) return;
    const stars = night.querySelectorAll('.an-tap');
    if (stars.length > 14) stars[0].remove();
    const s = el('span', 'an-tap', '⭐');
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--tx', ((Math.random() - 0.5) * 60).toFixed(0) + 'px');
    night.appendChild(s);
    setTimeout(() => s.remove(), 1700);
    const t = now();
    if (t - lastTwinkle > 140) {
      lastTwinkle = t;
      const f = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0][Math.floor(Math.random() * 5)];
      try { Z.tone(f, 0.7, 'sine', 0.035, 0); Z.tone(f * 1.5, 0.45, 'sine', 0.012, 0.06); } catch (_) {}
    }
  }

  /* =====================================================================
     BUILD
     ===================================================================== */
  function injectCSS() {
    if (document.getElementById('adv-css')) return;
    const st = document.createElement('style'); st.id = 'adv-css';
    st.textContent = `
/* ---- Play with Chick: transition card ---- */
#advCard{position:fixed;inset:0;z-index:36;display:none;flex-direction:column;align-items:center;justify-content:center;
  gap:clamp(16px,3.4vmin,36px);padding:max(26px,env(safe-area-inset-top)) 20px max(26px,env(safe-area-inset-bottom));
  overflow:hidden;cursor:pointer;touch-action:none;font-family:var(--font-d);text-align:center;
  background:radial-gradient(130% 95% at 50% 42%,#FFF9EC 0%,#FFEBC4 48%,#FFCC85 100%)}
#advCard.on{display:flex;animation:advFadeIn .35s ease both}
#advCard.out{animation:advFadeOut .3s ease forwards;pointer-events:none}
#advCard .acrays{position:absolute;left:50%;top:48%;width:200vmax;height:200vmax;margin:-100vmax 0 0 -100vmax;pointer-events:none;
  background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.38) 0deg 8deg,rgba(255,255,255,0) 8deg 16deg);
  -webkit-mask-image:radial-gradient(circle,#000 0%,rgba(0,0,0,.45) 22%,transparent 46%);mask-image:radial-gradient(circle,#000 0%,rgba(0,0,0,.45) 22%,transparent 46%);
  animation:advSpin 70s linear infinite}
#advCard .actitle{position:relative;font-weight:700;font-size:clamp(34px,6.6vmin,64px);line-height:1.05;color:var(--green-deep);
  text-shadow:0 3px 0 rgba(255,255,255,.85);max-width:92vw;animation:advRise .55s var(--spring) both}
#advCard .acrow{position:relative;display:flex;align-items:center;justify-content:center;gap:clamp(6px,1.6vmin,18px)}
#advCard .acchick{position:relative;flex:none;width:clamp(190px,36vmin,340px)}
#advCard .acchick img{display:block;width:100%;height:auto;filter:drop-shadow(0 16px 18px rgba(150,80,0,.22));transform-origin:50% 100%}
#advCard .acchick.bounce img{animation:advBounce 1.05s ease-in-out infinite}
#advCard .acchick.wave img{animation:advSway 1.3s ease-in-out infinite}
#advCard .acchick.jump img{animation:advJump .85s ease-in-out infinite}
#advCard .achand{position:absolute;top:4%;right:-4%;font-size:clamp(46px,8vmin,78px);transform-origin:70% 90%;animation:advWave .9s ease-in-out infinite}
#advCard .actrail{display:flex;align-items:flex-end;gap:clamp(5px,1vmin,9px);align-self:flex-start;margin-top:12%}
#advCard .actrail i{display:block;border-radius:50%;background:#fff;box-shadow:var(--shadow-sm),var(--lip);animation:advDot 1.4s ease-in-out infinite}
#advCard .actrail i:nth-child(1){width:12px;height:12px}
#advCard .actrail i:nth-child(2){width:18px;height:18px;animation-delay:.15s}
#advCard .actrail i:nth-child(3){width:26px;height:26px;animation-delay:.3s}
#advCard .acnext{display:flex;flex-direction:column;align-items:center;gap:clamp(8px,1.6vmin,14px)}
#advCard .acbubwrap{position:relative}
#advCard .acbub{position:relative;width:clamp(190px,33vmin,320px);aspect-ratio:1/1;border-radius:50%;display:grid;place-items:center;
  border:clamp(8px,1.3vmin,12px) solid #fff;box-shadow:var(--shadow),var(--lip),inset 0 -16px 28px rgba(0,0,0,.12);
  animation:advPop .7s var(--spring) .06s both}
#advCard .acbub::after{content:"";position:absolute;left:16%;top:10%;width:30%;height:18%;border-radius:50%;background:rgba(255,255,255,.32);transform:rotate(-24deg);pointer-events:none}
#advCard .acico{display:grid;place-items:center;font-size:clamp(92px,16vmin,160px);line-height:1;filter:drop-shadow(0 8px 10px rgba(0,0,0,.18));
  animation:advWob 2.6s ease-in-out .8s infinite}
#advCard .acico img,#advCard .acico svg{width:1em;height:1em;object-fit:cover;border-radius:50%}
#advCard .aclabel{font-weight:600;font-size:clamp(22px,3.7vmin,36px);color:var(--ink);line-height:1.1}
#advCard .acchip{display:inline-flex;align-items:center;gap:8px;background:#fff;border-radius:999px;padding:5px 16px 5px 10px;
  font-weight:600;font-size:clamp(16px,2.5vmin,22px);color:var(--muted);box-shadow:var(--shadow-sm),var(--lip);margin-top:-2px}
#advCard .acchip b{font-size:1.35em;line-height:1;font-weight:400}
#advCard .acpath{position:relative;display:flex;align-items:center;gap:clamp(6px,1.4vmin,14px);padding:clamp(8px,1.4vmin,13px) clamp(16px,2.6vmin,26px);
  border-radius:999px;background:rgba(255,255,255,.66);box-shadow:var(--shadow-sm),var(--lip);animation:advRise .6s var(--spring) .15s both}
#advCard .advfp{width:clamp(30px,4.8vmin,46px);height:clamp(30px,4.8vmin,46px)}
#advCard .advgoal{font-size:clamp(28px,4.6vmin,44px)}
#advCard .acburst{position:absolute;inset:0;pointer-events:none}
#advCard .acburst span{position:absolute;font-size:clamp(40px,7vmin,66px);line-height:1;opacity:0;transform:translate(-50%,-50%) scale(.2);
  animation:advBurst 1.1s var(--spring) var(--dl) forwards,advBob 2.8s ease-in-out calc(var(--dl) + 1.1s) infinite;
  filter:drop-shadow(0 8px 10px rgba(120,80,0,.22))}
#advCard .advfp,#advStrip .advfp{display:block;flex:none;color:rgba(150,110,50,.24)}
#advCard .advfp svg,#advStrip .advfp svg{display:block;width:100%;height:100%}
#advCard .advfp:nth-child(odd) svg,#advStrip .advfp:nth-child(odd) svg{transform:translateY(-12%) rotate(80deg)}
#advCard .advfp:nth-child(even) svg,#advStrip .advfp:nth-child(even) svg{transform:translateY(12%) rotate(100deg)}
#advCard .advfp.done{color:#FF9A3C}
#advCard .advfp.cur{color:#FFAA00;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(255,190,60,.35),0 3px 8px rgba(160,100,0,.25);animation:advFp 1.1s ease-in-out infinite}
#advCard .advgoal,#advStrip .advgoal{flex:none;line-height:1;opacity:.32;filter:grayscale(.7)}
#advCard .advgoal.lit{opacity:1;filter:none;animation:advPop .8s var(--spring) .3s both}
/* ---- tiny progress strip (pinned top-centre, never covers 🏠 or prompts) ---- */
#advStrip{position:fixed;top:2px;left:50%;transform:translateX(-50%);z-index:32;display:none;align-items:center;gap:5px;height:18px;
  padding:0 9px;border-radius:999px;background:rgba(255,255,255,.58);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
  box-shadow:0 2px 6px rgba(120,90,40,.14);pointer-events:none;opacity:.92}
#advStrip.on{display:flex;animation:advFadeIn .4s ease both}
#advStrip.low{top:auto;bottom:max(4px,env(safe-area-inset-bottom))}
#advStrip .advfp{width:12px;height:12px;color:rgba(130,95,40,.42)}
#advStrip .advfp.done{color:#F28A1E}
#advStrip .advfp:nth-child(odd) svg{transform:translateY(-10%) rotate(80deg)}
#advStrip .advfp:nth-child(even) svg{transform:translateY(10%) rotate(100deg)}
#advStrip .advme{width:18px;height:18px;object-fit:contain;animation:advFp 1.2s ease-in-out infinite}
#advStrip .advgoal{font-size:11px}
/* ---- Night-night, Chick (wind-down) ---- */
#advNight{position:fixed;inset:0;z-index:1000;display:none;overflow:hidden;touch-action:none;cursor:default;font-family:var(--font-d);
  background:linear-gradient(180deg,#1C2150 0%,#33306A 34%,#6A4F8E 62%,#C98494 84%,#F2B08E 100%)}
#advNight.on{display:block;animation:advFadeIn 1.4s ease both}
#advNight.out{animation:advFadeOut .5s ease forwards;pointer-events:none}
#advNight .an-stars{position:absolute;inset:0 0 30% 0;pointer-events:none}
#advNight .an-stars i{position:absolute;width:var(--s);height:var(--s);border-radius:50%;background:#FFF6D8;
  box-shadow:0 0 calc(var(--s)*2) rgba(255,246,216,.75);animation:advTwinkle var(--d) ease-in-out var(--dl) infinite}
#advNight .an-moon{position:absolute;top:8%;right:11%;width:clamp(90px,15vmin,160px);height:auto;pointer-events:none;
  filter:drop-shadow(0 0 26px rgba(255,236,170,.55));animation:advFloat 9s ease-in-out infinite}
#advNight .an-cloud{position:absolute;height:auto;opacity:.16;pointer-events:none;animation:advDrift 40s ease-in-out infinite}
#advNight .an-hills{position:absolute;left:0;right:0;bottom:0;width:100%;height:34%;pointer-events:none}
#advNight .an-title{position:absolute;left:0;right:0;top:max(7%,env(safe-area-inset-top));text-align:center;color:#FFF3DC;pointer-events:none;
  text-shadow:0 3px 14px rgba(20,10,60,.55)}
#advNight .an-title b{display:block;font-weight:700;font-size:clamp(34px,6.4vmin,64px);line-height:1.05}
#advNight .an-title span{display:block;font-weight:500;font-size:clamp(20px,3.4vmin,32px);opacity:.85;margin-top:6px}
#advNight .an-glow{position:absolute;left:50%;bottom:4%;width:clamp(320px,62vmin,640px);aspect-ratio:1/1;transform:translateX(-50%);border-radius:50%;
  background:radial-gradient(circle,rgba(255,214,140,.34) 0%,rgba(255,214,140,.12) 40%,rgba(255,214,140,0) 68%);pointer-events:none;
  animation:advBreathe 6s ease-in-out infinite}
#advNight .an-chick{position:absolute;left:50%;bottom:clamp(30px,8vh,110px);width:clamp(220px,40vmin,400px);transform:translateX(-50%);pointer-events:none}
#advNight .an-sway{position:relative;transform-origin:50% 92%;animation:advDoze 5.5s ease-in-out infinite}
#advNight .an-face{position:relative;filter:brightness(.93) saturate(.9) drop-shadow(0 18px 26px rgba(20,10,60,.45))}
#advNight .an-face img{display:block;width:100%;height:auto}
#advNight .an-lids{position:absolute;inset:0;width:100%;height:100%}
#advNight .an-zzz{position:absolute;right:-6%;top:-20%;width:34%;height:40%}
#advNight .an-zzz span{position:absolute;left:0;bottom:0;color:#FFF3DC;font-weight:700;opacity:0;text-shadow:0 2px 8px rgba(20,10,60,.5);
  animation:advZ 4.8s ease-in infinite}
#advNight .an-zzz span:nth-child(1){font-size:clamp(22px,3.6vmin,34px)}
#advNight .an-zzz span:nth-child(2){font-size:clamp(30px,4.8vmin,46px);animation-delay:1.6s}
#advNight .an-zzz span:nth-child(3){font-size:clamp(38px,6vmin,58px);animation-delay:3.2s}
#advNight .an-tap{position:absolute;font-size:clamp(40px,6vmin,58px);line-height:1;pointer-events:none;transform:translate(-50%,-50%);
  filter:drop-shadow(0 0 12px rgba(255,230,140,.9));animation:advTapStar 1.6s ease-out forwards}
#advNight .an-moonbtn{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));
  width:76px;height:76px;border:none;border-radius:50%;padding:0;display:grid;place-items:center;font-size:32px;cursor:pointer;
  background:rgba(255,255,255,.13);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
  box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),0 6px 18px rgba(10,5,40,.35);transition:transform .2s var(--spring)}
#advNight .an-moonbtn .an-ico{position:relative;z-index:1}
#advNight .an-moonbtn svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
#advNight .an-moonbtn circle{fill:none;stroke:#FFE7A3;stroke-width:5;stroke-linecap:round;stroke-dasharray:220;stroke-dashoffset:220}
#advNight .an-moonbtn.holding2{animation:none;transform:scale(.94)}
#advNight .an-moonbtn.holding2 circle{animation:advRing 3s linear forwards}
#advNight .an-hint{position:absolute;right:calc(max(18px,env(safe-area-inset-right)) + 88px);bottom:calc(max(18px,env(safe-area-inset-bottom)) + 26px);
  color:rgba(255,243,220,.5);font-size:13px;font-weight:500;pointer-events:none;white-space:nowrap}
@keyframes advFadeIn{from{opacity:0}to{opacity:1}}
@keyframes advFadeOut{from{opacity:1}to{opacity:0}}
@keyframes advSpin{to{transform:rotate(360deg)}}
@keyframes advRise{0%{opacity:0;transform:translateY(18px) scale(.92)}100%{opacity:1;transform:none}}
@keyframes advPop{0%{opacity:0;transform:scale(.3) rotate(-12deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes advBounce{0%,100%{transform:translateY(0) scale(1,1)}40%{transform:translateY(-22px) scale(.97,1.03)}75%{transform:translateY(0) scale(1.05,.95)}}
@keyframes advSway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg) translateY(-6px)}}
@keyframes advJump{0%,100%{transform:translateY(0) scale(1.04,.96)}45%{transform:translateY(-34px) rotate(-4deg) scale(.97,1.03)}}
@keyframes advWave{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(22deg)}}
@keyframes advDot{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes advWob{0%,100%{transform:rotate(0) scale(1)}25%{transform:rotate(-6deg) scale(1.04)}75%{transform:rotate(6deg) scale(1.04)}}
@keyframes advFp{0%,100%{transform:scale(1)}50%{transform:scale(1.28)}}
@keyframes advBurst{0%{opacity:0;transform:translate(-50%,-50%) translate(var(--fx),var(--fy)) scale(.2)}
  100%{opacity:1;transform:translate(-50%,-50%) rotate(var(--rot)) scale(1)}}
@keyframes advBob{0%,100%{opacity:1;transform:translate(-50%,-50%) rotate(var(--rot)) scale(1)}50%{opacity:1;transform:translate(-50%,calc(-50% - 8px)) rotate(calc(var(--rot) * -1)) scale(1.06)}}
@keyframes advTwinkle{0%,100%{opacity:.25;transform:scale(.7)}50%{opacity:1;transform:scale(1.15)}}
@keyframes advFloat{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(10px) rotate(3deg)}}
@keyframes advDrift{0%,100%{transform:translateX(-30px)}50%{transform:translateX(40px)}}
@keyframes advBreathe{0%,100%{opacity:.75;transform:translateX(-50%) scale(.96)}50%{opacity:1;transform:translateX(-50%) scale(1.04)}}
@keyframes advDoze{0%,100%{transform:rotate(-3deg) scale(1)}50%{transform:rotate(3deg) scale(1.015,.99)}}
@keyframes advZ{0%{opacity:0;transform:translate(0,0) rotate(-8deg)}15%{opacity:.95}80%{opacity:.5}100%{opacity:0;transform:translate(46px,-120px) rotate(14deg)}}
@keyframes advTapStar{0%{opacity:0;transform:translate(-50%,-50%) scale(.3) rotate(-30deg)}18%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}
  100%{opacity:0;transform:translate(calc(-50% + var(--tx,0px)),calc(-50% - 110px)) scale(.7) rotate(25deg)}}
@keyframes advRing{to{stroke-dashoffset:0}}
@media (orientation:portrait){
  #advCard .acchick{width:clamp(200px,40vmin,350px)}
  #advCard .acbub{width:clamp(190px,34vmin,300px)}
  #advCard .actitle{font-size:clamp(36px,7.4vmin,64px)}
  #advNight .an-chick{width:clamp(260px,48vmin,440px)}
}
@media (prefers-reduced-motion:reduce){
  #advCard .acrays,#advCard .acchick img,#advCard .achand,#advCard .actrail i,#advCard .acico,#advCard .advfp.cur,#advStrip .advme,
  #advNight .an-stars i,#advNight .an-moon,#advNight .an-cloud,#advNight .an-glow,#advNight .an-sway{animation:none!important}
  #advCard .acburst span{animation:none!important;opacity:1;transform:translate(-50%,-50%) rotate(var(--rot))}
  #advNight .an-zzz span{animation:none!important;opacity:.85}
  #advNight .an-zzz span:nth-child(2){transform:translate(22px,-44px)}
  #advNight .an-zzz span:nth-child(3){transform:translate(48px,-96px)}
  #advNight .an-tap{animation:none!important;opacity:.9}
}`;
    document.head.appendChild(st);
  }

  function buildNight() {
    const n = el('div', '');
    n.id = 'advNight';
    n.setAttribute('aria-label', 'Night-night, Chick');
    let stars = '';
    const r = makeRng('adv-stars');
    for (let i = 0; i < 38; i++) {
      stars += '<i style="left:' + (r() * 100).toFixed(1) + '%;top:' + (r() * 100).toFixed(1) + '%;--s:' + (1.6 + r() * 3.4).toFixed(1) +
               'px;--d:' + (2.4 + r() * 3.6).toFixed(1) + 's;--dl:' + (r() * 4).toFixed(1) + 's"></i>';
    }
    const cloud = '<svg viewBox="0 0 200 70"><g fill="#fff"><ellipse cx="70" cy="42" rx="60" ry="26"/><ellipse cx="118" cy="30" rx="48" ry="28"/><ellipse cx="150" cy="46" rx="44" ry="20"/></g></svg>';
    n.innerHTML =
      '<div class="an-stars">' + stars + '</div>' +
      '<svg class="an-moon" viewBox="0 0 100 100" aria-hidden="true"><defs><mask id="advMoonMask"><rect width="100" height="100" fill="#fff"/>' +
        '<circle cx="66" cy="38" r="34" fill="#000"/></mask></defs>' +
        '<circle cx="50" cy="52" r="40" fill="#FFEFC0" mask="url(#advMoonMask)"/>' +
        '<path d="M24 56 q5 4 10 0" fill="none" stroke="#C9A35A" stroke-width="2.4" stroke-linecap="round"/></svg>' +
      '<div class="an-cloud" style="left:6%;top:24%;width:clamp(140px,22vmin,240px)">' + cloud + '</div>' +
      '<div class="an-cloud" style="right:30%;top:14%;width:clamp(100px,15vmin,170px);animation-duration:52s;animation-direction:reverse">' + cloud + '</div>' +
      '<div class="an-title"><b>All done for now</b><span>Bye bye, Zayn! 💛</span></div>' +
      '<svg class="an-hills" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M0 150 Q170 70 360 128 T720 104 T1000 120 V300 H0Z" fill="#3D3470"/>' +
        '<path d="M0 214 Q250 140 520 196 T1000 176 V300 H0Z" fill="#2B2552"/>' +
        '<g fill="#2B2552"><circle cx="120" cy="150" r="26"/><rect x="116" y="160" width="8" height="40"/>' +
        '<circle cx="880" cy="140" r="22"/><rect x="876" y="150" width="8" height="40"/></g></svg>' +
      '<div class="an-glow"></div>' +
      '<div class="an-chick"><div class="an-sway"><div class="an-face"><img src="' + esc(Z.mascot || 'assets/mascot.png') + '" alt="">' +
        '<svg class="an-lids" viewBox="0 0 100 100" aria-hidden="true">' +
          '<ellipse cx="39.2" cy="32.1" rx="5.5" ry="5.4" fill="#FFD764"/><ellipse cx="59.8" cy="32.1" rx="5.5" ry="5.4" fill="#FFD764"/>' +
          '<g fill="none" stroke="#4B1A05" stroke-width="1.15" stroke-linecap="round">' +
            '<path d="M35.2 32.4 Q39.2 36.2 43.2 32.4"/><path d="M55.8 32.4 Q59.8 36.2 63.8 32.4"/>' +
            '<path d="M35.6 33.5 L34.2 34.9"/><path d="M36.9 34.6 L36.1 36.1"/>' +
            '<path d="M63.4 33.5 L64.8 34.9"/><path d="M62.1 34.6 L62.9 36.1"/></g></svg></div>' +
        '<div class="an-zzz"><span>z</span><span>z</span><span>z</span></div></div></div>' +
      '<div class="an-hint">Grown-ups: hold 🌙</div>' +
      '<button class="an-moonbtn" aria-label="Grown-ups: hold for 3 seconds to keep playing">' +
        '<svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="35"/></svg><span class="an-ico">🌙</span></button>';
    n.addEventListener('pointerdown', nightTap, { passive: false });
    n.addEventListener('click', e => { try { e.stopPropagation(); } catch (_) {} });
    document.body.appendChild(n);
    const btn = n.querySelector('.an-moonbtn');
    if (typeof Z.makeHold === 'function') Z.makeHold(btn, 3000, () => dismissNight(true));
    return n;
  }

  function build() {
    injectCSS();
    card = el('div', ''); card.id = 'advCard'; card.setAttribute('aria-live', 'polite');
    // advance on RELEASE so the same touch can't land on the game that opens underneath
    card.addEventListener('pointerdown', e => { try { e.preventDefault(); } catch (_) {} }, { passive: false });
    card.addEventListener('pointerup', e => {
      try { e.preventDefault(); } catch (_) {}
      if (!cardNext) return;
      const wait = cardKind === 'end' ? 1400 : 650;              // a stray tap can't skip the card instantly
      if (now() - cardShownAt < wait) return;
      try { Z.pop(); } catch (_) {}
      goCard();
    }, { passive: false });
    document.body.appendChild(card);
    strip = el('div', ''); strip.id = 'advStrip'; strip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(strip);
    night = buildNight();
  }

  function registerKeys() {
    if (typeof Z.addRecKeys !== 'function') return;
    const g = 'Play with Chick';
    const reg = new Set(safeModes());
    const list = Object.keys(INFO).filter(id => CORE_MODES.has(id) || reg.has(id))
      .map(id => ({ key: 'adv-' + id, w: INFO[id].cue, e: INFO[id].ico, group: g }));
    list.push({ key: 'adv-next', w: 'Next!', e: '👣', group: g });
    list.push({ key: 'adv-alldone', w: 'All done! Great playing!', e: '🌟', group: g });
    list.push({ key: 'adv-byebye', w: 'All done for now. Bye bye, Zayn!', e: '🌙', group: g });
    try { Z.addRecKeys(list); } catch (e) {}
  }

  function wire() {
    Z.on('unit', d => { try { onUnit(d); } catch (e) { warn('unit', e); } });
    Z.on('done', () => { try { onDone(); } catch (e) { warn('done', e); } });
    Z.on('celebrateClose', () => { try { return onCelebrateClose(); } catch (e) { warn('celebrateClose', e); } });
    Z.on('home', () => { try { endQuietly(); } catch (e) {} });
    Z.on('show', d => {
      try {
        curScreen = (d && d.id) || curScreen;
        if (adv && adv.phase === 'play' && (curScreen === 'home' || curScreen === 'splash')) endQuietly();
        recount();
      } catch (e) { warn('show', e); }
    });
    document.addEventListener('visibilitychange', () => {
      try {
        if (!visible()) { recount(); try { Z.saveNow && Z.saveNow(); } catch (e) {} return; }
        // back after 30+ min away: a new sitting — Chick wakes up
        if (nightOn && sit.lastTs && now() - sit.lastTs >= SIT_RESET_MS) { resetSit(now()); dismissNight(false); }
        recount();
      } catch (e) { warn('visibility', e); }
    });
    window.addEventListener('pagehide', () => { try { flush(); Z.saveNow && Z.saveNow(); } catch (e) {} });
    setInterval(() => { try { flush(); } catch (e) {} }, TICK_MS);           // minutes → model
    setInterval(() => { try { checkLimit(); } catch (e) {} }, 5000);         // limit check uses the live total
  }

  try {
    build();
    registerKeys();
    wire();
    if (typeof Z.setHero === 'function') Z.setHero(startAdventure);
    recount();
  } catch (e) { warn('init failed', e); }



  window.ZAdventure = {
    start: () => { try { return startAdventure(); } catch (e) { warn('start', e); return false; } },
    active: () => !!adv,
    playedToday: () => { try { return playedToday(); } catch (e) { return 0; } },
    resetSitting: () => { try { resetSit(now()); if (nightOn) dismissNight(false); else recount(); } catch (e) {} },
  };
})();
