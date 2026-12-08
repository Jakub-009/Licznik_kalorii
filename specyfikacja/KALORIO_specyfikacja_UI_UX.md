# KALORIO — specyfikacja UI/UX

Wersja: 2.2 (przed budową) · 8.12.2026
Dokument towarzyszący: `KALORIO_specyfikacja_funkcjonalna.md` (wersja 1.3)

---

## 1. Kierunek

**Kontrast z limonką.** Białe tło, jasnoszare karty bez obramowań i cieni, czerń jako kolor tekstu i przycisków, limonka jako jedyny akcent (postęp, główne przyciski, aktywna zakładka). Duże, pewne liczby, mało tekstu. Własny wygląd: nie powtarza Kurnika, Garażu ani Czasu pracy. Wspólne z nimi są tylko font **Google Sans** (pliki w aplikacji) i ikony **Lucide**.

Motyw Auto / Jasny / Ciemny. Wzorzec: płótno makiet, strona „Ekrany” (sekcja 11).

---

## 2. Zasady UX

1. **Szybkość ponad wszystko.** Ponowne dodanie znanej rzeczy: „+” przy posiłku → produkt z „Ostatnich” → „Dodaj”. Najwyżej 3 dotknięcia.
2. **Dziś jest ekranem startowym** i odpowiada na pytanie „ile jeszcze mogę zjeść”. Ta liczba jest największa w aplikacji. Podsumowanie tygodnia, waga i tempo są tylko w Postępach.
3. **Jedną ręką.** Elementy dotykowe co najmniej 48 px (przyciski „+” 40 px z polem dotyku 48 px), główne przyciski 56 px na dole ekranu.
4. **Bez okienek „Czy na pewno?”.** Snackbar z „Cofnij”. Wyjątki: porzucenie niezapisanego formularza, import kopii.
5. **Rozsądne wartości domyślne:** posiłek według godziny (do 11:00 Śniadanie, do 16:00 Obiad, do 21:00 Kolacja, poza tym Przekąski), ilość z ostatniego wpisu produktu, ilość wody z ostatniego wpisu.
6. **Przekroczenie limitu nie krzyczy:** pomarańcz (warn) zamiast czerwieni, bez wykrzykników.
7. **Prognoza nigdy nie udaje pomiaru:** „≈” przy tempie z bilansu.
8. **Natychmiastowe działanie:** wszystko z pamięci telefonu (wyjątek: zapytanie do Open Food Facts).

---

## 3. Kolory

W kodzie tylko nazwy ról (`styles/tokens.css`), żaden inny plik nie zawiera wartości hex.

| Rola | Jasny | Ciemny | Użycie |
| --- | --- | --- | --- |
| bg | #FFFFFF | #121212 | tło ekranu |
| card | #F2F2EE | #1E1E1C | karty, pola, chipy, przyciski drugorzędne |
| raised | #FFFFFF | #2A2A27 | element na karcie (przycisk „Dodaj ważenie”, przełącznik) |
| ink | #141414 | #F2F2EC | tekst, liczby, paski makro, słupki wykresu |
| muted | #62625B | #A3A39A | podpisy, jednostki |
| track / track2 | #DEDED7 / #EDEDE8 | #34342F / #2A2A27 | tor pasków (na karcie / na tle) |
| lime | #C6EA4F | #C6EA4F | postęp dnia, główny przycisk, aktywna zakładka, kreska celu, plakietka zmiany wagi |
| onLime | #141414 | #141414 | tekst i ikony na limonce |
| btn / onBtn | #141414 / #FFFFFF | #F2F2EC / #121212 | okrągłe „+”, skaner, wybrany chip, „Nowy produkt” |
| inv / onInv / invMuted | #141414 / #FFFFFF / #B5B5AC | #262624 / #F2F2EC / #A3A39A | ciemne karty: woda, cel w Ustawieniach, tempo w Postępach |
| warn | #C2410C | #F2994A | „Ponad limit”, słupek ponad limit, „Sprawdź wartości” |
| nav / navFg | #141414 / #FFFFFF | #262624 / #F2F2EC | pływający pasek nawigacji |

Limonka nigdy nie jest kolorem tekstu (za słaby kontrast z bielą). Kontrast tekstu z tłem co najmniej 4,5:1 w obu motywach (sprawdzone dla par z tabeli).

---

## 4. Typografia

Google Sans, liczby z `tabular-nums`.

| Styl | Rozmiar / interlinia | Grubość | Użycie |
| --- | --- | --- | --- |
| Hero | 84 / 88 px, odstęp −2 px | 500 | „Zostało” na Dziś |
| Display | 40 / 48 px | 500 | cel w Ustawieniach, ilość w arkuszach, kcal w arkuszu Ilość |
| Headline | 28 / 34 px | 600 | tytuł ekranów głównych (Dziś, Postępy) |
| Title | 22 / 28 px | 600 | tytuł formularzy i arkuszy |
| Number | 18–24 px | 500 | liczby w kartach |
| Body | 16 / 24 px | 400; nagłówki kart 600 | pozycje list |
| Small | 13 / 18 px | 400 | podpisy |
| Label | 14 / 20 px | 500–600 | przyciski, chipy |

