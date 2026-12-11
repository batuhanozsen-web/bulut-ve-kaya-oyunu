// Ebeveyn ayarları, ilerleme (yıldız kumbarası, açılan ödüller, günlük oyun süresi)
// ve ebeveyn kilidi (basit toplama sorusu). Hepsi cihazda saklanır.
window.Settings = (() => {
  const KEY = 'bkm.settings.v1';
  const DEF = {
    // hareket hassasiyeti: 1 = normal, 1.5 = çok hassas (küçük hareket yeter), 0.6 = az hassas
    sens: { duck: 1, jump: 1, kick: 1, lane: 1, lean: 1, reach: 1, blow: 1, clap: 1, open: 1, balance: 1 },
    roundMin: 3,      // tur süresi (dakika); 0 = sonsuz
    dailyMin: 0,      // günlük ekran süresi sınırı (dakika); 0 = kapalı
    music: true,
    lang: 'tr',
    learn: 'off',     // off | numbers | letters | colors
    twoPlayer: false, // yandan modda kamera ile iki kişi
    warmup: true,     // tur öncesi ısınma, sonrası soğuma
    childName: '',
  };
  let data = JSON.parse(JSON.stringify(DEF));
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved) { Object.assign(data, saved); data.sens = Object.assign({}, DEF.sens, saved.sens || {}); }
  } catch (e) { /* varsayılanlar */ }
  const listeners = [];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* yoksay */ } }
  return {
    DEF,
    get: () => data,
    set(patch) {
      Object.assign(data, patch);
      if (patch.sens) data.sens = Object.assign({}, data.sens, patch.sens);
      save();
      listeners.forEach(fn => fn(data));
    },
    onChange(fn) { listeners.push(fn); },
  };
})();

window.Progress = (() => {
  const KEY = 'bkm.progress.v1';
  let p = { bank: 0, unlocked: [], rounds: 0, best: 0, day: '', todaySec: 0, bonusMin: 0 };
  try { Object.assign(p, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* yoksay */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* yoksay */ } };
  const today = () => new Date().toISOString().slice(0, 10);
  function rollDay() {
    if (p.day !== today()) { p.day = today(); p.todaySec = 0; p.bonusMin = 0; save(); }
  }

  // Kumbaradaki yıldızlarla açılan ödüller: anahtar "alan:değer"
  const PRICES = {
    'crown:true': 50,
    'starColor:rainbow': 30,
    'starColor:#ff5fa2': 10, 'starColor:#4cb3ff': 10, 'starColor:#9b5de5': 10,
    'starColor:#6bd66b': 10, 'starColor:#ff4d4d': 10, 'starColor:#ffffff': 15,
    'summer.hat:cap': 15,
    'summer.glasses:true': 20,
    'autumn.beanie:true': 15,
  };

  let saveT = 0;
  return {
    PRICES,
    get bank() { return p.bank; },
    get rounds() { return p.rounds; },
    get best() { return p.best; },
    price(id) { return PRICES[id] || 0; },
    isUnlocked(id) { return !PRICES[id] || p.unlocked.includes(id); },
    buy(id) {
      const c = PRICES[id] || 0;
      if (this.isUnlocked(id)) return true;
      if (p.bank < c) return false;
      p.bank -= c;
      p.unlocked.push(id);
      save();
      return true;
    },
    addBank(n) { p.bank += Math.max(0, Math.round(n)); save(); },
    roundDone(score) { p.rounds++; p.best = Math.max(p.best, score); save(); },
    // günlük süre
    addPlay(dt) {
      rollDay();
      p.todaySec += dt;
      saveT += dt;
      if (saveT > 5) { saveT = 0; save(); }
    },
    todayMin() { rollDay(); return p.todaySec / 60; },
    limitReached(limitMin) { rollDay(); return limitMin > 0 && p.todaySec / 60 >= limitMin + p.bonusMin; },
    addBonus(min) { rollDay(); p.bonusMin += min; save(); },
  };
})();

// Ebeveyn kilidi: çocuğun yanlışlıkla ayarlara girmemesi için basit toplama sorusu
window.ParentGate = (() => {
  const $ = id => document.getElementById(id);
  let onPass = null;
  function ask(cb) {
    onPass = cb;
    const a = 3 + Math.floor(Math.random() * 7), b = 2 + Math.floor(Math.random() * 7);
    const ans = a + b;
    $('gateQ').textContent = `${a} + ${b} = ?`;
    const opts = new Set([ans]);
    while (opts.size < 4) opts.add(ans + Math.floor(Math.random() * 9) - 4 || ans + 5);
    const box = $('gateAnswers');
    box.innerHTML = '';
    [...opts].sort(() => Math.random() - 0.5).forEach(v => {
      const btn = document.createElement('button');
      btn.className = 'ch';
      btn.textContent = v;
      btn.addEventListener('click', () => {
        if (v === ans) { close(); const f = onPass; onPass = null; if (f) f(); }
        else { $('gateQ').classList.remove('shake'); void $('gateQ').offsetWidth; $('gateQ').classList.add('shake'); }
      });
      box.appendChild(btn);
    });
    $('gateScreen').classList.remove('hidden');
  }
  function close() { $('gateScreen').classList.add('hidden'); }
  document.addEventListener('DOMContentLoaded', () => {
    const c = $('btnGateCancel');
    if (c) c.addEventListener('click', () => { onPass = null; close(); });
  });
  return { ask, close };
})();
