# Google Play'e yayınlama rehberi

Bu oyun bir web uygulaması (PWA). Google Play'e **Trusted Web Activity (TWA)** olarak paketlenir:
uygulama açılınca oyun tam ekran Chrome motoruyla çalışır, kamera ve mikrofon normal şekilde izin ister.

> Ücretler, kurallar ve ekran adları zamanla değişebilir. Her adımda Play Console'daki güncel metni esas alın.

## Hazır olanlar (bu klasörde)

| Gerekli | Dosya |
|---|---|
| Uygulama tanımı (manifest) | `manifest.webmanifest` |
| Çevrimdışı çalışma (service worker) | `sw.js` |
| Simgeler 192 / 512 / maskable 512 | `icons/` |
| Uygulama simgesi (mağaza, 512×512) | `icons/icon-512.png` |
| Öne çıkan görsel (1024×500) | `store/feature-graphic-1024x500.png` |
| Ekran görüntüleri (1920×1080) | `store/screenshots/` |
| Mağaza metinleri (TR/EN) | `store/listing.md` |
| Gizlilik politikası (TR/EN) | `privacy.html` → yayındaki adresi: `https://batuhanozsen-web.github.io/bulut-ve-kaya-oyunu/privacy.html` |
| Ebeveyn kilidi | Ayarlar ⚙️ ve süre uzatma, toplama sorusuyla korunuyor |

## 1. Geliştirici hesabı

1. <https://play.google.com/console> → kişisel hesap açın (bildiğimiz kadarıyla bir kerelik ~25 $ ve kimlik doğrulaması).
2. **Yeni kişisel hesaplarda** üretime çıkmadan önce **kapalı test** zorunlu: en az **12 test kullanıcısı**,
   **14 gün** boyunca uygulamayı yüklemiş olmalı. Aile ve arkadaşların Gmail adreslerini toplayın.

## 2. Android paketi (.aab) üretme — PWABuilder ile

1. <https://www.pwabuilder.com> → oyunun adresini girin: `https://batuhanozsen-web.github.io/bulut-ve-kaya-oyunu/`
2. **Package for stores → Android → Google Play** seçin. Önerilen değerler:
   - **Package ID:** `io.github.batuhanozsenweb.bulutmacerasi` (bir kez seçilir, sonradan değişmez)
   - **App name:** `Bulut, Top ve Su Macerası`
   - **Display mode:** Fullscreen · **Orientation:** Landscape
   - **Signing key:** "Create new" — indirilen paketteki **imza anahtarını ve şifreleri güvenli bir yere yedekleyin**.
     Kaybolursa güncelleme yüklenemez.
3. İndirilen zip içinde: `.aab` (Play'e yüklenecek), `assetlinks.json` ve imza bilgileri.

### Adres çubuğunu gizlemek için: Digital Asset Links

TWA'nın üstte adres çubuğu göstermemesi için `assetlinks.json` dosyası **alan adının kökünde**,
`https://<alan-adı>/.well-known/assetlinks.json` adresinde durmalı.

- Oyun şu an `batuhanozsen-web.github.io/bulut-ve-kaya-oyunu/` alt yolunda. Kök `batuhanozsen-web.github.io` olduğu için
  dosya **`batuhanozsen-web.github.io` adlı ayrı bir repoya** konmalı: o repoda `.well-known/assetlinks.json`.
  (Jekyll'in noktalı klasörü yok saymaması için repo köküne boş bir `.nojekyll` dosyası da ekleyin.)
  Bu reponun hazır içeriği `store/ana-site/` klasöründe (assetlinks şablonu, `.nojekyll`, karşılama sayfası, README).
- Ya da oyunu kendi alan adınıza taşıyın (örn. `bulutmacerasi.com`) ve dosyayı oraya koyun.
- Dosya olmasa da uygulama çalışır, sadece üstte ince bir adres çubuğu görünür.

`assetlinks.json` içindeki SHA-256 parmak izi: Play Console'da **Uygulama bütünlüğü → Uygulama imzalama**
sayfasındaki "Uygulama imzalama anahtarı sertifikası" değeri kullanılmalıdır (PWABuilder'ın verdiği yerel anahtarın değil,
Play'in yeniden imzaladığı anahtarın parmak izi). Şablon:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "io.github.batuhanozsenweb.bulutmacerasi",
    "sha256_cert_fingerprints": ["AA:BB:...:FF"]
  }
}]
```

## 3. Play Console'da uygulama oluşturma

**Uygulama oluştur** → ad, varsayılan dil Türkçe, **Oyun**, **Ücretsiz** (ya da ücretli, aşağıya bakın).

### Uygulama içeriği (en kritik kısım)

| Bölüm | Cevap |
|---|---|
| **Gizlilik politikası** | `https://batuhanozsen-web.github.io/bulut-ve-kaya-oyunu/privacy.html` |
| **Reklamlar** | Hayır, reklam içermiyor |
| **Uygulama erişimi** | Tüm işlevler kısıtlamasız kullanılabilir (ebeveyn kilidi sorusu: basit toplama) |
| **İçerik derecelendirmesi** | IARC anketi: şiddet yok, korku yok, kullanıcı etkileşimi/sohbet yok, satın alma yok, konum paylaşımı yok → "3+ / Herkes" beklenir |
| **Hedef kitle** | 5 yaş ve altı, 6–8 yaş (gerekirse 9–12) → **Aileler Politikası** geçerli olur |
| **Veri güvenliği** | Aşağıdaki tablo |
| **Haber uygulaması / COVID / devlet** | Hayır |