---

## 5. Kształty, odstępy, rozmiary

Siatka 4 px, margines ekranu 16 px, odstęp kart 12 px (karty makro 8 px). Zaokrąglenia: karty 22 px, karty makro 18 px, pola 14–18 px, przyciski i chipy pełne. Bez obramowań i cieni (wyjątek: arkusz od dołu ma lekki cień). Górny pasek 80 px (ekrany główne) / 64 px (formularze). Pasek nawigacji: pływający, 64 px, 16 px od krawędzi i 20 px od dołu; treść ma 112 px dolnego odstępu.

---

## 6. Komponenty

| Komponent | Wygląd i zachowanie | Gdzie |
| --- | --- | --- |
| Hero dnia | bez karty: „830” (Hero) + „kcal zostało”; pasek 16 px (lime na track2); pod spodem dwie liczby: Zjedzone · Cel. Przy przekroczeniu: „Ponad limit” w warn, pasek pełny w warn | Dziś |
| Karty makro | trzy obok siebie: liczba, „z 152 g”, pełna nazwa (**Białko, Węglowodany, Tłuszcz**, bez skrótów), pasek 4 px w ink | Dziś |
| Karta wody | ciemna (inv): ikona kropli w lime, „1,5 l z 3,25 l”, przycisk „+ Dodaj” (lime) otwierający arkusz Woda, pasek 6 px w lime | Dziś |
| Karta posiłku | nagłówek: ikona posiłku (`sunrise`, `utensils`, `moon`, `cookie`) bez tła, nazwa (600), „· 425 kcal”, okrągłe „+” w btn; pozycje wcięte pod nazwę: nazwa, pod spodem ilość z jednostką („60 g”), po prawej kalorie **zawsze z jednostką**: „223 kcal” (liczba 500, „kcal” muted). Pusty posiłek: nagłówek z podkreślonym „Kopiuj z wczoraj” | Dziś |
| Plakietka | lime, „−0,8 kg” | zmiana wagi |
| Pole wyszukiwania | pigułka card, lupa, po prawej okrągły skaner w btn | Dodaj, Produkty |
| Chip | card; wybrany btn / onBtn | filtry, porcje, posiłek, ilości wody |
| Przełącznik | chipy w pigułce (raised albo card), wybrany btn | jednostka g / ml |
| Pole | card, bez ramki; błąd/ostrzeżenie: dolna linia 2 px w warn | formularze |
| Pole ilości | 76 px, liczba 40 px, jednostka muted | Ilość, Woda |
| Przycisk główny | lime / onLime, 56 px, pełna szerokość | Dodaj, Zapisz |
| Przycisk drugorzędny | card albo btn, 52 px | Szybki wpis, Nowy produkt, Dodaj ważenie |
| Arkusz | od dołu, bg sheet (biały / #1A1A18), uchwyt, zaokrąglenie 28 px, tło przyciemnione | Ilość, Woda, Szybki wpis |
| Wykres tygodnia | 7 słupków w ink (ponad limit: warn), kreska celu w lime, dzień bez wpisów: krótka kreska track | Postępy |
| Wykres wagi | linia trendu w ink, kropki ważeń w muted, SVG bez biblioteki | Postępy |
| Pasek nawigacji | pływająca ciemna pigułka; aktywna zakładka: lime z ikoną i nazwą, pozostałe same ikony z `aria-label` | ekrany główne |

**Ikony Lucide:** `house`, `chart-line`, `apple`, `settings`, `plus`, `scan-barcode`, `search`, `star`, `droplet`, `sunrise`, `utensils`, `moon`, `cookie`, `x`, `arrow-left`, `chevron-left`, `chevron-right`, `chevron-down`, `triangle-alert`, `trash-2`.

---

## 7. Nawigacja i ekrany

Pasek nawigacji: **Dziś, Postępy, Produkty.** Ustawienia pod ikoną w górnym pasku.

| Ekran | Zawartość |
| --- | --- |
| Dziś | data + „Dziś”, strzałki ‹ ›, ustawienia; hero; karty makro; karta wody; Śniadanie, Obiad, Kolacja, Przekąski. Inny dzień: tytuł to data, „Wróć do dziś” |
| Dodaj | × i nazwa posiłku z ▾ (zmiana posiłku); wyszukiwanie ze skanerem (szuka w produktach, daniach i zestawach); chipy Ostatnie / Ulubione / Dania / Zestawy; lista; na dole „Szybki wpis” (card) i „Nowy” (btn: wybór Produkt / Danie) |
| Ilość (arkusz) | nazwa, marka, kcal/100 g; pole ilości; chipy porcji; kcal i B / W / T na żywo; chipy posiłku; „Dodaj” (przy edycji „Zapisz” i „Usuń”) |
| Szybki wpis (arkusz) | nazwa (opcjonalnie), kcal, B / W / T (opcjonalnie), „Dodaj” |
| Produkt | baner „Z Open Food Facts · sprawdź wartości” (gdy z OFF); nazwa, marka; przełącznik g / ml; **„Wartości na”: chipy 100 g / Porcja / Inna ilość**, przy „Inna ilość” pole ilości (np. 72 g); nagłówek pól zmienia się na „Na 72 g”; kalorie; B / W / T; pod polami podgląd „= 250 kcal na 100 g”; ostrzeżenie „Sprawdź wartości”; porcja (nazwa, ilość; przy „Inna ilość” wypełnia się sama); kod; gwiazdka w pasku; „Zapisz” / „Zapisz i dodaj” |
| Danie | nazwa; lista składników (nazwa, ilość, kcal) z „Dodaj składnik” (to samo wyszukiwanie i skaner co w Dodaj); „Razem surowe: 840 g · 1 274 kcal”; pole **„Masa gotowego dania”** z podpowiedzią „Zważ po przygotowaniu”; wynik w ciemnej karcie (inv): „187 kcal na 100 g” i B / W / T; porcja (nazwa, ilość) z podglądem „1 naleśnik = 135 kcal”; „Zapisz” (lime); w szczegółach dania „Ugotuj jeszcze raz” |
| Woda (arkusz) | „Woda” i „dziś 1,5 l z 3,25 l”; 4 chipy najczęstszych ilości; pole ilości (ostatnio użyta); „Dodaj”; dzisiejsze wpisy z „Zmień” |
| Postępy | tydzień kalendarzowy ‹ › z wykresem, „Zapas / Ponad limit”, średnia, dni z wpisami; waga: trend, plakietka zmiany, wykres 8 tygodni, „Dodaj ważenie”; ciemna karta „Ostatnie 14 dni”: waga i „≈” z bilansu |
| Produkty | wyszukiwanie ze skanerem; chipy Produkty / Dania / Zestawy; lista; „Nowy” (Produkt / Danie) |
| Ustawienia | ciemna karta celu z „Zmień” (lime); Profil, Aktywność; Makro, Woda, Przypomnienia, Motyw, Kopia danych; wersja |
| Kreator | 3 kroki, na końcu cel w ciemnej karcie i „Zaczynam” (lime) |

---

## 8. Wzorce interakcji

- **Zapis** zamyka formularz/arkusz, snackbar „Dodano · Cofnij” na 5 s, krótka wibracja.
- **Edycja wpisu:** dotknięcie pozycji otwiera arkusz z danymi. **Usuwanie:** przesunięcie w lewo albo „Usuń” w arkuszu, potem „Cofnij”.
- **Długie przytrzymanie posiłku:** „Zapisz jako zestaw”, „Kopiuj na dziś” (przy innym dniu).
- **Wstecz Androida:** zamyka arkusz i formularz; z Postępów i Produktów wraca do Dziś; z Dziś zamyka aplikację.
- **Liczby:** przecinek i kropka działają tak samo.
- **Skaner:** natywny ekran aparatu; po odczycie wibracja i od razu arkusz Ilość albo formularz Produkt.

---

## 9. Teksty

Wszystkie w `ui/texts.js`. Krótko, tryb rozkazujący na przyciskach, bez „ok.” i „około” (tylko „≈” przy prognozie z bilansu).

**Słownik:** produkt, danie (własny przepis), składnik, masa gotowego dania, zestaw, wpis, szybki wpis, posiłek (Śniadanie, Obiad, Kolacja, Przekąski), porcja, „Wartości na”, cel, aktywność, zostało, ponad limit, zjedzone, woda, ważenie, trend, zapas, kopia danych.

---

## 10. Dostępność i implementacja

- Prawdziwe `<button>`, `<a>`, `<input>` z `<label>`; przyciski z samą ikoną mają `aria-label`; wykresy mają `role="img"` i opis.
- Kolor nigdy nie jest jedynym nośnikiem informacji (ponad limit: kolor + tekst „Ponad limit”).
- Powiększony font do 130% nie ucina tekstu; `prefers-reduced-motion` wyłącza animacje.
- Struktura plików jak w Kurniku: `styles/tokens.css`, `styles/components.css`, `ui/components.js`, `ui/format.js`, `ui/icons.js`, `ui/texts.js`.

---

## 11. Makiety

Płótno: https://claude.ai/artifact/JFDh2Q9VzK9yCbx6fv86EB — strona **Ekrany**: Dziś (jasny i ciemny), Dodaj do posiłku, Ilość, Produkt z Open Food Facts, Woda, Postępy, Ustawienia. Strona „Archiwum wariantów” zawiera odrzucone kierunki i nie jest wiążąca. Liczby na makietach są zgodne z przykładami testowymi ze specyfikacji funkcjonalnej (cel 2 210).

**Zmiany po makietach (8.12.2026, makiety nie są aktualizowane, obowiązuje ten dokument):** jednostka „kcal” przy pozycjach na Dziś; pełna nazwa „Węglowodany”; przelicznik „Wartości na” w formularzu produktu; nowy ekran Danie; chip „Dania” zamiast „Moje” w Dodaj.
