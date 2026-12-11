// Yakalanacak yıldızlar: parlak (cilalı) çizim ve renk seçenekleri.
window.Stars = (() => {
  // 'gold' varsayılan parlak altın; 'rainbow' gökkuşağı; diğerleri düz renkler (hepsi parlak çizilir)
  const COLORS = ['gold', 'rainbow', '#ff5fa2', '#4cb3ff', '#9b5de5', '#6bd66b', '#ff4d4d', '#ffffff'];

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k))));
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => f(c).toString(16).padStart(2, '0')).join('');
  }

  function tones(color) {
    if (color === 'gold' || !color) return ['#fff7c2', '#ffd23f', '#e09b00'];
    if (color === 'rainbow') return null;
    return [shade(color, 0.6), color, shade(color, -0.35)];
  }

  // Giydirme ekranındaki renk kutucuğu için CSS arka planı
  function css(color) {
    if (color === 'rainbow') return 'conic-gradient(#ff4d4d, #ffd23f, #6bd66b, #4cb3ff, #9b5de5, #ff4d4d)';
    const [l, b, d] = tones(color);
    return `radial-gradient(circle at 35% 30%, #fff 0 12%, ${l} 25%, ${b} 60%, ${d})`;
  }

  function starPath(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5 - Math.PI / 2;
      const rr = i % 2 ? r * 0.48 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  /** Parlak yıldız: hale, degrade gövde, koyu kenar, parlama ve göz kırpan pırıltı. */
  function draw(ctx, x, y, r, color, t, label) {
    const pulse = 1 + Math.sin(t * 5 + x * 0.01) * 0.06;
    r *= pulse;
    const rot = Math.sin(t * 2 + y * 0.01) * 0.15;
    const tn = tones(color);

    // hale
    const halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.7);
    halo.addColorStop(0, 'rgba(255, 245, 180, .55)');
    halo.addColorStop(1, 'rgba(255, 245, 180, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, Math.PI * 2); ctx.fill();

    // gövde
    let fill;
    if (tn) {
      fill = ctx.createLinearGradient(x - r * 0.6, y - r, x + r * 0.5, y + r);
      fill.addColorStop(0, tn[0]);
      fill.addColorStop(0.45, tn[1]);
      fill.addColorStop(1, tn[2]);
    } else {
      fill = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
      ['#ff4d4d', '#ff9f1c', '#ffd23f', '#6bd66b', '#4cb3ff', '#9b5de5'].forEach((c, i) => fill.addColorStop(i / 5, c));
    }
    starPath(ctx, x, y, r, rot);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.strokeStyle = tn ? tn[2] : '#7a3fb0';
    ctx.stroke();

    // iç parlaklık (cilalı görünüm)
    starPath(ctx, x - r * 0.06, y - r * 0.08, r * 0.6, rot);
    ctx.fillStyle = 'rgba(255, 255, 255, .35)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, .85)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.22, y - r * 0.3, r * 0.2, r * 0.09, -0.6, 0, Math.PI * 2); ctx.fill();

    // öğrenme modu: yıldızın üstünde sayı ya da harf
    if (label != null) {
      ctx.font = `800 ${Math.round(r * 0.95)}px 'Baloo 2', 'Comic Sans MS', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.strokeStyle = 'rgba(60, 30, 80, .85)';
      ctx.strokeText(String(label), x, y + r * 0.08);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(label), x, y + r * 0.08);
    }

    // pırıltı
    const tw = (Math.sin(t * 7 + x) + 1) / 2;
    if (tw > 0.3) {
      const px = x + r * 0.55, py = y - r * 0.65, pr = r * 0.32 * tw;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(px, py - pr); ctx.quadraticCurveTo(px, py, px + pr, py);
      ctx.quadraticCurveTo(px, py, px, py + pr); ctx.quadraticCurveTo(px, py, px - pr, py);
      ctx.quadraticCurveTo(px, py, px, py - pr);
      ctx.fill();
    }
  }

  // Yakalanınca saçılan parçacıkların rengi
  function sparkColors(color) {
    if (color === 'rainbow') return ['#ff4d4d', '#ffd23f', '#6bd66b', '#4cb3ff', '#9b5de5'];
    const tn = tones(color);
    return [tn[0], tn[1], '#ffffff'];
  }

  return { COLORS, draw, css, sparkColors };
})();
