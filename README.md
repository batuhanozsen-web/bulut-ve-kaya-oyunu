# ☁️ Bulut, Top ve Su Macerası ⚽

5 yaş civarı çocuklar için, **kamerayla vücut hareketleri** algılanarak oynanan basit bir platform oyunu.
Telefon, tablet ve bilgisayar tarayıcısında çalışır; kurulum gerektirmez.

## Nasıl oynanır?

| Engel | Ne yapmalı? | Yapamazsa ne olur? |
|---|---|---|
| ☁️ **Bulut** (üstten gelir) | Aşağı **eğil** ya da buluta **üfle** (bulut dönerek uçar gider) | Bulut fırtınaya döner (şimşek ve yağmur), karakter ıslanır. Oyun devam eder. |
| ⚽ **Top** (yerde yuvarlanır) | Topa **vur** (tekme) | Karakter topa çarpar ve bir **takla** atar. Oyun devam eder. |
| 💧 **Su birikintisi** (yerde) | Üstünden **zıpla** | Su sıçrar, karakterin üstü **ıslanır** (elbise koyulaşır, damlalar düşer). Oyun devam eder. |

- Oyunda **kaybetmek yok**. Her başarı ⭐ kazandırır, her 10 yıldızda konfeti patlar.
- Engel yaklaşınca **sesli uyarı** yapılır ("Bulut geliyor! Eğil ya da üfle!"). Uyarı sesi, övgü sesleriyle kesilmez.
  Yazılı uyarı yolu kapatmasın diye üst çubukta, puanın yanında küçük bir etiket olarak görünür.
