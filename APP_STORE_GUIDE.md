# Sky Surge — iOS App Store Hazırlık Rehberi

Bu proje, Three.js + TypeScript + Vite ile geliştirilmiş, **dikey (portrait)** mobil formatta ve **Capacitor** ile doğrudan iOS App Store'a paketlenmeye hazır bir 3D arcade oyunudur.

## 1. Capacitor ile iOS Projesine Dönüştürme (macOS + Xcode gerekir)

```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/haptics
npx cap add ios
npx cap sync ios
npx cap open ios
```

## 2. Xcode Ayarları

- **Bundle Identifier**: `com.skysurge.game` (`capacitor.config.json` ile aynı veya kendi Apple Developer kimliğiniz)
- **Display Name**: `Sky Surge`
- **Supported Interface Orientations (iPhone)**: Sadece **Portrait** işaretli bırakın.
- **Status Bar Style**: `Light Content` veya `Hide during application launch` (Info.plist: `UIViewControllerBasedStatusBarAppearance = false`, `UIStatusBarHidden = true`).
- **App Icon**: `public/icon-512.png` dosyasından Xcode Asset Catalog (`1024×1024` için `node scripts/generate-icons.mjs` kolayca genişletilebilir) veya SVG (`public/icon.svg`) üzerinden üretin.
- **Minimum iOS Version**: `iOS 15.0+` (WKWebView WebGL2 performansı ve `env(safe-area-inset-*)` tam desteği).

## 3. App Store Connect Kontrol Listesi

- **Kategori**: Games → Action / Arcade
- **Yaş Sınırı**: 4+
- **App Privacy (Gizlilik)**: **"Data Not Collected"** — Oyun yalnızca cihaz içi `localStorage` kullanır; hiçbir kişisel veri sunucuya gönderilmez veya üçüncü taraf izleyici bulunmaz.
- **Guideline 4.2 (Minimum Functionality)**:
  - Tam ekran safe-area uyumlu mobil arayüz (Dynamic Island & Home Indicator korumalı).
  - Gerçek zamanlı 3D oynanış, 6 kilidi açılabilir gemi (Hangar), 5 dinamik atmosferik bölge, 12 görevlik ilerleme sistemi, güçlendiriciler, yerel yüksek skor kaydı.
  - Uygulama içi Gizlilik Politikası özeti, Ses/Müzik/Titreşim/Grafik Kalitesi ve Türkçe/İngilizce dil ayarları.
- **Ekran Görüntüleri**:
  - iPhone 6.7" (`1290 × 2796`) ve 6.5" (`1242 × 2688`) dikey ekran görüntüleri: Ana Ekran, Aşırı Hız (Surge Mode) anı, Hangar 3D önizleme, Neon Gece bölgesi.
