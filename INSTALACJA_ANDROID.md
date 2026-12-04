# 📱 Instalacja SpeakFlow na Androidzie

Aplikacja działa na **każdym telefonie z Androidem 8.0+ (API 26)**, nie tylko na Galaxy S22.
Aktualna wersja: **3.25.0 (build 328)**.

---

## Wariant A — APK (zalecany: mikrofon + pełna integracja)

### 1. Pobierz plik
Na telefonie w tej samej sieci Wi-Fi otwórz:

```
https://192.168.3.15:3011/api/download/android-apk
```

Plik zapisze się jako `SpeakFlow-Android.apk` (~2,0 MB).
Alternatywnie: **Ustawienia → Instalacja na Android (APK) → „Pobierz plik .APK”**.

> Jeśli przeglądarka ostrzeże o certyfikacie prywatnym: szczegóły → „Przejdź do 192.168.3.15 (niebezpieczne)”. Albo zainstaluj certyfikat z `http://192.168.3.15/ca` (krok 4 wariantu B).

### 2. Usuń starą wersję (ważne!)
Poprzednie buildy były podpisywane **innym kluczem**, więc Android odrzuci aktualizację z błędem „Aplikacja nie została zainstalowana”.
Ustawienia → Aplikacje → **SpeakFlow** (lub „Fluent Buddy") → **Odinstaluj**.

### 3. Zainstaluj
Otwórz pobrany plik → jeśli system zapyta, zezwól na instalację z nieznanych źródeł („Ten plik źródłowy") → **Zainstaluj**.
Po instalacji w launcherze pojawi się **SpeakFlow** z nową ikoną (granatowo-cyanową).

### 4. Uprawnienia po pierwszym uruchomieniu
- **Mikrofon** — wymagany do rozmów, Fast-Talk i „Ćwicz wymowę" (przycisk mikrofonu sam wywoła pytanie).
- **Internet** — transkrypcja AI (Groq Whisper / Gemini).

---

## Wariant B — PWA (bez pliku, tymczasowo)

1. Zainstaluj certyfikat lokalnego CA: na telefonie otwórz `http://192.168.3.15/ca` → pobierz `speaklab-ca.crt`.
2. Android: **Ustawienia → Zabezpieczenia → Szyfrowanie i dane logowania → Zainstaluj certyfikat → Certyfikat CA** → wybierz pobrany plik.
3. Otwórz w **Chrome**: `https://192.168.3.15:3011`
4. Menu **⋮** → **„Zainstaluj aplikację"** / „Dodaj do ekranu głównego".

PWA działa tylko w sieci lokalnej (wymaga działającego serwera) — APK działa też poza nią, o ile telefon ma internet.

---

## Aktualizacje

- **APK**: przy starcie aplikacja sprawdza manifest na GitHubie (`mateosai777/SpeakFlow`) i pokazuje okno `vOLD → vNEW` z przyciskiem aktualizacji; to samo w **Ustawieniach**.
- **PWA**: nowa wersja pobiera się przy odświeżeniu (service worker), potem pojawia się monit o restart.
- Każde wydanie zwiększa numer wersji — źródłem jest `src/version.ts`, więc stary cache nie zablokuje aktualizacji.

## Rozwiązywanie problemów

| Objaw | Rozwiązanie |
|---|---|
| „Aplikacja nie została zainstalowana" | Stara wersja ma inny podpis → odinstaluj i zainstaluj ponownie (krok 2) |
| „Połączenie nie jest prywatne" | Zainstaluj certyfikat CA z `http://192.168.3.15/ca` lub użyj APK |
| Aplikacja nie słyszy głosu | Sprawdź uprawnienie mikrofonu; zamknij inne aplikacje nagrywające (jedno wejście audio na Androidzie) |
| Brak odpowiedzi AI | Sprawdź internet; w Ustawieniach podaj klucz Gemini/Groq |
