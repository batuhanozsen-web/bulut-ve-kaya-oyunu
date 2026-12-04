// Mevsimler: renkler, önceden çizilmiş arka plan katmanları, zemin süsleri ve
// havada uçuşan parçacıklar (yaprak, kar, çiçek yaprağı).
// Gökyüzü ve tepeler bir kez çizilip saklanır; her karede sadece kopyalanır (tablette akıcılık için).
window.Seasons = (() => {
  const LIST = ['spring', 'summer', 'autumn', 'winter'];
  const INFO = {
    spring: { name: 'İlkbahar', icon: '🌸' },
    summer: { name: 'Yaz', icon: '☀️' },
    autumn: { name: 'Sonbahar', icon: '🍂' },
    winter: { name: 'Kış', icon: '❄️' },
  };
  const PAL = {
    spring: {
      skyTop: '#76c6ff', skyBot: '#e4f6ff', far: '#b8e6a3', near: '#8fd977', ground: '#72c457', edge: '#5aae40',
      path: '#ead7a8', tuft: '#4f9a37', deco: 'flower', decoColors: ['#ff8fc2', '#ffffff', '#ffd84a'],
      sun: '#ffe066', ambient: 'petal', tree: { trunk: '#8b5a3c', leaves: ['#ffc2dc', '#ff9fc8'] },
    },
    summer: {
      skyTop: '#3fb0ff', skyBot: '#c6ecff', far: '#a8db7c', near: '#7fcb5a', ground: '#6cbf4f', edge: '#58a83e',
      path: '#f0d9a0', tuft: '#4f9a37', deco: 'flower', decoColors: ['#ffcf33', '#ff7a59', '#ffffff'],
      sun: '#ffd23f', ambient: null, tree: { trunk: '#8b5a3c', leaves: ['#4caf50', '#66c46a'] },
    },
    autumn: {
      skyTop: '#93c1e6', skyBot: '#f7e6cb', far: '#e6b06a', near: '#d08a45', ground: '#b9a24c', edge: '#9d8a3a',
      path: '#dcbf90', tuft: '#8a7a2a', deco: 'leaf', decoColors: ['#e8572a', '#f2a541', '#c0392b'],
      sun: '#ffcf70', ambient: 'leaf', tree: { trunk: '#7a4a2a', leaves: ['#f39c34', '#e05a2a'] },
    },
    winter: {
      skyTop: '#a8c6e8', skyBot: '#eef5fb', far: '#e9f0f8', near: '#d6e4f2', ground: '#f6f9fd', edge: '#dfe9f4',
      path: '#d3dfec', tuft: '#c5d5e7', deco: 'snow', decoColors: ['#ffffff'],
      sun: '#fff3b8', ambient: 'snow', tree: { trunk: '#6b4a3a', leaves: null },
    },
  };

  let season = 'spring';
  try {
    const s = localStorage.getItem('bkm.season');
    if (LIST.includes(s)) season = s;
  } catch (e) { /* yoksay */ }

  function set(s) {
    season = s;
    try { localStorage.setItem('bkm.season', s); } catch (e) { /* yoksay */ }
  }

  // ---------- katman önbelleği ----------
  function makeCanvas(w, h, scale) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const x = c.getContext('2d');
    x.setTransform(scale, 0, 0, scale, 0, 0);
    return [c, x];
  }

  // Periyodik tepe çizgisi (şerit yan yana dizilince dikiş görünmez)
  function hillY(x, P, baseY, amp, phase) {
    const t = (x / P) * Math.PI * 2;
    return baseY - amp * (0.55 + 0.3 * Math.sin(t + phase) + 0.15 * Math.sin(2 * t + phase * 2 + 1));
  }

  function tree(x, y, U, pal, c) {
    const h = 0.9 * U;
    c.fillStyle = pal.tree.trunk;
    c.fillRect(x - 0.04 * U, y - h * 0.55, 0.08 * U, h * 0.55);
    c.strokeStyle = pal.tree.trunk;
    c.lineWidth = 0.03 * U;
    c.lineCap = 'round';
    if (!pal.tree.leaves) {
      // kış: çıplak dallar ve üstünde kar
      c.beginPath();
      c.moveTo(x, y - h * 0.5); c.lineTo(x - 0.22 * U, y - h * 0.85);
      c.moveTo(x, y - h * 0.55); c.lineTo(x + 0.2 * U, y - h * 0.9);
      c.moveTo(x, y - h * 0.5); c.lineTo(x + 0.02 * U, y - h);
      c.stroke();
      c.fillStyle = '#ffffff';
      for (const [dx, dy] of [[-0.22, -0.85], [0.2, -0.9], [0.02, -1]]) {
        c.beginPath(); c.ellipse(x + dx * U, y + dy * h, 0.06 * U, 0.025 * U, 0, 0, Math.PI * 2); c.fill();
      }
      return;
    }
    const [a, b] = pal.tree.leaves;
    const blobs = [[0, -0.85, 0.28], [-0.2, -0.7, 0.2], [0.2, -0.72, 0.21], [0, -0.62, 0.22]];
    blobs.forEach(([dx, dy, r], i) => {
      c.fillStyle = i % 2 ? b : a;
      c.beginPath(); c.arc(x + dx * U, y + dy * h, r * U, 0, Math.PI * 2); c.fill();
    });
  }

  /** Ekran boyutu, mevsim ya da kalite değişince yeniden kurulur. */
  function build(W, H, groundY, U, scale, s) {
    const pal = PAL[s];
    // gökyüzü
    const [sky, sx] = makeCanvas(W, groundY, scale);
    const grad = sx.createLinearGradient(0, 0, 0, groundY);
    grad.addColorStop(0, pal.skyTop);
    grad.addColorStop(1, pal.skyBot);
    sx.fillStyle = grad;
    sx.fillRect(0, 0, W, groundY);

    // uzak ve yakın tepe şeritleri
    const strip = (P, baseY, amp, color, phase, trees) => {
      const top = Math.max(0, baseY - amp * 1.1 - (trees ? 1.0 * U : 0));
      const [cv, c] = makeCanvas(P + 2, groundY - top + 2, scale);
      c.translate(0, -top);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, groundY + 2);
      for (let x = 0; x <= P + 2; x += 4) c.lineTo(x, hillY(x, P, baseY, amp, phase));
      c.lineTo(P + 2, groundY + 2);
      c.closePath();
      c.fill();
      if (s === 'winter') { // tepelerde hafif mavi gölge
        c.fillStyle = 'rgba(150, 180, 220, .18)';
        c.beginPath();
        c.moveTo(0, groundY + 2);
        for (let x = 0; x <= P + 2; x += 4) c.lineTo(x, hillY(x, P, baseY, amp, phase) + amp * 0.35);
        c.lineTo(P + 2, groundY + 2);
        c.fill();
      }
      if (trees) {
        for (const fx of [0.22, 0.68]) tree(fx * P, hillY(fx * P, P, baseY, amp, phase) + 0.05 * U, U, pal, c);
      }
      return { cv, P, top, h: groundY - top + 2 };
    };
    const far = strip(Math.round(6 * U), H * 0.62, 0.12 * H, pal.far, 0, false);
    const near = strip(Math.round(4.5 * U), H * 0.71, 0.08 * H, pal.near, 1.3, true);
    return { sky, far, near, pal, season: s };
  }

  function drawStrip(ctx, st, offset, W) {
    let x = -(((offset % st.P) + st.P) % st.P);
    for (; x < W; x += st.P) ctx.drawImage(st.cv, x, st.top, st.P + 2, st.h);
  }

  return { LIST, INFO, PAL, build, drawStrip, get: () => season, set };
})();