### Veri güvenliği formu

- **Uygulamanız veri topluyor veya paylaşıyor mu?** → **Hayır.**
  Kamera görüntüsü ve mikrofon sesi cihazda anlık işlenir, saklanmaz ve cihazdan çıkmaz.
  Google'ın tanımına göre yalnızca cihazda işlenen veri "toplanan veri" sayılmaz.
- Ayarlar ve kumbara cihazın yerel depolamasında kalır (sunucu yok).
- **Veriler aktarım sırasında şifreleniyor mu?** → Uygulama veri göndermiyor; kütüphane ve modeller HTTPS ile indiriliyor.

### Aileler Politikası kontrol listesi

- [x] Reklam yok (olsaydı yalnızca "Aileler için onaylı" reklam SDK'ları kullanılabilirdi)
- [x] Kişiselleştirilmiş içerik, konum, kişi bilgisi yok
- [x] Kamera ve mikrofon izinleri, uygulamanın ana işlevi için ve isteğe bağlı (dokunmatik mod var)
- [x] Gizlilik politikası çocuklara yönelik veri işlemeyi açıkça anlatıyor
- [x] Ebeveyn alanları (ayarlar, süre uzatma, dış bağlantı) ebeveyn kilidinin arkasında
- [ ] Mağaza görsellerinde gerçek çocuk fotoğrafı kullanmayın (hazır görseller çizim)

## 4. Mağaza girişi

`store/listing.md` metinlerini kopyalayın; `icons/icon-512.png`, `store/feature-graphic-1024x500.png` ve
`store/screenshots/` içinden en az 4 ekran görüntüsü yükleyin. Kategori: **Oyunlar → Eğitici** (ya da Aile/Çocuk).
İletişim e-postası zorunludur.

## 5. Test ve yayın

1. **Test → Kapalı test → Yeni sürüm** → `.aab` yükleyin, test kullanıcılarının e-postalarını ekleyin.
2. Test bağlantısını paylaşın; 12 kişi 14 gün boyunca uygulamayı yüklü tutmalı.
3. Süre dolunca **Üretime erişim başvurusu** → sorulara kısa yanıtlar (kimler test etti, ne düzeltildi).
4. Onaydan sonra **Üretim → Yeni sürüm** ile yayınlayın. Çocuk uygulamaları incelemesi birkaç gün sürebilir.

## 6. Güncelleme yayınlama

Oyun web'den yüklendiği için **oyun içeriğindeki değişiklikler GitHub Pages'e push edilince uygulamada da görünür**,
yeni `.aab` gerekmez. Yeni `.aab` yalnızca simge, ad, paket ayarları ya da izinler değişince gerekir.
Önemli bir değişiklikten sonra `sw.js` içindeki `CACHE` adını (örn. `bulut-v2`) artırın ki cihazlar yeni dosyaları alsın.

## 7. Para kazanma seçenekleri

| Yöntem | Bu oyun için |
|---|---|
| **Ücretli uygulama** (örn. 49–99 TL) | En basit; reklamsız ve satın almasız olduğu için ebeveynler güvenir. İndirme sayısı düşük olur. |
| **Ücretsiz + "Tam sürüm" tek seferlik satın alma** | Önerilen. Ücretsiz sürümde 1 mevsim, tam sürümde 4 mevsim + öğrenme modu + iki oyuncu. TWA'da Google Play Billing için **Digital Goods API** kullanılır; satın alma düğmesi ebeveyn kilidinin arkasında olmalı. Ek geliştirme gerekir. |
| **Reklam** | Önerilmez: çocuk uygulamalarında kısıtlı, az kazandırır, ebeveynler sevmez. |

Kazançların banka hesabına aktarılması için Play Console'da **ödeme profili** açılır. Türkiye'de mobil uygulama
geliştiricileri için özel vergi düzenlemesi (GVK 20/B) bulunur; güncel koşullar için bir **mali müşavire** danışın.
