// Çocuk karakteri: görünüm seçenekleri, kayıt ve çizim.
// Oyun ve giydirme ekranındaki önizleme aynı çizimi kullanır.
window.Kid = (() => {
  const LEG = 0.16; // bacak parçası uzunluğu (karakter boyuna oranla)

  const SKINS = ['#ffe0c7', '#f1c27d', '#c68642', '#8d5524'];
  const HAIRS = ['#6b3e26', '#2b1d16', '#e6be6a', '#b5502b'];
  const CLOTH = ['#ff5fa2', '#ff4d4d', '#ff9f1c', '#ffd23f', '#6bd66b', '#2ec4b6',
    '#4cb3ff', '#3a5bd9', '#9b5de5', '#ffffff', '#8d6e63', '#3b3b4f'];

  // Her mevsimin seçilebilir parçaları (giydirme ekranı bu listeden kurulur)
  const SCHEMA = {
    common: [
      { key: 'gender', label: 'Çocuk', type: 'choice', options: [['girl', '👧 Kız'], ['boy', '👦 Erkek']] },
      { key: 'skin', label: 'Ten', type: 'swatch', colors: SKINS },
      { key: 'hair', label: 'Saç', type: 'swatch', colors: HAIRS },
    ],
    spring: [
      { key: 'coat', label: 'Yağmurluk' },
      { key: 'pants', label: 'Pantolon' },
      { key: 'boots', label: 'Çizme' },
    ],
    summer: [
      { key: 'shirt', label: 'Tişört' },
      { key: 'shorts', label: 'Şort' },
      { key: 'hat', label: 'Şapka', type: 'choice', options: [['none', 'Yok'], ['sun', '👒 Hasır'], ['cap', '🧢 Kasket']] },
      { key: 'hatColor', label: 'Şapka rengi', showIf: l => l.hat !== 'none' },
      { key: 'glasses', label: 'Güneş gözlüğü', type: 'choice', options: [[false, 'Yok'], [true, '🕶️ Var']] },
    ],
    autumn: [
      { key: 'sweater', label: 'Kazak' },
      { key: 'pants', label: 'Pantolon' },
      { key: 'beanie', label: 'Bere', type: 'choice', options: [[false, 'Yok'], [true, 'Var']] },
      { key: 'beanieColor', label: 'Bere rengi', showIf: l => l.beanie },
    ],
    winter: [
      { key: 'coat', label: 'Mont' },
      { key: 'beanie', label: 'Bere' },
      { key: 'scarf', label: 'Atkı' },
    ],
  };

  const DEFAULT = {
    gender: 'girl', skin: SKINS[0], hair: HAIRS[0], starColor: 'gold', crown: false,
    spring: { coat: '#ffd23f', pants: '#3a5bd9', boots: '#ff4d4d' },
    summer: { shirt: '#ff5fa2', shorts: '#4cb3ff', hat: 'sun', hatColor: '#ffd23f', glasses: false },
    autumn: { sweater: '#ff9f1c', pants: '#8d6e63', beanie: false, beanieColor: '#9b5de5' },
    winter: { coat: '#9b5de5', beanie: '#ff5fa2', scarf: '#2ec4b6' },
  };

  const KEY = 'bkm.look.v1';
  function load() {
    const look = JSON.parse(JSON.stringify(DEFAULT));
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (saved) {
        for (const k of ['gender', 'skin', 'hair', 'starColor', 'crown']) if (k in saved) look[k] = saved[k];
        for (const s of ['spring', 'summer', 'autumn', 'winter']) Object.assign(look[s], saved[s] || {});
      }
    } catch (e) { /* kayıt yoksa varsayılan */ }
    return look;
  }
  function save(look) {
    try { localStorage.setItem(KEY, JSON.stringify(look)); } catch (e) { /* yoksay */ }
  }

  // Renk koyulaştırma (ıslanınca)
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.max(0, Math.min(255, Math.round(c * (1 + k))));
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => f(c).toString(16).padStart(2, '0')).join('');
  }

  // Mevsime göre kıyafet tarifi. Hepsi kapalı: uzun ya da diz boyu alt, kollu üst.
  function outfit(look, season) {
    const of = outfitBase(look, season);
    if (look.crown) { of.hat = 'crown'; of.hatColor = '#ffd23f'; }
    return of;
  }
  function outfitBase(look, season) {
    const L = look[season];
    switch (season) {
      case 'spring':
        return { top: L.coat, style: 'raincoat', sleeve: 'long', bottom: L.pants, legs: 'long', shoes: L.boots, boots: true, hat: 'none' };
      case 'summer':
        return { top: L.shirt, style: 'tee', sleeve: 'short', bottom: L.shorts, legs: 'shorts', shoes: '#ffffff', boots: false, hat: L.hat, hatColor: L.hatColor, glasses: L.glasses };
      case 'autumn':
        return { top: L.sweater, style: 'sweater', sleeve: 'long', bottom: L.pants, legs: 'long', shoes: '#7a4a2a', boots: false, hat: L.beanie ? 'beanie' : 'none', hatColor: L.beanieColor };
      default:
        return { top: L.coat, style: 'puffer', sleeve: 'long', bottom: '#33415c', legs: 'long', shoes: '#6b4226', boots: true, hat: 'beanie', hatColor: L.beanie, scarf: L.scarf, mittens: L.beanie };
    }
  }

  function geom(x, bottom, s, c) {
    const hipY = bottom - 2 * LEG * s * Math.cos(1.1 * c);
    const lean = 0.12 * s * c;
    const torso = 0.3 * s * (1 - 0.3 * c);
    const shX = x + lean, shY = hipY - torso;
    const headR = 0.16 * s;
    const headX = shX + lean * 0.5, headY = shY - headR * 0.95 + 0.08 * s * c;
    return { bottom, hipX: x, hipY, shX, shY, headX, headY, headR, top: headY - headR - 0.03 * s };
  }

  // ---------- çizim yardımcıları ----------
  let ctx = null;
  function circle(x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function segs(x, y, len, a1, a2) {
    const kx = x + Math.sin(a1) * len, ky = y + Math.cos(a1) * len;
    return [kx, ky, kx + Math.sin(a2) * len, ky + Math.cos(a2) * len];
  }
  function line(pts, w, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }

  // Bacak: kalça → diz → ayak. Şortta uyluk kumaş, baldır ten rengi.
  function leg(hx, hy, a, s, of, skin, dark, wetK) {
    const p = segs(hx, hy, LEG * s, a[0], a[1]);
    const w = 0.08 * s;
    const pants = shade(of.bottom, wetK + (dark ? -0.15 : 0));
    const skinC = dark ? shade(skin, -0.08) : skin;
    if (of.legs === 'shorts') {
      line([p[0], p[1], p[2], p[3]], w * 0.85, skinC);
      // diz boyu şort: uyluk + dizin biraz altı
      const kx = p[0] + (p[2] - p[0]) * 0.15, ky = p[1] + (p[3] - p[1]) * 0.15;
      line([hx, hy, p[0], p[1], kx, ky], w * 1.3, pants);
    } else {
      line([hx, hy, p[0], p[1], p[2], p[3]], w, pants);
    }
    // ayakkabı / çizme
    const shoeC = shade(of.shoes, dark ? -0.15 : 0);
    if (of.boots) {
      const bx = p[0] + (p[2] - p[0]) * 0.55, by = p[1] + (p[3] - p[1]) * 0.55;
      line([bx, by, p[2], p[3]], w * 1.15, shoeC);
    }
    ctx.save();
    ctx.translate(p[2], p[3]);
    ctx.rotate(-a[1] * 0.6);
    ctx.fillStyle = shoeC;
    ctx.beginPath(); ctx.ellipse(0.025 * s, 0, 0.058 * s, 0.032 * s, 0, 0, Math.PI * 2); ctx.fill();
    if (!of.boots && of.shoes === '#ffffff') { // spor ayakkabı tabanı
      ctx.fillStyle = '#c9d3df';
      ctx.fillRect(-0.03 * s, 0.012 * s, 0.11 * s, 0.014 * s);
    }
    ctx.restore();
    return p;
  }

  // Kol: omuz → dirsek → el. Kısa kolda üst kısım kumaş.
  function arm(sx, sy, a, s, of, skin, dark, wetK) {
    const p = segs(sx, sy, 0.13 * s, a[0], a[1]);
    const w = (of.style === 'puffer' ? 0.075 : 0.062) * s;
    const cloth = shade(of.top, wetK + (dark ? -0.15 : 0));
    const skinC = dark ? shade(skin, -0.08) : skin;
    if (of.sleeve === 'short') {
      line([p[0], p[1], p[2], p[3]], w * 0.8, skinC);
      const ex = sx + (p[0] - sx) * 0.75, ey = sy + (p[1] - sy) * 0.75;
      line([sx, sy, ex, ey], w * 1.15, cloth);
    } else {
      line([sx, sy, p[0], p[1], p[2], p[3]], w, cloth);
    }
    ctx.fillStyle = of.mittens ? shade(of.mittens, dark ? -0.15 : 0) : skinC;
    ctx.beginPath(); circle(p[2], p[3], 0.033 * s); ctx.fill();
  }

  /**
   * o: { x, bottom, s, crouch, runPhase, kickA, air, flipK (-1 = takla yok), wobble,
   *      surprise, blowing, wetK (0..1), snowy, look, season, time, shadowY }
   */
  function draw(c2d, o) {
    ctx = c2d;
    const s = o.s, c = o.crouch, look = o.look;
    const of = outfit(look, o.season);
    const g = geom(o.x, o.bottom, s, c);
    const skin = look.skin, hair = look.hair;
    const girl = look.gender === 'girl';
    const wetK = -0.22 * (o.wetK || 0);
    const ph = o.runPhase;
    const air = o.air;
    const kickA = o.kickA || 0;

    // gölge
    if (o.shadowY != null) {
      const k = Math.max(0.3, Math.min(1, 1 - (o.shadowY - o.bottom) / (1.2 * s)));
      ctx.fillStyle = 'rgba(0, 0, 0, .18)';
      ctx.beginPath(); ctx.ellipse(o.x, o.shadowY + 0.02 * s, 0.22 * s * k, 0.05 * s * k, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.save();
    if (o.flipK >= 0) {
      const k = o.flipK;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const cx = g.hipX + 0.05 * s, cy = g.hipY - 0.1 * s;
      ctx.translate(cx, cy); ctx.rotate(-Math.PI * 2 * e); ctx.translate(-cx, -cy);
    }
    if (o.wobble) {
      ctx.translate(g.hipX, g.bottom); ctx.rotate(o.wobble); ctx.translate(-g.hipX, -g.bottom);
    }

    // bacak açıları [uyluk, baldır] — pozitif = ileri
    let legs;
    if (air) legs = [[0.8, -0.1], [-0.3, -1.0]];
    else {
      const sw = 0.55 * (1 - c);
      const a1 = Math.sin(ph) * sw + 1.1 * c;
      const a2 = -Math.sin(ph) * sw + 1.1 * c;
      legs = [
        [a1, a1 - 2.2 * c - 0.7 * Math.max(0, -Math.sin(ph)) * (1 - c)],
        [a2, a2 - 2.2 * c - 0.7 * Math.max(0, Math.sin(ph)) * (1 - c)],
      ];
    }
    if (kickA > 0) {
      legs[0] = [legs[0][0] * (1 - kickA) + 1.5 * kickA, legs[0][1] * (1 - kickA) + 1.5 * kickA];
      legs[1] = [legs[1][0] * (1 - kickA) - 0.25 * kickA, legs[1][1] * (1 - kickA) - 0.25 * kickA];
    }
    let arms;
    if (air || o.reach) arms = [[2.7, 3.0], [2.5, 2.9]]; // havada ya da yıldıza uzanırken eller yukarıda
    else if (c > 0.3) arms = [[2.4 * c, 2.9 * c], [2.2 * c, 2.8 * c]];
    else arms = [[-Math.sin(ph) * 0.7, -Math.sin(ph) * 0.7 + 0.5], [Math.sin(ph) * 0.7, Math.sin(ph) * 0.7 + 0.5]];
    if (kickA > 0) arms = [[-1.2 * kickA, -0.8 * kickA], [1.1 * kickA, 1.5 * kickA]];
    if (o.surprise && !air && c < 0.3) arms = [[2.6, 2.4], [2.3, 2.1]];
    if (o.fly) { // kollar açık, kanat çırpar
      const f = Math.sin(o.time * 12) * 0.35;
      arms = [[1.57 + f, 1.57 + f], [-1.57 - f, -1.57 - f]];
    }
    if (o.clap) arms = [[1.35, 1.95], [1.25, 2.05]];
    if (o.oneLeg && !air) { // tek ayak: ön diz kalkık, kollar dengede
      legs[0] = [1.45, -0.05];
      arms = [[1.25, 1.35], [-1.2, -1.3]];
    }

    const aY = g.shY + 0.04 * s;
    const topC = shade(of.top, wetK);
    const botC = shade(of.bottom, wetK);

    // arka kol + bacak
    leg(g.hipX - 0.03 * s, g.hipY, legs[1], s, of, skin, true, wetK);
    arm(g.shX - 0.05 * s, aY, arms[1], s, of, skin, true, wetK);

    // kalça (alt giysinin üst kısmı)
    ctx.fillStyle = botC;
    ctx.beginPath();
    ctx.ellipse(g.hipX, g.hipY + 0.01 * s, 0.1 * s, 0.06 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // ön bacak
    const front = leg(g.hipX + 0.03 * s, g.hipY, legs[0], s, of, skin, false, wetK);
    if (kickA > 0.6) {
      ctx.fillStyle = 'rgba(255, 230, 80, .8)';
      star(front[2] + 0.08 * s, front[3], 0.08 * s * kickA, o.time * 5);
      ctx.fill();
    }

    // gövde (üst giysi)
    const puff = of.style === 'puffer' ? 0.025 * s : 0;
    const flare = girl ? 0.03 * s : 0; // kızda hafif tunik kesim
    const hemY = g.hipY + 0.05 * s;
    ctx.fillStyle = topC;
    ctx.beginPath();
    ctx.moveTo(g.shX - 0.095 * s - puff, g.shY + 0.01 * s);
    ctx.quadraticCurveTo(g.shX, g.shY - 0.03 * s, g.shX + 0.095 * s + puff, g.shY + 0.01 * s);
    ctx.lineTo(g.hipX + 0.12 * s + puff + flare, hemY);
    ctx.quadraticCurveTo(g.hipX, hemY + 0.04 * s, g.hipX - 0.12 * s - puff - flare, hemY);
    ctx.closePath();
    ctx.fill();
    // kıyafet detayları
    ctx.strokeStyle = shade(of.top, wetK - 0.25);
    ctx.fillStyle = shade(of.top, wetK - 0.25);
    ctx.lineWidth = 0.012 * s;
    const mx = (g.shX + g.hipX) / 2, my = (g.shY + hemY) / 2;
    if (of.style === 'puffer') {
      for (let i = 1; i <= 2; i++) {
        const yy = g.shY + (hemY - g.shY) * i / 3;
        const xx = g.shX + (g.hipX - g.shX) * i / 3;
        ctx.beginPath(); ctx.moveTo(xx - 0.11 * s - puff, yy); ctx.lineTo(xx + 0.11 * s + puff, yy); ctx.stroke();
      }
    } else if (of.style === 'raincoat') {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) circle(mx + 0.02 * s, g.shY + 0.06 * s + i * 0.07 * s, 0.014 * s);
      ctx.fill();
    } else if (of.style === 'sweater') {
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const xx = mx - 0.1 * s + i * 0.033 * s;
        ctx.lineTo(xx, my + (i % 2 ? -0.02 : 0.02) * s);
      }
      ctx.stroke();
    } else if (of.style === 'tee') {
      ctx.fillStyle = 'rgba(255, 255, 255, .75)';
      star(mx + 0.02 * s, my, 0.035 * s, 0);
      ctx.fill();
    }

    // atkı
    if (of.scarf) {
      const sc = shade(of.scarf, wetK);
      ctx.fillStyle = sc;
      ctx.beginPath();
      ctx.ellipse(g.shX + 0.01 * s, g.shY - 0.005 * s, 0.1 * s, 0.035 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      const sway = Math.sin(o.time * 6 + ph) * 0.03 * s;
      line([g.shX - 0.04 * s, g.shY, g.shX - 0.09 * s + sway, g.shY + 0.16 * s], 0.045 * s, sc);
      ctx.strokeStyle = shade(of.scarf, wetK - 0.25);
      ctx.lineWidth = 0.008 * s;
      ctx.beginPath(); ctx.moveTo(g.shX - 0.07 * s, g.shY + 0.07 * s); ctx.lineTo(g.shX - 0.03 * s, g.shY + 0.06 * s); ctx.stroke();
    }

    // kafa
    drawHead(g, s, o, of, girl, skin, hair, ph);

    // ön kol
    arm(g.shX + 0.05 * s, aY, arms[0], s, of, skin, false, wetK);

    // karlanma: üstte beyaz kar taneleri
    if (o.snowy) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (const [dx, dy] of [[-0.06, 0.02], [0.05, 0.05], [-0.02, 0.12], [0.08, 0.15], [-0.08, 0.2]]) {
        circle(g.shX + dx * s, g.shY + dy * s, 0.018 * s);
      }
      circle(g.headX - 0.05 * s, g.top + 0.03 * s, 0.025 * s);
      circle(g.headX + 0.06 * s, g.top + 0.02 * s, 0.02 * s);
      ctx.fill();
    }
    ctx.restore();
    return g;
  }

  function drawHead(g, s, o, of, girl, skin, hair, ph) {
    const hx = g.headX, hy = g.headY, hr = g.headR;
    const bob = Math.sin(ph * 2) * 0.015 * s;
    const hairC = shade(hair, -0.15 * (o.wetK || 0));
    const hatOn = of.hat && of.hat !== 'none';

    // kız: iki kuyruk
    if (girl) {
      ctx.fillStyle = hairC;
      ctx.beginPath();
      circle(hx - hr * 1.0, hy - 0.01 * s + bob, 0.075 * s);
      circle(hx + hr * 0.95, hy - 0.03 * s - bob, 0.07 * s);
      ctx.fill();
      ctx.fillStyle = '#ff5fa2';
      ctx.beginPath(); circle(hx - hr * 0.8, hy - 0.05 * s + bob, 0.025 * s); circle(hx + hr * 0.78, hy - 0.07 * s - bob, 0.025 * s); ctx.fill();
    }
    // saç arka
    ctx.fillStyle = hairC;
    ctx.beginPath(); circle(hx, hy - 0.01 * s, hr * (girl ? 1.05 : 1.0)); ctx.fill();
    // yüz
    ctx.fillStyle = skin;
    ctx.beginPath(); circle(hx + 0.02 * s, hy + 0.025 * s, hr * 0.86); ctx.fill();
    // kâkül
    ctx.fillStyle = hairC;
    ctx.beginPath();
    if (girl) ctx.ellipse(hx - 0.03 * s, hy - 0.09 * s, hr * 0.75, hr * 0.32, -0.15, 0, Math.PI * 2);
    else ctx.ellipse(hx - 0.01 * s, hy - 0.095 * s, hr * 0.8, hr * 0.26, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // kulak
    ctx.fillStyle = shade(skin, -0.05);
    ctx.beginPath(); circle(hx - 0.075 * s, hy + 0.035 * s, 0.025 * s); ctx.fill();

    // ıslak saç damlaları
    if (o.wetK > 0) {
      ctx.fillStyle = '#7fd0ff';
      for (const [ox, oy] of [[-0.09, -0.12], [0.05, -0.15], [-0.14, 0.02]]) {
        ctx.beginPath();
        ctx.moveTo(hx + ox * s, hy + oy * s - 0.03 * s);
        ctx.quadraticCurveTo(hx + ox * s + 0.02 * s, hy + oy * s, hx + ox * s, hy + oy * s + 0.012 * s);
        ctx.quadraticCurveTo(hx + ox * s - 0.02 * s, hy + oy * s, hx + ox * s, hy + oy * s - 0.03 * s);
        ctx.fill();
      }
    }

    // gözler
    ctx.fillStyle = '#3b2a4a';
    ctx.beginPath(); circle(hx + 0.005 * s, hy + 0.02 * s, 0.018 * s); circle(hx + 0.085 * s, hy + 0.02 * s, 0.018 * s); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); circle(hx, hy + 0.013 * s, 0.006 * s); circle(hx + 0.08 * s, hy + 0.013 * s, 0.006 * s); ctx.fill();
    if (girl) { // kirpik
      ctx.strokeStyle = '#3b2a4a';
      ctx.lineWidth = 0.007 * s;
      ctx.beginPath();
      ctx.moveTo(hx + 0.1 * s, hy + 0.01 * s); ctx.lineTo(hx + 0.115 * s, hy - 0.002 * s);
      ctx.moveTo(hx - 0.01 * s, hy + 0.008 * s); ctx.lineTo(hx - 0.022 * s, hy - 0.004 * s);
      ctx.stroke();
    }
    if (of.glasses) {
      ctx.fillStyle = 'rgba(30, 30, 50, .9)';
      ctx.beginPath(); circle(hx + 0.002 * s, hy + 0.02 * s, 0.034 * s); circle(hx + 0.09 * s, hy + 0.02 * s, 0.034 * s); ctx.fill();
      ctx.strokeStyle = '#1e1e32';
      ctx.lineWidth = 0.01 * s;
      ctx.beginPath(); ctx.moveTo(hx + 0.035 * s, hy + 0.015 * s); ctx.lineTo(hx + 0.057 * s, hy + 0.015 * s);
      ctx.moveTo(hx - 0.032 * s, hy + 0.015 * s); ctx.lineTo(hx - 0.075 * s, hy + 0.005 * s); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, .5)';
      ctx.beginPath(); circle(hx - 0.008 * s, hy + 0.008 * s, 0.008 * s); circle(hx + 0.08 * s, hy + 0.008 * s, 0.008 * s); ctx.fill();
    }

    // yanaklar ve ağız
    const blowing = o.blowing;
    ctx.fillStyle = 'rgba(255, 120, 150, .45)';
    const cheek = blowing ? 0.036 * s : 0.022 * s;
    ctx.beginPath(); circle(hx - 0.03 * s, hy + 0.06 * s, cheek); circle(hx + 0.12 * s, hy + 0.06 * s, cheek); ctx.fill();
    ctx.strokeStyle = '#a0344f';
    ctx.lineWidth = 0.012 * s;
    ctx.beginPath();
    if (blowing) circle(hx + 0.07 * s, hy + 0.075 * s, 0.013 * s);
    else if (o.surprise) circle(hx + 0.045 * s, hy + 0.08 * s, 0.018 * s);
    else ctx.arc(hx + 0.045 * s, hy + 0.05 * s, 0.035 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // başlıklar
    if (of.hat === 'beanie') {
      const hc = shade(of.hatColor, -0.22 * (o.wetK || 0));
      ctx.fillStyle = hc;
      ctx.beginPath();
      ctx.arc(hx, hy - 0.02 * s, hr * 1.08, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = shade(of.hatColor, -0.18);
      ctx.beginPath();
      ctx.ellipse(hx, hy - 0.03 * s, hr * 1.1, 0.03 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); circle(hx - 0.01 * s, hy - hr * 1.15, 0.04 * s); ctx.fill();
    } else if (of.hat === 'sun') {
      const hc = of.hatColor;
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.ellipse(hx + 0.01 * s, hy - 0.08 * s, hr * 1.55, 0.04 * s, -0.05, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx, hy - 0.12 * s, hr * 0.85, hr * 0.55, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5fa2';
      ctx.fillRect(hx - hr * 0.85, hy - 0.12 * s, hr * 1.7, 0.025 * s);
    } else if (of.hat === 'crown') {
      crown(hx, hy - hr * 0.95, s);
    } else if (of.hat === 'cap') {
      const hc = of.hatColor;
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.arc(hx, hy - 0.04 * s, hr * 1.03, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(hc, -0.2);
      ctx.beginPath(); ctx.ellipse(hx + hr * 1.0, hy - 0.06 * s, hr * 0.6, 0.025 * s, 0.1, 0, Math.PI * 2); ctx.fill();
    } else if (girl && !hatOn) {
      // fiyonk
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(hx + 0.02 * s, hy - hr * 1.02);
      ctx.lineTo(hx - 0.06 * s, hy - hr * 1.3);
      ctx.lineTo(hx - 0.06 * s, hy - hr * 0.8);
      ctx.closePath();
      ctx.moveTo(hx + 0.02 * s, hy - hr * 1.02);
      ctx.lineTo(hx + 0.1 * s, hy - hr * 1.3);
      ctx.lineTo(hx + 0.1 * s, hy - hr * 0.8);
      ctx.closePath();
      ctx.fill();
    }
  }

  /**
   * Arkadan görünüş (Koşu Yolu modu). o: { x, bottom, s (boy, px), crouch, runPhase, kickA, air,
   *   flipK, wobble, wetK, snowy, look, season, time, shadowY }
   */
  function drawBack(c2d, o) {
    ctx = c2d;
    const s = o.s, c = o.crouch, look = o.look;
    const of = outfit(look, o.season);
    const girl = look.gender === 'girl';
    const skin = look.skin;
    const wetK = -0.22 * (o.wetK || 0);
    const ph = o.runPhase;
    const x = o.x, bottom = o.bottom;
    const kickA = o.kickA || 0;

    if (o.shadowY != null) {
      const k = Math.max(0.35, Math.min(1, 1 - (o.shadowY - bottom) / (1.2 * s)));
      ctx.fillStyle = 'rgba(0, 0, 0, .2)';
      ctx.beginPath(); ctx.ellipse(x, o.shadowY + 0.01 * s, 0.2 * s * k, 0.045 * s * k, 0, 0, Math.PI * 2); ctx.fill();
    }

    const legLen = 0.34 * s * (1 - 0.45 * c);
    const hipY = bottom - legLen;
    const torsoH = 0.3 * s * (1 - 0.2 * c);
    const shY = hipY - torsoH;
    const headR = 0.16 * s;
    const headY = shY - headR * 0.85;

    ctx.save();
    if (o.flipK >= 0) { // takla: yan yana dönen bir "çember"
      const k = o.flipK;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const cy = bottom - 0.45 * s;
      ctx.translate(x, cy); ctx.rotate(Math.PI * 2 * e); ctx.translate(-x, -cy);
    }
    if (o.wobble) { ctx.translate(x, bottom); ctx.rotate(o.wobble); ctx.translate(-x, -bottom); }

    const pants = shade(of.bottom, wetK);
    const top = shade(of.top, wetK);
    const w = 0.085 * s;

    // bacaklar
    for (const side of [-1, 1]) {
      const hx = x + side * 0.06 * s;
      let lift = o.air ? 0.08 * s : Math.max(0, side * Math.sin(ph)) * 0.1 * s * (1 - c);
      let fx = x + side * (0.075 + 0.05 * c) * s;
      let fy = bottom - lift;
      if (kickA > 0 && side === 1) { // tekme: bacak ileri kalkar, arkadan kısalmış görünür
        fy = bottom - kickA * legLen * 0.75;
        fx = hx + 0.02 * s;
      }
      if (o.oneLeg && !o.air && side === 1) { // tek ayak: diz kalkık
        fy = bottom - legLen * 0.5;
        fx = hx + 0.03 * s;
      }
      if (of.legs === 'shorts') {
        line([hx, hipY, fx, fy], w * 0.85, skin);
        const kx = hx + (fx - hx) * 0.5, ky = hipY + (fy - hipY) * 0.5;
        line([hx, hipY, kx, ky], w * 1.3, pants);
      } else {
        line([hx, hipY, fx, fy], w, pants);
      }
      const shoe = of.shoes;
      if (of.boots) line([fx, fy - 0.09 * s, fx, fy - 0.01 * s], w * 1.15, shoe);
      ctx.fillStyle = shoe;
      ctx.beginPath(); ctx.ellipse(fx, fy, 0.055 * s, 0.035 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, .25)'; // taban
      ctx.beginPath(); ctx.ellipse(fx, fy + 0.012 * s, 0.05 * s, 0.018 * s, 0, 0, Math.PI); ctx.fill();
    }
    ctx.fillStyle = pants;
    ctx.beginPath(); ctx.ellipse(x, hipY + 0.01 * s, 0.11 * s, 0.06 * s, 0, 0, Math.PI * 2); ctx.fill();

    // gövde
    const puff = of.style === 'puffer' ? 0.025 * s : 0;
    const flare = girl ? 0.03 * s : 0;
    const hemY = hipY + 0.05 * s;
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.moveTo(x - 0.115 * s - puff, shY + 0.02 * s);
    ctx.quadraticCurveTo(x, shY - 0.04 * s, x + 0.115 * s + puff, shY + 0.02 * s);
    ctx.lineTo(x + 0.13 * s + puff + flare, hemY);
    ctx.quadraticCurveTo(x, hemY + 0.04 * s, x - 0.13 * s - puff - flare, hemY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = shade(of.top, wetK - 0.25);
    ctx.lineWidth = 0.012 * s;
    if (of.style === 'puffer') {
      for (let i = 1; i <= 2; i++) {
        const yy = shY + (hemY - shY) * i / 3;
        ctx.beginPath(); ctx.moveTo(x - 0.12 * s - puff, yy); ctx.lineTo(x + 0.12 * s + puff, yy); ctx.stroke();
      }
    } else if (of.style === 'raincoat') { // kapüşon
      ctx.beginPath(); ctx.ellipse(x, shY + 0.04 * s, 0.09 * s, 0.06 * s, 0, 0, Math.PI); ctx.fill();
    } else if (of.style === 'sweater') {
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) ctx.lineTo(x - 0.1 * s + i * 0.033 * s, (shY + hemY) / 2 + (i % 2 ? -0.02 : 0.02) * s);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, .75)';
      star(x, (shY + hemY) / 2, 0.04 * s, 0);
      ctx.fill();
    }

    // kollar (yanlarda sallanır; havada ya da eğilince yukarı)
    const up = o.air || c > 0.3 || o.reach;
    for (const side of [-1, 1]) {
      const sx0 = x + side * 0.12 * s, sy0 = shY + 0.04 * s;
      const swing = Math.sin(ph) * side * 0.05 * s * (1 - c);
      let hx = up ? x + side * 0.2 * s : x + side * 0.17 * s;
      let hy = up ? shY - 0.16 * s : shY + 0.24 * s + swing;
      if (o.fly) { hx = x + side * 0.34 * s; hy = shY + 0.02 * s + Math.sin(o.time * 12) * 0.06 * s; }
      else if (o.oneLeg) { hx = x + side * 0.3 * s; hy = shY + 0.08 * s; }
      if (o.clap) { hx = x + side * 0.03 * s; hy = shY + 0.06 * s; }
      const ex = (sx0 + hx) / 2 + side * 0.03 * s, ey = (sy0 + hy) / 2;
      const aw = (of.style === 'puffer' ? 0.075 : 0.062) * s;
      if (of.sleeve === 'short') {
        line([sx0, sy0, ex, ey, hx, hy], aw * 0.8, skin);
        line([sx0, sy0, ex, ey], aw * 1.15, top);
      } else {
        line([sx0, sy0, ex, ey, hx, hy], aw, top);
      }
      ctx.fillStyle = of.mittens || skin;
      ctx.beginPath(); circle(hx, hy, 0.033 * s); ctx.fill();
    }

    // atkı: boyunda bant, sırtta sallanan uç
    if (of.scarf) {
      const sc = shade(of.scarf, wetK);
      ctx.fillStyle = sc;
      ctx.beginPath(); ctx.ellipse(x, shY, 0.1 * s, 0.035 * s, 0, 0, Math.PI * 2); ctx.fill();
      const sway = Math.sin(o.time * 6 + ph) * 0.03 * s;
      line([x + 0.03 * s, shY + 0.01 * s, x + 0.05 * s + sway, shY + 0.15 * s], 0.045 * s, sc);
    }

    // kafa (ense)
    const hair = shade(look.hair, -0.15 * (o.wetK || 0));
    ctx.fillStyle = skin;
    ctx.fillRect(x - 0.03 * s, shY - 0.05 * s, 0.06 * s, 0.06 * s);
    ctx.beginPath(); circle(x - headR * 0.95, headY + 0.02 * s, 0.03 * s); circle(x + headR * 0.95, headY + 0.02 * s, 0.03 * s); ctx.fill();
    if (girl) {
      const bob = Math.sin(ph * 2) * 0.015 * s;
      ctx.fillStyle = hair;
      ctx.beginPath(); circle(x - headR * 1.05, headY + bob, 0.075 * s); circle(x + headR * 1.05, headY - bob, 0.075 * s); ctx.fill();
      ctx.fillStyle = '#ff5fa2';
      ctx.beginPath(); circle(x - headR * 0.85, headY - 0.03 * s + bob, 0.025 * s); circle(x + headR * 0.85, headY - 0.03 * s - bob, 0.025 * s); ctx.fill();
    }
    ctx.fillStyle = hair;
    ctx.beginPath(); circle(x, headY, headR); ctx.fill();
    if (!girl) { // kısa saçın ense çizgisi
      ctx.fillStyle = shade(look.hair, -0.2);
      ctx.beginPath(); ctx.ellipse(x, headY + headR * 0.75, headR * 0.55, headR * 0.18, 0, 0, Math.PI); ctx.fill();
    }
    if (o.wetK > 0) {
      ctx.fillStyle = '#7fd0ff';
      ctx.beginPath(); circle(x - 0.06 * s, headY - 0.06 * s, 0.015 * s); circle(x + 0.05 * s, headY + 0.02 * s, 0.015 * s); ctx.fill();
    }

    // başlık
    if (of.hat === 'beanie') {
      ctx.fillStyle = shade(of.hatColor, -0.22 * (o.wetK || 0));
      ctx.beginPath(); ctx.arc(x, headY - 0.01 * s, headR * 1.08, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(of.hatColor, -0.18);
      ctx.beginPath(); ctx.ellipse(x, headY - 0.01 * s, headR * 1.1, 0.03 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); circle(x, headY - headR * 1.15, 0.04 * s); ctx.fill();
    } else if (of.hat === 'sun') {
      ctx.fillStyle = of.hatColor;
      ctx.beginPath(); ctx.ellipse(x, headY - 0.05 * s, headR * 1.6, 0.05 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, headY - 0.07 * s, headR * 0.85, headR * 0.6, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5fa2';
      ctx.fillRect(x - headR * 0.85, headY - 0.08 * s, headR * 1.7, 0.025 * s);
    } else if (of.hat === 'crown') {
      crown(x, headY - headR * 0.9, s);
    } else if (of.hat === 'cap') {
      ctx.fillStyle = of.hatColor;
      ctx.beginPath(); ctx.arc(x, headY - 0.02 * s, headR * 1.04, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
      ctx.fillStyle = hair; // arkadaki ayar boşluğu
      ctx.beginPath(); ctx.ellipse(x, headY - 0.02 * s, 0.035 * s, 0.025 * s, 0, Math.PI, Math.PI * 2); ctx.fill();
    } else if (girl) {
      ctx.fillStyle = '#ffd23f'; // fiyonk
      ctx.beginPath();
      ctx.moveTo(x, headY - headR * 0.95); ctx.lineTo(x - 0.08 * s, headY - headR * 1.25); ctx.lineTo(x - 0.08 * s, headY - headR * 0.7); ctx.closePath();
      ctx.moveTo(x, headY - headR * 0.95); ctx.lineTo(x + 0.08 * s, headY - headR * 1.25); ctx.lineTo(x + 0.08 * s, headY - headR * 0.7); ctx.closePath();
      ctx.fill();
    }

    if (o.snowy) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (const [dx, dy] of [[-0.07, 0.05], [0.06, 0.1], [-0.02, 0.18], [0.08, 0.22]]) circle(x + dx * s, shY + dy * s, 0.018 * s);
      circle(x - 0.05 * s, headY - headR * 0.8, 0.025 * s);
      circle(x + 0.06 * s, headY - headR * 0.9, 0.02 * s);
      ctx.fill();
    }
    ctx.restore();
    return { top: headY - headR, headY, x };
  }

  // Altın taç (kumbaradan açılan ödül)
  function crown(cx, by, s) {
    const w = 0.2 * s, h = 0.12 * s;
    const g = ctx.createLinearGradient(0, by - h, 0, by);
    g.addColorStop(0, '#fff3a0');
    g.addColorStop(1, '#e0a100');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, by);
    ctx.lineTo(cx - w / 2, by - h * 0.55);
    ctx.lineTo(cx - w / 4, by - h * 0.3);
    ctx.lineTo(cx, by - h);
    ctx.lineTo(cx + w / 4, by - h * 0.3);
    ctx.lineTo(cx + w / 2, by - h * 0.55);
    ctx.lineTo(cx + w / 2, by);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b07800';
    ctx.lineWidth = 0.008 * s;
    ctx.stroke();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath(); circle(cx, by - h * 0.35, 0.018 * s); ctx.fill();
    ctx.fillStyle = '#4cb3ff';
    ctx.beginPath(); circle(cx - w * 0.32, by - h * 0.22, 0.012 * s); circle(cx + w * 0.32, by - h * 0.22, 0.012 * s); ctx.fill();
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

  return { SCHEMA, CLOTH, DEFAULT, load, save, geom, draw, drawBack, outfit, LEG };
})();
