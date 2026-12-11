# KALORIO — specyfikacja funkcjonalna

Wersja: 1.5 (aplikacja 1.1.1, tylko dla właściciela) · 11.12.2026
Dokument towarzyszący: `KALORIO_specyfikacja_UI_UX.md` (wersja 2.4)
Nazwa: **Kalorio**.

---

## 1. Cel i zasada nadrzędna

Kalorio to prywatna aplikacja na Androida (Capacitor, jak Kurnik i Garaż) dla jednej osoby. Jest prostym dziennikiem jedzenia, wody i wagi. Wzorem jest Caloriator, do tego dochodzi woda.

Aplikacja odpowiada na pytania:

- Ile jeszcze mogę dziś zjeść?
- Ile zjadłem białka, węglowodanów i tłuszczu?
- Ile wypiłem wody?
- Jak wypadam w tym tygodniu względem celu?
- Czy waga idzie w dobrą stronę i czy zgadza się to z bilansem?

**Zasada nadrzędna: szybko i bez funkcji dla funkcji.** Dodanie zjedzonej rzeczy, która już była w dzienniku, zajmuje najwyżej 3 dotknięcia. Wszystko działa offline. Internet jest potrzebny tylko przy sprawdzaniu nowego kodu kreskowego.

**Poza zakresem (wersja 1):** wbudowana baza produktów, wpisywanie treningów (są uwzględnione w poziomie aktywności, 4.1), konta, chmura, synchronizacja, wielu użytkowników, odznaki i serie, „wynik trzymania się planu”, import CSV, plany diet, Health Connect.

Kod pisze AI, właściciel wdraża i testuje. Dlatego specyfikacja podaje wiążące wzory (sekcja 7) i przykłady testowe (sekcja 8).

---

## 2. Technika

Ten sam szkielet co Kurnik (repo `Jakub-009/Kurnik`):

- Capacitor 9, APK budowany przez GitHub Actions (`android.yml`), skrypty `build-web.mjs` i `patch-android.mjs`, sprawdzanie aktualizacji z GitHuba.
- Dane w IndexedDB, kopia do pliku (Filesystem + Share), motyw Auto / Jasny / Ciemny, przycisk wstecz, wibracje.
- Przypomnienia: `@capacitor/local-notifications`, plan układany od nowa po każdym zapisie i otwarciu aplikacji (jak `src/reminders.js` w Kurniku).
- **Nowe:** skaner kodów. Pierwszy wybór to oficjalny `@capacitor/barcode-scanner` (rodzina `@capacitor/*` jak reszta zależności, na Androidzie z biblioteką ML Kit). Przed startem trzeba sprawdzić, czy jest wydanie zgodne z Capacitor 9. Zapasowo `@capacitor-mlkit/barcode-scanning` (Capawesome). Formaty: EAN-13, EAN-8, UPC-A, UPC-E.
- Zapytania do Open Food Facts przez `CapacitorHttp`, żeby ustawić własny nagłówek `User-Agent`.

---

## 3. Zasady danych

1. **Wpisy zamiast liczników.** Każde zjedzenie, szklanka wody i ważenie to osobny wpis z datą. Sumy są z nich liczone.
2. **Wpis zamraża wartości.** Wpis jedzenia zapisuje kopię wartości odżywczych produktu z chwili dodania. Późniejsza zmiana produktu nie zmienia przeszłych dni.
3. **Dzień bez wpisów jedzenia to „brak danych”, nie 0 kcal.** Taki dzień nie wchodzi do bilansu ani średnich.
4. **Błędny wpis poprawia się edycją.** Zapis i usunięcie można cofnąć („Cofnij” w snackbarze).
5. **Prognoza zawsze wygląda jak prognoza:** znak „≈”.
6. **Jednostki w zapisie:** ilości w gramach lub mililitrach (liczba z częścią dziesiętną), wartości odżywcze na 100 g / 100 ml, kalorie w kcal, woda w ml, waga w kg z dokładnością do 0,1.
7. **Zaokrąglanie tylko przy wyświetlaniu.** Sumy liczy się z wartości niezaokrąglonych.
8. **Dzień zaczyna się o północy** według strefy czasowej telefonu. Wpis ma datę dnia, do którego go dodano (można dopisać wczoraj).

