// Koşu Yolu modu: arkadan bakışlı, 3 şeritli yol (Subway Surfers tarzı).
// Engeller ileriden gelir: bulut (eğil/üfle), su birikintisi ya da kar yığını (zıpla),
// top (vur), büyük engel (sağa/sola kaç). Yolda toplanacak meyve ve yıldızlar var.
window.Runner = {
  create(env) {
    const LANE_W = 1.3;   // şerit genişliği (dünya birimi)
    // Kamera uzakta ve dar açılı (tele objektif gibi): yakındaki çocuk aynı boyda kalır ama
    // ileri doğru yol daha az daralır, uzaktan gelen engeller daha büyük ve erken görünür.
    const D = 8;          // kameranın oyuncunun ne kadar arkasında olduğu
    const CAM_H = 1.6;    // kamera yüksekliği
    const ZMAX = 42;      // engellerin doğduğu uzaklık
    const KID_H = 0.95;   // çocuğun boyu (dünya birimi)
    const HINT_Z = 16;
    const GEMS = { spring: '🍓', summer: '🍉', autumn: '🍎', winter: '🍊' }; // kışın mandalina (yıldızlarla karışmasın)
    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    const P = env.player;
    const ctx = env.ctx;

    let F = 1, horizon = 0, cx = 0, groundBase = 0;
    let items = [], decos = [];
    let dist = 0, spawnT = 2, lastKind = '', spawnN = 0;
    const BALLOONS = ['#ff4d6d', '#4cb3ff', '#ffd23f', '#6bd66b', '#9b5de5', '#ff9f1c'];
    let laneTarget = 0, laneX = 0;
    let rainT = 0;

    function layout() {
      F = Math.min(1.05 * env.H, 0.74 * env.W) * D / 3;
      groundBase = 0.82 * env.H; // altta dokunmatik düğmelere yer kalsın
      horizon = groundBase - CAM_H * F / D;
      cx = env.W / 2;
    }
    const sc = z => F / (z + D);
    const sx = (x, z) => cx + x * sc(z);
    const sy = (y, z) => horizon + (CAM_H - y) * sc(z);
    const kidPx = () => KID_H * sc(0);
    const gemY = o => (o.high ? (o.star ? 1.3 : 1.1) : (o.star ? 0.55 : 0.45));
    const playerScreen = () => ({ x: sx(laneX * LANE_W, 0), feet: groundBase - P.jumpH * kidPx() / env.U });

    function reset() {
      items = [];
      decos = [];
      for (let z = 2; z < ZMAX; z += 5) addDeco(z);
      dist = 0;
      spawnT = 2;
      laneTarget = laneX = 0;
      rainT = 0;
    }

    function addDeco(z) {
      for (const side of [-1, 1]) decos.push({ side, z: z + rand(0, 2), off: rand(0.6, 1.8), kind: Math.random() < 0.5 ? 'tree' : 'small' });
    }

    const lane = () => Math.round(laneX);
    function setLane(l) { laneTarget = Math.max(-1, Math.min(1, l)); }
    function moveLane(d) {
      const t = Math.max(-1, Math.min(1, laneTarget + d));
      if (t !== laneTarget) env.Sound.whoosh();
      laneTarget = t;
    }

    // ---------- doğurma ----------
    function spawn(speedF) {
      const myLane = Math.round(laneTarget);
      const anyLane = () => pick([-1, 0, 1]);
      spawnN++;
      spawnT = rand(2.3, 3.1) / speedF;
      // öğrenme görevi: üç şeritte üç etiketli yıldız, doğru olanın şeridine geç
      if (spawnN % 3 === 0) {
        const task = env.makeTask(3);
        if (task) {
          task.options.forEach((opt, i) => items.push({ kind: 'gem', star: true, task, opt, label: opt.label, color: opt.color, lane: i - 1, z: ZMAX, high: false, got: false, gotT: 0, hintTask: i === 0 }));
          return;
        }
      }
      const r = Math.random();
      if (r < 0.12) { // balonlar: alkışla patlat
        const l = Math.random() < 0.7 ? myLane : anyLane();
        for (let i = 0; i < 2; i++) items.push({ kind: 'balloon', lane: l, z: ZMAX + i * 3, y: rand(1.0, 1.3), color: pick(BALLOONS), state: 'come', hinted: i > 0, y0: 0 });
        return;
      }
      if (r < 0.19) { // yıldız sırası havada: kollarını açıp uç
        const l = Math.random() < 0.7 ? myLane : anyLane();
        for (let i = 0; i < 5; i++) items.push({ kind: 'gem', star: true, fly: true, lane: l, z: ZMAX + i * 1.8, high: true, got: false, gotT: 0, hintFly: i === 0 });
        return;
      }
      if (r < 0.5) {
        // sadece toplanacaklar: bir şeritte sıra; yarısı yıldız (2 puan)
        const l = Math.random() < 0.6 ? myLane : anyLane();
        const star = Math.random() < 0.55;
        const high = Math.random() < (star ? 0.5 : 0.3);
        for (let i = 0; i < 4; i++) items.push({ kind: 'gem', star, lane: l, z: ZMAX + i * 2.2, high, got: false, gotT: 0 });
        if (star && high) items[items.length - 4].hintStar = true;
      } else {
        const kinds = ['cloud', 'ball', 'puddle', 'block'].filter(k => k !== lastKind);
        const kind = pick(kinds);
        lastKind = kind;
        const l = Math.random() < 0.65 ? myLane : anyLane();
        items.push({ kind, lane: l, z: ZMAX, state: 'come', hinted: false, threat: false, y: 0, rot: 0, vz: 0, vy: 0, spin: 0, squash: 0, seed: rand(0, 6) });
        if (Math.random() < 0.8) {
          const l2 = pick([-1, 0, 1].filter(v => v !== l));
          const star = Math.random() < 0.4;
          for (let i = 0; i < 3; i++) items.push({ kind: 'gem', star, lane: l2, z: ZMAX + 1 + i * 2.2, high: false, got: false, gotT: 0 });
        }
      }
    }

    // ---------- güncelleme ----------
    function update(dt, { moving, spawning, speedF }) {
      const v = moving ? 9 * speedF : 0;
      dist += v * dt;
      laneX += (laneTarget - laneX) * Math.min(1, dt * 10);
      if (rainT > 0) {
        rainT -= dt;
        const ps = playerScreen();
        const snow = env.season === 'winter';
        for (let i = 0; i < (snow ? 2 : 4); i++) {
          env.addP({
            kind: snow ? 'flake' : 'rain', x: ps.x + rand(-0.6, 0.6) * kidPx(), y: ps.feet - kidPx() * rand(1.2, 1.6),
            vx: (snow ? rand(-0.5, 0.5) : -0.2) * env.U, vy: (snow ? rand(1, 1.5) : rand(3, 4)) * env.U,
            life: 0, max: snow ? 1.2 : 0.5, size: (snow ? 0.03 : 0.08) * env.U, color: snow ? '#ffffff' : '#7fc4ff',
          });
        }
      }
      if (spawning) {
        spawnT -= dt;
        if (spawnT <= 0) spawn(speedF);
      }
      for (const d of decos) d.z -= v * dt;
      decos = decos.filter(d => d.z > -1);
      while (decos.length < 18) addDeco(ZMAX + rand(0, 4));

      const cur = lane();
      const ps = playerScreen();
      for (const o of items) {
        if (o.state === 'kicked' || o.state === 'bounce' || o.state === 'blown') {
          o.z += o.vz * dt;
          o.y += o.vy * dt;
          o.vy -= (o.state === 'blown' ? 0 : 9) * dt;
          o.spin += dt * 6;
          if (o.y < 0 && o.state !== 'blown') { o.y = 0; o.vy = -o.vy * 0.5; }
          continue;
        }
        const prevZ = o.z;
        o.z -= v * dt;
        if (o.kind === 'gem') {
          if (o.got) { o.gotT += dt; continue; }
          // uyarılar (sıranın ilki)
          if (o.hintStar && o.lane === cur && o.z < HINT_Z && !o.hinted) { o.hinted = true; env.hint('star'); }
          if (o.hintFly && o.lane === cur && o.z < HINT_Z && !o.hinted) { o.hinted = true; env.hint('fly'); }
          if (o.hintTask && o.z < HINT_Z + 4 && !o.hinted) { o.hinted = true; env.hint('task', o.task.prompt); }
          // yüksekteki: zıplayarak ya da elleri uzatarak; alçaktaki: üstünden geçince
          if (prevZ > 0.5 && o.z <= 0.5 && o.lane === cur && (!o.high || P.jumpH > 0.3 * env.U || env.reaching())) {
            o.got = true;
            const gx = sx(o.lane * LANE_W, 0), gy = sy(gemY(o), 0);
            if (o.star) env.catchStar(gx, gy, o); else env.collect(gx, gy);
          }
          continue;
        }
        if (o.kind === 'balloon') {
          if (o.state === 'popped') { o.popT = (o.popT || 0) + dt; continue; }
          if (o.lane === cur && o.z < HINT_Z && !o.hinted) { o.hinted = true; env.hint('balloon'); }
          if (o.z < -0.3) o.y0 += dt * 1.5; // patlamadı: yükselip gider
          continue;
        }
        if (o.squash > 0) o.squash = Math.max(0, o.squash - dt * 2);
        if (o.kind === 'ball') o.rot -= v * dt * 2;
        // yaklaşırken uyarı
        if (o.lane === cur && o.z < HINT_Z && o.z > 1) {
          o.threat = true;
          if (!o.hinted) { o.hinted = true; env.hint(o.kind); }
        }
        // topa vuruş
        if (o.kind === 'ball' && P.kickT > 0 && o.lane === cur && o.z > -0.3 && o.z < 4.5) {
          o.state = 'kicked';
          o.vz = 22;
          o.vy = 7;
          env.Sound.kickBall();
          env.burst(sx(o.lane * LANE_W, o.z), sy(0.25, o.z), 8, 'star', ['#ffd23f', '#fff38a']);
          env.success('Süper vuruş!', ps.x, ps.feet - kidPx() * 1.25);
          continue;
        }
        if (prevZ > 0 && o.z <= 0) resolve(o, cur, ps);
      }
      items = items.filter(o => o.z > -1.2 && o.z < ZMAX + 30 && (o.y || 0) < 8 && !(o.got && o.gotT > 0.6) && !(o.popT > 0.3));
    }

    function resolve(o, cur, ps) {
      const textY = ps.feet - kidPx() * 1.25;
      if (o.lane !== cur) {
        if (o.kind === 'block' && o.threat) env.success('Süper kaçtın!', ps.x, textY);
        return;
      }
      if (o.kind === 'cloud') {
        if (P.crouch > 0.6) return env.success('Süper eğildin!', ps.x, textY);
        rainT = 2;
        P.surpriseT = 1.2;
        P.wobbleT = 0.6;
        env.flash(1);
        if (env.season === 'winter') { P.snowT = Math.max(P.snowT, 3); env.Sound.wind(); env.addText('Kar fırtınası! ❄️', ps.x, textY, '#5b6b8c'); }
        else { P.wetT = Math.max(P.wetT, 3); env.Sound.thunder(); env.addText('Fırtına! ⛈️', ps.x, textY, '#5b6b8c'); }
      } else if (o.kind === 'puddle') {
        if (P.jumpH > 0.2 * env.U) return env.success('Harika zıpladın!', ps.x, textY);
        o.state = 'splashed';
        const snow = env.season === 'winter';
        P.surpriseT = 1;
        if (snow) { P.snowT = env.WET_DUR; env.Sound.whoosh(); env.Sound.thump(); } else { P.wetT = env.WET_DUR; env.Sound.splash(); }
        for (let i = 0; i < 24; i++) {
          env.addP({
            kind: 'drop', x: ps.x + rand(-0.5, 0.5) * kidPx() * 0.6, y: groundBase,
            vx: rand(-1.4, 1.4) * env.U, vy: rand(-3.6, -1.8) * env.U, life: 0, max: 1.2,
            size: rand(0.03, 0.06) * env.U, color: snow ? (i % 2 ? '#ffffff' : '#e3eefa') : (i % 2 ? '#5ec8ff' : '#a9e2ff'),
          });
        }
        env.addText(snow ? 'Pof! Karlandık ❄️' : 'Şlap! Islandık 💦', ps.x, textY, '#2a7fc2');
      } else if (o.kind === 'ball') {
        if (P.jumpH > 0.3 * env.U) return env.success('Harika zıpladın!', ps.x, textY);
        o.state = 'bounce';
        o.vz = 8;
        o.vy = 5;
        P.flipT = env.FLIP_DUR;
        P.kickT = 0;
        P.surpriseT = env.FLIP_DUR + 0.3;
        env.Sound.boing();
        env.addText('Takla! 🤸', ps.x, textY, '#b5338a');
      } else if (o.kind === 'block') {
        o.squash = 1;
        P.wobbleT = 0.8;
        P.surpriseT = 1;
        env.Sound.thump();
        env.burst(ps.x, groundBase, 6, 'dust', ['#d9c7a3', '#c9b48c']);
        env.addText('Hoppala! 🙃', ps.x, textY, '#8a6d3b');
      }
    }

    // Alkış: bu şeritteki yakın balon patlar
    function onClap() {
      const cur = lane();
      const b = items.filter(o => o.kind === 'balloon' && o.state === 'come' && o.lane === cur && o.z > -0.5 && o.z < 8).sort((a, c) => a.z - c.z)[0];
      if (!b) return;
      env.popBalloon(sx(b.lane * LANE_W, b.z), sy(b.y + b.y0, b.z), b.color, () => { b.state = 'popped'; b.popT = 0; });
    }

    // Görevin diğer yıldızları kaybolur
    function dropTask(id) {
      items = items.filter(o => !(o.task && o.task.id === id && !o.got));
    }

    // Üfleme: bu şeritteki yaklaşan bulut uçup gider
    function onBlow() {
      const cur = lane();
      const ps = playerScreen();
      for (let i = 0; i < 14; i++) {
        env.addP({
          kind: 'wind', x: ps.x + rand(-0.1, 0.1) * kidPx(), y: ps.feet - kidPx() * 0.95,
          vx: rand(-0.6, 0.6) * env.U, vy: -rand(2.5, 4) * env.U, life: 0, max: rand(0.5, 0.9),
          size: rand(0.08, 0.16) * env.U, rot: rand(0, 6), color: '#ffffff',
        });
      }
      const o = items.find(it => it.kind === 'cloud' && it.state === 'come' && it.lane === cur && it.z > 0 && it.z < 18);
      if (!o) return;
      o.state = 'blown';
      o.vz = 14;
      o.vy = 1.5;
      env.success('Bulutu uçurdun!', ps.x, ps.feet - kidPx() * 1.25);
    }

    // ---------- çizim ----------
    function drawScene() {
      const W = env.W, H = env.H, bg = env.bg, pal = bg.pal;
      ctx.drawImage(bg.sky, 0, 0, W, Math.max(horizon + 4, env.groundY));
      env.drawSun();
      // uzak tepeler ufka oturur, basık çizilir
      ctx.save();
      ctx.translate(0, horizon + 2);
      ctx.scale(1, 0.35);
      ctx.translate(0, -env.groundY);
      Seasons.drawStrip(ctx, bg.far, 0, W);
      ctx.restore();
      // zemin ve hareket hissi veren şeritler
      ctx.fillStyle = pal.ground;
      ctx.fillRect(0, horizon, W, H - horizon);
      ctx.fillStyle = pal.edge;
      const band = 4, off = dist % (band * 2);
      for (let z = -off; z < ZMAX; z += band * 2) {
        const z0 = Math.max(-0.9, z), z1 = Math.max(-0.9, z + band);
        if (z1 <= z0) continue;
        ctx.fillRect(0, sy(0, z1), W, sy(0, z0) - sy(0, z1));
      }
      // yol
      const xe = 1.5 * LANE_W + 0.15;
      ctx.fillStyle = pal.path;
      ctx.beginPath();
      ctx.moveTo(sx(-xe, ZMAX), sy(0, ZMAX)); ctx.lineTo(sx(xe, ZMAX), sy(0, ZMAX));
      ctx.lineTo(sx(xe, -0.9), sy(0, -0.9)); ctx.lineTo(sx(-xe, -0.9), sy(0, -0.9));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, .12)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx(-xe, ZMAX), sy(0, ZMAX)); ctx.lineTo(sx(-xe, -0.9), sy(0, -0.9));
      ctx.moveTo(sx(xe, ZMAX), sy(0, ZMAX)); ctx.lineTo(sx(xe, -0.9), sy(0, -0.9));
      ctx.stroke();
      // kesikli şerit çizgileri
      ctx.fillStyle = 'rgba(255, 255, 255, .85)';
      const dash = 3, doff = dist % dash;
      for (const lx of [-0.5 * LANE_W, 0.5 * LANE_W]) {
        ctx.beginPath();
        for (let z = -doff; z < ZMAX; z += dash) {
          const z0 = Math.max(-0.9, z), z1 = z + dash * 0.5;
          if (z1 <= z0) continue;
          ctx.moveTo(sx(lx - 0.04, z0), sy(0, z0)); ctx.lineTo(sx(lx + 0.04, z0), sy(0, z0));
          ctx.lineTo(sx(lx + 0.04, z1), sy(0, z1)); ctx.lineTo(sx(lx - 0.04, z1), sy(0, z1));
        }
        ctx.fill();
      }
      // kenar süsleri (uzaktan yakına)
      const ds = decos.slice().sort((a, b) => b.z - a.z);
      for (const d of ds) drawDeco(d, pal);
    }

    function drawDeco(d, pal) {
      if (d.z < -0.5) return;
      const k = sc(d.z);
      const x = sx(d.side * (1.5 * LANE_W + 0.4 + d.off), d.z), y = sy(0, d.z);
      if (d.kind === 'tree') {
        ctx.fillStyle = pal.tree.trunk;
        ctx.fillRect(x - 0.06 * k, y - 0.9 * k, 0.12 * k, 0.9 * k);
        if (pal.tree.leaves) {
          ctx.fillStyle = pal.tree.leaves[0];
          ctx.beginPath(); ctx.arc(x, y - 1.1 * k, 0.45 * k, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pal.tree.leaves[1];
          ctx.beginPath(); ctx.arc(x - 0.2 * k, y - 0.95 * k, 0.3 * k, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.moveTo(x, y - 1.7 * k); ctx.lineTo(x + 0.45 * k, y - 0.7 * k); ctx.lineTo(x - 0.45 * k, y - 0.7 * k); ctx.fill();
          ctx.fillStyle = '#7fa8c9';
          ctx.beginPath(); ctx.moveTo(x, y - 1.5 * k); ctx.lineTo(x + 0.32 * k, y - 0.95 * k); ctx.lineTo(x - 0.32 * k, y - 0.95 * k); ctx.fill();
        }
      } else {
        const col = pal.decoColors[Math.abs(Math.round(d.off * 10)) % pal.decoColors.length];
        ctx.fillStyle = pal.deco === 'snow' ? '#ffffff' : col;
        ctx.beginPath();
        if (pal.deco === 'flower') {
          for (let i = 0; i < 5; i++) {
            const a = i * Math.PI * 2 / 5;
            ctx.moveTo(x + Math.cos(a) * 0.08 * k + 0.07 * k, y - 0.15 * k + Math.sin(a) * 0.08 * k);
            ctx.arc(x + Math.cos(a) * 0.08 * k, y - 0.15 * k + Math.sin(a) * 0.08 * k, 0.07 * k, 0, Math.PI * 2);
          }
        } else {
          ctx.ellipse(x, y - 0.05 * k, 0.3 * k, 0.12 * k, 0, Math.PI, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    function drawItem(o) {
      if (o.z < -1) return;
      const k = sc(o.z);
      const x = sx(o.lane * LANE_W, o.z);
      if (o.kind === 'gem') {
        const y = sy(gemY(o), o.z) - (o.got ? o.gotT * 2 * k : 0) + Math.sin(env.time * 4 + o.z) * 0.05 * k;
        ctx.globalAlpha = o.got ? Math.max(0, 1 - o.gotT / 0.6) : 1;
        ctx.font = `${Math.max(8, Math.round(0.5 * k))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (o.high) { // havadakinin altına gölge: zıplaman gerektiğini gösterir
          ctx.fillStyle = 'rgba(0, 0, 0, .12)';
          ctx.beginPath(); ctx.ellipse(x, sy(0, o.z), 0.2 * k, 0.05 * k, 0, 0, Math.PI * 2); ctx.fill();
        }
        if (o.star) Stars.draw(ctx, x, y, (o.task ? 0.28 : 0.22) * k, o.color || env.look.starColor, env.time, o.label);
        else ctx.fillText(GEMS[env.season], x, y);
        ctx.globalAlpha = 1;
        return;
      }
      if (o.kind === 'balloon') {
        if (o.state === 'popped') return;
        env.drawBalloon(x, sy(o.y + o.y0, o.z) + Math.sin(env.time * 2 + o.z) * 0.04 * k, 0.2 * k, o.color);
        return;
      }
      if (o.kind === 'cloud') {
        const y = sy(1.0 + o.y, o.z) + Math.sin(env.time * 2 + o.lane) * 0.03 * k;
        ctx.save();
        if (o.state === 'blown') {
          ctx.translate(x, y); ctx.rotate(o.spin * 0.5); ctx.translate(-x, -y);
        }
        if (o.state === 'come') env.cloudLightning(x, y, 1.2 * k, 0.5 * k, o.seed || 0, o.z > HINT_Z);
        env.drawCloud(x, y, 1.2 * k, 0.5 * k, k / env.U, false);
        ctx.restore();
      } else if (o.kind === 'ball') {
        const r = 0.24 * k;
        const y = sy(0.24 + o.y, o.z);
        ctx.fillStyle = 'rgba(0, 0, 0, .15)';
        ctx.beginPath(); ctx.ellipse(x, sy(0, o.z), r, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(o.rot * 0.3 + o.spin);
        const cols = ['#ff4d6d', '#ffd23f', '#4cb3ff', '#ffffff', '#6bd66b', '#ffffff'];
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = cols[i];
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, i * Math.PI / 3, (i + 1) * Math.PI / 3); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255, 255, 255, .55)';
        ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
      } else if (o.kind === 'puddle') {
        const y0 = sy(0, o.z), yFar = sy(0, o.z + 0.6), yNear = sy(0, o.z - 0.6);
        const splashed = o.state === 'splashed';
        if (env.season === 'winter') {
          const h = (splashed ? 0.1 : 0.25) * k;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#c5d5e7';
          ctx.lineWidth = Math.max(1, 0.02 * k);
          ctx.beginPath();
          ctx.moveTo(x - 0.55 * k, y0);
          ctx.quadraticCurveTo(x - 0.3 * k, y0 - h * 1.3, x, y0 - h);
          ctx.quadraticCurveTo(x + 0.3 * k, y0 - h * 1.2, x + 0.55 * k, y0);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = '#4aa8e8';
          ctx.beginPath(); ctx.ellipse(x, y0, 0.55 * k * (splashed ? 0.7 : 1), Math.max(2, (yNear - yFar) / 2), 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, .6)';
          ctx.beginPath(); ctx.ellipse(x - 0.15 * k, y0 - (yNear - yFar) * 0.15, 0.15 * k, Math.max(1, (yNear - yFar) * 0.08), 0, 0, Math.PI * 2); ctx.fill();
        }
      } else if (o.kind === 'block') {
        drawBlock(x, sy(0, o.z), k, o.squash);
      }
    }

    // Büyük engel: mevsime göre çalı, saman balyası ya da kardan adam
    function drawBlock(x, y, k, squash) {
      const sn = env.season;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1 + squash * 0.15, 1 - squash * 0.15);
      ctx.fillStyle = 'rgba(0, 0, 0, .15)';
      ctx.beginPath(); ctx.ellipse(0, 0, 0.6 * k, 0.12 * k, 0, 0, Math.PI * 2); ctx.fill();
      if (sn === 'winter') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#c5d5e7';
        ctx.lineWidth = Math.max(1, 0.02 * k);
        ctx.beginPath(); ctx.arc(0, -0.35 * k, 0.38 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -0.92 * k, 0.26 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff8c1a';
        ctx.beginPath(); ctx.moveTo(-0.03 * k, -0.9 * k); ctx.lineTo(0.03 * k, -0.9 * k); ctx.lineTo(0, -0.8 * k); ctx.fill();
        ctx.fillStyle = '#e2468f';
        ctx.fillRect(-0.24 * k, -0.7 * k, 0.48 * k, 0.07 * k);
      } else if (sn === 'autumn') {
        ctx.fillStyle = '#e6b84a';
        ctx.fillRect(-0.55 * k, -0.75 * k, 1.1 * k, 0.75 * k);
        ctx.strokeStyle = '#b98a2a';
        ctx.lineWidth = Math.max(1, 0.03 * k);
        ctx.strokeRect(-0.55 * k, -0.75 * k, 1.1 * k, 0.75 * k);
        ctx.beginPath(); ctx.moveTo(-0.55 * k, -0.4 * k); ctx.lineTo(0.55 * k, -0.4 * k); ctx.stroke();
      } else {
        const g = sn === 'summer' ? ['#4caf50', '#66c46a'] : ['#6bd66b', '#8fe08a'];
        ctx.fillStyle = g[0];
        ctx.beginPath();
        for (const [dx, dy, r] of [[-0.3, -0.35, 0.32], [0.3, -0.35, 0.32], [0, -0.6, 0.38], [0, -0.3, 0.38]]) {
          ctx.moveTo(dx * k + r * k, dy * k); ctx.arc(dx * k, dy * k, r * k, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = sn === 'spring' ? '#ff8fc2' : '#ffd23f';
        ctx.beginPath();
        for (const [dx, dy] of [[-0.35, -0.5], [0.25, -0.75], [0.4, -0.3], [-0.1, -0.2]]) {
          ctx.moveTo(dx * k + 0.06 * k, dy * k); ctx.arc(dx * k, dy * k, 0.06 * k, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      // sevimli gözler
      const ey = sn === 'winter' ? -0.98 * k : -0.5 * k;
      ctx.fillStyle = '#3b2a4a';
      ctx.beginPath(); ctx.arc(-0.09 * k, ey, 0.035 * k, 0, Math.PI * 2); ctx.arc(0.09 * k, ey, 0.035 * k, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawPlayer() {
      const ps = playerScreen();
      Kid.drawBack(ctx, {
        x: ps.x, bottom: ps.feet, s: kidPx(), crouch: P.crouch, runPhase: P.runPhase,
        kickA: P.kickT > 0 ? Math.sin(Math.PI * (1 - P.kickT / env.KICK_DUR)) : 0,
        air: P.jumpH > 0.5 && P.flipT <= 0, flipK: P.flipT > 0 ? 1 - P.flipT / env.FLIP_DUR : -1,
        // şerit değiştirirken gidilen yöne doğru yatar
        wobble: (P.wobbleT > 0 ? Math.sin(P.wobbleT * 25) * 0.15 * (P.wobbleT / 0.8) : 0) + Math.max(-0.3, Math.min(0.3, (laneTarget - laneX) * 0.35)),
        wetK: Math.min(1, P.wetT), snowy: P.snowT > 0, reach: env.reaching(), ...env.poseFlags(),
        look: env.look, season: env.season, time: env.time, shadowY: groundBase,
      });
    }

    function draw() {
      drawScene();
      const sorted = items.slice().sort((a, b) => b.z - a.z);
      // yerdeki düz su birikintisi hep çocuğun altında kalır
      const flat = o => o.kind === 'puddle' && env.season !== 'winter';
      for (const o of sorted) if (o.z >= 0.2 || flat(o)) drawItem(o);
      drawPlayer();
      for (const o of sorted) if (o.z < 0.2 && !flat(o)) drawItem(o);
    }

    function debug() {
      return items.filter(o => o.kind !== 'gem').map(o => ({ type: o.kind, lane: o.lane, z: o.z, state: o.state }));
      // not: balonlar 'balloon' türünde listelenir
    }

    layout();
    reset();
    return {
      layout, reset, update, draw, onBlow, onClap, dropTask, setLane, moveLane, debug,
      // oyuncunun ekrandaki yeri ve dünya→ekran dönüşümü (oyun motoru için)
      screen() { const ps = playerScreen(); return { x: ps.x, top: ps.feet - kidPx() }; },
      project(x, z, y) { return { x: sx(x * LANE_W, z), y: sy(y, z), k: sc(z) }; },
      busy(zmax) { return items.some(o => o.kind !== 'gem' && o.z > 0 && o.z < zmax); },
      get lane() { return lane(); },
      get gems() { return items.filter(o => o.kind === 'gem').map(o => ({ lane: o.lane, z: o.z, high: o.high, star: !!o.star, got: o.got, fly: !!o.fly, task: o.task ? { target: o.opt === o.task.target, label: o.label } : null })); },
    };
  },
};
