// Kameradan vücut hareketlerini algılar (MediaPipe Pose + Face Landmarker).
// Kişi başına bir "izleyici" vardır (iki oyunculu mod için en fazla 2 kişi).
// Sürekli durumlar: eğilme, uzanma, kolları açma, tek ayak, şerit.
// Tek seferlik olaylar: zıplama, tekme, alkış, üfleme.
window.PoseInput = (() => {
  const MP_VER = '0.10.14';
  const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const CALIB_FRAMES = 30;

  // Temel eşikler (gövde boyu = omuz→kalça, ya da omuz genişliği oranında).
  // Ayarlardaki hassasiyet (s) ile bölünür: s büyüdükçe daha küçük hareket yeter.
  const BASE = {
    DUCK_ON: 0.35, DUCK_OFF: 0.20,   // omuz/burun inişi (gövde boyu)
    JUMP_RISE: 0.15,                 // kalça+omuz yükselişi (gövde boyu)
    KNEE_UP: 0.35, ANKLE_DIFF: 0.45, // tekme
    LANE_ON: 0.9, LANE_OFF: 0.55,    // yana adım (omuz genişliği)
    LEAN_ON: 0.25, LEAN_OFF: 0.12,   // yana eğilme (~15°)
    REACH: 0.08,                     // bilek burnun bu kadar üstünde (gövde boyu)
    BLOW_ON: 0.4,                    // yüz: dudak büzme/yanak şişirme skoru
    CLAP_NEAR: 0.55, CLAP_FAR: 1.1,  // bilekler arası (omuz genişliği)
    OPEN: 2.2,                       // kollar açık: bilekler arası (omuz genişliği)
    ONE_LEG: 0.5,                    // tek ayak: diz kalçanın bu kadar altına kadar kalkar (gövde boyu)
  };
  let sens = { duck: 1, jump: 1, kick: 1, lane: 1, lean: 1, reach: 1, blow: 1, clap: 1, open: 1, balance: 1 };
  const s = k => Math.max(0.4, Math.min(2, sens[k] || 1));

  let landmarker = null, faceLm = null;
  let video = null, overlay = null, octx = null, stream = null;
  let lastVideoTime = -1;
  let zoomCaps = null, currentDeviceId = null, rearCamera = false, zoom = null;
  let multi = false;
  let faceCanvas = null, fctx = null, frameN = 0;
  const MIN_GAP = 45, MAX_GAP = 110; // ms: saniyede ~22 ile ~9 algılama arası
  let detectGap = MIN_GAP, lastDetectAt = 0, costAvg = 15;

  const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16],
    [23, 25], [25, 27], [24, 26], [26, 28]];

  // ---------- kişi başına izleyici ----------
  function createTracker(id) {
    const state = {
      id, visible: false, lastSeen: 0, calibrated: false, calibProgress: 0, label: '',
      duck: false, lane: 0, leaning: false, armsUp: false, armsOpen: false, oneLeg: false,
      x: id === 0 ? 0.4 : 0.6, // görüntüdeki yatay yer (iki kişiyi ayırmak için)
      faceSeen: false, blowScore: 0,
    };
    let base = null, samples = [];
    let jumpQ = false, kickQ = false, clapQ = false, blowQ = false;
    let jumpArmed = true, kickArmed = true, clapArmed = true;
    let lastJumpAt = 0, lastKickAt = 0, lastClapAt = 0, lastBlowAt = 0;
    let stepLane = 0, leanLane = 0, blowFrames = 0;
    let flashLabel = '', flashUntil = 0;

    function recalibrate() {
      base = null;
      samples = [];
      Object.assign(state, { calibrated: false, calibProgress: 0, duck: false, lane: 0, leaning: false, armsUp: false, armsOpen: false, oneLeg: false });
      stepLane = leanLane = 0;
      jumpQ = kickQ = clapQ = blowQ = false;
    }

    function lost() {
      state.visible = false;
      state.armsUp = state.armsOpen = state.oneLeg = false;
      if (!base) { samples = []; state.calibProgress = 0; }
    }

    function analyse(lm, now) {
      const v = i => (lm[i].visibility == null ? 1 : lm[i].visibility);
      if (Math.min(v(11), v(12), v(23), v(24)) < 0.5) return lost();
      const sh = (lm[11].y + lm[12].y) / 2;
      const hip = (lm[23].y + lm[24].y) / 2;
      const nose = lm[0].y;
      const torso = hip - sh;
      if (torso < 0.05) return lost();
      const hipX = (lm[23].x + lm[24].x) / 2;
      const shW = Math.abs(lm[11].x - lm[12].x);
      const lean0 = (lm[11].x + lm[12].x) / 2 - hipX; // omuz ortası − kalça ortası (yatay)
      state.visible = true;
      state.lastSeen = now;
      state.x = hipX;

      // Kalibrasyon: dik dururken ortalama duruşu kaydet.
      if (!base) {
        const prev = samples[samples.length - 1];
        if (prev && Math.abs(prev.sh - sh) > 0.08 * torso) samples = []; // kıpırdadı, baştan
        samples.push({ sh, hip, nose, torso, hipX, shW, lean0 });
        state.calibProgress = samples.length / CALIB_FRAMES;
        if (samples.length >= CALIB_FRAMES) {
          const avg = k => samples.reduce((a, q) => a + q[k], 0) / samples.length;
          base = { sh: avg('sh'), hip: avg('hip'), nose: avg('nose'), torso: avg('torso'), hipX: avg('hipX'), shW: Math.max(0.04, avg('shW')), lean0: avg('lean0') };
          state.calibrated = true;
        }
        return;
      }

      const T = base.torso, SW = base.shW;
      const wv = i => v(i) > 0.5;

      // Uzanma: bileklerden biri burnun belirgin şekilde üstünde
      const wristUp = i => wv(i) && lm[i].y < nose - BASE.REACH / s('reach') * T;
      state.armsUp = wristUp(15) || wristUp(16);

      // Kolları açma (kuş gibi): bilekler omuz hizasında ve birbirinden çok uzak
      if (wv(15) && wv(16)) {
        const spread = Math.abs(lm[15].x - lm[16].x) / SW;
        const level = i => Math.abs(lm[i].y - sh) < 0.45 * T;
        state.armsOpen = spread > BASE.OPEN / s('open') && level(15) && level(16);
        // Alkış: bilekler birbirine yaklaştı (önce açıktı)
        const d = Math.hypot(lm[15].x - lm[16].x, lm[15].y - lm[16].y) / SW;
        const handsUp = lm[15].y < hip && lm[16].y < hip;
        if (clapArmed && handsUp && d < BASE.CLAP_NEAR * s('clap') && now - lastClapAt > 350) {
          clapQ = true;
          clapArmed = false;
          lastClapAt = now;
          flash(t('Alkış 👏'), now);
        }
        if (d > BASE.CLAP_FAR) clapArmed = true;
      } else {
        state.armsOpen = false;
      }

      // Şerit: yana adım (kalça kayar) ya da yana eğilme (omuzlar kalçaya göre yatar).
      // Görüntü aynalı değil: çocuk kendi sağına gidince x küçülür.
      const side = -(hipX - base.hipX) / SW;
      stepLane = hyst(stepLane, side, BASE.LANE_ON / s('lane'), BASE.LANE_OFF / s('lane'));
      const lean = -(lean0 - base.lean0) / T;
      leanLane = hyst(leanLane, lean, BASE.LEAN_ON / s('lean'), BASE.LEAN_OFF / s('lean'));
      state.lane = stepLane || leanLane;
      state.leaning = stepLane === 0 && leanLane !== 0;
      if (Math.abs(lean) < 0.06) base.lean0 += (lean0 - base.lean0) * 0.02;

      // Eğilme: omuzlar ya da burun belirgin şekilde aşağı indi mi?
      const drop = Math.max(sh - base.sh, (nose - base.nose) * 0.8) / T;
      if (!state.duck && drop > BASE.DUCK_ON / s('duck')) state.duck = true;
      else if (state.duck && drop < BASE.DUCK_OFF / s('duck')) state.duck = false;

      // Zıplama: kalça VE omuz birlikte yükseldi mi?
      const rise = Math.min(base.hip - hip, base.sh - sh) / T;
      if (rise > BASE.JUMP_RISE / s('jump') && jumpArmed && !state.duck && now - lastJumpAt > 600) {
        jumpQ = true;
        jumpArmed = false;
        lastJumpAt = now;
        flash(t('Zıpladı ⬆️'), now);
      }
      if (rise < 0.06) jumpArmed = true;

      // Tek ayak: bir diz kalkık, öbür bacak düz (denge görevi)
      const kneeUp = i => wv(i) && lm[i].y < hip + BASE.ONE_LEG / s('balance') * T;
      state.oneLeg = (kneeUp(25) !== kneeUp(26)) && drop < BASE.DUCK_OFF && rise < 0.1;

      // Tekme: bir diz kalçaya doğru kalktı ya da ayak bilekleri arasında büyük yükseklik farkı var.
      const kUp = BASE.KNEE_UP * s('kick');
      let kick = false;
      if (wv(25) && lm[25].y < hip + kUp * torso) kick = true;
      if (wv(26) && lm[26].y < hip + kUp * torso) kick = true;
      if (wv(27) && wv(28) && Math.abs(lm[27].y - lm[28].y) > BASE.ANKLE_DIFF / s('kick') * torso) kick = true;
      if (drop > BASE.DUCK_OFF || rise > 0.1) kick = false; // çömelme/zıplama tekme sayılmasın
      if (kick && kickArmed && now - lastKickAt > 500) {
        kickQ = true;
        kickArmed = false;
        lastKickAt = now;
        flash(t('Tekme 🦶'), now);
      }
      if (!kick) kickArmed = true;

      // Çocuk biraz yer değiştirirse referansı yavaşça güncelle.
      if (!state.duck && !kick && Math.abs(drop) < 0.1 && Math.abs(rise) < 0.08) {
        const a = 0.02;
        base.sh += (sh - base.sh) * a;
        base.hip += (hip - base.hip) * a;
        base.nose += (nose - base.nose) * a;
        base.torso += (torso - base.torso) * a;
      }
    }

    function blowScore(score, now) {
      state.blowScore = score;
      blowFrames = score > BASE.BLOW_ON / s('blow') ? blowFrames + 1 : 0;
      if (blowFrames >= 2 && now - lastBlowAt > 800) {
        blowQ = true;
        lastBlowAt = now;
        blowFrames = 0;
        flash(t('Üfledi 💨'), now);
      }
    }

    function flash(text, now) { flashLabel = text; flashUntil = now + 600; }

    function updateLabel(now) {
      if (!state.visible) state.label = t('Görünmüyor 👀');
      else if (!state.calibrated) state.label = t('Dik dur 🧍');
      else if (now < flashUntil) state.label = flashLabel;
      else if (state.duck) state.label = t('Eğildi ⬇️');
      else if (state.armsOpen) state.label = t('Kanatlar açık 🕊️');
      else if (state.armsUp) state.label = t('Uzandı 🙌');
      else if (state.oneLeg) state.label = t('Tek ayak 🦩');
      else if (state.leaning) state.label = state.lane > 0 ? t('Sağa eğildi ↗️') : t('↖️ Sola eğildi');
      else if (state.lane) state.label = state.lane > 0 ? t('Sağda ➡️') : t('⬅️ Solda');
      else state.label = t('Ayakta 🧍');
    }

    return {
      state, analyse, lost, recalibrate, updateLabel, blowScore,
      consumeJump() { const r = jumpQ; jumpQ = false; return r; },
      consumeKick() { const r = kickQ; kickQ = false; return r; },
      consumeClap() { const r = clapQ; clapQ = false; return r; },
      consumeBlow() { const r = blowQ; blowQ = false; return r; },
    };
  }

  const trackers = [createTracker(0), createTracker(1)];
  const P1 = trackers[0];

  // ---------- kamera ve modeller ----------
  async function init(videoEl, overlayEl, onStatus) {
    video = videoEl;
    overlay = overlayEl;
    octx = overlay.getContext('2d');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(t('Bu tarayıcı kameraya erişemiyor. Sayfayı https:// ya da localhost üzerinden açın.'));
    }
    onStatus(t('Kamera açılıyor…'));
    await openCamera(null);

    if (!landmarker) {
      onStatus(t('Hareket algılayıcı yükleniyor… (ilk seferde biraz sürebilir)'));
      const vision = await import(`${CDN}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      const opts = delegate => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        numPoses: multi ? 2 : 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      try {
        landmarker = await vision.PoseLandmarker.createFromOptions(fileset, opts('GPU'));
      } catch (e) {
        landmarker = await vision.PoseLandmarker.createFromOptions(fileset, opts('CPU'));
      }
      // Yüz modeli sadece üflemeyi algılamak için; yüklenemezse oyun onsuz devam eder.
      onStatus(t('Yüz algılayıcı yükleniyor…'));
      const faceOpts = delegate => ({
        baseOptions: { modelAssetPath: FACE_MODEL, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
      });
      try {
        faceLm = await vision.FaceLandmarker.createFromOptions(fileset, faceOpts('GPU'));
      } catch (e) {
        try {
          faceLm = await vision.FaceLandmarker.createFromOptions(fileset, faceOpts('CPU'));
        } catch (e2) {
          console.warn('face landmarker', e2);
          faceLm = null;
        }
      }
    }
    recalibrate();
  }

  // Kamerayı açar. deviceId verilmezse ön kamera. Görüş alanı en geniş olsun diye
  // 4:3 oran istenir (16:9 çoğu telefonda görüntüyü kırpar) ve zoom en düşüğe çekilir.
  // Çözünürlük düşük tutulur: algılama için yeterli, tablette işlemciyi yormaz.
  async function openCamera(deviceId) {
    if (stream) stream.getTracks().forEach(tr => tr.stop());
    const pick = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' };
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { ...pick, width: { ideal: 640 }, height: { ideal: 480 }, aspectRatio: { ideal: 4 / 3 } },
        audio: false,
      });
    } catch (e) {
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e;
      // bazı kameralar istenen ayarları desteklemez: en basit istekle tekrar dene
      stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? pick : true, audio: false });
    }
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    zoomCaps = caps.zoom && caps.zoom.max > caps.zoom.min ? caps.zoom : null;
    if (zoomCaps) await setZoom(zoomCaps.min);
    const st = track.getSettings ? track.getSettings() : {};
    currentDeviceId = st.deviceId || deviceId || null;
    rearCamera = st.facingMode === 'environment';
    video.srcObject = stream;
    await video.play();
    lastVideoTime = -1;
  }

  async function setZoom(z) {
    if (!zoomCaps || !stream) return;
    try {
      await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: z }] });
      zoom = z;
    } catch (e) { /* desteklenmiyorsa yok say */ }
  }

  async function listCameras() {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      return devs.filter(d => d.kind === 'videoinput')
        .map((d, i) => ({ id: d.deviceId, label: d.label || `${t('Kamera')} ${i + 1}` }));
    } catch (e) {
      return [];
    }
  }

  async function switchCamera(deviceId) {
    await openCamera(deviceId);
    recalibrate();
  }

  function stop() {
    if (stream) stream.getTracks().forEach(tr => tr.stop());
    stream = null;
    if (video) video.srcObject = null;
    trackers.forEach(tk => tk.lost());
  }

  function recalibrate() { trackers.forEach(tk => tk.recalibrate()); }

  // ---------- her karede ----------
  function update(now) {
    if (!landmarker || !video || video.readyState < 2) return;
    if (video.currentTime === lastVideoTime) return;
    // Algılamayı sınırla: her ekran karesinde çalıştırmak oyunu kasar.
    if (now - lastDetectAt < detectGap) return;
    lastDetectAt = now;
    lastVideoTime = video.currentTime;
    const t0 = performance.now();
    let res;
    try {
      res = landmarker.detectForVideo(video, now);
    } catch (e) {
      return;
    }
    const all = (res && res.landmarks) || [];
    const hipX = lm => (lm[23].x + lm[24].x) / 2;
    let assign = [null, null];
    if (!multi || all.length < 2) {
      // tek kişi: en yakın izleyiciye (tek oyunculuda hep 1. oyuncu)
      if (all.length) {
        let lm = all[0];
        if (!multi && all.length > 1) { // birden çok kişi: 1. oyuncuya en yakın olanı seç
          lm = all.slice().sort((a, b) => Math.abs(hipX(a) - P1.state.x) - Math.abs(hipX(b) - P1.state.x))[0];
        }
        const i = multi && trackers[1].state.calibrated && Math.abs(hipX(lm) - trackers[1].state.x) < Math.abs(hipX(lm) - P1.state.x) ? 1 : 0;
        assign[i] = lm;
      }
    } else {
      // iki kişi: önceki yerlerine göre eşleştir; ilk seferde ekranda sağdaki (görüntüde x küçük) 1. oyuncu
      const [a, b] = all;
      const keep = Math.abs(hipX(a) - P1.state.x) + Math.abs(hipX(b) - trackers[1].state.x);
      const swap = Math.abs(hipX(b) - P1.state.x) + Math.abs(hipX(a) - trackers[1].state.x);
      let first = keep <= swap ? [a, b] : [b, a];
      if (!P1.state.calibrated && !trackers[1].state.calibrated) first = hipX(a) <= hipX(b) ? [a, b] : [b, a];
      assign = first;
    }
    trackers.forEach((tk, i) => {
      if (assign[i]) tk.analyse(assign[i], now); else tk.lost();
    });
    if (assign[0] && P1.state.visible && P1.state.calibrated) detectBlow(assign[0], now);
    trackers.forEach(tk => tk.updateLabel(now));
    draw(assign);
    // Algılama uzun sürüyorsa (yavaş cihaz) aralığı aç, hızlıysa daralt.
    const took = performance.now() - t0;
    costAvg = costAvg * 0.9 + took * 0.1;
    detectGap = Math.max(MIN_GAP, Math.min(MAX_GAP, costAvg * 2.5));
  }

  // Üfleme (1. oyuncu): pozdan kafanın yerini bul, o bölgeyi büyütüp yüz modeline ver
  // (çocuk uzakta olduğu için tüm karede yüz çok küçük kalır).
  function detectBlow(lm, now) {
    if (!faceLm) return;
    if (++frameN % 2) return; // her iki karede bir: telefonu yormamak için
    const vw = video.videoWidth, vh = video.videoHeight;
    const earW = Math.abs(lm[7].x - lm[8].x) * vw;
    const shW = Math.abs(lm[11].x - lm[12].x) * vw;
    const size = Math.max(earW * 2.6, shW * 0.9, 48);
    const sx = lm[0].x * vw - size / 2, sy = lm[0].y * vh - size * 0.55;
    if (!faceCanvas) {
      faceCanvas = document.createElement('canvas');
      faceCanvas.width = faceCanvas.height = 256;
      fctx = faceCanvas.getContext('2d');
    }
    // kaynak dikdörtgeni video sınırlarına kırp (Safari taşan kaynağı çizmez)
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy);
    const x1 = Math.min(vw, sx + size), y1 = Math.min(vh, sy + size);
    if (x1 - x0 < 8 || y1 - y0 < 8) return;
    const k = 256 / size;
    fctx.fillStyle = '#000';
    fctx.fillRect(0, 0, 256, 256);
    fctx.drawImage(video, x0, y0, x1 - x0, y1 - y0, (x0 - sx) * k, (y0 - sy) * k, (x1 - x0) * k, (y1 - y0) * k);
    let res;
    try {
      res = faceLm.detectForVideo(faceCanvas, now);
    } catch (e) {
      return;
    }
    const bs = res && res.faceBlendshapes && res.faceBlendshapes[0];
    if (!bs) { P1.state.faceSeen = false; P1.blowScore(0, now); return; }
    P1.state.faceSeen = true;
    const get = n => (bs.categories.find(c => c.categoryName === n) || { score: 0 }).score;
    P1.blowScore(Math.max(get('mouthPucker'), get('mouthFunnel'), get('cheekPuff')), now);
  }

  // Eşik + geri dönüş payı: küçük kıpırdanmalar şeridi oynatmasın
  function hyst(cur, val, on, off) {
    if (cur === 0) return val > on ? 1 : val < -on ? -1 : 0;
    if (Math.abs(val) < off) return 0;
    if (val > on) return 1;
    if (val < -on) return -1;
    return cur;
  }

  function draw(assign) {
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    if (overlay.width !== w) { overlay.width = w; overlay.height = h; }
    octx.clearRect(0, 0, w, h);
    assign.forEach((lm, i) => {
      if (!lm) return;
      const st = trackers[i].state;
      const color = !st.visible ? '#ff6b6b' : st.duck ? '#ffd23f' : i === 0 ? '#6bff95' : '#7fc8ff';
      octx.lineWidth = Math.max(3, w / 120);
      octx.strokeStyle = color;
      octx.lineCap = 'round';
      for (const [a, b] of BONES) {
        octx.beginPath();
        octx.moveTo(lm[a].x * w, lm[a].y * h);
        octx.lineTo(lm[b].x * w, lm[b].y * h);
        octx.stroke();
      }
      octx.fillStyle = '#fff';
      for (const j of [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28]) {
        octx.beginPath();
        octx.arc(lm[j].x * w, lm[j].y * h, w / 110, 0, Math.PI * 2);
        octx.fill();
      }
    });
  }

  return {
    init, stop, update, recalibrate, listCameras, switchCamera, setZoom,
    get zoomCaps() { return zoomCaps; },
    get currentDeviceId() { return currentDeviceId; },
    get rearCamera() { return rearCamera; },
    get zoom() { return zoom; },
    get faceReady() { return !!faceLm; },
    setSensitivity(v) { sens = Object.assign({}, sens, v); },
    setMulti(on) {
      if (multi === !!on) return;
      multi = !!on;
      if (landmarker) { try { landmarker.setOptions({ numPoses: multi ? 2 : 1 }); } catch (e) { /* yoksay */ } }
    },
    tracker: i => trackers[i],
    // 1. oyuncu kısayolları (eski arayüz)
    state: P1.state,
    consumeJump: () => P1.consumeJump(),
    consumeKick: () => P1.consumeKick(),
    consumeBlow: () => P1.consumeBlow(),
    consumeClap: () => P1.consumeClap(),
  };
})();