---

## 4. Moduły

### 4.1. Profil i cel

Kreator przy pierwszym uruchomieniu (3 kroki), później zmiana w Ustawieniach:

1. **O Tobie:** płeć, data urodzenia, wzrost (cm), waga (kg). Waga z kreatora staje się pierwszym ważeniem.
2. **Aktywność (razem z treningami):** Mała (praca siedząca, bez treningów) / Lekka (treningi 1–3 razy w tygodniu) / Umiarkowana (treningi 3–5 razy w tygodniu) / Duża (treningi prawie codziennie albo praca fizyczna). Przy wyborze podpowiedź: w razie wątpliwości wybierz niższą.
3. **Plan:** Chudnę / Utrzymuję / Tyję, tempo 0,25 / 0,5 / 0,75 kg na tydzień (przy „Utrzymuję” bez tempa).

Wynik: zapotrzebowanie i cel dzienny (wzory w 7.1). Cel można nadpisać ręcznie. Wtedy pokazuje się „Cel ustawiony ręcznie” i „Przywróć wyliczony”.

Cel aktualizuje się sam po nowym ważeniu i w dniu urodzin (zmiana wieku). Ręcznie ustawiony cel się nie zmienia.

### 4.2. Produkty

- Pola: nazwa, marka (opcjonalnie), jednostka (g albo ml), na 100 g / 100 ml: kcal, białko, węglowodany, tłuszcz; porcja (opcjonalnie: nazwa, np. „kromka”, i ile g/ml); kod kreskowy (opcjonalnie); ulubiony (gwiazdka); źródło (Własny / Open Food Facts).
- **Przelicznik „Wartości na”:** wartości wpisuje się dla 100 g, dla 1 porcji albo dla dowolnej ilości (np. „naleśnik 72 g: 180 kcal”). Aplikacja zapisuje je przeliczone na 100 g (7.8), a podaną ilość proponuje jako porcję („1 naleśnik = 72 g”). W bazie zawsze są wartości na 100 g / 100 ml.
- Kcal wymagane. Makro opcjonalne (puste = brak danych, nie 0).
- Gdy kcal i makro są wpisane, a kcal różni się od 4 × B + 4 × W + 9 × T o więcej niż 25%, pod polami pojawia się podpowiedź „Sprawdź wartości”. Nie blokuje zapisu (błonnik, alkohol i poliole dają prawdziwe różnice).
- Usunięcie produktu nie usuwa wpisów w dzienniku (mają kopię wartości).
- Wyszukiwanie bez wielkości liter i bez polskich znaków („zolty” znajdzie „żółty”), po nazwie i marce.

### 4.3. Dania (własne przepisy)

Na dania robione samemu, dla których nie znasz wartości.

