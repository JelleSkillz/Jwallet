# TicketKluis

Offline-first, mobile-first PWA in het Belgisch Nederlands om al je tickets (PDF, afbeelding of QR/barcode) lokaal te bewaren, automatisch uit te lezen, in Google Agenda te zetten en aan de ingang bliksemsnel te tonen.

---

## Installeren op Android (als PWA — zonder appstore)

1. Open **TicketKluis** in **Google Chrome** op je Android-toestel.
2. Tik rechtsboven op het **menu met drie puntjes** (`⋮`) — of gebruik de knop **Installeer app** bovenaan in TicketKluis.
3. Kies **Toevoegen aan startscherm** (*App installeren*).
4. Bevestig met **Installeren**.
5. TicketKluis staat nu als volwaardige app op je startscherm, werkt volledig offline én verschijnt in het Android-deelmenu zodat je vanuit **Gmail** rechtstreeks PDF-tickets kunt delen naar TicketKluis.

---

## Een Android APK bouwen met Capacitor

Wil je TicketKluis verpakken als losse Android-app (`.apk`)? Volg deze stappen lokaal op je computer met Node.js 20+ en Android Studio geïnstalleerd:

1. **Bouw de productie-webbestanden**:
   ```bash
   npm install
   npm run build
   ```
2. **Installeer en initialiseer Capacitor**:
   ```bash
   npm install @capacitor/core @capacitor/android
   npm install -D @capacitor/cli
   npx cap init TicketKluis be.ticketkluis.app --web-dir dist
   ```
3. **Voeg het Android-platform toe en kopieer de build**:
   ```bash
   npx cap add android
   npx cap sync android
   ```
4. **Open in Android Studio en bouw de APK**:
   ```bash
   npx cap open android
   ```
   Kies in Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - Voeg indien gewenst in `android/app/src/main/AndroidManifest.xml` een `<intent-filter>` voor `android.intent.action.SEND` (`application/pdf` en `image/*`) en de camera-permissie (`android.permission.CAMERA`) toe zodat bestanden delen en scannen ook in de native APK werken.

---

## Overzicht van functies

- **Lokaal & offline eerst**: Alle tickets, originele PDF's/foto's, miniaturen en ruwe QR/barcodewaarden worden bewaard in **IndexedDB** (`idb`). Geen account nodig.
- **Lokale uitlezing**: QR, Code 128, PDF417 en Aztec worden lokaal uitgelezen (`jsQR` + `@zxing/library`) en opnieuw haarscherp getekend (`bwip-js`). PDF-tekst wordt lokaal uitgelezen met `pdf.js` en verwerkt door een losstaande NL/FR/EN regex-parser (inclusief 8 testgevallen in `src/lib/parse.fixtures.ts`).
- **Gemini enkel als reserve**: Alleen wanneer titel of datum ontbreekt of onzeker is, verschijnt na een duidelijke melding de optionele knop *Slim inlezen met AI*.
- **Ingangsscherm**: Altijd helder wit met **Screen Wake Lock**, maximale barcodeweergave, veegbare groepering bij meerdere tickets voor hetzelfde evenement en directe Google Maps-link.
- **Google Agenda & `.ics`-reserve**: Zet tickets met herinnering 2 uur vooraf in Google Agenda (enkel `calendar.events`) of download zonder inloggen een `.ics`-bestand.
- **Extra's**: Eerstvolgende ticket bovenaan, lokale herinneringsmeldingen, toestelvergrendeling (WebAuthn / pincode), back-up exporteren/importeren (JSON), persoonlijke notitie per ticket en automatisch donker thema.
