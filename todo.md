# SpeakFlow — rejestr zmian

Plik prowadzony ręcznie. Każdy punkt: co zmieniono, w jakich plikach, jak sprawdzono.
Wersja aplikacji jest generowana z `version.json` do `src/version.ts` — nie edytuj numerów ręcznie.

Legenda: `[x]` wdrożone i zweryfikowane, `[~]` wdrożone, wymaga testu na urządzeniu, `[ ]` otwarte.

---

## 3.26.1 — Wydajność i responsywność (audyt)

- [x] **Throttling streamingu** — `src/utils/streamThrottle.ts`, batch 120 ms w `AiBuddyView.tsx` (oba strumienie: scenariusz i zwykła rozmowa).
- [x] **Debounce zapisu sesji** — `App.tsx`: `sessionStorage` co 800 ms, pomijane podczas `isStreaming` (wcześniej każdy delta serializował 50 wiadomości).
- [x] **Timer Fast-Talk** — `FastTalkChallenge.tsx`: `setInterval` 50 → **250 ms**, pasek z `transition-all duration-200`.
- [x] **Kompresja HTTP** — `compression()` w `server.ts`; główny bundle **855 990 → 240 853 B** (3,55×).
- [x] **Cache nagłówków** — `/assets` → `max-age=31536000, immutable`; `index.html`/`sw.js` → `no-cache`.
- [x] **AudioWorklet** — `public/voice-processor.js` + `AudioWorkletNode` w `voiceCapture.ts`; VAD poza wątkiem UI, fallback do ScriptProcessor.
- [x] **ErrorBoundary** — `src/components/ErrorBoundary.tsx`, owinięty w `main.tsx`; koniec białego ekranu.
- [x] **Okno wiadomości** — 80 w DOM + „Pokaż N wcześniejszych" (`AiBuddyView.tsx`).
- [x] **Cache listy głosów** — `getVoicesCached()` + `primeVoicesCache()` w `App.tsx` (mniej opóźnień TTS na Androidzie).
- [x] **Cache hashy OTA** — `otaUpdate.service.ts` po `size` + `mtimeMs`; `/api/app-update/status` **25 ms** w ciepłym cache.
- [x] **Banner offline** — `navigator.onLine` + zdarzenia `online`/`offline` w `App.tsx`.
- [x] **Skrót w Fast-Talk** — `Space`/`Enter` = następna karta (poza polami tekstowymi).
- [x] **Audyt** — `docs/AUDYT_WYDAJNOSCI_2026-12-05.md` (znaleziska, dowody, pomiary przed/po, otwarte punkty).
- [x] **Usunięcie `motion`** — nieużywana zależność usunięta z `package.json` i `package-lock.json` (3.26.2).

## 3.26.0 — Polski lektor i polityka językowa

### Wymowa polska
- [x] **Detekcja języka tekstu** — `src/services/voiceCatalog.ts` → `isPolishSpeechText()`:
  diakrytyki `ąćęłńóśźż` albo ≥2 polskie słowa funkcyjne i ≥22% udziału. Zero wywołań modelu.
- [x] **Presety polskie w katalogu** — `preset:pl-female` (Zofia) i `preset:pl-male` (Marek),
  `lang: pl-PL`, preferowane silniki: Google polski, Paulina, Ewa, Agnieszka, Iwona, Maja / Marek, Jacek, Krzysztof, Jan.
- [x] **Rozwiązywanie głosu** — `resolvePolishVoice()` (wybrany preset → dokładny `voiceURI` → najlepszy `pl-PL`),
  `resolveBestVoiceForLanguage()` z rankingiem natural/neural/online/enhanced/premium/google.
- [x] **Ochrona krzyżowa** — `isPolishPresetId()`: polski preset nie steruje mową angielską; angielski głos nie czyta polskiego.
  Lista wyboru w Ustawieniach filtruje presety polskie (`SettingsView.tsx`).
