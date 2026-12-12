// Bulut, Top ve Su Macerası — ana oyun döngüsü, çizim ve kurallar.
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Ekran ölçüleri ve çizim kalitesi ----------
  // U: karakterin boyu (tüm ölçüler buna göre), groundY: zemin çizgisi.
  // Büyük ekranlı tabletlerde piksel sayısı çok yükselir; çizim çözünürlüğü bir
  // piksel bütçesiyle sınırlanır ve kare süresi uzarsa kendiliğinden düşürülür.
  let W = 0, H = 0, U = 100, groundY = 0;
  const PIXEL_BUDGET = 1.6e6;
  let quality = 1;       // 1 = bütçenin tamamı; yavaş cihazda 0.5'e kadar iner
  let renderScale = 1;
  let bg = null;          // önceden çizilmiş gökyüzü ve tepe katmanları
  let season = Seasons.get();
  // Oyun tarzı: 'side' = yandan platform, 'runner' = arkadan 3 şeritli koşu yolu
  let style = 'side';
  try { if (localStorage.getItem('bkm.style') === 'runner') style = 'runner'; } catch (e) { /* yoksay */ }
  let runner = null;
  // Oyun temposu: başlangıç ekranından seçilir, hatırlanır
  const SPEEDS = { slow: 0.65, medium: 0.8, fast: 1 };
  let speedKey = 'medium';
  try { const sv = localStorage.getItem('bkm.speed'); if (sv in SPEEDS) speedKey = sv; } catch (e) { /* yoksay */ }
  let look = Kid.load();

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderScale = Math.max(0.5, Math.min(dpr, Math.sqrt(PIXEL_BUDGET / (W * H))) * quality);
    canvas.width = Math.round(W * renderScale);
    canvas.height = Math.round(H * renderScale);
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    groundY = H * 0.8;
    // geniş ekranda karakter devleşmesin, önü daha uzun görünsün
    U = Math.min(H * 0.3, W * 0.2);
    bg = Seasons.build(W, H, groundY, U, renderScale, season);
    if (runner) runner.layout();
  }
  window.addEventListener('resize', resize);
  resize();

  function setSeason(sn) {
    season = sn;
    Seasons.set(sn);
    bg = Seasons.build(W, H, groundY, U, renderScale, season);
    ambient = [];
  }

  // Kare süresini izle: uzun süre yavaşsa çözünürlüğü düşür
  let perfAcc = 0, perfN = 0;
  function watchPerf(dtMs) {
    perfAcc += dtMs;
    perfN++;
    if (perfN < 90) return;
    const avg = perfAcc / perfN;
    perfAcc = 0;
    perfN = 0;
    if (avg > 24 && quality > 0.55) {
      quality *= 0.8;
      resize();
    }
  }

  // ---------- Oyun durumu ----------
  const KICK_DUR = 0.55;
  const FLIP_DUR = 0.95;  // takla süresi (s)
  const BLOW_DUR = 0.9;
  const WET_DUR = 5;
  const GRAVITY = 6;     // U / s²
  const JUMP_V = 3.1;    // U / s
  const FLY_H = 1.05;    // kollar açıkken uçma yüksekliği (U)
  const CLOUD_BOTTOM = 0.7; // bulutun alt kenarı zeminden bu kadar yukarıda (U)

  let mode = 'menu'; // menu | loading | calib | routine | countdown | play | paused | ended
  let useCamera = false;
  let score = 0;
  let scroll = 0;
  let speedF = 1;
  let obstacles = [];
  let particles = [];
  let ambient = [];       // mevsim parçacıkları (yaprak, kar...)
  const MAX_PARTICLES = 260;
  function addP(p) { if (particles.length < MAX_PARTICLES) particles.push(p); }
  let texts = [];
  let spawnTimer = 2.5;
  let lastTypes = [];
  let hint = null;
  let countdown = 0;
  let lastCount = 0;
  let flash = 0;
  let lostT = 0;
  let time = 0;

  // tur, hikâye, görevler
  let roundT = 0, roundLen = 0, finale = null, banked = false;
  let stats = { stars: 0, obstacles: 0, balloons: 0, frogs: 0, balance: 0, tasks: 0 };
  let challenge = null, challengeTimer = 35;
  let taskSeq = 0, spawnCount = 0;
  let twoP = false, look2 = null;

  function makePlayer(id) {
    return {
      id, x: 0, jumpH: 0, vy: 0, crouch: 0, runPhase: 0, kickT: 0, wobbleT: 0, surpriseT: 0,
      wantDuck: false, flipT: 0, blowT: 0, wetT: 0, snowT: 0, reachT: 0, clapT: 0, flapT: 0,
      fly: false, oneLeg: false, lastCrouch: -9, frogReady: false, active: id === 0,
    };
  }
  const player = makePlayer(0);
  const player2 = makePlayer(1);
  const actors = () => (twoP && player2.active ? [player, player2] : [player]);
  function resetPlayer(p) { Object.assign(p, makePlayer(p.id)); }

  // Uzanma: eller yukarı, zıplamadan yüksek yıldızı yakalar
  const reaching = (p = player) => p.reachT > 0 && p.jumpH <= 0.5 && p.crouch < 0.3;
  // Oyuncunun ekrandaki yeri (yazılar ve efektler için)
  function screenOf(p) {
    if (style === 'runner') return runner.screen();
    return { x: p.x, top: girlGeom(p).top };
  }
  // Her engelin her oyuncu için ayrı sonucu var (iki oyunculu mod)
  const R = (o, p) => { o.res = o.res || {}; return o.res[p.id] || (o.res[p.id] = { done: false, hit: false, cleared: false }); };

  // ---------- Girdi ----------
  const keys = { duck: false, fly: false, balance: false };
  let touchDuck = false, touchFly = false, touchBalance = false;

  function doJump(p = player) {
    if (mode !== 'play') return;
    if (p.jumpH > 0.5 || p.flipT > 0) return;
    let v = JUMP_V;
    // kurbağa zıplaması: çömeldikten hemen sonra zıplayınca daha yüksek + bonus
    if (p.frogReady && time - p.lastCrouch < 0.9) {
      v *= 1.25;
      p.frogReady = false;
      stats.frogs++;
      bumpScore(1);
      Sound.frog();
      const sc = screenOf(p);
      addText(t('🐸 Kurbağa zıplaması! +1'), sc.x, sc.top - 0.35 * U, '#2e8b3a', 0.2);
      if (pendingMilestone) milestone();
    } else {
      Sound.jump();
    }
    p.vy = v * U;
    p.jumpH = 0.01;
    // Yaklaşan su birikintisi ya da top varsa "atlandı" say (çocuklar için cömert zamanlama).
    for (const o of obstacles) {
      if ((o.type !== 'puddle' && o.type !== 'ball') || o.state === 'kicked') continue;
      const dx = o.x - p.x;
      if (dx > -0.3 * U && dx < 1.7 * U) R(o, p).cleared = true;
    }
  }

  function doKick(p = player) {
    if (mode !== 'play') return;
    if (p.kickT > 0 || p.flipT > 0) return;
    p.kickT = KICK_DUR;
    Sound.whoosh();
  }

  function doReach(p = player) {
    if (mode !== 'play' || p.flipT > 0) return;
    p.reachT = Math.max(p.reachT, 0.6);
  }

  // Alkış: öndeki balonu patlatır
  function doClap(p = player) {
    if (mode !== 'play' || p.clapT > 0) return;
    p.clapT = 0.45;
    Sound.flap();
    if (style === 'runner') { runner.onClap(); return; }
    const b = obstacles
      .filter(o => o.type === 'balloon' && !o.popped && !o.escaped && o.x - p.x > -0.4 * U && o.x - p.x < 1.8 * U)
      .sort((a, c) => a.x - c.x)[0];
    if (b) popBalloon(b.x, balloonY(b), b.color, () => { b.popped = true; });
  }

  function popBalloon(x, y, color, mark) {
    mark();
    stats.balloons++;
    bumpScore(1);
    Sound.pop();
    burst(x, y, 16, 'confetti', [color, '#ffffff', '#ffd23f']);
    addText(t('Patladı! 🎈 +1'), x, y - 0.3 * U, '#e2468f', 0.2);
    if (pendingMilestone) milestone();
  }

  function moveLane(d) {
    if (mode === 'play' && style === 'runner' && player.flipT <= 0) runner.moveLane(d);
  }

  // Üfleme: ağızdan rüzgâr çıkar; yaklaşan bulut varsa uçup gider.
  function doBlow(p = player) {
    if (mode !== 'play') return;
    if (p.blowT > 0 || p.flipT > 0) return;
    p.blowT = BLOW_DUR;
    Sound.wind();
    if (style === 'runner') { runner.onBlow(); return; }
    const g = girlGeom(p);
    for (let i = 0; i < 16; i++) {
      addP({
        kind: 'wind', x: g.headX + 0.14 * U, y: g.headY + 0.06 * U + rand(-0.08, 0.08) * U,
        vx: rand(3, 5.5) * U, vy: rand(-1.2, 0.1) * U, life: 0, max: rand(0.5, 0.9),
        size: rand(0.08, 0.18) * U, rot: rand(0, 6), color: '#ffffff',
      });
    }
    for (const o of obstacles) {
      if (o.type !== 'cloud' || o.blown) continue;
      const dx = o.x - p.x;
      if (dx > -0.2 * U && dx < 3.8 * U && !R(o, p).done && !R(o, p).hit) {
        o.blown = true;
        o.done = true;
        o.vx = 3.2 * U;
        o.vy = -1.3 * U;
        success(t('Bulutu uçurdun!'), o.x, cloudY() - 0.2 * U);
        break;
      }
    }
  }

  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.target && /input|select|textarea/i.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowdown' || k === 's') keys.duck = true;
    else if (k === 'arrowup' || k === 'w' || k === ' ') { doJump(); e.preventDefault(); }
    else if (style === 'runner' && (k === 'arrowleft' || k === 'a')) moveLane(-1);
    else if (style === 'runner' && (k === 'arrowright' || k === 'd')) moveLane(1);
    else if (k === 'arrowright' || k === 'd' || k === 'k') doKick();
    else if (k === 'b' || k === 'u') doBlow();
    else if (k === 'r' || k === 'y') doReach();
    else if (k === 'c') doClap();
    else if (k === 'f') keys.fly = true;
    else if (k === 't') keys.balance = true;
    else if (k === 'p' || k === 'escape') togglePause();
  });
  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === 'arrowdown' || k === 's') keys.duck = false;
    if (k === 'f') keys.fly = false;
    if (k === 't') keys.balance = false;
  });

  function holdButton(el, on, off) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); on(); });
    const end = () => { el.classList.remove('on'); if (off) off(); };
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(tp => el.addEventListener(tp, end));
  }
  holdButton($('tDuck'), () => { touchDuck = true; }, () => { touchDuck = false; });
  holdButton($('tJump'), () => doJump());
  holdButton($('tKick'), () => doKick());
  holdButton($('tBlow'), () => doBlow());
  holdButton($('tReach'), () => doReach());
  holdButton($('tClap'), () => doClap());
  holdButton($('tFly'), () => { touchFly = true; }, () => { touchFly = false; });
  holdButton($('tBalance'), () => { touchBalance = true; }, () => { touchBalance = false; });
  holdButton($('tLeft'), () => moveLane(-1));
  holdButton($('tRight'), () => moveLane(1));

  // Koşu yolunda parmak kaydırma: sağa/sola şerit, yukarı zıpla, aşağı eğil
  let swipe = null, swipeDuckT = 0;
  canvas.addEventListener('pointerdown', e => { swipe = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (!swipe || style !== 'runner') return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) doJump();
    else swipeDuckT = 0.7;
  });

  // ---------- Hikâye: her mevsim bir kayıp hayvan ----------
  const ANIMALS = {
    spring: { e: '🐣', tr: 'civciv', acc: 'civcivi', en: 'chick' },
    summer: { e: '🐢', tr: 'kaplumbağa', acc: 'kaplumbağayı', en: 'turtle' },
    autumn: { e: '🦔', tr: 'kirpi', acc: 'kirpiyi', en: 'hedgehog' },
    winter: { e: '🐧', tr: 'penguen', acc: 'pengueni', en: 'penguin' },
  };
  const animal = () => ANIMALS[season];
  const animalName = acc => (I18N.lang === 'en' ? animal().en : acc ? animal().acc : animal().tr);
  const cap = s => s.charAt(0).toLocaleUpperCase(I18N.lang === 'en' ? 'en' : 'tr') + s.slice(1);

  // ---------- Öğrenme görevleri ----------
  const LETTERS = {
    tr: 'A B C Ç D E F G H I İ J K L M N O Ö P R S Ş T U Ü V Y Z'.split(' '),
    en: 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z'.split(' '),
  };
  const LEARN_COLORS = [['Kırmızı', '#ff4d4d'], ['Mavi', '#4cb3ff'], ['Sarı', '#ffd23f'], ['Yeşil', '#6bd66b'],
    ['Mor', '#9b5de5'], ['Turuncu', '#ff9f1c'], ['Pembe', '#ff5fa2']];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // n seçenekli bir görev üretir: hedef + çeldiriciler
  function makeTask(n) {
    const kind = Settings.get().learn;
    if (kind === 'off') return null;
    let pool;
    if (kind === 'numbers') pool = Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), say: String(i + 1) }));
    else if (kind === 'letters') pool = LETTERS[I18N.lang === 'en' ? 'en' : 'tr'].map(v => ({ label: v, say: v }));
    else pool = LEARN_COLORS.map(([name, c]) => ({ label: null, color: c, say: t(name) }));
    const options = shuffle(pool.slice()).slice(0, n);
    const target = options[0];
    shuffle(options);
    const x = target.say;
    const prompt = kind === 'numbers' ? t('{x} sayısını yakala!', { x })
      : kind === 'letters' ? t('{x} harfini yakala!', { x })
        : t('{x} yıldızı yakala!', { x: I18N.lang === 'en' ? x.toLowerCase() : x });
    return { id: ++taskSeq, options, target, prompt };
  }

  // Görev yıldızı yakalandı: doğruysa +3, değilse nazikçe +1
  function taskCaught(item, x, y) {
    const task = item.task;
    if (task.done) return;
    task.done = true;
    if (item.opt === task.target) {
      stats.tasks++;
      bumpScore(3);
      addText(t('✔️ Doğru! +3'), x, y - 0.3 * U, '#2e8b3a', 0.26);
      burst(x, y, 18, 'star', ['#ffd23f', '#6bd66b', '#ffffff']);
      Sound.fanfare();
      Sound.speak(t('Doğru! {x}!', { x: task.target.say }));
    } else {
      bumpScore(1);
      addText(t('Bu {x} 🙂 +1', { x: item.opt.say }), x, y - 0.3 * U, '#8a5a2b', 0.2);
      Sound.starDing();
      Sound.speak(t('Bu {x}. Biz {y} arıyorduk.', { x: item.opt.say, y: task.target.say }));
    }
    if (pendingMilestone) milestone();
    // aynı görevin diğer yıldızları kaybolur
    obstacles = obstacles.filter(o => !(o.task === task && o !== item));
    if (style === 'runner') runner.dropTask(task.id);
  }

  // ---------- Ekran akışı ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  const OVERLAYS = ['startScreen', 'calibScreen', 'pauseScreen', 'routineScreen', 'certScreen', 'restScreen', 'wardrobeScreen', 'parentScreen'];
  function only(...ids) { OVERLAYS.forEach(id => show(id, ids.includes(id))); }

  function makeLook2() {
    // 2. oyuncu: karşı cinsiyet, farklı renkler
    const l = JSON.parse(JSON.stringify(look));
    l.gender = look.gender === 'girl' ? 'boy' : 'girl';
    l.crown = false;
    const C = Kid.CLOTH, shift = c => C[(C.indexOf(c) + 4 + C.length) % C.length] || c;
    for (const sn of Seasons.LIST) for (const k in l[sn]) if (typeof l[sn][k] === 'string' && l[sn][k][0] === '#') l[sn][k] = shift(l[sn][k]);
    return l;
  }

  function resetGame() {
    score = 0;
    $('scoreNum').textContent = '0';
    obstacles = [];
    particles = [];
    texts = [];
    spawnTimer = 2.5;
    lastTypes = [];
    hint = null;
    speedF = 1;
    lostT = 0;
    roundT = 0;
    finale = null;
    banked = false;
    challenge = null;
    challengeTimer = 35;
    spawnCount = 0;
    pendingMilestone = false;
    stats = { stars: 0, obstacles: 0, balloons: 0, frogs: 0, balance: 0, tasks: 0 };
    const S = Settings.get();
    roundLen = (S.roundMin || 0) * 60;
    twoP = useCamera && style === 'side' && !!S.twoPlayer;
    PoseInput.setMulti(twoP);
    look2 = makeLook2();
    if (runner) runner.reset();
    resetPlayer(player);
    resetPlayer(player2);
    updateRoundBar();
  }

  function updateRoundBar() {
    show('roundBar', roundLen > 0 && mode !== 'menu');
    if (!roundLen) return;
    $('roundAnimal').textContent = animal().e;
    $('roundKid').style.left = Math.min(100, (roundT / roundLen) * 100) + '%';
  }

  // Kalibrasyon ya da dokunmatik başlangıçtan sonra: önce ısınma (açıksa), sonra geri sayım
  function beginPlay() {
    if (Settings.get().warmup) startRoutine('warm', startCountdown);
    else startCountdown();
  }

  function startCountdown() {
    only();
    show('hud', true);
    show('btnRecal', useCamera);
    show('touchControls', !useCamera);
    show('tLeft', style === 'runner');
    show('tRight', style === 'runner');
    show('tBalance', false);
    show('camBox', useCamera);
    $('camBox').classList.remove('large');
    mode = 'countdown';
    countdown = 3.4;
    lastCount = 0;
    updateRoundBar();
    Sound.speak(roundLen ? t('Kayıp {acc} bulmaya gidiyoruz!', { acc: animalName(true) }) : t('Hazır mısın? Başlıyoruz!'));
    requestWake();
  }

  // ---------- Isınma / soğuma ----------
  const ROUTINES = {
    warm: [['reach', 'Kollarını yukarı uzat! 🙌', 6], ['leanL', 'Sola eğil ↖️', 5], ['leanR', 'Sağa eğil ↗️', 5],
      ['jump', 'Yerinde zıpla! ⬆️', 6], ['squat', 'Çömel ve kalk ⬇️', 6], ['open', 'Kollarını aç, kuş ol 🕊️', 6]],
    cool: [['breath', 'Derin nefes al… 🌬️', 6], ['open', 'Kollarını yavaşça aç 🕊️', 5],
      ['hug', 'Kendine sarıl 🤗', 5], ['squat', 'Yavaşça yere dokun 🙇', 5]],
  };
  let routine = null;
  function startRoutine(kind, then) {
    routine = { kind, steps: ROUTINES[kind], i: -1, t: 0, then };
    mode = 'routine';
    only('routineScreen');
    show('hud', false);
    show('touchControls', false);
    show('camBox', useCamera);
    $('camBox').classList.remove('large');
    $('routineTitle').textContent = kind === 'warm' ? t('🤸 Isınma zamanı!') : t('🧘 Soğuma zamanı');
    nextRoutineStep();
  }
  function nextRoutineStep() {
    routine.i++;
    routine.t = 0;
    if (routine.i >= routine.steps.length) return endRoutine();
    const text = t(routine.steps[routine.i][1]);
    $('routineText').textContent = text;
    $('routineDots').textContent = routine.steps.map((_, i) => (i < routine.i ? '●' : i === routine.i ? '◉' : '○')).join(' ');
    Sound.speak(text.replace(/[^\p{L}\s!.,…]/gu, '').trim());
  }
  function endRoutine() {
    if (!routine) return;
    const f = routine.then;
    routine = null;
    show('routineScreen', false);
    if (f) f();
  }
  function updateRoutine(dt) {
    routine.t += dt;
    const dur = routine.steps[routine.i][2];
    $('routineBar').style.width = Math.min(100, (routine.t / dur) * 100) + '%';
    if (routine.t >= dur) nextRoutineStep();
  }
  $('btnRoutineSkip').addEventListener('click', endRoutine);

  // ---------- Tur sonu: kayıp hayvan gelir, sertifika ----------
  function startFinale() {
    finale = { t: 0, x: W + U, z: 26, found: false };
    hint = { type: 'story', t: 3, text: t('Kayıp {name} geliyor! 👀', { name: animalName(false) }) };
    Sound.speak(t('Bak! Kayıp {name} geliyor!', { name: animalName(false) }));
  }
  function updateFinale(dt) {
    finale.t += dt;
    if (style === 'side') finale.x += (player.x + 1.1 * U - finale.x) * Math.min(1, dt * 1.6);
    else finale.z = Math.max(1.8, 26 - finale.t * 8);
    if (finale.t > 2.6 && !finale.found) {
      finale.found = true;
      Sound.fanfare();
      Sound.speak(t('Buldun! {name} çok mutlu!', { name: cap(animalName(false)) }));
      const sc = screenOf(player);
      for (let i = 0; i < 12; i++) addP({ kind: 'heart', x: sc.x + rand(0.2, 1.4) * U, y: sc.top + rand(0, 0.6) * U, vx: rand(-0.3, 0.3) * U, vy: -rand(0.6, 1.2) * U, life: 0, max: 1.6, size: rand(0.06, 0.1) * U, color: '#ff4d6d' });
    }
    if (finale.t >= 5.2) endRound('done');
  }

  function bankScore() {
    if (banked) return;
    banked = true;
    Progress.addBank(score);
    Progress.roundDone(score);
  }

  function endRound(reason) {
    mode = 'ended';
    finale = null;
    hint = null;
    challenge = null;
    releaseWake();
    bankScore();
    show('hud', false);
    show('touchControls', false);
    const after = () => showCertificate(reason);
    if (Settings.get().warmup && reason !== 'rest') startRoutine('cool', after);
    else after();
  }

  function showCertificate(reason) {
    mode = 'ended';
    only('certScreen');
    show('hud', false);
    show('touchControls', false);
    show('camBox', false);
    drawCertificate($('certCanvas'));
    updateBankLabel();
    show('certRest', reason === 'rest');
    Sound.fanfare();
    Sound.speak(t('Tebrikler! {n} puan topladın!', { n: score }));
  }

  function drawCertificate(cv) {
    const w = 1200, h = 800;
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#fff8e6');
    g.addColorStop(1, '#ffe6f2');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e2468f';
    c.lineWidth = 16;
    c.strokeRect(24, 24, w - 48, h - 48);
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 6;
    c.strokeRect(52, 52, w - 104, h - 104);
    const font = (sz, wgt = 800) => `${wgt} ${sz}px 'Baloo 2', 'Comic Sans MS', sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#e2468f';
    c.font = font(64);
    c.fillText(t('🏅 Süper Hareket Sertifikası'), w / 2, 140);
    const name = (Settings.get().childName || '').trim() || t('Süper Kahraman');
    c.fillStyle = '#3b2a4a';
    c.font = font(88);
    c.fillText(name, w / 2, 250);
    c.font = font(36, 600);
    const line = roundLen
      ? t('Kayıp {name} buldu ve {n} puan topladı!', { name: animalName(true), n: score })
      : t('{n} puan topladı!', { n: score });
    c.fillText(line, w / 2, 330);
    // istatistikler
    const rows = [['⭐', t('Yıldız'), stats.stars], ['🚧', t('Geçilen engel'), stats.obstacles], ['🎈', t('Balon'), stats.balloons],
      ['🐸', t('Kurbağa zıplaması'), stats.frogs], ['🦩', t('Denge'), stats.balance], ['🧠', t('Doğru cevap'), stats.tasks]]
      .filter(r => r[2] > 0 || r[0] === '⭐' || r[0] === '🚧');
    c.font = font(34, 600);
    c.textAlign = 'left';
    rows.forEach((r, i) => {
      const x = 420 + (i % 2) * 300, y = 420 + Math.floor(i / 2) * 64;
      c.fillText(`${r[0]} ${r[1]}: ${r[2]}`, x, y);
    });
    // karakter ve hayvan
    Kid.draw(c, { x: 220, bottom: 690, s: 330, crouch: 0, runPhase: 0, kickA: 0, air: false, flipK: -1, wobble: 0,
      surprise: false, blowing: false, reach: true, wetK: 0, snowy: false, look, season, time: 0, shadowY: 690 });
    c.textAlign = 'center';
    c.font = '150px sans-serif';
    if (roundLen) c.fillText(animal().e, w - 200, 600);
    c.font = font(28, 600);
    c.fillStyle = '#7a5c8f';
    c.fillText(`${Seasons.INFO[season].icon} ${t(Seasons.INFO[season].name)} · ${new Date().toLocaleDateString(I18N.lang === 'en' ? 'en-GB' : 'tr-TR')}`, w / 2, 720);
    // karaktere kurdele etiketi
    c.fillStyle = '#ffd23f';
    c.beginPath(); c.arc(w - 200, 230, 70, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3b2a4a';
    c.font = font(56);
    c.fillText(String(score), w - 200, 222);
    c.font = font(22, 600);
    c.fillText(t('puan'), w - 200, 268);
  }

  $('btnCertSave').addEventListener('click', () => {
    const cv = $('certCanvas');
    const name = `sertifika-${new Date().toISOString().slice(0, 10)}.png`;
    cv.toBlob(b => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  });
  $('btnCertAgain').addEventListener('click', () => {
    if (Progress.limitReached(Settings.get().dailyMin)) return showRest();
    if (useCamera) { resetGame(); beginPlay(); } else { resetGame(); beginPlay(); }
  });
  $('btnCertMenu').addEventListener('click', goMenu);

  // ---------- Günlük ekran süresi ----------
  function showRest() {
    only('restScreen');
    $('restUsed').textContent = t('Bugün {n} dakika oynandı.', { n: Math.round(Progress.todayMin()) });
  }
  $('btnRestMore').addEventListener('click', () => ParentGate.ask(() => { Progress.addBonus(10); only('startScreen'); }));
  $('btnRestMenu').addEventListener('click', () => only('startScreen'));

  // ---------- Ekran açık kalsın (oyun sırasında) ----------
  let wakeLock = null;
  function requestWake() {
    try {
      if (navigator.wakeLock && !wakeLock) navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); }).catch(() => {});
    } catch (e) { /* desteklenmiyor */ }
  }
  function releaseWake() { try { if (wakeLock) wakeLock.release(); } catch (e) { /* yoksay */ } wakeLock = null; }

  // Ayar ekranındaki kamera listesi ve zoom kaydırıcısı
  async function refreshCamControls() {
    const sel = $('camSelect');
    const cams = await PoseInput.listCameras();
    sel.innerHTML = '';
    for (const c of cams) {
      const o = document.createElement('option');
      o.value = c.id;
      o.textContent = /ultra|geniş|wide|0[.,]5/i.test(c.label) ? `${c.label} ⭐ ${t('geniş açı')}` : c.label;
      sel.appendChild(o);
    }
    if (PoseInput.currentDeviceId) sel.value = PoseInput.currentDeviceId;
    show('camControls', cams.length > 1 || !!PoseInput.zoomCaps);
    sel.parentElement.classList.toggle('hidden', cams.length < 2);
    const z = PoseInput.zoomCaps;
    show('zoomWrap', !!z);
    if (z) {
      const r = $('zoomRange');
      r.min = z.min; r.max = z.max; r.step = z.step || 0.1;
      r.value = PoseInput.zoom ?? z.min;
      $('zoomVal').textContent = Number(r.value).toFixed(1) + 'x';
    }
    $('camBox').classList.toggle('rear', PoseInput.rearCamera);
  }

  $('camSelect').addEventListener('change', async e => {
    try {
      await PoseInput.switchCamera(e.target.value);
    } catch (err) {
      console.error(err);
    }
    refreshCamControls();
  });
  $('zoomRange').addEventListener('input', e => {
    const v = Number(e.target.value);
    $('zoomVal').textContent = v.toFixed(1) + 'x';
    PoseInput.setZoom(v);
  });

  function goCalib() {
    mode = 'calib';
    refreshCamControls();
    PoseInput.recalibrate();
    only('calibScreen');
    show('hud', false);
    show('touchControls', false);
    show('camBox', true);
    $('camBox').classList.add('large');
    Sound.speak(t('Kameraya bak ve dik dur.'));
  }

  // Mikrofon isteğe bağlı: izin verilmezse oyun üflemeyi sadece yüzden algılar.
  async function startMic() {
    try {
      await BlowMic.init(Sound.context());
    } catch (e) {
      console.warn('mic', e);
    }
  }

  function goMenu() {
    if (score > 0 && (mode === 'play' || mode === 'paused' || mode === 'countdown')) bankScore();
    mode = 'menu';
    releaseWake();
    BlowMic.stop();
    if (useCamera) PoseInput.stop();
    useCamera = false;
    resetGame();
    ['hud', 'touchControls', 'camBox'].forEach(id => show(id, false));
    only('startScreen');
    updateBankLabel();
  }

  function togglePause() {
    if (mode === 'play' || mode === 'countdown') {
      mode = 'paused';
      $('pauseScore').textContent = score;
      show('pauseScreen', true);
    } else if (mode === 'paused') {
      show('pauseScreen', false);
      mode = 'play';
    }
  }

  function firstTouch() {
    Sound.unlock();
    Music.start(season);
  }

  $('btnCamera').addEventListener('click', async () => {
    firstTouch();
    if (Progress.limitReached(Settings.get().dailyMin)) return showRest();
    show('startError', false);
    useCamera = true;
    resetGame();
    only('calibScreen');
    show('camBox', true);
    $('camBox').classList.add('large');
    $('calibTitle').textContent = t('Hazırlanıyoruz…');
    $('calibBar').style.width = '0%';
    mode = 'loading';
    try {
      await PoseInput.init($('cam'), $('camOverlay'), msg => { $('calibText').textContent = msg; });
      PoseInput.setMulti(twoP);
      $('calibText').textContent = t('Mikrofon açılıyor… (bulutu üflemek için)');
      await startMic();
      if (mode === 'loading') goCalib();
    } catch (err) {
      console.error(err);
      goMenu();
      const name = err && err.name;
      const msg = name === 'NotAllowedError' || name === 'SecurityError'
        ? t('Kamera izni verilmedi. Adres çubuğundaki kamera simgesinden izin verip tekrar deneyin.')
        : name === 'NotFoundError' || name === 'OverconstrainedError'
          ? t('Bu cihazda kamera bulunamadı. Kameranın takılı ve açık olduğundan emin olun (Windows: Ayarlar → Gizlilik → Kamera).')
          : name === 'NotReadableError' || name === 'AbortError'
            ? t('Kamera başka bir uygulama tarafından kullanılıyor (Zoom, Teams, Skype vb.). O uygulamayı kapatıp tekrar deneyin.')
            : t('Kamera başlatılamadı: ') + (err && err.message ? err.message : err);
      $('startError').textContent = msg + ' ' + t('İsterseniz "Dokunarak Oyna" ile oynayabilirsiniz.');
      show('startError', true);
    }
  });

  $('btnTouch').addEventListener('click', () => {
    firstTouch();
    if (Progress.limitReached(Settings.get().dailyMin)) return showRest();
    useCamera = false;
    resetGame();
    beginPlay();
    startMic();
  });

  // Koşu yolu modülü: oyunun ortak parçalarını kullanır
  runner = Runner.create({
    ctx, player, Sound, KICK_DUR, FLIP_DUR, WET_DUR,
    get W() { return W; }, get H() { return H; }, get U() { return U; }, get groundY() { return groundY; },
    get time() { return time; }, get season() { return season; }, get look() { return look; }, get bg() { return bg; },
    addP, addText, burst, success, collect, drawSun,
    reaching: () => reaching(player),
    poseFlags: () => ({ fly: player.fly && player.jumpH > 0.2 * U, clap: player.clapT > 0, oneLeg: player.oneLeg }),
    catchStar: (x, y, o) => { if (o && o.task) taskCaught(o, x, y); else { stats.stars++; catchStar(x, y); } },
    popBalloon: (x, y, color, mark) => popBalloon(x, y, color, mark),
    drawBalloon: (x, y, r, color) => drawBalloonAt(x, y, r, color),
    makeTask,
    drawCloud: (x, y, w, h, _k, storm) => drawCloudBody(x, y, w, h, storm),
    cloudLightning: (x, y, w, h, seed, far) => drawAutumnLightning(x, y, w, h, seed, far),
    flash: v => { flash = Math.max(flash, v); },
    hint: (type, text) => showHint(type, text),
  });

  function renderStyleButtons() {
    for (const [id, st] of [['btnStyleSide', 'side'], ['btnStyleRunner', 'runner']]) $(id).classList.toggle('on', style === st);
  }
  function setStyle(st) {
    style = st;
    try { localStorage.setItem('bkm.style', st); } catch (e) { /* yoksay */ }
    obstacles = [];
    runner.reset();
    renderStyleButtons();
  }
  function renderSpeedButtons() {
    for (const k of Object.keys(SPEEDS)) $('speed-' + k).classList.toggle('on', speedKey === k);
  }
  for (const k of Object.keys(SPEEDS)) {
    $('speed-' + k).addEventListener('click', () => {
      speedKey = k;
      try { localStorage.setItem('bkm.speed', k); } catch (e) { /* yoksay */ }
      renderSpeedButtons();
    });
  }
  renderSpeedButtons();

  $('btnStyleSide').addEventListener('click', () => setStyle('side'));
  $('btnStyleRunner').addEventListener('click', () => setStyle('runner'));
  renderStyleButtons();

  // Mevsim düğmeleri ve giydirme ekranı
  let wardrobeOpen = false;
  function renderSeasonButtons() {
    const row = $('seasonRow');
    row.innerHTML = '';
    for (const sn of Seasons.LIST) {
      const b = document.createElement('button');
      b.className = 'season' + (sn === season ? ' on' : '');
      b.innerHTML = `<span>${Seasons.INFO[sn].icon}</span>${t(Seasons.INFO[sn].name)}`;
      b.addEventListener('click', () => { setSeason(sn); Music.setSeason(sn); renderSeasonButtons(); });
      row.appendChild(b);
    }
  }
  renderSeasonButtons();

  function updateBankLabel() {
    $('bankLabel').textContent = t('⭐ Kumbara: {n}', { n: Progress.bank });
  }
  updateBankLabel();

  const Wardrobe = window.Wardrobe.create({
    getLook: () => look,
    setLook: l => { look = l; Kid.save(l); },
    getSeason: () => season,
    setSeason: sn => { setSeason(sn); Music.setSeason(sn); renderSeasonButtons(); },
    onBuy: () => { Sound.fanfare(); updateBankLabel(); },
  });
  $('btnWardrobe').addEventListener('click', () => {
    firstTouch();
    wardrobeOpen = true;
    only('wardrobeScreen');
    Wardrobe.render();
  });
  $('btnWardrobeDone').addEventListener('click', () => {
    wardrobeOpen = false;
    only('startScreen');
    updateBankLabel();
  });

  // Ebeveyn ayarları (kilitli)
  $('btnParent').addEventListener('click', () => {
    firstTouch();
    ParentGate.ask(() => { only('parentScreen'); Parent.render(); });
  });
  $('btnParentDone').addEventListener('click', () => only('startScreen'));

  function applySettings(S) {
    I18N.set(S.lang);
    PoseInput.setSensitivity(S.sens);
    BlowMic.setSensitivity(S.sens.blow);
    Music.setEnabled(S.music);
    renderSeasonButtons();
    renderStyleButtons();
    updateBankLabel();
  }
  Settings.onChange(applySettings);
  applySettings(Settings.get());

  // Uygulama olarak yükleme düğmesi (tarayıcı destekliyorsa)
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; show('btnInstall', true); });
  $('btnInstall').addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) { /* yoksay */ }
    installEvt = null;
    show('btnInstall', false);
  });

  $('btnCalibCancel').addEventListener('click', goMenu);
  $('btnPause').addEventListener('click', togglePause);
  $('btnResume').addEventListener('click', togglePause);
  $('btnMenu').addEventListener('click', goMenu);
  $('btnRecal').addEventListener('click', goCalib);
  $('btnSound').addEventListener('click', () => {
    Sound.setMuted(!Sound.isMuted());
    $('btnSound').textContent = Sound.isMuted() ? '🔇' : '🔊';
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (mode === 'play' || mode === 'countdown')) togglePause();
    if (!document.hidden && mode === 'play') requestWake();
  });

  // ---------- Puan ve efektler ----------
  function addText(text, x, y, color = '#ff5fa2', size = 0.22) {
    texts.push({ text, x, y, t: 0, max: 1.4, color, size });
  }

  function burst(x, y, n, kind, colors) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(0.6, 2.2) * U;
      addP({
        kind, x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - U,
        rot: rand(0, 6), vr: rand(-8, 8),
        size: rand(0.03, 0.07) * U,
        life: 0, max: rand(0.8, 1.4),
        color: colors[i % colors.length],
      });
    }
  }

  let pendingMilestone = false;
  function bumpScore(n = 1) {
    const before = score;
    score += n;
    if (Math.floor(score / 10) > Math.floor(before / 10)) pendingMilestone = true;
    $('scoreNum').textContent = score;
    const s = $('score');
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('pop');
  }

  function milestone() {
    pendingMilestone = false;
    burst(W / 2, H * 0.3, 60, 'confetti', ['#ff5fa2', '#4cb3ff', '#ffd23f', '#6bd66b', '#b57bff']);
    addText(t('{n} puan! 🎉', { n: Math.floor(score / 10) * 10 }), W / 2, H * 0.35, '#b57bff', 0.3);
    Sound.fanfare();
    Sound.speak(t('Harikasın! {n} puan topladın!', { n: score }));
  }

  // Koşu yolunda toplanan meyve: konuşmasız, kısa ses
  function collect(x, y) {
    bumpScore();
    addText('+1', x, y, '#e2468f', 0.18);
    burst(x, y, 5, 'star', ['#ffd23f', '#fff38a']);
    Sound.beep(true);
    if (pendingMilestone) milestone();
  }

  // Yıldız yakalandı: 2 puan
  function catchStar(x, y) {
    bumpScore(2);
    addText('+2 ⭐', x, y, '#e09b00', 0.24);
    burst(x, y, 14, 'star', Stars.sparkColors(look.starColor));
    Sound.starDing();
    if (pendingMilestone) milestone();
  }

  // Engel başarıyla geçildi
  function success(msg, x, y) {
    stats.obstacles++;
    bumpScore();
    addText(msg, x, y);
    burst(x, y, 10, 'star', ['#ffd23f', '#ffb347', '#fff38a']);
    Sound.chime();
    if (pendingMilestone) {
      milestone();
    } else {
      Sound.speak(msg.replace(/[^\p{L}\s!]/gu, '').trim());
    }
  }

  // ---------- Engeller (yandan mod) ----------
  // bulut: eğil ya da üfle · top: vur · su birikintisi: zıpla · yıldız: yakala
  // balon: alkışla · yıldız yayı: kollarını aç, uç · görev yıldızları: doğru olanı yakala
  const BALLOON_COLORS = ['#ff4d6d', '#4cb3ff', '#ffd23f', '#6bd66b', '#9b5de5', '#ff9f1c'];
  const starY = o => groundY - (o.h != null ? o.h : o.high ? 1.3 : 0.55) * U;
  const balloonY = o => o.y0 + Math.sin(time * 2 + o.x * 0.01) * 0.06 * U - (o.rise || 0);

  function spawnStars() {
    const high = Math.random() < 0.5;
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      obstacles.push({ type: 'star', x: W + U + i * 0.7 * U, high, got: false, gotT: 0, done: false, hinted: !high || i > 0, state: 'come' });
    }
  }
  // kuş gibi uçarak toplanan yüksek yıldız yayı
  function spawnArc() {
    for (let i = 0; i < 5; i++) {
      obstacles.push({ type: 'star', fly: true, x: W + U + i * 0.6 * U, high: true, h: 1.35 + 0.35 * Math.sin(Math.PI * i / 4), got: false, gotT: 0, done: false, hinted: i > 0, state: 'come' });
    }
  }
  function spawnBalloons() {
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      obstacles.push({ type: 'balloon', x: W + U + i * 0.85 * U, y0: groundY - rand(0.95, 1.35) * U, color: BALLOON_COLORS[Math.floor(rand(0, BALLOON_COLORS.length))], popped: false, popT: 0, escaped: false, rise: 0, hinted: i > 0, done: false, state: 'come' });
    }
  }
  // öğrenme görevi: aynı yerde biri alçak biri yüksek iki etiketli yıldız
  function spawnTask() {
    const task = makeTask(2);
    if (!task) return spawnStars();
    task.options.forEach((opt, i) => {
      obstacles.push({ type: 'star', task, opt, label: opt.label, color: opt.color, x: W + U, high: i === 1, got: false, gotT: 0, done: false, hinted: i > 0, state: 'come' });
    });
  }

  function spawn() {
    spawnCount++;
    if (Settings.get().learn !== 'off' && spawnCount % 3 === 0) return spawnTask();
    const r = Math.random();
    if (r < 0.2) return spawnStars();
    if (r < 0.32) return spawnBalloons();
    if (r < 0.39) return spawnArc();
    const types = ['cloud', 'ball', 'puddle'].filter(tp => tp !== lastTypes[0]);
    const type = types[Math.floor(Math.random() * types.length)];
    lastTypes.unshift(type);
    lastTypes.length = Math.min(lastTypes.length, 2);
    const x = W + U;
    if (type === 'cloud') {
      obstacles.push({ type, x, w: 1.25 * U, h: 0.5 * U, hit: false, blown: false, done: false, stormT: 0, hinted: false, wob: rand(0, 6), by: 0, vx: 0, vy: 0, spin: 0 });
    } else if (type === 'ball') {
      const r0 = 0.16 * U;
      obstacles.push({ type, x, y: groundY - r0, r: r0, state: 'come', rot: 0, vx: 0, vy: 0, done: false, hinted: false, life: 0 });
    } else {
      obstacles.push({ type, x, w: 1.0 * U, state: 'come', done: false, hinted: false });
    }
  }

  function updateObstacles(dt, v, moving) {
    for (const o of obstacles) {
      if (o.type === 'cloud') updateCloud(o, dt, v, moving);
      else if (o.type === 'ball') updateBall(o, dt, v, moving);
      else if (o.type === 'star') updateStar(o, dt, v, moving);
      else if (o.type === 'balloon') updateBalloon(o, dt, v, moving);
      else updatePuddle(o, dt, v, moving);
    }
    obstacles = obstacles.filter(o => o.x > -2 * U && o.x < W + 6 * U && !(o.type === 'ball' && o.life > 4)
      && !(o.got && o.gotT > 0.5) && !(o.popped && o.popT > 0.3) && !(o.escaped && o.rise > H));
  }

  function lastActorX() { return Math.min(...actors().map(p => p.x)); }

  function updateStar(o, dt, v, moving) {
    if (o.got) { o.gotT += dt; return; }
    if (moving) o.x -= v * dt;
    if (o.done) return;
    for (const p of actors()) {
      if (Math.abs(o.x - p.x) > 0.3 * U) continue;
      // alçaktaki: üstünden geçerken (çok yüksekte değilken); yüksekteki: zıplayarak, uçarak ya da uzanarak
      const ok = o.high ? (p.jumpH > 0.3 * U || reaching(p)) : p.jumpH < 0.5 * U;
      if (!ok) continue;
      o.got = true;
      o.done = true;
      if (o.task) taskCaught(o, o.x, starY(o));
      else { stats.stars++; catchStar(o.x, starY(o)); }
      return;
    }
    if (o.x < lastActorX() - 0.25 * U) o.done = true; // kaçtı, sorun değil
  }

  function updateBalloon(o, dt, v, moving) {
    if (o.popped) { o.popT += dt; return; }
    if (moving) o.x -= v * dt;
    if (!o.escaped && o.x < lastActorX() - 0.5 * U) o.escaped = true; // patlamadı: yavaşça uçup gider
    if (o.escaped) o.rise += dt * 0.8 * U;
  }

  function updateCloud(o, dt, v, moving) {
    if (o.blown) {
      // üflenen bulut dönerek uzaklaşır
      o.x += o.vx * dt;
      o.by += o.vy * dt;
      o.spin += dt * 2.5;
      return;
    }
    if (moving) o.x -= v * dt;
    if (o.stormT > 0) {
      o.stormT -= dt;
      const snow = season === 'winter';
      for (let i = 0; i < (snow ? 2 : 3); i++) {
        addP({
          kind: snow ? 'flake' : 'rain', x: o.x + rand(-0.4, 0.4) * o.w, y: cloudY() + 0.2 * U,
          vx: (snow ? rand(-0.6, 0.2) : -0.3) * U, vy: (snow ? rand(1, 1.6) : rand(3, 4)) * U,
          life: 0, max: snow ? 1.4 : 0.6, size: (snow ? rand(0.02, 0.035) : 0.08) * U, color: snow ? '#ffffff' : '#7fc4ff',
        });
      }
    }
    for (const p of actors()) {
      const r = R(o, p);
      if (r.done || r.hit) continue;
      const g = girlGeom(p);
      const textY = g.top - 0.2 * U;
      const dx = Math.abs(o.x - p.x);
      if (dx < o.w * 0.35 + 0.12 * U && g.top < groundY - CLOUD_BOTTOM * U) {
        r.hit = true;
        o.hit = true;
        o.stormT = 2.2;
        flash = 1;
        p.surpriseT = 1.2;
        p.wobbleT = 0.6;
        if (season === 'winter') {
          p.snowT = Math.max(p.snowT, 3);
          Sound.wind();
          addText(t('Kar fırtınası! ❄️'), p.x, textY, '#5b6b8c');
        } else {
          p.wetT = Math.max(p.wetT, 3);
          Sound.thunder();
          addText(t('Fırtına! ⛈️'), p.x, textY, '#5b6b8c');
        }
      } else if (o.x < p.x - 0.6 * U) {
        r.done = true;
        success(t('Süper eğildin!'), p.x, textY);
      }
    }
  }

  function updateBall(o, dt, v, moving) {
    if (o.state === 'come') {
      if (moving) {
        o.x -= v * dt;
        o.rot -= (v / o.r) * dt; // sola yuvarlanır
      }
      for (const p of actors()) {
        const r = R(o, p);
        if (r.done) continue;
        const dx = o.x - p.x;
        const textY = girlGeom(p).top - 0.2 * U;
        if (p.jumpH > 0.3 * U && Math.abs(dx) < 0.4 * U) r.cleared = true;
        // vuruş: top havaya uçar
        if (p.kickT > 0 && dx > -0.2 * U && dx < 1.1 * U) {
          o.state = 'kicked';
          o.done = true;
          o.vx = 3.6 * U;
          o.vy = -3.4 * U;
          Sound.kickBall();
          burst(o.x, o.y, 8, 'star', ['#ffd23f', '#fff38a']);
          success(t('Süper vuruş!'), o.x, o.y - 0.6 * U);
          return;
        }
        // vuramazsa: topa çarpar ve bir takla atar
        if (!r.cleared && Math.abs(dx) < 0.3 * U && p.jumpH < 0.25 * U) {
          o.state = 'bounce';
          o.done = true;
          o.vx = 1.8 * U;
          o.vy = -2.4 * U;
          p.flipT = FLIP_DUR;
          p.kickT = 0;
          p.surpriseT = FLIP_DUR + 0.3;
          Sound.boing();
          burst(p.x, groundY, 6, 'dust', ['#d9c7a3', '#c9b48c']);
          addText(t('Takla! 🤸'), p.x, textY - 0.3 * U, '#b5338a');
          return;
        }
        if (r.cleared && dx < -0.5 * U) {
          r.done = true;
          success(t('Harika zıpladın!'), p.x, textY);
        }
      }
    } else {
      o.life += dt;
      o.x += o.vx * dt;
      o.vy += GRAVITY * U * dt;
      o.y += o.vy * dt;
      o.rot += (o.vx / o.r) * dt;
      if (o.y > groundY - o.r) {
        o.y = groundY - o.r;
        if (Math.abs(o.vy) > 0.6 * U) Sound.thump();
        o.vy = -o.vy * 0.6;
        o.vx *= 0.9;
      }
      if (o.state === 'kicked' && Math.random() < 0.5) {
        addP({ kind: 'star', x: o.x, y: o.y, vx: 0, vy: 0, rot: 0, vr: 3, size: 0.03 * U, life: 0, max: 0.5, color: '#fff38a' });
      }
    }
  }

  function updatePuddle(o, dt, v, moving) {
    if (moving) o.x -= v * dt;
    for (const p of actors()) {
      const r = R(o, p);
      if (r.done) continue;
      const dx = o.x - p.x;
      const textY = girlGeom(p).top - 0.2 * U;
      if (p.jumpH > 0.2 * U && Math.abs(dx) < 0.45 * U) r.cleared = true;
      // zıplamazsa: şlap! su sıçrar, karakter ıslanır
      if (!r.cleared && Math.abs(dx) < 0.3 * U && p.jumpH < 0.15 * U) {
        r.done = true;
        o.state = 'splashed';
        p.surpriseT = 1;
        const snow = season === 'winter';
        if (snow) { p.snowT = WET_DUR; Sound.whoosh(); Sound.thump(); } else { p.wetT = WET_DUR; Sound.splash(); }
        for (let i = 0; i < 26; i++) {
          addP({
            kind: 'drop', x: p.x + rand(-0.3, 0.3) * U, y: groundY,
            vx: rand(-1.2, 1.2) * U, vy: rand(-3.6, -1.8) * U, life: 0, max: 1.2,
            size: rand(0.025, 0.05) * U, color: snow ? (i % 2 ? '#ffffff' : '#e3eefa') : (i % 2 ? '#5ec8ff' : '#a9e2ff'),
          });
        }
        addText(snow ? t('Pof! Karlandık ❄️') : t('Şlap! Islandık 💦'), p.x, textY, '#2a7fc2');
      } else if (r.cleared && dx < -0.6 * U) {
        r.done = true;
        success(t('Harika zıpladın!'), p.x, textY);
      }
    }
  }

  const HINTS = {
    cloud: { text: '☁️ EĞİL ⬇️ ya da ÜFLE 💨', say: 'Bulut geliyor! Eğil ya da üfle!', color: '#5b6b8c' },
    ball: { text: '⚽ TOPA VUR! 🦶', say: 'Top geliyor, vur!', color: '#e2468f' },
    puddle: { text: '💧 ZIPLA! ⬆️', say: 'Su birikintisi! Zıpla!', color: '#2a7fc2' },
    snowdrift: { text: '❄️ ZIPLA! ⬆️', say: 'Kar yığını! Zıpla!', color: '#2a7fc2' },
    block: { text: '⬅️ KENARA GEÇ ➡️', say: 'Önünde engel var! Sağa ya da sola geç!', color: '#8a5a2b' },
    star: { text: '⭐ ZIPLA ⬆️ ya da UZAN 🙌', say: 'Yıldız! Zıpla ya da uzan!', color: '#e09b00' },
    balloon: { text: '🎈 ALKIŞLA! 👏', say: 'Balon geliyor! Alkışla!', color: '#e2468f' },
    fly: { text: '🕊️ KOLLARINI AÇ, UÇ!', say: 'Kollarını aç ve kuş gibi uç!', color: '#2a7fc2' },
    task: { text: '', say: '', color: '#6b3fb5' },
    story: { text: '', say: '', color: '#e2468f' },
  };
  const hintFor = type => HINTS[type === 'puddle' && season === 'winter' ? 'snowdrift' : type] || HINTS.star;
  function showHint(type, text) {
    hint = { type, t: text ? 3.5 : 2.2, text };
    Sound.speak(text || t(hintFor(type).say), true);
  }
  function hintKey(o) { return o.task ? 'task' : o.fly ? 'fly' : o.type; }

  function cloudY() { return groundY - (CLOUD_BOTTOM + 0.25) * U; }

  // ---------- Denge görevi: tek ayak üstünde dur ----------
  function startChallenge() {
    challenge = { have: 0, need: 0.6, t: 0, max: 15 };
    hint = null;
    show('tBalance', !useCamera);
    Sound.speak(t('Tek ayak üstünde dur! Leylek gibi!'), true);
  }
  function updateChallenge(dt) {
    if (!challenge) {
      challengeTimer -= dt;
      const near = style === 'runner' ? runner.busy(14) : obstacles.some(o => o.type !== 'star' && o.x - player.x > -U && o.x - player.x < 4 * U);
      if (challengeTimer <= 0 && !near) startChallenge();
      return;
    }
    challenge.t += dt;
    const ok = actors().some(p => p.oneLeg);
    challenge.have = ok ? challenge.have + dt : Math.max(0, challenge.have - dt * 0.5);
    const sc = screenOf(player);
    if (challenge.have >= challenge.need) {
      stats.balance++;
      bumpScore(3);
      addText(t('🦩 Harika denge! +3'), sc.x, sc.top - 0.3 * U, '#e2468f', 0.26);
      burst(W / 2, H * 0.3, 40, 'confetti', ['#ff8fc2', '#ffd23f', '#4cb3ff']);
      Sound.fanfare();
      Sound.speak(t('Harika denge!'));
      if (pendingMilestone) milestone();
      endChallenge();
    } else if (challenge.t > challenge.max) {
      addText(t('Sonra yine deneriz 🙂'), sc.x, sc.top - 0.3 * U, '#7a5c8f', 0.2);
      endChallenge();
    }
  }
  function endChallenge() {
    challenge = null;
    challengeTimer = 40;
    show('tBalance', false);
    touchBalance = false;
  }

  // ---------- Güncelleme ----------
  function update(dt, now) {
    time += dt;
    const S = Settings.get();

    // kamera girdileri (iki oyuncuda her kişi kendi karakterini oynatır)
    if (useCamera) {
      PoseInput.update(now);
      const pl = [player, player2];
      for (let i = 0; i < (twoP ? 2 : 1); i++) {
        const tr = PoseInput.tracker(i), p = pl[i];
        if (i === 1 && tr.state.calibrated && !p.active && mode === 'play') {
          p.active = true;
          addText(t('2. oyuncu katıldı! 👋'), W * 0.14, H * 0.35, '#2a7fc2', 0.22);
        }
        if (!p.active) continue;
        if (tr.consumeJump()) doJump(p);
        if (tr.consumeKick()) doKick(p);
        if (tr.consumeClap()) doClap(p);
        if (i === 0 && tr.consumeBlow()) doBlow(p);
      }
      let label = PoseInput.state.label;
      if (twoP) label = `1: ${label} · 2: ${PoseInput.tracker(1).state.label}`;
      $('camState').textContent = label + (BlowMic.state.active ? ' 🎤' : '');
    }
    BlowMic.update(now, Sound.busy() || mode !== 'play');
    if (BlowMic.consume()) doBlow(player);

    if (mode === 'calib') {
      const st = PoseInput.state;
      $('calibBar').style.width = Math.round(clamp(st.calibProgress, 0, 1) * 100) + '%';
      if (!st.visible) {
        $('calibIcon').textContent = '👀';
        $('calibTitle').textContent = t('Seni göremiyorum');
        $('calibText').textContent = t('Kameradan geri çekil. Başından dizlerine kadar görünmen yeterli. Sığmıyorsan aşağıdan geniş açılı kamerayı seç.');
      } else {
        $('calibIcon').textContent = '🧍‍♀️';
        $('calibTitle').textContent = t('Harika! Kıpırdamadan dur…');
        $('calibText').textContent = twoP ? t('İki oyuncu: yan yana durun, ikiniz de dik durun. 2. oyuncu sonradan da katılabilir.') : t('Kollarını yanına koy ve dik dur.');
      }
      if (st.calibrated) beginPlay();
    }

    if (mode === 'routine' && routine) updateRoutine(dt);

    if (mode === 'countdown') {
      countdown -= dt;
      const n = Math.ceil(countdown - 0.4);
      if (n !== lastCount && n >= 1 && n <= 3) { Sound.beep(false); lastCount = n; }
      if (countdown <= 0) { mode = 'play'; Sound.beep(true); }
    }

    // kamera modunda çocuk kadrajdan çıkarsa dünya bekler
    let moving = mode === 'play';
    if (mode === 'play' && useCamera) {
      lostT = PoseInput.state.visible ? 0 : lostT + dt;
      if (lostT > 1) moving = false;
    }

    // Hız: seçilen tempo × puanla yavaşça artan çarpan (en fazla %15)
    speedF = SPEEDS[speedKey] * (1 + Math.min(0.15, score * 0.003));
    const idle = ['menu', 'loading', 'calib', 'countdown', 'routine', 'ended'].includes(mode);
    const v = idle ? 0.6 * U : moving ? speedF * U : 0;
    scroll += v * dt;

    // süre: günlük sınır ve tur sonu
    if (mode === 'play' && moving) {
      Progress.addPlay(dt);
      if (Progress.limitReached(S.dailyMin) && !finale) { endRound('rest'); return; }
      if (roundLen > 0) {
        roundT += dt;
        updateRoundBar();
        if (!finale && roundT >= roundLen - 6) startFinale();
      }
    }
    if (finale && mode === 'play') updateFinale(dt);
    if (mode !== 'play') { /* görev ve finale beklemede */ } else if (moving && !finale) updateChallenge(dt);

    // oyuncular
    player.x = W * 0.26;
    player2.x = W * 0.12;
    if (swipeDuckT > 0) swipeDuckT -= dt;
    for (const p of [player, player2]) {
      if (!p.active && p !== player) continue;
      const tr = useCamera ? PoseInput.tracker(p.id).state : null;
      const camOn = !!tr && mode === 'play';
      const mine = p === player;
      p.wantDuck = (mine && (keys.duck || touchDuck || swipeDuckT > 0)) || (camOn && tr.duck);
      p.fly = mode === 'play' && !p.wantDuck && ((mine && (keys.fly || touchFly)) || (camOn && tr.armsOpen));
      p.oneLeg = !!challenge && ((mine && (keys.balance || touchBalance)) || (camOn && tr.oneLeg));
      if (camOn && tr.armsUp) p.reachT = Math.max(p.reachT, 0.25);
      stepPlayer(p, dt, v);
    }

    // engeller
    const canSpawn = !challenge && !finale;
    if (style === 'runner') {
      if (useCamera && mode === 'play' && PoseInput.state.calibrated) runner.setLane(PoseInput.state.lane);
      runner.update(dt, { moving: moving || idle, spawning: mode === 'play' && moving && canSpawn, speedF: idle ? 0.7 : speedF });
    } else if (mode === 'play') {
      if (moving && canSpawn) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawn();
          spawnTimer = rand(3.8, 5.0) / speedF;
        }
      }
      updateObstacles(dt, v, moving);
      // uyarı (1. oyuncuya göre)
      for (const o of obstacles) {
        const dx = o.x - player.x;
        if (!o.hinted && dx > 0 && dx < 3.4 * U && !o.done) {
          o.hinted = true;
          showHint(hintKey(o), o.task ? o.task.prompt : null);
        }
      }
    }
    if (hint) { hint.t -= dt; if (hint.t <= 0) hint = null; }

    // parçacıklar
    for (const p of particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'drop') p.vy += 6 * U * dt;
      if (p.kind === 'confetti' || p.kind === 'star') p.vy += 2 * U * dt;
      if (p.kind === 'flake') p.vx += Math.sin(time * 3 + p.y * 0.05) * U * dt;
      if (p.kind === 'dust') { p.vy *= 0.9; p.vx *= 0.9; }
      if (p.kind === 'wind') { p.vx *= 0.97; }
      if (p.vr) p.rot += p.vr * dt;
      if ((p.kind === 'rain' || p.kind === 'drop' || p.kind === 'flake') && p.y > groundY && p.vy > 0) p.life = p.max;
    }
    particles = particles.filter(p => p.life < p.max);
    updateAmbient(dt, style === 'runner' ? 0 : v);
    for (const tx of texts) tx.t += dt;
    texts = texts.filter(tx => tx.t < tx.max);
    flash = Math.max(0, flash - dt * 2.5);
  }

  function stepPlayer(p, dt, v) {
    const flipping = p.flipT > 0;
    const target = flipping ? 1 : p.wantDuck && p.jumpH <= 0 ? 1 : 0;
    p.crouch += (target - p.crouch) * Math.min(1, dt * 14);
    if (p.crouch > 0.7 && !flipping) { p.lastCrouch = time; p.frogReady = true; }
    if (flipping) {
      // takla: küçük bir sıçrayışla havada tam tur
      p.flipT = Math.max(0, p.flipT - dt);
      const k = 1 - p.flipT / FLIP_DUR;
      p.jumpH = 0.6 * U * Math.sin(Math.PI * k);
      p.vy = 0;
      if (p.flipT === 0) {
        p.jumpH = 0;
        burst(style === 'runner' ? runner.screen().x : p.x, groundY, 5, 'dust', ['#d9c7a3', '#c9b48c']);
      }
    } else if (p.fly) {
      // kuş gibi uçma: kollar açık oldukça havada süzülür
      p.jumpH += (FLY_H * U - p.jumpH) * Math.min(1, dt * 3);
      p.vy = 0;
      p.flapT -= dt;
      if (p.flapT <= 0) { p.flapT = 0.5; Sound.flap(); }
    } else if (p.jumpH > 0) {
      let g = GRAVITY * U;
      // atlanan su birikintisinin / topun üstünde biraz süzül
      const assist = obstacles.some(o => (o.type === 'puddle' || o.type === 'ball') && o.state !== 'kicked' &&
        R(o, p).cleared && !R(o, p).done && o.x - p.x > -0.55 * U && o.x - p.x < 0.8 * U);
      if (assist && p.jumpH < 0.45 * U) p.vy = Math.max(p.vy, (0.45 * U - p.jumpH) * 4);
      else if (assist && p.vy < 0) g *= 0.25;
      p.vy -= g * dt;
      p.jumpH += p.vy * dt;
      if (p.jumpH <= 0) {
        p.jumpH = 0;
        p.vy = 0;
        if (style === 'side') burst(p.x, groundY, 5, 'dust', ['#d9c7a3', '#c9b48c']);
      }
    }
    p.runPhase += dt * (v > 0 ? 9 * (v / U) : 0);
    for (const k of ['kickT', 'wobbleT', 'surpriseT', 'blowT', 'reachT', 'clapT', 'snowT']) {
      if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    }
    if (p.wetT > 0) {
      p.wetT = Math.max(0, p.wetT - dt);
      // ıslak: saçtan ve elbiseden damlalar
      if (style === 'side' && Math.random() < dt * 10) {
        const g = girlGeom(p);
        addP({
          kind: 'drop', x: p.x + rand(-0.18, 0.18) * U, y: rand(g.top + 0.05 * U, g.hipY), vx: 0, vy: 0.3 * U,
          life: 0, max: 0.8, size: 0.022 * U, color: '#5ec8ff',
        });
      }
    }
  }

  // ---------- Mevsim parçacıkları ----------
  const AMB = {
    snow: { rate: 14, max: 60 },
    leaf: { rate: 2.5, max: 14 },
    petal: { rate: 3, max: 16 },
  };
  let ambAcc = 0;
  function updateAmbient(dt, v) {
    const kind = Seasons.PAL[season].ambient;
    if (kind) {
      const cfg = AMB[kind];
      ambAcc += dt * cfg.rate;
      while (ambAcc >= 1 && ambient.length < cfg.max) {
        ambAcc -= 1;
        ambient.push({
          kind, x: rand(-0.1, 1.3) * W, y: -0.1 * U, rot: rand(0, 6),
          vx: rand(-0.4, 0.1) * U, vy: (kind === 'snow' ? rand(0.4, 0.8) : rand(0.35, 0.6)) * U,
          size: (kind === 'snow' ? rand(0.015, 0.035) : rand(0.04, 0.06)) * U,
          color: kind === 'leaf' ? ['#e8572a', '#f2a541', '#c0392b', '#f6c344'][Math.floor(rand(0, 4))] : kind === 'petal' ? '#ffb3d1' : '#ffffff',
          sway: rand(0, 6),
        });
      }
      if (ambAcc > 1) ambAcc = 1;
    }
    for (const a of ambient) {
      a.x += (a.vx - v * 0.35 + Math.sin(time * 1.5 + a.sway) * 0.3 * U) * dt;
      a.y += a.vy * dt;
      a.rot += dt * 2;
    }
    ambient = ambient.filter(a => a.y < groundY + 0.1 * U && a.x > -0.3 * W);
  }

  function drawAmbient() {
    for (const a of ambient) {
      ctx.fillStyle = a.color;
      if (a.kind === 'snow') {
        ctx.beginPath(); circle(a.x, a.y, a.size); ctx.fill();
      } else {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, a.size, a.size * (a.kind === 'leaf' ? 0.55 : 0.4), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // ---------- Çizim yardımcıları ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function circle(x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }

  function cloudPath(x, y, w, h) {
    const r = h * 0.5;
    ctx.beginPath();
    circle(x - w * 0.3, y + h * 0.1, r * 0.8);
    circle(x - w * 0.1, y - h * 0.15, r);
    circle(x + w * 0.15, y - h * 0.1, r * 0.9);
    circle(x + w * 0.33, y + h * 0.1, r * 0.7);
    ctx.moveTo(x + w * 0.45, y + h * 0.15);
    ctx.ellipse(x, y + h * 0.15, w * 0.45, h * 0.3, 0, 0, Math.PI * 2);
  }

  function star(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5 - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  // ---------- Arka plan ----------
  function drawBackground() {
    const pal = bg.pal;
    ctx.drawImage(bg.sky, 0, 0, W, groundY);
    drawSun();
    drawBackgroundRest(pal);
  }

  function drawSun() {
    const pal = bg.pal;
    // güneş (kışın soluk, ışınsız)
    const sx = W * 0.86, sy = H * 0.17, sr = 0.28 * U;
    if (season !== 'winter') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(time * 0.3);
      ctx.fillStyle = 'rgba(255, 220, 90, .45)';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        ctx.moveTo(Math.cos(a - 0.1) * sr * 1.15, Math.sin(a - 0.1) * sr * 1.15);
        ctx.lineTo(Math.cos(a) * sr * 1.6, Math.sin(a) * sr * 1.6);
        ctx.lineTo(Math.cos(a + 0.1) * sr * 1.15, Math.sin(a + 0.1) * sr * 1.15);
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = pal.sun;
    ctx.beginPath(); circle(sx, sy, sr); ctx.fill();
    ctx.fillStyle = '#7a5a00';
    ctx.beginPath(); circle(sx - sr * 0.3, sy - sr * 0.1, sr * 0.08); circle(sx + sr * 0.3, sy - sr * 0.1, sr * 0.08); ctx.fill();
    ctx.strokeStyle = '#7a5a00'; ctx.lineWidth = sr * 0.07; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(sx, sy + sr * 0.1, sr * 0.35, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }

  function drawBackgroundRest(pal) {
    // uzak süs bulutları
    ctx.fillStyle = season === 'winter' ? 'rgba(255, 255, 255, .9)' : 'rgba(255, 255, 255, .8)';
    for (let i = 0; i < 4; i++) {
      const span = W + 2 * U;
      const x = ((i * span / 4 - scroll * 0.15) % span + span) % span - U;
      const y = H * (0.1 + (i % 2) * 0.12);
      cloudPath(x, y, 0.8 * U, 0.3 * U);
      ctx.fill();
    }

    // tepeler (önceden çizilmiş şeritler)
    Seasons.drawStrip(ctx, bg.far, scroll * 0.2, W);
    Seasons.drawStrip(ctx, bg.near, scroll * 0.45, W);

    // zemin
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = pal.path;
    ctx.fillRect(0, groundY + 0.06 * U, W, 0.12 * U);
    ctx.fillStyle = pal.edge;
    ctx.fillRect(0, groundY, W, 0.05 * U);
    const step = 0.9 * U;
    const off = scroll % step;
    for (let x = -off; x < W + step; x += step) {
      const idx = Math.round((x + scroll) / step);
      ctx.fillStyle = pal.tuft;
      ctx.beginPath();
      if (pal.deco === 'snow') {
        ctx.ellipse(x + 0.05 * U, groundY + 0.33 * U, 0.12 * U, 0.04 * U, 0, Math.PI, Math.PI * 2);
      } else {
        ctx.moveTo(x, groundY + 0.35 * U);
        ctx.lineTo(x + 0.05 * U, groundY + 0.22 * U);
        ctx.lineTo(x + 0.1 * U, groundY + 0.35 * U);
      }
      ctx.fill();
      if (idx % 3 !== 0) continue;
      const fx = x + 0.4 * U, fy = groundY + 0.5 * U;
      const col = pal.decoColors[Math.abs(idx) % pal.decoColors.length];
      if (pal.deco === 'flower') {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = k * Math.PI * 2 / 5;
          circle(fx + Math.cos(a) * 0.05 * U, fy + Math.sin(a) * 0.05 * U, 0.04 * U);
        }
        ctx.fill();
        ctx.fillStyle = '#ffb000';
        ctx.beginPath(); circle(fx, fy, 0.03 * U); ctx.fill();
      } else if (pal.deco === 'leaf') {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 0.06 * U, 0.03 * U, idx, 0, Math.PI * 2);
        ctx.ellipse(fx + 0.12 * U, fy + 0.04 * U, 0.05 * U, 0.025 * U, -idx, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // kardan adam ya da parıltı
        if (Math.abs(idx) % 9 === 0) drawSnowman(fx, fy + 0.05 * U);
        else {
          ctx.fillStyle = 'rgba(160, 190, 225, .6)';
          ctx.beginPath(); ctx.ellipse(fx, fy, 0.1 * U, 0.025 * U, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  function drawSnowman(x, y) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c5d5e7';
    ctx.lineWidth = 0.012 * U;
    ctx.beginPath(); circle(x, y - 0.1 * U, 0.1 * U); ctx.fill(); ctx.stroke();
    ctx.beginPath(); circle(x, y - 0.25 * U, 0.07 * U); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3b2a4a';
    ctx.beginPath(); circle(x - 0.025 * U, y - 0.27 * U, 0.01 * U); circle(x + 0.025 * U, y - 0.27 * U, 0.01 * U); ctx.fill();
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath(); ctx.moveTo(x, y - 0.25 * U); ctx.lineTo(x + 0.06 * U, y - 0.24 * U); ctx.lineTo(x, y - 0.23 * U); ctx.fill();
  }

  // ---------- Engel çizimi ----------
  function drawCloudObstacle(o) {
    const y = cloudY() + o.by + Math.sin(time * 2 + o.wob) * 0.03 * U;
    const storm = o.stormT > 0;
    ctx.save();
    if (o.blown) {
      const sc = Math.max(0.3, 1 - o.spin * 0.25);
      ctx.translate(o.x, y);
      ctx.rotate(o.spin);
      ctx.scale(sc, sc);
      ctx.translate(-o.x, -y);
    }
    if (storm) {
      // şimşek
      if (Math.sin(time * 30) > 0.2) drawBolt(o.x + 0.1 * o.w, y + 0.2 * U, groundY - 0.2 * U);
      if (Math.sin(time * 23 + 1) > 0.5) drawBolt(o.x - 0.25 * o.w, y + 0.2 * U, groundY - 0.4 * U);
    }
    if (!storm && !o.blown) drawAutumnLightning(o.x, y, o.w, o.h, o.wob, !o.hinted);
    drawCloudBody(o.x, y, o.w, o.h, storm);
    ctx.restore();
  }

  // Sonbaharda gelen bulutlar ara ara şimşek çakar (her bulutun kendi ritmi var).
  // Gök gürültüsü sadece bulut uzaktayken çalar: yaklaşınca mikrofonla üflemeyi engellemesin.
  const FLASH_EVERY = 2.4;
  let lastRumble = -10;
  function drawAutumnLightning(x, y, w, h, seed, far) {
    if (season !== 'autumn') return;
    const tt = time + seed * 0.4;
    const ph = tt % FLASH_EVERY;
    if (far && ph < 0.05 && mode === 'play' && time - lastRumble > 3.5) { lastRumble = time; Sound.rumble(); }
    if (!(ph < 0.08 || (ph > 0.13 && ph < 0.24))) return;
    const u = w / 1.25;
    ctx.save();
    // bulutun arkasında parlama
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 1.1 * u);
    glow.addColorStop(0, 'rgba(255, 250, 190, .6)');
    glow.addColorStop(1, 'rgba(255, 250, 190, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); circle(x, y, 1.1 * u); ctx.fill();
    // her çakışta farklı zikzak
    let s = (Math.floor(tt / FLASH_EVERY) * 131 + Math.floor(seed * 97)) % 233280;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const x0 = x + (rnd() - 0.5) * 0.5 * w, y0 = y + 0.3 * h, len = 0.95 * u;
    ctx.strokeStyle = '#fff59a';
    ctx.shadowColor = '#ffd000';
    ctx.shadowBlur = 0.2 * u;
    ctx.lineWidth = Math.max(1.5, 0.06 * u);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    const n = 5;
    for (let i = 1; i <= n; i++) ctx.lineTo(x0 + (i % 2 ? 1 : -1) * (0.08 + rnd() * 0.1) * u, y0 + len * i / n);
    ctx.stroke();
    ctx.restore();
  }

  // Bulut gövdesi ve yüzü; boyutlar genişliğe göre (yan görünüm ve koşu yolu ortak)
  function drawCloudBody(x, y, w, h, storm) {
    const u = w / 1.25;
    const grad = ctx.createLinearGradient(0, y - h, 0, y + h * 0.5);
    if (storm) { grad.addColorStop(0, '#7b8497'); grad.addColorStop(1, '#434b5c'); }
    else if (season === 'autumn') { grad.addColorStop(0, '#f3f2f7'); grad.addColorStop(1, '#b9c0d2'); }
    else { grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#dbe9f7'); }
    // kenar çizgisi önce, dolgu üstüne: iç daire çizgileri görünmesin
    cloudPath(x, y, w, h);
    ctx.strokeStyle = storm ? '#2f3542' : '#b9cde3';
    ctx.lineWidth = 0.04 * u;
    ctx.stroke();
    ctx.fillStyle = grad;
    ctx.fill();
    const ex = x - 0.12 * w, ey = y;
    ctx.fillStyle = storm ? '#fff' : '#3b2a4a';
    ctx.beginPath();
    if (storm) {
      circle(ex, ey, 0.035 * u); circle(ex + 0.2 * w, ey, 0.035 * u);
    } else {
      ctx.ellipse(ex, ey, 0.025 * u, 0.035 * u, 0, 0, Math.PI * 2);
      ctx.moveTo(ex + 0.2 * w + 0.025 * u, ey);
      ctx.ellipse(ex + 0.2 * w, ey, 0.025 * u, 0.035 * u, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = storm ? '#fff' : '#3b2a4a';
    ctx.lineWidth = 0.018 * u;
    ctx.beginPath();
    if (storm) circle(x - 0.02 * w, y + 0.09 * u, 0.03 * u);
    else ctx.arc(x - 0.02 * w, y + 0.05 * u, 0.05 * u, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    if (!storm) {
      ctx.fillStyle = 'rgba(255, 140, 180, .45)';
      ctx.beginPath(); circle(ex - 0.06 * u, ey + 0.05 * u, 0.03 * u); circle(ex + 0.2 * w + 0.06 * u, ey + 0.05 * u, 0.03 * u); ctx.fill();
    }
  }

  function drawBolt(x, y1, y2) {
    const seed = Math.floor(time * 12);
    let s = seed * 9301 + 49297;
    const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    ctx.save();
    ctx.strokeStyle = '#fff59a';
    ctx.shadowColor = '#ffe600';
    ctx.shadowBlur = 0.15 * U;
    ctx.lineWidth = 0.045 * U;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y1);
    const n = 6;
    for (let i = 1; i <= n; i++) ctx.lineTo(x + (r() - 0.5) * 0.35 * U, y1 + (y2 - y1) * i / n);
    ctx.stroke();
    ctx.restore();
  }

  function drawBall(o) {
    // gölge
    const lift = clamp(1 - (groundY - o.r - o.y) / (2 * U), 0.2, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, .15)';
    ctx.beginPath(); ctx.ellipse(o.x, groundY + 0.01 * U, o.r * 1.05 * lift, o.r * 0.22 * lift, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);
    // renkli plaj topu dilimleri
    const cols = ['#ff4d6d', '#ffd23f', '#4cb3ff', '#ffffff', '#6bd66b', '#ffffff'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, o.r, i * Math.PI / 3, (i + 1) * Math.PI / 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); circle(0, 0, o.r * 0.2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0, 0, 0, .25)';
    ctx.lineWidth = 0.015 * U;
    ctx.beginPath(); circle(o.x, o.y, o.r); ctx.stroke();
    // parlaklık (dönmez)
    ctx.fillStyle = 'rgba(255, 255, 255, .55)';
    ctx.beginPath(); ctx.ellipse(o.x - o.r * 0.35, o.y - o.r * 0.4, o.r * 0.28, o.r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
  }

  function drawSnowdrift(o) {
    const splashed = o.state === 'splashed';
    const w = o.w * (splashed ? 0.7 : 0.9);
    const h = (splashed ? 0.08 : 0.16) * U;
    const cy = groundY + 0.04 * U;
    ctx.fillStyle = 'rgba(120, 150, 200, .25)';
    ctx.beginPath(); ctx.ellipse(o.x, cy, w / 2 + 0.03 * U, 0.05 * U, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c5d5e7';
    ctx.lineWidth = 0.015 * U;
    ctx.beginPath();
    ctx.moveTo(o.x - w / 2, cy);
    ctx.quadraticCurveTo(o.x - w * 0.3, cy - h * 1.2, o.x - w * 0.05, cy - h);
    ctx.quadraticCurveTo(o.x + w * 0.15, cy - h * 1.4, o.x + w * 0.3, cy - h * 0.8);
    ctx.quadraticCurveTo(o.x + w * 0.45, cy - h * 0.5, o.x + w / 2, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(170, 200, 235, .5)';
    ctx.beginPath(); ctx.ellipse(o.x + w * 0.1, cy - h * 0.3, w * 0.25, h * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawPuddle(o) {
    if (season === 'winter') return drawSnowdrift(o);
    const splashed = o.state === 'splashed';
    const w = o.w * (splashed ? 0.75 : 1);
    const cy = groundY + 0.035 * U;
    const grad = ctx.createLinearGradient(0, cy - 0.06 * U, 0, cy + 0.06 * U);
    grad.addColorStop(0, '#9fe0ff');
    grad.addColorStop(1, '#3d9be0');
    ctx.fillStyle = 'rgba(40, 110, 170, .35)';
    ctx.beginPath(); ctx.ellipse(o.x, cy + 0.01 * U, w / 2 + 0.03 * U, 0.075 * U, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(o.x, cy, w / 2, 0.065 * U, 0, 0, Math.PI * 2); ctx.fill();
    // dalgacıklar
    ctx.strokeStyle = 'rgba(255, 255, 255, .7)';
    ctx.lineWidth = 0.012 * U;
    for (let i = 0; i < 2; i++) {
      const k = (time * 0.8 + i * 0.5) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.ellipse(o.x + (i ? 0.15 : -0.12) * U, cy, 0.05 * U + k * 0.18 * U, 0.012 * U + k * 0.035 * U, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255, 255, 255, .8)';
    ctx.beginPath(); ctx.ellipse(o.x - w * 0.22, cy - 0.025 * U, 0.06 * U, 0.012 * U, 0, 0, Math.PI * 2); ctx.fill();
  }

  // ---------- Karakter ----------
  function girlGeom(p) {
    return Kid.geom(p.x, groundY - p.jumpH, U, p.crouch);
  }

  function drawPlayer(p, lk = look) {
    Kid.draw(ctx, {
      x: p.x, bottom: groundY - p.jumpH, s: U, crouch: p.crouch, runPhase: p.runPhase,
      kickA: p.kickT > 0 ? Math.sin(Math.PI * (1 - p.kickT / KICK_DUR)) : 0,
      air: p.jumpH > 0.5 && p.flipT <= 0 && !p.fly,
      flipK: p.flipT > 0 ? 1 - p.flipT / FLIP_DUR : -1,
      wobble: p.wobbleT > 0 ? Math.sin(p.wobbleT * 25) * 0.15 * (p.wobbleT / 0.8) : 0,
      surprise: p.surpriseT > 0, blowing: p.blowT > 0, reach: reaching(p),
      fly: p.fly && p.jumpH > 0.2 * U, clap: p.clapT > 0, oneLeg: p.oneLeg,
      wetK: Math.min(1, p.wetT), snowy: p.snowT > 0,
      look: lk, season, time, shadowY: groundY,
    });
    if (p.id === 1) { // 2. oyuncu etiketi
      ctx.font = `800 ${Math.round(0.14 * U)}px 'Baloo 2', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2a7fc2';
      ctx.fillText('2', p.x, groundY + 0.28 * U);
    }
  }

  function drawSideStar(o) {
    const y = starY(o) - (o.got ? o.gotT * 2 * U : 0) + Math.sin(time * 3 + o.x * 0.02) * 0.05 * U;
    ctx.globalAlpha = o.got ? Math.max(0, 1 - o.gotT / 0.5) : 1;
    Stars.draw(ctx, o.x, y, (o.task ? 0.2 : 0.17) * U, o.color || look.starColor, time, o.label);
    ctx.globalAlpha = 1;
  }

  function drawBalloonAt(x, y, r, color) {
    // ip
    ctx.strokeStyle = 'rgba(60, 60, 80, .55)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(x, y + r * 1.15);
    ctx.quadraticCurveTo(x - r * 0.3, y + r * 1.7, x + r * 0.1, y + r * 2.4);
    ctx.stroke();
    // balon
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, color);
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.85, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - r * 0.12, y + r * 1.15); ctx.lineTo(x + r * 0.12, y + r * 1.15); ctx.lineTo(x, y + r * 1.0); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, .6)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.45, r * 0.16, r * 0.26, -0.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawSideBalloon(o) {
    if (o.popped) return;
    drawBalloonAt(o.x, balloonY(o), 0.2 * U, o.color);
  }

  // Kayıp hayvan geliyor (tur sonu)
  function drawFinale() {
    if (!finale) return;
    const e = animal().e;
    const bounce = Math.abs(Math.sin(time * 8)) * 0.12 * U;
    let x, y, size;
    if (style === 'side') { x = finale.x; y = groundY - 0.3 * U - bounce; size = 0.7 * U; }
    else { const pr = runner.project(0, finale.z, 0.35); x = pr.x; y = pr.y - bounce; size = 0.9 * pr.k; }
    ctx.font = `${Math.round(size)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e, x, y);
  }

  // Isınma / soğuma: ekranın ortasında büyük karakter hareketi gösterir
  function drawRoutineKid() {
    if (!routine || routine.i < 0) return;
    const [pose] = routine.steps[routine.i];
    const tt = routine.t;
    const s = U * 1.35;
    const o = {
      x: W / 2, bottom: groundY, s, crouch: 0, runPhase: 0, kickA: 0, air: false, flipK: -1, wobble: 0,
      surprise: false, blowing: false, reach: false, fly: false, clap: false, oneLeg: false,
      wetK: 0, snowy: false, look, season, time, shadowY: groundY,
    };
    if (pose === 'reach' || pose === 'breath') o.reach = pose === 'reach' || Math.sin(tt * 1.2) > 0;
    if (pose === 'leanL') o.wobble = -0.3 * (0.6 + 0.4 * Math.sin(tt * 3));
    if (pose === 'leanR') o.wobble = 0.3 * (0.6 + 0.4 * Math.sin(tt * 3));
    if (pose === 'jump') { const j = Math.abs(Math.sin(tt * 4)); o.bottom = groundY - j * 0.35 * s; o.air = j > 0.3; }
    if (pose === 'squat') o.crouch = 0.5 + 0.5 * Math.sin(tt * (routine.kind === 'cool' ? 1.2 : 2.6));
    if (pose === 'open') o.fly = true;
    if (pose === 'hug') o.clap = true;
    Kid.draw(ctx, o);
  }

  function drawChallenge() {
    if (!challenge) return;
    const b = topBubble(t('🦩 Tek ayak üstünde dur!'), '#e2468f');
    const w = Math.min(b.w, 3 * U), h = Math.max(6, 0.06 * U);
    const x = b.x - w / 2, by = b.y + b.h / 2 + 4;
    ctx.fillStyle = 'rgba(255, 255, 255, .85)';
    roundRect(x, by, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = '#ff5fa2';
    const k = Math.min(1, challenge.have / challenge.need);
    if (k > 0.02) { roundRect(x, by, w * k, h, h / 2); ctx.fill(); }
  }

  // ---------- Parçacıklar, yazılar, uyarılar ----------
  function drawParticles() {
    for (const p of particles) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = clamp(a * 1.5, 0, 1);
      if (p.kind === 'rain') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.015 * U;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 0.02 * U, p.y + p.size); ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.color;
        star(p.x, p.y, p.size * 1.3, p.rot); ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
        ctx.restore();
      } else if (p.kind === 'flake') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); circle(p.x, p.y, p.size); ctx.fill();
      } else if (p.kind === 'drop') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); circle(p.x, p.y, p.size); ctx.fill();
      } else if (p.kind === 'wind') {
        // kıvrımlı rüzgâr çizgisi
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.02 * U;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - p.size, p.y);
        ctx.quadraticCurveTo(p.x - p.size * 0.4, p.y - p.size * 0.35, p.x, p.y);
        ctx.arc(p.x, p.y - p.size * 0.15, p.size * 0.15, Math.PI / 2, Math.PI / 2 - 4 - p.rot * 0.2, true);
        ctx.stroke();
      } else if (p.kind === 'heart') {
        ctx.fillStyle = p.color;
        const r0 = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + r0 * 0.9);
        ctx.bezierCurveTo(p.x - r0 * 1.6, p.y - r0 * 0.2, p.x - r0 * 0.5, p.y - r0 * 1.2, p.x, p.y - r0 * 0.4);
        ctx.bezierCurveTo(p.x + r0 * 0.5, p.y - r0 * 1.2, p.x + r0 * 1.6, p.y - r0 * 0.2, p.x, p.y + r0 * 0.9);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); circle(p.x, p.y, p.size * (1 + p.life * 2)); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawTexts() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of texts) {
      const k = t.t / t.max;
      const scale = k < 0.15 ? k / 0.15 : 1;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.font = `800 ${Math.round(t.size * U * scale)}px 'Baloo 2', 'Comic Sans MS', sans-serif`;
      const y = t.y - k * 0.5 * U;
      ctx.lineWidth = 0.05 * U;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(t.text, t.x, y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, y);
    }
    ctx.globalAlpha = 1;
  }

  // Uyarı yazısı: üst çubukta, puan kutusu ile sağdaki düğmelerin arasında küçük bir etiket.
  // Yolu ve uzaktan gelen engelleri kapatmaz; asıl uyarı sesli yapılır.
  const hudScore = document.getElementById('score');
  const hudButtons = document.querySelector('.hud-buttons');
  function topBubble(text, color) {
    const l = hudScore.getBoundingClientRect(), r = hudButtons.getBoundingClientRect();
    const left = l.width ? l.right + 10 : 12, right = r.width ? r.left - 10 : W - 12;
    const y = l.height ? l.top + l.height / 2 : 30;
    const h = l.height ? Math.min(l.height, 0.3 * U) : 0.3 * U;
    let fs = Math.round(h * 0.5);
    ctx.save();
    const font = () => `800 ${fs}px 'Baloo 2', 'Comic Sans MS', sans-serif`;
    ctx.font = font();
    let tw = ctx.measureText(text).width;
    const room = right - left - h * 0.8;
    if (tw > room && room > 0) { fs = Math.max(10, Math.floor(fs * room / tw)); ctx.font = font(); tw = ctx.measureText(text).width; }
    const w = tw + h * 0.8;
    const x = (left + right) / 2;
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#fff';
    roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, 0.02 * U);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + fs * 0.06);
    ctx.restore();
    return { x, y, w, h };
  }

  function bubble(text, y, color, pulse) {
    const sc = 1 + (pulse ? Math.sin(time * 8) * 0.05 : 0);
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.scale(sc, sc);
    ctx.font = `800 ${Math.round(0.26 * U)}px 'Baloo 2', 'Comic Sans MS', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 0.5 * U;
    const h = 0.5 * U;
    ctx.fillStyle = 'rgba(255, 255, 255, .92)';
    roundRect(-w / 2, -h / 2, w, h, h / 2);
    ctx.fill();
    ctx.lineWidth = 0.04 * U;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0.02 * U);
    ctx.restore();
  }

  // ---------- Ana çizim ----------
  function draw() {
    if (mode === 'routine') {
      drawBackground();
      drawRoutineKid();
      drawParticles();
      drawAmbient();
      return;
    }
    if (style === 'runner') {
      runner.draw();
    } else {
      drawBackground();
      for (const o of obstacles) if (o.type === 'puddle') drawPuddle(o);
      for (const o of obstacles) if (o.type === 'ball' && o.state === 'come') drawBall(o);
      if (twoP && player2.active) drawPlayer(player2, look2);
      drawPlayer(player);
      for (const o of obstacles) if (o.type === 'ball' && o.state !== 'come') drawBall(o);
      for (const o of obstacles) if (o.type === 'cloud') drawCloudObstacle(o);
      for (const o of obstacles) if (o.type === 'balloon') drawSideBalloon(o);
      for (const o of obstacles) if (o.type === 'star') drawSideStar(o);
    }
    drawFinale();
    drawParticles();
    drawAmbient();
    drawTexts();

    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 230, ${flash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (mode === 'play' && useCamera && lostT > 1) {
      bubble(t('Seni göremiyorum 👀 Kameraya gel!'), H * 0.4, '#e2468f', true);
    } else if (challenge && mode === 'play') {
      drawChallenge();
    } else if (hint && mode === 'play') {
      const hf = hintFor(hint.type);
      topBubble(hint.text || t(hf.text), hf.color);
    }

    if (mode === 'countdown') {
      const n = Math.ceil(countdown - 0.4);
      const label = n >= 1 ? String(n) : t('BAŞLA!');
      const frac = (countdown - 0.4) % 1;
      const sc = n >= 1 ? 1 + frac * 0.4 : 1.1;
      ctx.save();
      ctx.translate(W / 2, H * 0.42);
      ctx.scale(sc, sc);
      ctx.font = `800 ${Math.round(0.8 * U)}px 'Baloo 2', 'Comic Sans MS', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.08 * U;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = '#ff5fa2';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  // ---------- Döngü ----------
  let last = performance.now();
  function frame(now) {
    const rawMs = now - last;
    const dt = Math.min(0.05, rawMs / 1000);
    last = now;
    if (!document.hidden && rawMs < 500) watchPerf(rawMs);
    if (mode !== 'paused') update(dt, now);
    else if (useCamera) {
      // molada algılanan hareketler devam edince tetiklenmesin
      PoseInput.update(now);
      for (const i of [0, 1]) {
        const tr = PoseInput.tracker(i);
        tr.consumeJump(); tr.consumeKick(); tr.consumeClap(); tr.consumeBlow();
      }
    }
    if (mode === 'paused') { BlowMic.update(now, true); BlowMic.consume(); }
    draw();
    if (wardrobeOpen) Wardrobe.drawPreview(time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // test/hata ayıklama için
  window.__game = {
    get state() {
      return {
        mode, score, style, stats: { ...stats }, roundT, roundLen,
        finale: finale ? { ...finale } : null,
        challenge: challenge ? { ...challenge } : null,
        twoP, p2: { active: player2.active, jumpH: player2.jumpH, x: player2.x },
        lane: runner.lane,
        runnerItems: runner.debug(),
        gems: runner.gems,
        hint: hint ? { type: hint.type, text: hint.text } : null,
        obstacles: obstacles.map(o => ({
          type: o.type, dx: (o.x - player.x) / U,
          state: o.state === 'come' || !o.state ? (o.hit ? 'hit' : o.blown ? 'blown' : 'come') : o.state,
          high: o.high, got: o.got, fly: !!o.fly, task: o.task ? { target: o.opt === o.task.target, label: o.label } : null,
          popped: o.popped, escaped: o.escaped,
        })),
        player: { ...player },
      };
    },
    // testlerde hızlı ilerletmek için
    setRoundTime(sec) { roundT = sec; },
    startChallengeNow() { challengeTimer = 0; },
  };
})();
