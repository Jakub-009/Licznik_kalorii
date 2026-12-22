# Kalorio – budowanie aplikacji Android (APK)

APK buduje automat na GitHubie (GitHub Actions), tak samo jak w Kurniku i Garażu. Nie trzeba Android Studio.

## Jednorazowe przygotowanie

### 1. Nowe repozytorium
Załóż repozytorium (np. `Jakub-009/Kalorio`) i wgraj wszystkie pliki z paczki z zachowaniem folderów.

Pliki zaczynające się od kropki GitHub w przeglądarce czasem pomija – jeśli ich nie ma, dodaj ręcznie:
**Add file → Create new file**, wpisz nazwę i wklej zawartość:

- `.github/workflows/android.yml`
- `.gitignore`

### 2. Sekrety (klucz do podpisywania)
Użyj tego samego klucza co w Kurniku i Garażu – skopiuj te same cztery sekrety.
W nowym repozytorium: **Settings → Secrets and variables → Actions → New repository secret**:

| Nazwa | Co to jest |
|---|---|
| `KEYSTORE_BASE64` | klucz podpisu zapisany jako tekst (ten sam co w Garażu) |
| `KEYSTORE_PASSWORD` | hasło do klucza |
| `KEY_ALIAS` | `garaz` – nazwa z klucza Garażu |
| `KEY_PASSWORD` | to samo hasło co wyżej |

Wartości są w pliku `SEKRETY-GitHub.txt` z Garażu. Każda kolejna wersja musi być podpisana tym samym kluczem –
inaczej nowej wersji nie da się zainstalować na starą. Nie wgrywaj klucza do repozytorium.

## Budowanie

1. **Actions → Android APK → Run workflow**.
2. Najpierw przechodzą testy obliczeń (`npm test`). Jeśli któryś nie przejdzie, APK nie powstanie.
3. Po 5–10 minutach plik jest w **Releases** jako `Kalorio-1.0.0-N.apk`.

Przy błędzie (czerwony znaczek) otwórz przebieg, kliknij czerwony krok i skopiuj ostatnie linijki.

## Instalacja na telefonie

1. Na telefonie otwórz **Releases** i pobierz plik `.apk`.
2. Otwórz go i zezwól na instalację z Chrome. Samsung: przy blokadzie wyłącz na chwilę
   **Ustawienia → Bezpieczeństwo i prywatność → Blokada automatyczna**.
3. Play Protect: **Więcej szczegółów → Zainstaluj mimo to**.
4. Przy pierwszym skanowaniu zgódź się na aparat, a przy zapisie przypomnień – na powiadomienia.

## Nowa wersja

Zmień numer w dwóch miejscach na ten sam: `package.json` (`"version"`) i `src/app.js` (`const version`).
Budowanie sprawdza, czy są równe. Aplikacja sama pokaże w Ustawieniach, że na GitHubie jest nowsza wersja.

## Dane

Wszystko jest w telefonie. **Ustawienia → Kopia danych → Zrób kopię** zapisuje jeden plik (Dysk, mail).
Co 7 dni aplikacja sama zapisuje kopię do Dokumenty/Kalorio (4 ostatnie pliki) – to nie chroni przed zgubieniem telefonu.

## Skaner i Open Food Facts

Skaner to oficjalny plugin `@capacitor/barcode-scanner` (ML Kit). Kod jest najpierw szukany w Twoich produktach,
potem w Open Food Facts (wymaga internetu). Wartości z Open Food Facts wpisują ludzie – zawsze sprawdź je przed zapisem.
W przeglądarce (bez aparatu) zamiast skanera pojawia się pole do wpisania kodu.

## Widżety (od wersji 1.4.0)

Przytrzymaj puste miejsce na ekranie głównym → **Widżety → Kalorio**:

- **Kalorie i woda** (4×2): pierścień kalorii z wodą w środku (jak na ekranie Dziś) i liczba kcal;
  przyciski **+** i **kropla** otwierają formularz posiłku i wody na dziś.
- **Kalorie** (2×2): ten sam pierścień, pod nim liczba kcal; dotknięcie otwiera ekran Dziś.

Widżet pokazuje dane z ostatniego zapisu w aplikacji, a po północy sam przechodzi na nowy dzień.
Po zainstalowaniu nowej wersji otwórz raz aplikację – do tego czasu widżet pokazuje „Otwórz Kalorio”.
Kolory zmieniają się razem z trybem ciemnym telefonu (nie z ustawieniem motywu w aplikacji).
Pierścień i teksty są rysowane jako obrazy z czcionką Google Sans (`android-extra/res/font`, podzbiór znaków z `fonts/`).
Fala w widżecie jest nieruchoma – Android nie pozwala na taką animację na ekranie głównym.

Kod: `src/widget.js` (teksty dla widżetu), `android-extra/` (część Androida, kopiowana przy budowaniu przez `scripts/patch-android.mjs`).

## Sprawdzenie w przeglądarce (opcjonalnie)

`npx serve .` albo `python3 -m http.server` w folderze repozytorium i otwórz `index.html`.
Powiadomienia, skaner i kopia automatyczna działają tylko w APK.