- [x] **Ludzkie parametry** — `src/services/aiService.ts` → `buildUtterance()`: `rate` 0,80–1,10 (domyślnie 0,92),
  `pitch` 0,94–1,06, `sanitizeForSpeech(text, { polish: true })`.
- [x] **Prozodia zdaniowa** — `splitPolishProsody()` + sekwencyjne odtwarzanie w `speakText()`
  z pauzą 130 ms między zdaniami (koniec płaskiej, robotycznej jednej utterance).
- [~] **Android TTS** — `MainActivity.java` → `applyBestVoiceForLocale()`: wybór głosu po
  `Voice.getQuality()` (+4 offline, +2 `networkTts`), pomija `isNotInstalled()`; tempo `pl` przycinane do 0,85–1,10.
  Do potwierdzenia na telefonie z zainstalowanym polskim pakietem głosowym.

### Polityka językowa tutora
- [x] **Klasyfikator intencji** — `server/buddy/buddy.language.ts` → `analyzeUserLanguage()`:
  `polish_message` / `polish_word_slip` / `english`. Token występujący w obu językach (np. „to") nie liczy się jako angielski.
- [x] **Dyrektywa w promcie** — `buildLanguagePolicyDirective()` doklejana do `systemInstruction`
  w `server/buddy/buddy.service.ts` (`prepareBuddyContext`); działa dla Gemini i Groq.
- [x] **Zachowanie** — pełne pytanie po polsku → odpowiedź po polsku (1–3 zdania, zwrot angielski w cudzysłowie,
  krótkie wyjaśnienie); pojedyncze polskie słowo → dotychczasowy *word recovery* po angielsku.
- [x] **Testy heurystyki** (`npx tsx`): „Co to znaczy?" → `polish_message`, „I bought a paragon yesterday" → `english`,
  „Co znaczy receipt?" → `polish_message`, „Pokaż mi przykład zdania" → `polish_message`.
- [x] **Dokumentacja** — `docs/PL_TTS_I_POLITYKA_JEZYKOWA.md` (architektura, tabela zachowań, konfiguracja, testy, rollback).

---

## 3.25.2 — Zamknięcie obejścia Caddy na endpointach aktualizacji

- [x] **`isLoopbackRequest()` odrzuca `x-forwarded-for` / `x-real-ip`** — `server.ts`.
  Wcześniej ruch z LAN przez `https://192.168.3.15:3011` wyglądał jak loopback i przechodził bez tokenu.
- [x] Weryfikacja: `:3011` bez/złym tokenem → **401**, dobry token + obce repo → **403**,
  `:3010` z LAN bez tokenu → **401**, loopback + obce repo → **403**.

---

## 3.25.1 — Bezpieczeństwo endpointów aktualizacji + jeden silnik mikrofonu + lazy słownik

### Bezpieczeństwo
- [x] **`requireUpdateAuth`** — `server.ts`: token `x-app-update-token` / `Authorization: Bearer`
  ze zmiennej `APP_UPDATE_TOKEN`; bypass tylko dla `127.0.0.1` / `::1`; brak tokenu → **503** z instrukcją.
- [x] **`guardUpdateRepo`** — allowlist `repoUrl` = `mateosai777/SpeakFlow` przed `git pull`, bumpem i push.
- [x] **Klient** — `src/utils/updateAuth.ts` (`getUpdateToken`/`setUpdateToken`/`updateAuthHeaders`),
  pole „Token aktualizacji" w `AppUpdateCard.tsx`, nagłówki w `otaClient.ts` i `AppUpdateCard.tsx`.
- [x] **`.env`** — `APP_UPDATE_TOKEN` wygenerowany (`openssl rand -hex 24`), `chmod 600`, ignorowany przez git (`.env*`).

### Mikrofon
- [x] **`SpeechRecognition` usunięty z 4 ścieżek**: `DailyPracticeView.tsx`, `PhraseLowFrictionDrawer.tsx`,
  `HandsFreeAudioCoachModal.tsx`, micro-drill w `AiBuddyView.tsx` → `UtteranceRecorder` + `transcribeUtterance`.
- [x] Pozostało **1** wystąpienie `new SpeechRecognition` — `FastTalkChallenge.tsx` (celowy równoległy STT).
- [~] Do potwierdzenia na Androidzie: brak konfliktu mikrofonu w Daily Practice i Coach.

### Wydajność
- [x] **Lazy słownik** — `src/services/wordTranslator.ts`: `dynamic import('../data/wordDictionary')` + `preloadDictionary()`.
  Główny chunk **879 771 → 849 310 B** (gzip 253,5 → 240,0 kB), słownik jako osobny chunk **30,83 kB**.
- [x] Sprawdzone w przeglądarce: 0 żądań chunka przed kliknięciem słowa, 1 po kliknięciu, tłumaczenie natychmiastowe.

---

## 3.25.0 — Rejestracja głosu, transkrypcja, wersja, słownik

### Silnik nagrań
- [x] **VAD pod telefon** — `voiceCapture.ts`: próg RMS 0,015 → **0,0095**, mnożnik szumu 2,35 → **1,9**,
  margines 0,011 → 0,006, kalibracja tła max 0,032 → 0,022, minimum mowy 220 → 180 ms.
- [x] **Normalizacja WAV** — usunięcie składowej stałej + peak do **−1 dBFS** (`tanh`, max +12×), zawsze 16 kHz mono.
- [x] **Jeden właściciel mikrofonu** — `VoiceCaptureSession.start()` woła `stopAll(this)`; rejestr sesji w klasie.
- [x] **`recordingEngine.ts`** — `UtteranceRecorder`, `transcribeUtterance()` (najpierw mostek natywny APK,
  potem `/api/buddy/transcribe-bilingual`), `wavBase64ToObjectUrl()`.
- [x] **AI Buddy** — nieudana transkrypcja nie kasuje nagrania: `pendingUtterance` + ponowienie przyciskiem **Wyślij** (czerwony) i **Mikrofon**.
- [x] **Fast-Talk** — równoległy bufor WAV + auto-transkrypcja, scalanie z browserowym STT (`utils/transcriptMerge.ts`,
  najdłuższy sufiks/prefix), spóźniona transkrypcja podnosi ocenę zapisanego podejścia (okno 6 s).
- [x] **„Ćwicz wymowę"** — `MediaRecorder` + `SpeechRecognition` zastąpione jednym silnikiem 16 kHz WAV;
  ocena Zielony/Żółty/Czerwony, odsłuch własnego głosu (WAV), pasek poziomu, stan „Analizuję…".
- [x] **APK** — mostek `AndroidAudioTranscribe` (Java, `HttpURLConnection` → `/api/buddy/transcribe-bilingual`),
  rejestracja `addJavascriptInterface`, obsługa `__onAndroidAudioTranscribeResult`.

### Wersja
- [x] **`src/version.ts` = 100% autorytet** — generowany przez `scripts/bump-version.mjs` (wersja, build, commit, data).
- [x] **`detectAppVersion()`** zwraca stałe z builda; `localStorage` służy już tylko jako baza plików OTA
  (`detectServerVersion()` zachowany dla diagnostyki).
- [x] Test antysabotażu: `localStorage` ustawiony na `3.21.0` → UI pokazuje **3.25.0 · build 328**.

### Słownik
- [x] **`src/data/wordDictionary.ts`** — **1697** słów EN→PL, 0 pustych, generowane z pól `phrase:` i `example:`
  przez `scripts/build-word-dictionary.mjs` (Groq, partie 70, 22 s odstępu, retry na 429).
- [x] **Popover** — klik słowa w czacie → tłumaczenie + odsłuch; kolejność: słownik → cache `localStorage`
  (`fluent_buddy_word_translations_v1`) → `/api/buddy/translate-word` (Groq/Gemini, cache w pamięci).
- [x] Normalizacja porównań przez `normalizeWord()` (naprawiało zawieszony popover na „Tłumaczę…").

### UX
- [x] **Prędkość lektora 0,75–1,25 co 0,05** — Ustawienia (suwak + 6 presetów), panel AI Buddy, szybkie `−`/`+`
  przy polu tekstowym (test: 0,95 → 1,00 → 0,95).

---

## 3.24.1 — Przebudowa APK i porządki w buildzie

- [x] **Katalog projektu** `Fluent-Buddy` → `SpeakFlow`.
- [x] **Usunięte stare buildy** — APK 3.21, pliki `.idsig`, `dist/`, `dev-dist/`, `android-s22-apk/`.
- [x] **Build-tools 35.0.0** — `d8` z 34.0.0 padał `NullPointerException` na klasach z JDK 21.
- [x] **Stały keystore** — `~/.speakflow/speakflow.keystore`, alias `speakflow`, `SPEAKFLOW_KS_PASS`
  (wcześniej nowy klucz przy każdym buildzie → Android odrzucał aktualizacje).
- [x] **Wersja w buildzie** — manifest APK czyta `version.json` zamiast zaszytego `3.21.0`.
- [x] **Ikony per gęstość** — 48/72/96/144/192 px (`convert`), zamiast jednego rozmiaru 192.
- [x] APK **3.24.1 (327)**, label `SpeakFlow`, podpis v2+v3.

---

## 3.24.0 — Rebranding Fluent Buddy → SpeakFlow

- [x] Zmiana nazw w 31 plikach (UI, manifesty PWA, `package.json`, dokumentacja), pliki APK/instalatora przemianowane.
- [x] GitHub `mateosai777/Hermes-FB` → **`mateosai777/SpeakFlow`**; stare URL-e nadal odpowiadają (przekierowanie GitHuba).
- [x] **Logo** — wycięty symbol z załącznika, wygaszona prawa krawędź gradientem; ikony
  `pwa-192`, `pwa-512`, `pwa-maskable-512`, `apple-touch-icon`, `icon.svg`.
- [x] **Paleta z logo** — granat `#1A2536`, cyan `#0891B2`, mint `#2DD4BF`, koral `#FF6B4A`;
  remap skali `indigo` w `@theme` **oraz** w presecie `appearance.ts` (preset nadpisywał CSS w runtime).
- [x] **Nietknięte identyfikatory techniczne** — `packageId app.fluentbuddy.s22`, keystore `android-s22`,
  klucze `localStorage` `fluent_buddy_*` (utrata danych/aktualizacji po zmianie).

---

## Otwarte zadania

- [ ] **Test na fizycznym Androidzie**: VAD i normalizacja w Fast-Talk, „Ćwicz wymowę", micro-drill,
  natywna transkrypcja `AndroidAudioTranscribe`, jakość polskiego lektora po instalacji pakietu głosowego.
- [ ] **Testy jednostkowe** (`node:test`): `mergeTranscripts`, `normalizePcm`/nagłówek WAV,
  `detectUserLanguageIntent`, autorytet `src/version.ts`. Obecnie 0 testów.
- [ ] **Rate limit** na `/api/buddy/transcribe-bilingual` (np. 20 req/min per IP) — ochrona limitu Gemini/Groq.
- [ ] **Odchudzenie repo**: APK trzymany 3× (`public/`, `android-apk/`, kopia w `dist/`), `dist/` w gicie (4,8 MB). −4 MB na wydanie.
- [ ] **Podział `server.ts` (1598 linii) i `AiBuddyView.tsx` (2626 linii)** — trasy do `server/routes/`, hooki nagrywania do `hooks/`.
- [ ] **Rotacja `APP_UPDATE_TOKEN`** i wpisanie go na urządzeniach (Ustawienia → Aktualizacje).
- [ ] **Kolejkowanie callbacków mostka natywnego** (`__onAndroidAudioTranscribeResult`) — dwie szybkie transkrypcje mogą się nadpisać.
