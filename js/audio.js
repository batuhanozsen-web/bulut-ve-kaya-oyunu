// Basit ses efektleri (WebAudio ile üretilir, dosya gerekmez) + Türkçe sesli yönlendirme.
window.Sound = (() => {
  let ac = null;
  let master = null;
  let muted = false;
  let trVoice = null, enVoice = null;
  let busyUntil = 0; // efekt çalarken mikrofon üfleme sanmasın

  function ensure() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = 0.5;
        master.connect(ac.destination);
      } catch (e) {
        ac = null;
      }
    }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }

  function tone(freq, dur, type = 'sine', vol = 0.3, when = 0, slideTo = null) {
    if (muted || !ensure()) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
    busyUntil = Math.max(busyUntil, t + dur + 0.25);
  }

  function noise(dur, freq, vol = 0.3, filterType = 'lowpass', when = 0) {
    if (muted || !ensure()) return;
    const t = ac.currentTime + when;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    busyUntil = Math.max(busyUntil, t + dur + 0.25);
  }

  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    const voices = speechSynthesis.getVoices();
    trVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('tr')) || null;
    enVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en')) || null;
  }
  if ('speechSynthesis' in window) {
    pickVoice();
    speechSynthesis.onvoiceschanged = pickVoice;
  }

  // Uyarılar (priority) sırasında söylenen övgüler uyarıyı kesmesin
  let warnUntil = 0;
  function speak(text, priority) {
    if (muted || !('speechSynthesis' in window) || !text) return;
    const now = performance.now();
    if (!priority && now < warnUntil && speechSynthesis.speaking) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (priority) {
        warnUntil = now + 4000;
        u.onend = u.onerror = () => { warnUntil = 0; };
      }
      const en = window.I18N && I18N.lang === 'en';
      u.lang = en ? 'en-US' : 'tr-TR';
      const voice = en ? enVoice : trVoice;
      if (voice) u.voice = voice;
      u.rate = 1.0;
      u.pitch = 1.25;
      speechSynthesis.speak(u);
    } catch (e) { /* ses yoksa sessizce devam */ }
  }

  return {
    unlock: ensure,
    speak,
    context() { return ensure(); },
    busy() {
      const speaking = 'speechSynthesis' in window && speechSynthesis.speaking;
      return speaking || (ac ? ac.currentTime < busyUntil : false);
    },
    chime() { tone(660, 0.15, 'triangle', 0.3); tone(990, 0.3, 'triangle', 0.3, 0.12); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.3, i * 0.12)); },
    jump() { tone(300, 0.25, 'sine', 0.25, 0, 750); },
    whoosh() { noise(0.18, 1400, 0.2, 'bandpass'); },
    thunder() { noise(1.4, 180, 0.9, 'lowpass'); noise(0.25, 2000, 0.15, 'highpass'); },
    thump() { tone(150, 0.3, 'sine', 0.5, 0, 50); noise(0.15, 400, 0.3); },
    rumble() { noise(1.6, 110, 0.32, 'lowpass'); noise(0.25, 500, 0.06, 'lowpass', 0.04); },
    breeze() { noise(2.2, 400, 0.06, 'lowpass'); },
    pop() { tone(900, 0.08, 'square', 0.12, 0, 200); noise(0.12, 2500, 0.3, 'highpass'); },
    flap() { noise(0.12, 900, 0.12, 'bandpass'); },
    frog() { tone(220, 0.12, 'square', 0.12, 0, 160); tone(260, 0.12, 'square', 0.12, 0.13, 180); },
    wind() { noise(0.7, 700, 0.35, 'bandpass'); tone(500, 0.6, 'sine', 0.08, 0, 900); },
    kickBall() { tone(220, 0.12, 'square', 0.15, 0, 110); noise(0.08, 1500, 0.4, 'bandpass'); tone(600, 0.3, 'triangle', 0.15, 0.05, 1200); },
    boing() { tone(180, 0.45, 'sine', 0.4, 0, 480); tone(480, 0.3, 'sine', 0.2, 0.25, 180); },
    splash() { noise(0.5, 1800, 0.5, 'highpass'); [0, 0.08, 0.16].forEach(w => tone(400 + w * 2000, 0.1, 'sine', 0.15, w, 900)); },
    starDing() { tone(1320, 0.12, 'triangle', 0.25); tone(1760, 0.25, 'triangle', 0.22, 0.08); tone(2640, 0.2, 'sine', 0.08, 0.14); },
    beep(high) { tone(high ? 880 : 520, 0.18, 'sine', 0.25); },
    setMuted(m) { muted = m; if (m && 'speechSynthesis' in window) speechSynthesis.cancel(); },
    isMuted() { return muted; },
  };
})();
