# Kalorio

Prywatny, prosty dziennik jedzenia, wody i wagi – aplikacja Android (Capacitor), dane tylko w telefonie.

- **Dziś:** pierścień kalorii z wodą w środku, makro, podpowiedź na teraz (gdy posiłek się powtarza), posiłki w swoich kolorach – jeden wiersz na posiłek, dotknięcie rozwija wpisy.
- **Dodawanie:** duży „+” na dole; „+” przy produkcie dodaje od razu ostatnią ilość, a lista zostaje otwarta. Ulubione, szybki wpis, skaner kodów (Open Food Facts).
- **Produkt:** wartości na 100 g albo na dowolną ilość (przelicznik), porcja opcjonalnie. Lista produktów: A–Z, często używane, ulubione.
- **Postępy:** ostatnie 7 albo 14 zakończonych dni na tle celu, waga od pierwszego ważenia, porównanie wagi z bilansem z 14 dni.
- **Przypomnienia:** jedzenie (gdy od 4 godzin nic nie wpisano), woda, ważenie, kopia danych.

Specyfikacje: `specyfikacja/`. Wzory i przykłady testowe: `src/calc.js`, `tests/kalorio.test.js` (`npm test`).
Budowanie APK: `ANDROID.md`.

Ruch i kolory (od 1.6): `ui/ring.js` – rusza się tylko to, co się zmieniło; animacja od zera raz dziennie. Kolory: `styles/tokens.css`.
Limonka = kalorie, niebieski = woda, pomarańczowy = ponad cel, jasne kolory = posiłki, głębokie = makroskładniki.
