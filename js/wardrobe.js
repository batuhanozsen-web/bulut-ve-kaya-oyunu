// Giydirme ekranı: canlı önizleme + mevsim sekmeleri + renk/seçenek düğmeleri.
window.Wardrobe = {
  create({ getLook, setLook, getSeason, setSeason }) {
    const $ = id => document.getElementById(id);
    const prev = $('wardrobePreview');
    const pctx = prev.getContext('2d');

    function update(fn) {
      const look = JSON.parse(JSON.stringify(getLook()));
      fn(look);
      setLook(look);
      render();
    }

    function row(label, content) {
      const r = document.createElement('div');
      r.className = 'w-row';
      const l = document.createElement('div');
      l.className = 'w-label';
      l.textContent = label;
      r.append(l, content);
      return r;
    }

    function swatches(colors, current, onPick) {
      const box = document.createElement('div');
      box.className = 'swatches';
      for (const c of colors) {
        const b = document.createElement('button');
        b.className = 'sw' + (c === current ? ' on' : '');
        b.style.background = colors === Stars.COLORS ? Stars.css(c) : c;
        b.setAttribute('aria-label', c);
        b.addEventListener('click', () => onPick(c));
        box.appendChild(b);
      }
      return box;
    }

    function choices(options, current, onPick) {
      const box = document.createElement('div');
      box.className = 'choices';
      for (const [val, text] of options) {
        const b = document.createElement('button');
        b.className = 'ch' + (val === current ? ' on' : '');
        b.textContent = text;
        b.addEventListener('click', () => onPick(val));
        box.appendChild(b);
      }
      return box;
    }

    function field(item, obj, apply) {
      if (item.showIf && !item.showIf(obj)) return null;
      if (item.type === 'choice') return row(item.label, choices(item.options, obj[item.key], v => apply(item.key, v)));
      return row(item.label, swatches(item.colors || Kid.CLOTH, obj[item.key], v => apply(item.key, v)));
    }

    function render() {
      const look = getLook();
      const season = getSeason();
      // mevsim sekmeleri
      const tabs = $('wardrobeTabs');
      tabs.innerHTML = '';
      for (const sn of Seasons.LIST) {
        const b = document.createElement('button');
        b.className = 'tab' + (sn === season ? ' on' : '');
        b.textContent = `${Seasons.INFO[sn].icon} ${Seasons.INFO[sn].name}`;
        b.addEventListener('click', () => { setSeason(sn); render(); });
        tabs.appendChild(b);
      }
      // seçenekler
      const box = $('wardrobeOptions');
      box.innerHTML = '';
      // sıra: çocuk seçimi, mevsim kıyafetleri, ten ve saç
      const [gender, ...appearance] = Kid.SCHEMA.common;
      const common = item => field(item, look, (k, v) => update(l => { l[k] = v; }));
      const sep = text => {
        const d = document.createElement('div');
        d.className = 'w-sep';
        d.textContent = text;
        box.appendChild(d);
      };
      box.appendChild(common(gender));
      sep(`${Seasons.INFO[season].icon} ${Seasons.INFO[season].name} kıyafetleri`);
      for (const item of Kid.SCHEMA[season]) {
        const el = field(item, look[season], (k, v) => update(l => { l[season][k] = v; }));
        if (el) box.appendChild(el);
      }
      sep('🙂 Ten ve saç');
      for (const item of appearance) box.appendChild(common(item));
      sep('⭐ Yakalanacak yıldızlar');
      box.appendChild(row('Yıldız rengi', swatches(Stars.COLORS, look.starColor || 'gold', v => update(l => { l.starColor = v; }))));
    }

    // Önizleme: seçilen mevsimin renklerinde küçük bir sahne, karakter yerinde koşar
    function drawPreview(time) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = prev.clientWidth, h = prev.clientHeight;
      if (!w || !h) return;
      if (prev.width !== Math.round(w * dpr)) { prev.width = Math.round(w * dpr); prev.height = Math.round(h * dpr); }
      pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pal = Seasons.PAL[getSeason()];
      const gy = h * 0.86;
      const sky = pctx.createLinearGradient(0, 0, 0, gy);
      sky.addColorStop(0, pal.skyTop);
      sky.addColorStop(1, pal.skyBot);
      pctx.fillStyle = sky;
      pctx.fillRect(0, 0, w, h);
      pctx.fillStyle = pal.ground;
      pctx.fillRect(0, gy, w, h - gy);
      pctx.fillStyle = pal.edge;
      pctx.fillRect(0, gy, w, 4);
      const s = Math.min(h * 0.78, w * 0.9);
      Kid.draw(pctx, {
        x: w * 0.46, bottom: gy, s, crouch: 0, runPhase: time * 5, kickA: 0, air: false,
        flipK: -1, wobble: 0, surprise: false, blowing: false, wetK: 0, snowy: false,
        look: getLook(), season: getSeason(), time, shadowY: gy,
      });
      // seçilen yıldız rengi: karakterin üstünde süzülür
      Stars.draw(pctx, w * 0.8, h * 0.2 + Math.sin(time * 2) * 6, Math.min(w, h) * 0.09, getLook().starColor || 'gold', time);
    }

    return { render, drawPreview };
  },
};