- Pola: nazwa, składniki (produkt z bazy + ilość surowa), **masa gotowego dania** (zważona po przygotowaniu, opcjonalnie), porcja (opcjonalnie: nazwa i **„Ile sztuk wychodzi”** albo waga porcji), ulubione.
- **Ilość składnika w gramach albo w sztukach**, gdy produkt ma porcję (kromka, plaster): przycisk jednostki przy polu przełącza „g” ↔ „szt.”. Sztuki × waga porcji = gramy do obliczeń. Przy przejściu na sztuki ilość zaokrągla się do połówek. Produkt z porcją dochodzi do dania w sztukach (1 szt.), chyba że ostatnio był wpisany w gramach.
- **Danie w sztukach** (kanapki, kotlety, pierogi): „Ile sztuk wychodzi” = N → waga porcji = masa dania / N, liczona od nowa przy każdym zapisie. Kanapka nic nie traci, więc bez ważenia gotowego dania wynik jest dokładny.
- Wartości na 100 g gotowego dania liczy aplikacja (7.8). Bez masy gotowego dania liczy od sumy mas surowych składników i pokazuje „Zważ gotowe danie, będzie dokładniej”: woda odparowuje albo wsiąka, więc różnica bywa duża (przykład 22 w sekcji 8: ok. 24%).
- Danie działa w dzienniku jak produkt: jeden wpis z ilością, np. 72 g albo „2 × kanapka · 176 g”.
- Składnik, którego nie ma w bazie, dodaje się z poziomu dania (wyszukiwanie, skaner, nowy produkt).
- Zmiana dania (składników, masy) nie zmienia przeszłych wpisów (zasada 3.2), także tych w sztukach: wpis pamięta swoją wagę sztuki. „Ugotuj ponownie”: to samo danie z wyczyszczoną masą gotowego dania. **„Duplikuj”**: kopia jako nowe danie („– kopia”), np. kanapka z serem z kanapki z szynką.

### 4.4. Zestawy

Kilka produktów jedzonych razem, np. „Moje śniadanie”: nazwa i lista pozycji (produkt + ilość). Dodanie zestawu tworzy **osobne wpisy** z bieżącą godziną dla każdej pozycji, więc każdą można potem poprawić. Ilości jak w daniu: w gramach albo w sztukach. Zestaw można utworzyć w Produktach albo z wpisów dnia (menu „⋯” listy Posiłki → „Zapisz jako zestaw”; szybkie wpisy są pomijane).

Różnica: **danie** to jedna rzecz z przepisu, którą je się na wagę (naleśniki, gulasz); **zestaw** to kilka osobnych rzeczy jedzonych razem (owsianka + skyr + banan).

### 4.5. Dziennik jedzenia

- **Od wersji 1.1 nie ma stałych posiłków.** Dzień to jedna lista „Posiłki” ułożona według **godziny** wpisu (w tygodniu i w weekend je się inaczej, więc sztywny podział nie pasował).
- Wpis z produktu: produkt (kopia wartości), ilość, godzina, dzień.
- **Szybki wpis:** nazwa (opcjonalnie), kcal, makro opcjonalnie, godzina. Na jedzenie bez wagi, np. w restauracji.
- Godzina: przy nowym wpisie na dziś bieżąca („teraz”), zawsze do zmiany (np. śniadanie wpisane w południe).
- Ilość: gdy produkt ma porcję, przełącznik **Gramy / Sztuki** (domyślnie jak przy ostatnim wpisie produktu; danie w sztukach – Sztuki). W sztukach chipy „½ / 1 / 2 / 3 szt.”, wpis pamięta liczbę sztuk i nazwę porcji („2 × kanapka · 176 g”). W gramach pole liczby oraz chipy porcji i „100 g”. Przy porcji bez nazwy: „½ porcji / 1 porcja · 150 g / 2 porcje”; przy własnej nazwie: „½ · 75 g / 1 kubek · 150 g / 2 × · 300 g” (dowolnej nazwy nie da się poprawnie odmienić). Kalorie i makro przeliczają się przy każdej zmianie.
- **„Kopiuj dzień” / „Kopiuj z innego dnia”** (nad listą): wybór jednego z wcześniejszych dni z wpisami (do 10 dni, najdalej 60 dni wstecz, z sumą kcal); wszystkie jego wpisy dochodzą do oglądanego dnia z tymi samymi godzinami.
- Menu „⋯” listy (gdy są wpisy): „Zapisz jako zestaw”, „Kopiuj na dziś” (na innym dniu), „Usuń wszystkie wpisy z dnia” (z potwierdzeniem i „Cofnij”).
- **Migracja z 1.0:** wpis bez godziny dostaje godzinę dodania, jeśli dodano go tego samego dnia, a inaczej typową godzinę posiłku (śniadanie 8:00, przekąski 16:00, obiad 13:00, kolacja 18:00). Stare kopie danych wczytują się tak samo.

### 4.6. Skaner kodów

