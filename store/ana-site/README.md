# batuhanozsen-web.github.io

Bu repo, `https://batuhanozsen-web.github.io/` kök adresini yayınlar. İki görevi var:

1. **Android uygulama doğrulaması:** `.well-known/assetlinks.json`, Google Play'deki uygulamanın
   (paket adı `io.github.batuhanozsenweb.bulutmacerasi`) bu siteye ait olduğunu kanıtlar.
   Böylece uygulama açıldığında üstte adres çubuğu görünmez.
2. **Karşılama sayfası:** `index.html`, oyuna ve gizlilik politikasına bağlantı verir.

`.nojekyll` dosyası silinmemeli; yoksa GitHub Pages noktayla başlayan `.well-known` klasörünü yayınlamaz.

## Parmak izlerini doldurma

`assetlinks.json` içindeki iki yer tutucu gerçek SHA-256 parmak izleriyle değiştirilmeli:

| Yer tutucu | Nereden alınır |
|---|---|
| `PWABUILDER_IMZA_PARMAK_IZI` | PWABuilder'ın indirdiği zip içindeki `assetlinks.json` (ya da `signing-key-info.txt`) |
| `PLAY_UYGULAMA_IMZALAMA_PARMAK_IZI` | Play Console → uygulama → **Test et ve yayınla → Uygulama bütünlüğü → Uygulama imzalama** → "Uygulama imzalama anahtarı sertifikası" altındaki SHA-256 |

Biçim: `14:6D:E9:83:...` (iki nokta üst üste ile ayrılmış 32 bayt). Değiştirdikten sonra kontrol:
<https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://batuhanozsen-web.github.io&relation=delegate_permission/common.handle_all_urls>

⚠️ PWABuilder'ın verdiği imza dosyasını (`signing.keystore`) ve şifresini güvenli bir yerde saklayın.
Kaybolursa uygulamaya güncelleme yüklenemez. Bu dosyayı **hiçbir repoya koymayın**.
