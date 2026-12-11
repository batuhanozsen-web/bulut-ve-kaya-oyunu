// Arka plan müziği ve mevsim ortam sesleri: WebAudio ile anlık üretilir (dosya yok).
// Müzik tonludur; mikrofon üfleme algılaması (gürültü arar) bundan etkilenmez.
window.Music = (() => {
  const SONGS = {
    spring: { bpm: 104, root: 60, scale: [0, 2, 4, 7, 9], wave: 'triangle', amb: 'birds' },
    summer: { bpm: 116, root: 62, scale: [0, 2, 4, 7, 9], wave: 'triangle', amb: 'birds' },
    autumn: { bpm: 88, root: 57, scale: [0, 3, 5, 7, 10], wave: 'sine', amb: 'wind' },
    winter: { bpm: 80, root: 67, scale: [0, 2, 4, 7, 9], wave: 'sine', amb: 'bells', bell: true },
  };
  let ac = null, out = null, timer = null;
  let song = SONGS.spring, nextT = 0, step = 0, pos = 5, ambT = 0;
  let enabled = true;
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  function note(freq, t, dur, vol, type) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function scaleNote(i) {
    const sc = song.scale, oct = Math.floor(i / sc.length);
    return song.root + oct * 12 + sc[((i % sc.length) + sc.length) % sc.length];
  }

  function tick() {
    if (!ac) return;
    const muted = Sound.isMuted() || !enabled;
    const eighth = 60 / song.bpm / 2;
    while (nextT < ac.currentTime + 0.25) {
      if (!muted) {
        // melodi: ölçeğin üstünde küçük adımlarla gezinen sakin bir ezgi
        if (step % 2 === 0 || Math.random() < 0.35) {
          pos = Math.max(2, Math.min(11, pos + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
          const f = midi(scaleNote(pos));
          note(f, nextT, eighth * 1.8, 0.045, song.wave);
          if (song.bell) note(f * 2, nextT, eighth * 2.5, 0.015, 'sine');
        }
        // bas: ölçünün 1. ve 5. sekizliğinde kök ve beşli
        if (step % 8 === 0) note(midi(song.root - 12), nextT, eighth * 3, 0.05, 'sine');
        if (step % 8 === 4) note(midi(song.root - 5), nextT, eighth * 3, 0.04, 'sine');
      }
      nextT += eighth;
      step++;
    }
    // ortam sesleri: ara sıra
    ambT -= 0.1;
    if (ambT <= 0 && !muted) {
      ambT = 4 + Math.random() * 5;
      ambience(ac.currentTime + 0.05);
    }
  }

  function ambience(t) {
    if (song.amb === 'birds') {
      for (let i = 0; i < 3; i++) {
        const o = ac.createOscillator(), g = ac.createGain();
        const t0 = t + i * 0.13;
        o.type = 'sine';
        o.frequency.setValueAtTime(2200 + Math.random() * 600, t0);
        o.frequency.exponentialRampToValueAtTime(3400, t0 + 0.08);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.03, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
        o.connect(g).connect(out);
        o.start(t0);
        o.stop(t0 + 0.12);
      }
    } else if (song.amb === 'bells') {
      [2093, 2637, 3136].forEach((f, i) => note(f, t + i * 0.09, 0.4, 0.02, 'triangle'));
    } else if (song.amb === 'wind') {
      Sound.breeze(); // gürültü tabanlı: mikrofon bu sırada yok sayılır
    }
  }

  function ensure() {
    if (ac) return true;
    ac = Sound.context();
    if (!ac) return false;
    out = ac.createGain();
    out.gain.value = 0.7;
    out.connect(ac.destination);
    return true;
  }

  return {
    start(season) {
      if (!ensure()) return;
      song = SONGS[season] || SONGS.spring;
      if (!timer) {
        nextT = ac.currentTime + 0.1;
        timer = setInterval(tick, 100);
      }
    },
    setSeason(season) { song = SONGS[season] || SONGS.spring; },
    stop() { if (timer) clearInterval(timer); timer = null; },
    setEnabled(v) { enabled = !!v; },
  };
})();
