// Kameradan vücut hareketlerini algılar (MediaPipe Pose + Face Landmarker).
// Çıktılar: eğilme (sürekli durum), zıplama, tekme ve üfleme (tek seferlik olaylar).
window.PoseInput = (() => {
  const MP_VER = '0.10.14';
  const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const CALIB_FRAMES = 30;
  const BLOW_ON = 0.4;    // dudak büzme / yanak şişirme skoru (0–1) bu değeri geçerse "üflüyor"

  // Eşikler, kalibrasyonda ölçülen gövde boyuna (omuz→kalça) oranla verilir.
  const DUCK_ON = 0.35;   // omuz/burun bu kadar aşağı inerse "eğildi"
  const DUCK_OFF = 0.20;
  const JUMP_RISE = 0.15; // kalça ve omuz bu kadar yükselirse "zıpladı"
  const KNEE_UP = 0.35;   // diz, kalçanın bu kadar altına kadar kalkarsa "tekme"
  const ANKLE_DIFF = 0.45;
  const LANE_ON = 0.9;    // kalça, omuz genişliğinin bu katı kadar yana kayarsa şerit değişir
  const LANE_OFF = 0.55;
  const LEAN_ON = 0.25;   // omuzlar, kalçaya göre gövde boyunun bu katı kadar yana yatarsa şerit değişir (~15°)
  const LEAN_OFF = 0.12;

  const state = {
    visible: false,
    lastSeen: 0,
    duck: false,
    calibrated: false,
    calibProgress: 0,
    label: '',
    rearCamera: false,
    lane: 0,
    armsUp: false,    // el başın üstünde: yüksek yıldıza zıplamadan uzanma          // koşu yolu: -1 sol, 0 orta, 1 sağ (çocuğun kendi sağı/solu)
    zoom: null,
    faceSeen: false,
    blowScore: 0,
  };

  let landmarker = null;
  let video = null;
  let overlay = null;
  let octx = null;
  let stream = null;
  let lastVideoTime = -1;
  let base = null;
  let samples = [];
  let jumpQ = false, kickQ = false;
  let jumpArmed = true, kickArmed = true;
  let lastJumpAt = 0, lastKickAt = 0;
  let flashLabel = '', flashUntil = 0;
  let stepLane = 0, leanLane = 0;
  let zoomCaps = null;
  let currentDeviceId = null;
  let faceLm = null, faceCanvas = null, fctx = null;
  let frameN = 0, blowFrames = 0, blowQ = false, lastBlowAt = 0;
  const MIN_GAP = 45, MAX_GAP = 110; // ms: saniyede ~22 ile ~9 algılama arası
  let detectGap = MIN_GAP, lastDetectAt = 0, costAvg = 15;

  const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16],
    [23, 25], [25, 27], [24, 26], [26, 28]];

  async function init(videoEl, overlayEl, onStatus) {
    video = videoEl;
    overlay = overlayEl;
    octx = overlay.getContext('2d');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Bu tarayıcı kameraya erişemiyor. Sayfayı https:// ya da localhost üzerinden açın.');
    }
    onStatus('Kamera açılıyor…');
    await openCamera(null);

    if (!landmarker) {
      onStatus('Hareket algılayıcı yükleniyor… (ilk seferde biraz sürebilir)');
      const vision = await import(`${CDN}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      const opts = delegate => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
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
      onStatus('Yüz algılayıcı yükleniyor…');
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
          console.warn('Yüz algılayıcı yüklenemedi', e2);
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
    if (stream) stream.getTracks().forEach(t => t.stop());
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
    const settings = track.getSettings ? track.getSettings() : {};
    currentDeviceId = settings.deviceId || deviceId || null;
    state.rearCamera = settings.facingMode === 'environment';
    video.srcObject = stream;
    await video.play();
    lastVideoTime = -1;
  }

  async function setZoom(z) {
    if (!zoomCaps || !stream) return;
    try {
      await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: z }] });
      state.zoom = z;
    } catch (e) { /* desteklenmiyorsa yok say */ }
  }

  async function listCameras() {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      return devs.filter(d => d.kind === 'videoinput')
        .map((d, i) => ({ id: d.deviceId, label: d.label || `Kamera ${i + 1}` }));
    } catch (e) {
      return [];
    }
  }

  async function switchCamera(deviceId) {
    await openCamera(deviceId);
    recalibrate();
  }

  function stop() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    if (video) video.srcObject = null;
    state.visible = false;
  }

  function recalibrate() {
    base = null;
    samples = [];
    state.calibrated = false;
    state.calibProgress = 0;
    state.duck = false;
    state.lane = 0;
    state.leaning = false;
    stepLane = leanLane = 0;
    jumpQ = kickQ = blowQ = false;
  }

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
    const lm = res && res.landmarks && res.landmarks[0];
    if (lm) analyse(lm, now);
    else state.visible = false;
    if (lm && state.visible && state.calibrated) detectBlow(lm, now);
    updateLabel(now);
    draw(lm);
    // Algılama uzun sürüyorsa (yavaş cihaz) aralığı aç, hızlıysa daralt.
    const took = performance.now() - t0;
    costAvg = costAvg * 0.9 + took * 0.1;
    detectGap = Math.max(MIN_GAP, Math.min(MAX_GAP, costAvg * 2.5));
  }

  function analyse(lm, now) {
    const v = i => (lm[i].visibility == null ? 1 : lm[i].visibility);
    if (Math.min(v(11), v(12), v(23), v(24)) < 0.5) {
      state.visible = false;
      if (!base) { samples = []; state.calibProgress = 0; }
      return;
    }
    const sh = (lm[11].y + lm[12].y) / 2;
    const hip = (lm[23].y + lm[24].y) / 2;
    const nose = lm[0].y;
    const torso = hip - sh;
    if (torso < 0.05) { state.visible = false; return; }
    const hipX = (lm[23].x + lm[24].x) / 2;
    const shW = Math.abs(lm[11].x - lm[12].x);
    const lean0 = (lm[11].x + lm[12].x) / 2 - hipX; // omuz ortası − kalça ortası (yatay)
    state.visible = true;
    state.lastSeen = now;

    // Kalibrasyon: dik dururken ortalama duruşu kaydet.
    if (!base) {
      const prev = samples[samples.length - 1];
      if (prev && Math.abs(prev.sh - sh) > 0.08 * torso) samples = []; // kıpırdadı, baştan
      samples.push({ sh, hip, nose, torso, hipX, shW, lean0 });
      state.calibProgress = samples.length / CALIB_FRAMES;
      if (samples.length >= CALIB_FRAMES) {
        const avg = k => samples.reduce((a, s) => a + s[k], 0) / samples.length;
        base = { sh: avg('sh'), hip: avg('hip'), nose: avg('nose'), torso: avg('torso'), hipX: avg('hipX'), shW: Math.max(0.04, avg('shW')), lean0: avg('lean0') };
        state.calibrated = true;
      }
      return;
    }

    const T = base.torso;
    // Uzanma: bileklerden biri burnun belirgin şekilde üstünde
    const wristUp = i => v(i) > 0.5 && lm[i].y < nose - 0.08 * T;
    state.armsUp = wristUp(15) || wristUp(16);

    // Şerit (koşu yolu): görüntü aynalı değil, çocuk kendi sağına gidince x küçülür
    // İki yol: yana adım (kalça kayar) ya da yana eğilme (omuzlar kalçaya göre yatar).
    const side = -(hipX - base.hipX) / base.shW;
    stepLane = hyst(stepLane, side, LANE_ON, LANE_OFF);
    const lean = -(lean0 - base.lean0) / T;
    leanLane = hyst(leanLane, lean, LEAN_ON, LEAN_OFF);
    state.lane = stepLane || leanLane;
    state.leaning = stepLane === 0 && leanLane !== 0;
    if (Math.abs(lean) < 0.06) base.lean0 += (lean0 - base.lean0) * 0.02; // dik dururken referansı tazele

    // Eğilme: omuzlar ya da burun belirgin şekilde aşağı indi mi?
    const drop = Math.max(sh - base.sh, (nose - base.nose) * 0.8) / T;
    if (!state.duck && drop > DUCK_ON) state.duck = true;
    else if (state.duck && drop < DUCK_OFF) state.duck = false;

    // Zıplama: kalça VE omuz birlikte yükseldi mi?
    const rise = Math.min(base.hip - hip, base.sh - sh) / T;
    if (rise > JUMP_RISE && jumpArmed && !state.duck && now - lastJumpAt > 600) {
      jumpQ = true;
      jumpArmed = false;
      lastJumpAt = now;
      flash('Zıpladı ⬆️', now);
    }
    if (rise < 0.06) jumpArmed = true;

    // Tekme: bir diz kalçaya doğru kalktı ya da ayak bilekleri arasında büyük yükseklik farkı var.
    let kick = false;
    if (v(25) > 0.5 && lm[25].y < hip + KNEE_UP * torso) kick = true;
    if (v(26) > 0.5 && lm[26].y < hip + KNEE_UP * torso) kick = true;
    if (v(27) > 0.5 && v(28) > 0.5 && Math.abs(lm[27].y - lm[28].y) > ANKLE_DIFF * torso) kick = true;
    if (drop > DUCK_OFF || rise > 0.1) kick = false; // çömelme/zıplama tekme sayılmasın
    if (kick && kickArmed && now - lastKickAt > 500) {
      kickQ = true;
      kickArmed = false;
      lastKickAt = now;
      flash('Tekme 🦶', now);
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

  // Üfleme: pozdan kafanın yerini bul, o bölgeyi büyütüp yüz modeline ver
  // (çocuk uzakta olduğu için tüm karede yüz çok küçük kalır).
  function detectBlow(lm, now) {
    if (!faceLm) return;
    if (++frameN % 2) return; // her iki karede bir: telefonu yormamak için
    const vw = video.videoWidth, vh = video.videoHeight;
    const earW = Math.abs(lm[7].x - lm[8].x) * vw;
    const shW = Math.abs(lm[11].x - lm[12].x) * vw;
    const size = Math.max(earW * 2.6, shW * 0.9, 48);
    let sx = lm[0].x * vw - size / 2, sy = lm[0].y * vh - size * 0.55;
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
    if (!bs) { state.faceSeen = false; state.blowScore = 0; blowFrames = 0; return; }
    state.faceSeen = true;
    const get = n => (bs.categories.find(c => c.categoryName === n) || { score: 0 }).score;
    const score = Math.max(get('mouthPucker'), get('mouthFunnel'), get('cheekPuff'));
    state.blowScore = score;
    blowFrames = score > BLOW_ON ? blowFrames + 1 : 0;
    if (blowFrames >= 2 && now - lastBlowAt > 800) {
      blowQ = true;
      lastBlowAt = now;
      blowFrames = 0;
      flash('Üfledi 💨', now);
    }
  }

  // Eşik + geri dönüş payı: küçük kıpırdanmalar şeridi oynatmasın
  function hyst(cur, val, on, off) {
    if (cur === 0) return val > on ? 1 : val < -on ? -1 : 0;
    if (Math.abs(val) < off) return 0;
    if (val > on) return 1;
    if (val < -on) return -1;
    return cur;
  }

  function flash(text, now) { flashLabel = text; flashUntil = now + 600; }

  function updateLabel(now) {
    if (!state.visible) state.label = 'Görünmüyor 👀';
    else if (!state.calibrated) state.label = 'Dik dur 🧍';
    else if (now < flashUntil) state.label = flashLabel;
    else if (state.duck) state.label = 'Eğildi ⬇️';
    else if (state.armsUp) state.label = 'Uzandı 🙌';
    else if (state.leaning) state.label = state.lane > 0 ? 'Sağa eğildi ↗️' : '↖️ Sola eğildi';
    else if (state.lane) state.label = state.lane > 0 ? 'Sağda ➡️' : '⬅️ Solda';
    else state.label = 'Ayakta 🧍';
  }

  function draw(lm) {
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    if (overlay.width !== w) { overlay.width = w; overlay.height = h; }
    octx.clearRect(0, 0, w, h);
    if (!lm) return;
    const color = !state.visible ? '#ff6b6b' : state.duck ? '#ffd23f' : '#6bff95';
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
    for (const i of [0, 11, 12, 23, 24, 25, 26, 27, 28]) {
      octx.beginPath();
      octx.arc(lm[i].x * w, lm[i].y * h, w / 110, 0, Math.PI * 2);
      octx.fill();
    }
  }

  return {
    init,
    stop,
    update,
    recalibrate,
    listCameras,
    switchCamera,
    setZoom,
    get zoomCaps() { return zoomCaps; },
    get currentDeviceId() { return currentDeviceId; },
    state,
    consumeJump() { const j = jumpQ; jumpQ = false; return j; },
    consumeKick() { const k = kickQ; kickQ = false; return k; },
    consumeBlow() { const b = blowQ; blowQ = false; return b; },
    get faceReady() { return !!faceLm; },
  };
})();