- Çocuk kadrajdan çıkarsa oyun onu bekler ("Seni göremiyorum 👀").
- Kamerasız oynamak için **Dokunarak Oyna** modu vardır (Eğil / Üfle / Tekme / Zıpla düğmeleri). Bu modda da telefona üflemek çalışır.
- Klavye: `↓` eğil, `↑` / boşluk zıpla, `→` tekme (Koşu Yolu'nda `←` `→` şerit, `K` tekme), `B` üfle, `R` uzan, `P` mola.

## 🆕 Yenilikler

### 1. ⚙️ Ebeveyn ayarları
Başlangıç ekranındaki ⚙️ düğmesi bir **ebeveyn kapısı** ile korunur: basit bir toplama sorusu
("7 + 5 = ?") doğru cevaplanmadan açılmaz. İçinde:

- Çocuğun adı (sertifikada yazar), dil (🇹🇷 Türkçe / 🇬🇧 English)
- Tur uzunluğu (2 / 3 / 5 dk ya da sonsuz), **günlük oyun sınırı** (bugün oynanan süre görünür)
- Isınma/soğuma hareketleri, müzik, öğrenme modu, iki kişilik oyun açma/kapama
- 10 hareket için ayrı **hassasiyet sürgüsü** (eğilme, zıplama, tekme, şerit, eğilerek geçiş, uzanma, üfleme,
  alkış, kol açma, tek ayak). Sağa çekmek algılamayı kolaylaştırır.
- Toplam yıldız, tur sayısı, en iyi skor ve gizlilik politikası bağlantısı

Ayarlar cihazda (`localStorage`) saklanır.

### 2. 🐷 Yıldız kumbarası, ödüller ve hikâye
- Her turda kazanılan puan **kumbaraya** eklenir (başlangıç ekranında görünür).
- **Giydir** ekranında kilitli ödüller 🔒 kumbaradaki yıldızlarla açılır: 👑 taç, yıldız renkleri,
  gökkuşağı yıldız, yaz kasketi ve gözlüğü, sonbahar beresi.
- Oyun **kısa turlar** halindedir. Üstteki çubuk turun ilerleyişini gösterir.
- **Hikâye:** Her mevsim bir hayvan kaybolmuştur (🐣 civciv, 🐢 kaplumbağa, 🦔 kirpi, 🐧 penguen).
  Tur ilerledikçe çocuk ona yaklaşır, tur sonunda kavuşurlar (kalpler, kutlama).
- Tur sonunda çocuğun adıyla bir **📜 sertifika** çıkar: puan, yıldız, geçilen engel. PNG olarak kaydedilebilir.

### 3. 🤸 Yeni hareketler
| Hareket | Oyunda | Kamera kuralı |
|---|---|---|
| 👏 Alkış | 🎈 Balonları patlat | Bilekler omuz genişliğinin ~0,55 katına yaklaşıp sonra ayrılır |
| 🦅 Kolları yana aç | Kuş gibi **uç**, havadaki yıldız dizisini topla | İki bilek arası omuz genişliğinin 2,2 katını geçer |
| 🐸 Çömel + zıpla | **Kurbağa zıplaması** (daha yüksek, ekstra puan) | Derin çömelmeden sonra 0,9 sn içinde zıplama |
| 🦩 Tek ayak | **Denge görevi:** bir kez kısa bir an tek ayakta durmak yeter | Bir ayak bileği diğerinden belirgin yukarıda |

- Oyundan önce kısa **ısınma**, sonra **soğuma** hareketleri (atlanabilir).
- **👫 İki kişilik mod:** Kamera iki kişiyi ayrı izler; ekranda iki çocuk ("2" etiketli) yan yana oynar.

Dokunmatik: 👏 / 🦅 / 🦩 düğmeleri. Klavye: `C` alkış, `F` uç (basılı tut), `T` tek ayak (basılı tut).

### 4. 🔢 Öğrenme modu
Ebeveyn ayarlarından **sayılar, harfler ya da renkler** seçilir. Bazı yıldızların üstünde sayı/harf yazar
ya da farklı renktedir. Oyun sesli sorar ("3 sayısını yakala!", "Mavi yıldızı yakala!"). Doğru yıldız +3 puan,
yanlışı da +1 puan ve nazik bir düzeltme. Arayüz ve sesli yönlendirme **Türkçe ve İngilizce**.

### 5. 📲 Uygulama gibi kurulum, internetsiz oyun, ekran süresi, müzik
- **PWA:** Telefonda "Ana ekrana ekle" ya da başlangıçtaki 📲 **Uygulama olarak yükle** düğmesiyle uygulama gibi kurulur
  (tam ekran, yatay, simgeli).
- **İnternetsiz:** İlk açılıştan sonra oyun ve hareket algılama modeli önbelleğe alınır (`sw.js`).
- Oyun sırasında ekran kararmaz (Wake Lock).
- **Günlük sınır** dolunca "😴 Hadi dinlenelim" ekranı çıkar. Ebeveyn kapıdan geçerek +10 dk verebilir.
- Her mevsim için kendiliğinden üretilen yumuşak **müzik** ve ortam sesleri (kuşlar, rüzgâr, çan).

### 6. 🏪 Google Play hazırlığı
- `privacy.html`: Türkçe ve İngilizce gizlilik politikası (veri toplanmaz, kamera ve mikrofon cihazda işlenir).
- `icons/`: uygulama simgeleri (192, 512, maskable).
- `store/`: 1024×500 öne çıkan görsel, 7 ekran görüntüsü (1920×1080), TR/EN mağaza metinleri (`listing.md`).
  Görseller `store/graphics.html?kind=icon|maskable|feature&size=512` sayfasından yeniden üretilebilir.
- **[PLAY_STORE.md](PLAY_STORE.md):** Adım adım yayınlama rehberi (PWABuilder ile Android paketi,
  Digital Asset Links, Veri güvenliği formu, Aileler politikası, kapalı test, para kazanma seçenekleri).

## Hız

Başlangıç ekranından seçilir, hatırlanır: 🐢 **Yavaş** (%65), 🐇 **Orta** (%80, varsayılan), 🚀 **Hızlı** (%100).
Puan arttıkça oyun yavaşça en fazla %15 hızlanır. Ayar `js/game.js` içindeki `SPEEDS` sabitinde.

## ⭐ Yıldız yakalama (2 kat puan)

Engellerin arasında iki modda da yıldızlar gelir. Yakalanan her yıldız **2 puan**dır
(engeli geçmek ve Koşu Yolu'ndaki meyveler 1 puan).

- **Alçak yıldız:** Üstünden geçmek yeterli, zıplamaya gerek yok.
- **Yüksek yıldız:** **Zıplayarak** ya da olduğu yerde **elleri başın üstüne uzatarak** 🙌 yakalanır.
  Kamerada bileklerden biri burnun üstüne çıkınca "uzandı" sayılır. Dokunmatikte 🙌 Uzan düğmesi, klavyede `R`.
- Kaçan yıldız için ceza yok.
- Yıldızın rengi **Giydir** ekranından seçilir. Varsayılan parlak altın; pembe, mavi, mor, yeşil, kırmızı,
  beyaz ve gökkuşağı seçenekleri de parlak (cilalı) görünümle çizilir.

## İki oyun tarzı

Başlangıç ekranından seçilir, seçim hatırlanır:

- **🏃 Yandan (platform):** Karakter yandan görünür, engeller sağdan gelir.
- **🛤️ Koşu Yolu (3 şerit):** Subway Surfers gibi arkadan bakış. Kamera uzaktan ve dar açıyla baktığı için
  yol ileride fazla daralmaz, uzaktaki engeller erkenden ve büyük görünür (`js/runner.js`, `D`). Engeller ileriden gelir:
  - ☁️ Bulut: eğil ya da üfle
  - 💧 Su birikintisi (kışın kar yığını): zıpla
  - ⚽ Top: vur (vuramazsan takla)
  - 🌳 Büyük engel (çalı, saman balyası, kardan adam): **sağa ya da sola geç**
  - 🍓🍉🍎⭐ Yoldaki meyve ve yıldızları topla. Havadakiler için zıpla.

Koşu Yolu'nda şerit değiştirme:

| Kontrol | Nasıl |
|---|---|
| Kamera | Çocuk bir adım sağa ya da sola gider **ya da gövdesini sağa/sola eğer** (ayar ekranında ortada dik durmalı) |
| Dokunmatik | ⬅️ / ➡️ düğmeleri ya da ekranda parmakla sağa/sola kaydırma (yukarı: zıpla, aşağı: eğil) |
| Klavye | ← / → şerit, ↑ zıpla, ↓ eğil, K tekme, B üfle |

Kamera şeridi kalçanın yana kaymasından anlar: kayma omuz genişliğinin 0,9 katını geçerse şerit
değişir, 0,55 katının altına inince ortaya döner (`js/pose.js`, `LANE_ON` / `LANE_OFF`).
Eğilme ise omuzların ortasının kalçaya göre yana yatmasından anlaşılır: gövde boyunun 0,25 katını (~15°)
geçerse şerit değişir, 0,12'nin altına inince (dik durunca) ortaya döner (`LEAN_ON` / `LEAN_OFF`).
Yana adım atınca omuz ve kalça birlikte kaydığı için iki hareket birbirine karışmaz.

## Mevsimler ve giydirme

Başlangıç ekranından mevsim seçilir: 🌸 İlkbahar, ☀️ Yaz, 🍂 Sonbahar, ❄️ Kış. Her mevsimin kendi manzarası,
ağaçları ve havada uçuşanları (çiçek yaprağı, sonbahar yaprağı, kar) vardır. Kışın su birikintisi yerine
**kar yığını** gelir; zıplanmazsa karakter karlanır. Bulut da yağmur yerine kar yağdırır.
Sonbaharda gelen bulutlar gri tonludur ve ara ara **şimşek çakar**. Bulut uzaktayken hafif bir gök gürültüsü duyulur
(yaklaşınca susar ki mikrofonla üfleme algılansın).

**👕 Giydir** ekranında:

- 👧 Kız ya da 👦 Erkek çocuk, ten ve saç rengi
- İlkbahar: yağmurluk, pantolon, çizme renkleri
- Yaz: tişört ve diz boyu şort renkleri, hasır şapka ya da kasket (rengiyle), güneş gözlüğü
- Sonbahar: kazak ve pantolon renkleri, isteğe bağlı bere
- Kış: mont, bere ve atkı renkleri

Kıyafetlerin hepsi kapalıdır. Seçimler cihazda saklanır, bir sonraki açılışta hatırlanır.

## Performans (tablet)

- Çizim çözünürlüğü bir piksel bütçesiyle sınırlanır. Kare süresi uzarsa çözünürlük kendiliğinden düşer.
- Gökyüzü ve tepeler bir kez çizilip saklanır, her karede sadece kopyalanır.
- Kamera 640×480 (4:3) açılır. Vücut algılama saniyede en fazla ~22 kez çalışır, yüz algılama bunun yarısı kadar.
  Cihaz yavaşsa aralık kendiliğinden açılır.
- Ekrandaki parçacık sayısı sınırlıdır.

## Üfleme nasıl algılanıyor?

İki yol birlikte çalışır, hangisi önce yakalarsa bulut uçar:

1. **Yüzden:** Pozdan kafanın yeri bulunur, o bölge büyütülüp MediaPipe Face Landmarker'a verilir.
   Dudak büzme (`mouthPucker`, `mouthFunnel`) ya da yanak şişirme (`cheekPuff`) skoru 0,4'ü geçerse üfleme sayılır.
   Çocuk uzakta olduğu için yüz küçük görünür; ışık iyi olmalı ve yüz kameraya dönük olmalı.
2. **Mikrofondan:** Üfleme sesi gürültü gibidir, konuşma ise belirli tonlarda yoğunlaşır. Ses ortamın
   16 dB üstündeyse ve spektrum "düz" ise (spektral düzlük > 0,18) üfleme sayılır. Oyunun kendi sesleri
   ve konuşması çalarken mikrofon yok sayılır. Mikrofon izni isteğe bağlıdır; verilmezse sadece yüzden algılanır.
   2–3 metreden üfleme zayıf duyulabilir; "fuuu" diye sesli üflemek en iyi sonucu verir.

Eşikler `js/pose.js` (`BLOW_ON`) ve `js/blow.js` (`LEVEL_DB`, `FLATNESS`) dosyalarının başında.

## Çalıştırma

Kamera erişimi için tarayıcılar sayfanın **https** ya da **localhost** üzerinden açılmasını ister.

**Bilgisayarda (en kolayı):**

```bash
cd mobile-game
python3 -m http.server 8000
# tarayıcıda: http://localhost:8000
```

**Telefonda / tablette:** Klasörü https veren bir yerde yayınlayın. Örneğin GitHub Pages
(repo → Settings → Pages → dal ve klasör seçimi) ya da Netlify / Vercel'e sürükle-bırak.
Sonra adresi telefonda açıp **Kamerayla Oyna**'ya dokunun ve kamera iznini verin.

İlk açılışta internet gerekir: hareket algılama kütüphanesi (MediaPipe) ve modeli indirilir. Sonra önbellekten internetsiz çalışır.

### Tek dosyalık sürüm

`bulut-ve-kaya-macerasi.html`, oyunun tüm CSS ve JS'i içine gömülü tek dosyalık halidir.
Paylaşmak ya da bir yere yüklemek için bu dosya yeterlidir. Bilgisayarda çift tıklayarak açılabilir.
Telefonda kamera için yine https bir adresten açılması gerekir. Tek dosyada internetsiz çalışma ve uygulama olarak kurma yoktur.

Kaynak dosyalarda (`index.html`, `style.css`, `js/`) değişiklik yaptıktan sonra tek dosyayı yenileyin:

```bash
python3 tek_dosya_olustur.py
```

## Kurulum ipuçları (ebeveyn için)

1. Cihazı **yatay** ve bel hizasında sabitleyin, ön kamera çocuğa baksın.
2. Çocuk **2–3 adım** geride dursun; başından ayaklarına kadar görünsün.
3. İlk ekranda birkaç saniye dik durması yeterli; oyun kendi duruşuna göre ayar yapar. Mikrofon izni de sorulur (üfleme için).
4. Algılama kaçarsa sağ üstteki 🎯 düğmesiyle yeniden ayar yapabilirsiniz.
5. Kamera görüntüsü **cihazdan dışarı gönderilmez**; tüm işlem tarayıcı içinde yapılır.

## Hareket algılama nasıl çalışıyor?

`js/pose.js`, MediaPipe Pose Landmarker (lite model) ile her karede 33 vücut noktası bulur.
Başlangıçta çocuğun dik duruşu kaydedilir. Tüm eşikler, çocuğun **gövde boyuna** (omuz → kalça) oranla
hesaplanır. Böylece kameraya uzaklık fark etmez.

| Hareket | Kural |
|---|---|
| Eğilme | Omuzlar ya da burun, gövde boyunun ≈ %35'i kadar aşağı indi |
| Zıplama | Kalça **ve** omuzlar birlikte ≈ %15 yükseldi |
| Tekme | Bir diz kalçaya doğru kalktı ya da iki ayak bileği arasında büyük yükseklik farkı oluştu |
| Üfleme | Yukarıdaki "Üfleme nasıl algılanıyor?" bölümüne bakın |

Eşikler `js/pose.js` dosyasının başındaki sabitlerden kolayca ayarlanabilir.

## Dosyalar

```
mobile-game/
├── bulut-ve-kaya-macerasi.html  tek dosyalık sürüm (otomatik üretilir)
├── tek_dosya_olustur.py         tek dosyalık sürümü üreten betik
├── index.html          ekranlar (başlangıç, ayar, ebeveyn, sertifika, mola) ve kontroller
├── style.css           arayüz stilleri
├── manifest.webmanifest, sw.js  uygulama olarak kurma ve internetsiz çalışma
├── privacy.html        gizlilik politikası (TR/EN)
├── PLAY_STORE.md       Google Play yayınlama rehberi
├── icons/              uygulama simgeleri
├── store/              mağaza görselleri, ekran görüntüleri, metinler, graphics.html
└── js/
    ├── game.js     oyun döngüsü, engeller, tur, hikâye, öğrenme, sertifika, iki kişilik mod
    ├── settings.js ayarlar, kumbara/ödüller, günlük süre, ebeveyn kapısı
    ├── parent.js   ebeveyn ayarları ekranı
    ├── i18n.js, i18n-en.js  Türkçe/İngilizce metinler
    ├── kid.js      karakter çizimi, kıyafetler, pozlar (uçma, alkış, tek ayak, taç)
    ├── seasons.js  mevsim renkleri ve arka plan katmanları
    ├── wardrobe.js giydirme ekranı ve kilitli ödüller
    ├── runner.js   Koşu Yolu modu (3 şerit, arkadan bakış)
    ├── stars.js    parlak yıldız çizimi, renkler, sayı/harf etiketi
    ├── pose.js     kameradan hareket algılama (1–2 kişi) ve yüzden üfleme
    ├── blow.js     mikrofondan üfleme algılama
    ├── music.js    mevsimlik müzik ve ortam sesleri
    └── audio.js    ses efektleri ve TR/EN sesli yönlendirme
```

Oyun grafikleri ve sesleri kodla üretilir; ek görsel ya da ses dosyası yoktur (mağaza görselleri hariç).
