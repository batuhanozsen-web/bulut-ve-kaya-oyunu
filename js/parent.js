// Ebeveyn ayarları ekranı (ebeveyn kilidinin arkasında).
window.Parent = (() => {
  const $ = id => document.getElementById(id);

  function choiceRow(label, key, options) {
    const S = Settings.get();
    const row = document.createElement('div');
    row.className = 'w-row';
    const l = document.createElement('div');
    l.className = 'w-label';
    l.textContent = t(label);
    const box = document.createElement('div');
    box.className = 'choices';
    for (const [val, text] of options) {
      const b = document.createElement('button');
      b.className = 'ch' + (S[key] === val ? ' on' : '');
      b.textContent = t(text);
      b.addEventListener('click', () => { Settings.set({ [key]: val }); render(); });
      box.appendChild(b);
    }
    row.append(l, box);
    return row;
  }

  function sep(text) {
    const d = document.createElement('div');
    d.className = 'w-sep';
    d.textContent = t(text);
    return d;
  }

  const SENS = [
    ['duck', 'Eğilme ⬇️'], ['jump', 'Zıplama ⬆️'], ['kick', 'Tekme 🦶'], ['reach', 'Uzanma 🙌'],
    ['lane', 'Yana adım ↔️'], ['lean', 'Yana eğilme ↖️↗️'], ['open', 'Kolları açma 🕊️'],
    ['clap', 'Alkış 👏'], ['balance', 'Tek ayak 🦩'], ['blow', 'Üfleme 💨'],
  ];

  function render() {
    const S = Settings.get();
    const box = $('parentBody');
    box.innerHTML = '';

    // çocuğun adı (sertifikada görünür)
    const nameRow = document.createElement('div');
    nameRow.className = 'w-row';
    const nl = document.createElement('label');
    nl.className = 'w-label';
    nl.htmlFor = 'childName';
    nl.textContent = t('Çocuğun adı (sertifikada yazar)');
    const inp = document.createElement('input');
    inp.id = 'childName';
    inp.className = 'text-in';
    inp.maxLength = 24;
    inp.value = S.childName || '';
    inp.placeholder = t('Örn. Elif');
    inp.addEventListener('change', () => Settings.set({ childName: inp.value.trim() }));
    nameRow.append(nl, inp);
    box.appendChild(nameRow);

    box.appendChild(choiceRow('Dil / Language', 'lang', [['tr', '🇹🇷 Türkçe'], ['en', '🇬🇧 English']]));
    box.appendChild(sep('⏱️ Süre'));
    box.appendChild(choiceRow('Tur süresi', 'roundMin', [[2, '2 dk'], [3, '3 dk'], [5, '5 dk'], [0, 'Sonsuz']]));
    box.appendChild(choiceRow('Günlük ekran süresi sınırı', 'dailyMin', [[0, 'Kapalı'], [10, '10 dk'], [15, '15 dk'], [20, '20 dk'], [30, '30 dk']]));
    const used = document.createElement('p');
    used.className = 'note';
    used.textContent = t('Bugün {n} dakika oynandı.', { n: Math.round(Progress.todayMin()) });
    box.appendChild(used);

    box.appendChild(sep('🎮 Oyun'));
    box.appendChild(choiceRow('Isınma ve soğuma hareketleri', 'warmup', [[true, 'Açık'], [false, 'Kapalı']]));
    box.appendChild(choiceRow('Müzik', 'music', [[true, '🎵 Açık'], [false, 'Kapalı']]));
    box.appendChild(choiceRow('Öğrenme modu (yıldızlarda)', 'learn', [['off', 'Kapalı'], ['numbers', '🔢 Sayılar'], ['letters', '🔤 Harfler'], ['colors', '🎨 Renkler']]));
    box.appendChild(choiceRow('İki oyuncu (Yandan + kamera)', 'twoPlayer', [[false, 'Kapalı'], [true, '👨‍👧 Açık']]));

    box.appendChild(sep('🎚️ Hareket hassasiyeti'));
    const hint = document.createElement('p');
    hint.className = 'note';
    hint.textContent = t('Bir hareket zor algılanıyorsa sağa, kendiliğinden tetikleniyorsa sola çekin.');
    box.appendChild(hint);
    for (const [key, label] of SENS) {
      const row = document.createElement('div');
      row.className = 'sens-row';
      const l = document.createElement('label');
      l.htmlFor = 'sens-' + key;
      l.textContent = t(label);
      const r = document.createElement('input');
      r.type = 'range';
      r.id = 'sens-' + key;
      r.min = '0.6';
      r.max = '1.6';
      r.step = '0.1';
      r.value = String(S.sens[key] || 1);
      const val = document.createElement('span');
      const fmt = v => (v < 0.95 ? t('Az') : v > 1.05 ? t('Çok') : t('Normal')) + ` (${Number(v).toFixed(1)})`;
      val.textContent = fmt(r.value);
      r.addEventListener('input', () => { val.textContent = fmt(r.value); Settings.set({ sens: { [key]: Number(r.value) } }); });
      row.append(l, r, val);
      box.appendChild(row);
    }
    const reset = document.createElement('button');
    reset.className = 'small';
    reset.textContent = t('Hassasiyetleri sıfırla');
    reset.addEventListener('click', () => { Settings.set({ sens: { ...Settings.DEF.sens } }); render(); });
    box.appendChild(reset);

    box.appendChild(sep('⭐ İlerleme'));
    const prog = document.createElement('p');
    prog.className = 'note';
    prog.textContent = t('Kumbara: {bank} yıldız · Oynanan tur: {r} · En yüksek puan: {b}', { bank: Progress.bank, r: Progress.rounds, b: Progress.best });
    box.appendChild(prog);

    const links = document.createElement('p');
    links.className = 'note';
    links.innerHTML = `<a href="privacy.html" target="_blank" rel="noopener">${t('Gizlilik politikası')}</a>`;
    box.appendChild(links);
  }

  return { render };
})();