1. Skanowanie z ekranu „Dodaj” (ikona przy polu wyszukiwania).
2. Kod jest najpierw szukany w **moich produktach**. Jeśli jest, od razu otwiera się wybór ilości.
3. Jeśli nie ma, zapytanie do Open Food Facts (7.6). Gdy produkt się znajdzie, otwiera się formularz produktu z wypełnionymi polami do sprawdzenia, potem „Zapisz i dodaj”.
4. Gdy produktu nie ma w Open Food Facts albo brakuje kcal: pusty formularz z wpisanym kodem. Gdy nie ma internetu: komunikat i ten sam formularz.
5. Raz zapisany produkt już zawsze jest w moich produktach. Ponowne skanowanie nie wymaga internetu.

### 4.7. Woda

- Wpis: ilość ml, godzina. Bez stałej porcji (pije się różnie). „+” przy wodzie otwiera arkusz: 4 chipy z najczęściej wpisywanymi ilościami z ostatnich 30 dni (na start 200 / 330 / 500 / 750 ml), pole liczby z ostatnio użytą ilością, „Dodaj”, a pod spodem dzisiejsze wpisy do poprawy.
- Cel dzienny wody (7.4), zmienialny ręcznie.
- Jedzenie i napoje z dziennika nie liczą się do wody.

### 4.8. Treningi

Treningów się nie wpisuje. Fitify i tak trzyma ich historię, a kalorie spalone na treningach są w poziomie aktywności (4.1). Dzięki temu nie ma ryzyka podwójnego liczenia ani zawyżonych szacunków z aplikacji treningowej.

### 4.9. Waga

- Wpis: waga (kg, 0,1), dzień. Jedno ważenie na dzień; kolejne w tym samym dniu zastępuje poprzednie.
- Trend i tempo (7.5).

### 4.10. Przypomnienia

| Przypomnienie | Domyślnie | Kiedy |
| --- | --- | --- |
| Jedzenie | wł., od 9:00 do 21:00, po 4 h bez wpisu | dziś: co 4 h od późniejszego z: początku okna, ostatniego wpisu (godzina jedzenia albo dodania); kolejne dni: 13:00, 17:00, 21:00. Treść: „Od 4 godzin nic nie wpisano.” Okno i liczba godzin (2–6) do zmiany |
| Woda | wł., co 2 h od 10:00 do 20:00 | pomijane, gdy cel wody na dziś osiągnięty. Dziś z aktualnym stanem: „Pora na wodę – dziś 1,3 l z 3,5 l.” |
| Ważenie | wł., poniedziałek 7:30 | gdy w tym tygodniu nie ma ważenia |
| Kopia danych | wł., co 30 dni | jak w Kurniku |

Plan na 14 dni do przodu, układany od nowa po każdym zapisie i otwarciu aplikacji. Warunki („ostatni wpis”, „cel osiągnięty”) sprawdza się dla dnia dzisiejszego; przyszłe dni planuje się bez warunku. Dotknięcie powiadomienia otwiera odpowiedni ekran (Dodaj posiłek, Woda, Ważenie, Kopia danych).

### 4.11. Ustawienia

Profil i cel; cele makro; woda (cel); przypomnienia; motyw; kopia danych; wersja.

---

## 5. Ekrany (skrót, szczegóły w specyfikacji UI)

**Dziś** · **Postępy** · **Produkty** w pasku nawigacji, Ustawienia pod ikoną w górnym pasku. Do tego: Dodaj (wybór produktu), Ilość, Szybki wpis, Produkt (formularz), Danie, Zestaw, Woda, Ważenie, Kreator.

---

## 6. Dane i kopia

Magazyny IndexedDB: `settings`, `products` (produkty i dania; danie ma `ingredients` i `cookedMass`), `sets`, `food` (wpisy jedzenia), `water`, `workouts`, `weights`. Każdy rekord ma `id`, `createdAt`, `updatedAt`; usunięty rekord dostaje `deletedAt` (pozwala na „Cofnij” i porządek w kopii).

