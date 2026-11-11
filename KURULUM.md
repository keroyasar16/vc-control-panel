# VC CONTROL — Aşama 1 (çalışan temel sürüm)

Bu paket iki AYRI Railway servisi için hazırlanmıştır. **Henüz ban, şikâyet, moderasyon, acil durum, yedekleme ve rol yönetimi uygulanmamıştır.** İlk aşama yalnızca şifre+TOTP 2FA korumalı yönetici girişi ve salt-okunur kullanıcı/sunucu/istatistik ekranıdır. Test etmeden canlıya almayın.

## 1. VC uygulaması
- `vc-web1` klasöründeki güncellenmiş `server.js` dosyasını mevcut VC GitHub projenize alın; diğer dosyalar değiştirilmedi.
- Railway'deki mevcut `DATA_DIR=/app/data` ve Volume aynen korunmalı.
- Railway VC servisinde `VC_CONTROL_API_KEY` değişkenini oluşturun (en az 32 rastgele karakter). Bu gizli anahtarı hiçbir zaman tarayıcıya koymayın.

## 2. Panel servisi
- `panel` klasörünü ayrı bir GitHub deposuna koyup Railway'de yeni servis açın.
- Değişkenler: `VC_APP_URL=https://www.vcchats.com`, `VC_CONTROL_API_KEY` (VC ile aynı), `CONTROL_ADMIN_USER`, `CONTROL_ADMIN_PASSWORD` (en az 16 karakter), `CONTROL_TOTP_SECRET` (Base32, en az 16 karakter), `CONTROL_SESSION_SECRET` (en az 32 rastgele karakter).
- TOTP sırrını parola yöneticinizde üretin. Kimlik doğrulama uygulamasına manuel anahtar olarak ekleyin (TOTP, 6 hane, 30 saniye, SHA1). Bu sır asla GitHub'a yüklenmemeli.
- Railway panel servisinde Custom Domain olarak `panel.vcchats.com` ekleyin. Railway'in gösterdiği CNAME hedefini Cloudflare'de `panel` CNAME kaydı olarak tanımlayın. DNS hedefini tahmin etmeyin.
- HTTPS sertifikası etkinleşince giriş yapın.

## Güvenlik ve sınırlamalar
- Bu sürüm yalnızca tek süper yönetici girişini destekler; moderatör rolleri sonraki aşamada.
- Oturumlar panel belleğinde tutulur; servis yeniden başlayınca çıkış yapılır.
- IP bazlı giriş sınırlaması uygulama belleğindedir. Railway/proxy ortamında ek Cloudflare koruması önerilir.
- Yönetim API'si gizli anahtar ile korunur fakat herkese açık VC alan adında çalışır. Sonraki aşamada private networking, anahtar rotasyonu ve denetim kaydı uygulanmalı.
- Mevcut store.json içeriği API ile doğrudan sunulmaz; sadece seçili alanlar döner.