Kopia danych: jeden plik JSON z numerem wersji schematu, eksport przez Share, import z pliku z pytaniem o zastąpienie danych. Migracje schematu jak w Kurniku (`migrate.js`).

---

## 7. Wzory (wiążące)

### 7.1. Zapotrzebowanie i cel

- **Przemiana podstawowa (BMR), wzór Mifflina-St Jeora:**
  `BMR = 10 × waga + 6,25 × wzrost − 5 × wiek + s`, gdzie `s = +5` (mężczyzna), `s = −161` (kobieta). Waga w kg (ostatnie ważenie), wzrost w cm, wiek w pełnych latach.
- **Mnożnik aktywności (standardowe wartości do wzoru Mifflina-St Jeora):** Mała 1,2 · Lekka 1,375 · Umiarkowana 1,55 · Duża 1,725.
  To przybliżenia, a ludzie zwykle zawyżają swoją aktywność. Po kilku tygodniach porównanie trendu wagi z bilansem (7.5) pokaże, czy poziom trzeba zmienić.
- **Zapotrzebowanie** `TDEE = round10(BMR × mnożnik)` (zaokrąglenie do 10 kcal).
- **Zmiana dzienna** `Δ = round10(7700 × tempo / 7)`; ujemna przy chudnięciu, dodatnia przy tyciu, 0 przy utrzymaniu. 7700 kcal ≈ 1 kg tkanki to przybliżenie.
- **Cel** `cel = max(TDEE + Δ, minimum)`, minimum 1500 kcal (mężczyzna) / 1200 kcal (kobieta). Gdy minimum podnosi cel, przy celu widać „Najniższy bezpieczny cel”.

### 7.2. Dzień

- Wpis z produktu: `kcal = kcal100 × ilość / 100`; tak samo B, W, T.
- `zjedzone = Σ kcal` wpisów dnia (z szybkimi wpisami).
- `zostało = cel − zjedzone`; gdy ujemne, ekran pokazuje „Ponad limit: X kcal”.
- Cel dnia to cel obowiązujący w tym dniu (zapisany przy dniu, żeby zmiana celu nie przeliczała przeszłości).
- Porcje: ½ porcji = porcja × 0,5; 2 porcje = porcja × 2.

### 7.3. Makro

- Cele (Ustawienia): białko w g/kg masy ciała (domyślnie 1,6), tłuszcz w % celu (domyślnie 30%), węglowodany reszta.
- `białko g = round(1,6 × waga)`; `tłuszcz g = round(cel × 0,30 / 9)`; `węglowodany g = round((cel − białko g × 4 − tłuszcz g × 9) / 4)`.
- Suma makro dnia pomija wpisy bez danych makro. Gdy jakiś wpis dnia nie ma makro, przy makro widać „bez 2 wpisów”.

### 7.4. Woda

- Cel domyślny `round250(35 ml × waga)` (zaokrąglenie do 250 ml), zmienialny ręcznie (wtedy nie aktualizuje się z wagą).
- `wypite = Σ ml` wpisów dnia.

### 7.5. Tydzień, trend i tempo

- **Tydzień:** poniedziałek–niedziela.
- **Zapas tygodnia** `= Σ (cel dnia − zjedzone)` tylko dla **zakończonych** dni z wpisami jedzenia (bez dzisiaj, bo niedokończony dzień zawyżałby zapas). Dodatni: „Zapas X kcal”; ujemny: „Ponad limit X kcal”.
- **Średnia** `= Σ zjedzone / liczba dni z wpisami`.
- **Trend wagi** na dzień d: średnia ważeń z dni d−6…d. Brak ważeń w tym oknie = brak trendu.
- **Tempo z wagi (14 dni):** `trend(dziś) − trend(dziś − 14)`, w kg; pokazywane tylko, gdy oba trendy istnieją.
- **Tempo z bilansu (14 dni):** `≈ − Σ (TDEE − zjedzone) / 7700` z dni z wpisami w ostatnich 14 dniach (TDEE z danego dnia). Znak: deficyt daje spadek.
- Ekran Postępy pokazuje obie liczby obok siebie. Duża i trwała różnica (np. przez 4 tygodnie) oznacza, że poziom aktywności trzeba poprawić. Aplikacja tylko to pokazuje, niczego sama nie zmienia.

### 7.6. Open Food Facts

- Zapytanie: `GET https://world.openfoodfacts.org/api/v2/product/{kod}?fields=code,product_name,product_name_pl,brands,quantity,serving_quantity,serving_size,nutriments` (adres do potwierdzenia przy budowie w aktualnej dokumentacji API).
- Nagłówek `User-Agent: Kalorio/{wersja} ({e-mail właściciela})`. Limit API: 15 zapytań na minutę, dla jednej osoby bez znaczenia.
- Mapowanie: nazwa = `product_name_pl` albo `product_name`; marka = pierwsza z `brands`; kcal100 = `nutriments["energy-kcal_100g"]`, a gdy go brak, `nutriments["energy-kj_100g"] / 4,184`; B = `proteins_100g`, W = `carbohydrates_100g`, T = `fat_100g`; porcja = `serving_quantity` (g), nazwa porcji z `serving_size`.
- Jednostka: ml, gdy `quantity` kończy się na „ml” albo „l”; inaczej g.
- Wartości z Open Food Facts to dane wpisywane przez ludzi, więc formularz zawsze pokazuje je do sprawdzenia przed zapisem.

### 7.7. Formaty

- kcal: liczby całkowite (`Math.round` przy wyświetlaniu), spacja w tysiącach: „2 210 kcal”.
- Makro: suma dnia w całych gramach; wartości produktu na 100 g z jednym miejscem po przecinku bez zbędnych zer („11 g”, „3,5 g”).
- Ilości: do 0,1 g bez zbędnych zer.
- Woda: poniżej 1 l w ml („750 ml”), od 1 l w litrach („1,5 l”, „3,25 l”).
- Waga: „94,2 kg”.
- Formatowanie tylko przez `Intl.NumberFormat('pl-PL')` i `Intl.DateTimeFormat('pl-PL')`.

### 7.8. Przelicznik i dania

- **Przelicznik:** dla wartości podanych na ilość `q` (g/ml): `v100 = v × 100 / q` dla kcal, B, W, T. Ilość `q` > 0, wymagana.
- **Danie:** `Σ` = suma wartości składników (każdy: `v100 × ilość / 100`); `masa = masa gotowego dania` albo, gdy brak, `Σ mas surowych składników`; wartości dania na 100 g: `Σ × 100 / masa`.
- Wartości dania liczy się od nowa przy każdej zmianie składników lub masy; przy wpisie do dziennika zamrażane jak każdy produkt.
- Makro dania: składnik bez danych makro sprawia, że dane makro dania są niepełne („bez 1 składnika”), tak jak w sumie dnia (7.3).

---

## 8. Przykłady testowe

Profil przykładowy: mężczyzna, 35 lat, 196 cm, 95 kg, aktywność Lekka (1,375), Chudnę 0,5 kg/tydz.

| # | Sprawdzane | Dane | Wynik |
| --- | --- | --- | --- |
| 1 | BMR | 10 × 95 + 6,25 × 196 − 5 × 35 + 5 | 2005 |
| 2 | TDEE | round10(2005 × 1,375 = 2756,9) | 2760 |
| 3 | Zmiana dzienna | round10(7700 × 0,5 / 7 = 550) | −550 |
| 4 | Cel | max(2760 − 550, 1500) | 2210 |
| 5 | Minimum | kobieta 30 lat, 160 cm, 55 kg, 1,2, −0,75 kg: BMR 1239, TDEE 1490, Δ −830 → 660 | 1200 i „Najniższy bezpieczny cel” |
| 6 | Wpis | skyr 150 g, 63 kcal / 11 g B / 4 g W / 0 g T na 100 g | 94,5 kcal → „95 kcal”, B 16,5 g, W 6 g, T 0 g |
| 7 | Suma bez zaokrągleń | 3 wpisy po 94,5 kcal | 283,5 → „284 kcal” (nie 285) |
| 8 | Cel po ważeniu | nowa waga 93 kg: BMR 1985, TDEE round10(2729,4) | 2730, cel 2180 |
| 9 | Zostało | zjedzone 1700, cel 2210 | „Zostało 510 kcal” |
| 10 | Ponad limit | zjedzone 2300, cel 2210 | „Ponad limit: 90 kcal” |
| 11 | Makro | cel 2210, waga 95 | B 152 g, T 74 g, W 234 g |
| 12 | Woda | 35 × 95 = 3325 | 3250 ml → „3,25 l” |
| 13 | kJ → kcal | energy-kj_100g = 1046, brak kcal | 250 kcal |
| 14 | Podpowiedź | kcal 100, B 20, W 20, T 10 (4·20+4·20+9·10 = 250) | „Sprawdź wartości” |
| 15 | Dzień bez wpisów | tydzień: 5 dni z wpisami, 2 puste | bilans i średnia z 5 dni, puste dni jako „brak” |
| 16 | Zapas tygodnia | cel 2210 przez 5 dni; zjedzone 2000, 1900, 1700, 2300, 1800 | zapas 1350 kcal, średnia 1940 kcal |
| 17 | Tempo z bilansu | 14 dni po (TDEE 2760 − zjedzone 2210) | ≈ −1,0 kg |
| 18 | Trend | ważenia 95,0 / 94,6 / 94,8 w ostatnich 7 dniach | trend 94,8 kg |
| 19 | Zamrożenie | zmiana kcal produktu po dodaniu wpisu | stary wpis bez zmian |
| 20 | Kopiuj z innego dnia | dziś 8.12; wpisy 6.12 (2) i 4.12 (1) | lista: 6.12 (317,7 kcal), 4.12; dziś się nie liczy |
| 21 | Przelicznik | naleśnik 72 g: 180 kcal, B 5,4 g | 250 kcal/100 g, B 7,5 g/100 g, porcja 72 g |
| 22 | Danie | mąka 200 g (340 kcal; B 10, W 71, T 1,2), mleko 2% 500 ml (50; 3,4 / 4,8 / 2), jajka 120 g (139; 12,5 / 0,7 / 9,7), olej 20 g (884; 0 / 0 / 100); masa gotowa 680 g | razem 1273,6 kcal → 187,3 kcal/100 g (B 7,6, W 24,5, T 6,5); naleśnik 72 g → „135 kcal”. Bez masy gotowej (840 g surowe): 151,6 kcal/100 g → 72 g „109 kcal” |
| 23 | Zamrożenie dania | zmiana masy dania po wpisie | stary wpis bez zmian |
| 24 | Godzina starego wpisu | obiad z 7.12 dodany 8.12 o 7:45; ten sam wpis dodany 8.12 dla 8.12 | 13:00; 07:45 |
| 25 | Lista dnia | wpisy 13:30 i 08:10 | kolejność 08:10, 13:30 |
| 26 | Przypomnienie o jedzeniu | okno 9–21, 4 h; ostatni wpis 14:20 / brak / 20:00 | 18:20 / 13:00, 17:00, 21:00 / brak |
| 27 | Plan na dziś | wpis o 12:00 dodany 12:05, teraz 12:30 | pierwsze przypomnienie 16:05, jutro 3 przypomnienia |
| 28 | Danie w sztukach | chleb 100 g (250 kcal), masło 16 g (740), szynka 60 g (110); 2 sztuki | 434,4 kcal, 176 g, 1 kanapka = 88 g = 217 kcal; wpis „2 × kanapka” = 434 kcal |
| 29 | Sztuki z gramów | 120 g przy porcji 88 g; 10 g | 1,5 szt.; 0,5 szt. |
