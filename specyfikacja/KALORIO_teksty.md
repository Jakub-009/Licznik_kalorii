# KALORIO — teksty w aplikacji (wersja 1.1, wdrożone w 1.1.0)

> **Nieaktualne od wersji 1.3.0.** Wersja 1.2 wróciła do posiłków, a 1.3.0 wdrożyła audyt tekstów (15.12.2026). Aktualne brzmienie: dokument „Kalorio – teksty aplikacji (tłumaczenia)” i arkusz „Kalorio_redakcja_tekstow.xlsx”. Ten plik zostaje jako historia ustaleń z 1.1.

Lista wszystkich tekstów, które się zmieniają (po uwagach z 9.12), w formie „jest → będzie”. Teksty, których tu nie ma, zostają bez zmian.
Wdrożone w wersji 1.1.0 (teksty są w `ui/texts.js` i w plikach ekranów). Odstępstwa od tej listy są opisane w uwagach przy danym wierszu.

## Zasady

1. **Aplikacja nie mówi o sobie.** Bez „liczę”, „zapytam”, „policzę”.
2. **Etykieta mówi, czego dotyczy liczba.** „Zjedzone dziś”, nie „Zjedzone”.
3. **Pełne nazwy.** Białko, węglowodany, tłuszcz. Skróty B / W / T tylko tam, gdzie nie ma miejsca (podgląd w jednej linii).
4. **Podpowiedź tylko tam, gdzie bez niej można się pomylić.** Najwyżej jedno krótkie zdanie. Bez podtytułów-zapychaczy.
5. **Komunikat: co się stało i co zrobić.** Bez pytajników i bez „Spróbuj jeszcze raz”, jeśli nie wiadomo, czy pomoże.
6. **Przyciski:** „Dodaj” przy nowym wpisie, „Zapisz” przy zmianie, „Usuń” przy usuwaniu. Zawsze czasownik.
7. **Liczby zawsze z jednostką** (kcal, g, ml, l, kg).

---

## Dziś

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| wtorek, 8 grudnia (nad „Dziś”) | — | usunięte: datę pokazuje pasek dni. Tytuł: „Dziś”, „Wczoraj” albo nazwa dnia, np. „Poniedziałek” |
| kcal zostało | kcal zostało | bez zmian |
| kcal ponad cel + „Ponad limit” nad liczbą | kcal ponad cel | jedna informacja zamiast dwóch |
| Zjedzone + 1 538 | Ilość kalorii dzisiaj + 1 538 kcal | inny dzień: „Ilość kalorii” |
| Cel + 2 080 | Docelowe zapotrzebowanie + 2 080 kcal | nie „Dzienne zapotrzebowanie”: to cel po odjęciu deficytu, a nie zapotrzebowanie |
| Makro bez 1 wpisu (brak danych) | 1 wpis bez makroskładników | liczba odmieniana: 2 wpisy, 5 wpisów |
| 92 / z 165 g (kafelki makro) | 92 g / z 165 g | jednostka przy obu liczbach |
| Śniadanie / Obiad / Kolacja / Przekąski | Posiłki | jedna lista; bez sumy kcal, bo jest wyżej |
| Kopiuj z wczoraj | Kopiuj dzień (gdy są wpisy) / Kopiuj z innego dnia (pusty dzień) | oba otwierają wybór wcześniejszego dnia („Wczoraj · 1 840 kcal”, „Poniedziałek, 7 grudnia · 2 010 kcal”); wpisy dochodzą do oglądanego dnia |
| (przytrzymanie posiłku) | ⋯ → Zapisz jako zestaw / Kopiuj na dziś / Usuń wszystkie wpisy z dnia | menu listy Posiłki |
| Szybki wpis (pod nazwą wpisu) | Szybki wpis | bez zmian |
| Wróć do dziś | Dziś | mniejszy przycisk przy pasku dni |
| (brak wpisów) | przycisk „+ Dodaj posiłek” w pustej karcie | bez zdania – przycisk wystarczy |

## Pasek dni (nowy)

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| — | Pn Wt Śr Cz Pt So Nd | kropka pod dniem = są wpisy |
| — | Poprzedni tydzień / Następny tydzień | tylko dla czytnika ekranu |

## Woda

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| 1,5 l z 3,25 l | 1,5 l z 3,25 l | bez zmian |
| Woda (tytuł arkusza) | Woda | |
| dziś 1,5 l z 3,25 l | Dziś 1,5 l z 3,25 l | wielka litera |
| Dziś (nad listą wpisów wody w arkuszu) | — | usunięte: lista dzisiejszych wpisów jest oczywista bez nagłówka |
| Zmień | Zmień | |
| Mililitry (0 usuwa wpis) | Ilość w ml. Wpisz 0, aby usunąć wpis. | |
| Wpisz ilość od 1 do 5000 ml. | Wpisz od 1 do 5000 ml. | |
| Dodano 330 ml | Dodano 330 ml wody | |

## Dodaj (wybór produktu)

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Śniadanie ▾ (tytuł) | Dodaj posiłek | |
| Szukaj produktu | Szukaj produktu lub dania | |
| Ostatnie / Ulubione / Dania / Zestawy | bez zmian | |
| ostatnio 150 g | ostatnio 150 g | |
| kcal/100 g | kcal w 100 g | czytelniej |
| Zeskanuj kod albo dodaj pierwszy produkt. | Nie ma jeszcze produktów. Zeskanuj kod albo dodaj nowy. | |
| Gwiazdką w produkcie dodasz go do ulubionych. | Brak ulubionych. Zaznacz gwiazdkę w produkcie. | |
| Nie ma dań. Danie to własny przepis: składniki i masa po przygotowaniu. | Brak dań. Danie to własny przepis liczony ze składników. | |
| Nie ma zestawów. Zapiszesz je z posiłku w Dziś: przytrzymaj nazwę posiłku. | Brak zestawów. Zestaw to kilka produktów dodawanych razem. | sposób tworzenia w punkcie Zestaw |
| Nic nie znaleziono. Zeskanuj kod albo dodaj nowy produkt. | Nic nie znaleziono. Zeskanuj kod albo dodaj nowy produkt. | bez zmian |
| Szybki wpis | Szybki wpis | bez zmian |
| Nowy | Nowy | |
| Nowy → Produkt / Danie (własny przepis) | Nowy produkt / Nowe danie | |

## Ilość (arkusz)

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Piątnica · 63 kcal/100 g | Piątnica · 63 kcal w 100 g | |
| ½ porcji / 1 porcja · 150 g / 2 porcje | ½ · 75 g / 1 kubek · 150 g / 2 × · 300 g | **odstępstwo:** dowolnej nazwy („naleśnik”, „plaster”) nie da się poprawnie odmienić, więc przy własnej nazwie liczba stoi przed gramami; bez nazwy zostaje „½ porcji / 2 porcje” |
| Posiłek + chipy | Godzina · teraz 16:42 | wersja 1.1 |
| Wpisz ilość większą od zera. | Wpisz ilość większą od 0. | |
| Wpisz ilość (podgląd) | — | podgląd pokazuje 0 kcal |
| (brak) | przeciągnij w dół, aby zamknąć | tylko przy pierwszym otwarciu arkusza |

## Szybki wpis

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Szybki wpis | Szybki wpis | tytuł bez zmian |
| Same kalorie, gdy nie da się zważyć (np. restauracja). | Gdy nie da się zważyć, np. w restauracji. | |
| Nazwa (opcjonalnie) | Co to było | opcjonalne pole |
| Białko g / Węglowodany g / Tłuszcz g | Białko (g) / Węglowodany (g) / Tłuszcz (g) | |
| Posiłek | Godzina | wersja 1.1 |

## Produkt

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Nowy produkt / Produkt | Nowy produkt / Edytuj produkt | |
| Z Open Food Facts · sprawdź wartości | Dane z Open Food Facts. Sprawdź je z etykietą. | |
| Kodu nie ma w Open Food Facts. Wpisz wartości z etykiety. | Tego kodu nie ma w Open Food Facts. Wpisz wartości z etykiety. | |
| Brak internetu. Wpisz wartości z etykiety. | Brak internetu – wpisz wartości z etykiety. | |
| Marka (opcjonalnie) | Marka | „opcjonalnie” tylko przy polach, które wyglądają na wymagane |
| Wartości na: 100 g / Porcję / Inną ilość | Wartości podane na: 100 g / porcję / inną ilość | |
| Ilość, dla której znasz wartości | Na ile gramów są te wartości | |
| Na 100 g / Na 72 g / Wpisz ilość | W 100 g / W 72 g / Najpierw wpisz ilość | |
| Na porcję – wpisz jej wielkość niżej | W porcji – wpisz niżej, ile waży porcja | |
| Kalorie | Kalorie (kcal) | |
| Białko g / Węglowodany g / Tłuszcz g | Białko (g) / Węglowodany (g) / Tłuszcz (g) | |
| = 250 kcal na 100 g · B 7,5 · W 34,7 · T 8,3 | W 100 g: 250 kcal · B 7,5 g · W 34,7 g · T 8,3 g | jedyne miejsce ze skrótami |
| Sprawdź wartości: z makro wychodzi 43 kcal | Wartości się nie zgadzają: z makroskładników wychodzi 43 kcal. | |
| Porcja (opcjonalnie) | Porcja | z podpowiedzią w polu |
| Nazwa porcji / Ile | Nazwa porcji (np. kubek) / Waga porcji (g) | |
| Kod kreskowy (opcjonalnie) | Kod kreskowy | |
| Zapisz i dodaj | Zapisz i dodaj | |
| Usuń produkt | Usuń produkt | |
| Usunąć produkt? Wpisy w dzienniku zostaną (mają własną kopię wartości). | Usunąć produkt? Wcześniejsze wpisy w dzienniku zostaną. | |
| Wpisz nazwę / Wpisz kalorie / Wpisz ilość | bez zmian | |

## Danie

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Nowe danie / Danie | Nowe danie / Edytuj danie | |
| Nazwa dania (np. Naleśniki) | bez zmian | |
| Składniki (surowe) | Składniki przed gotowaniem | |
| Dodaj składnik | bez zmian | |
| Nie ma składników. | Dodaj składniki, aby policzyć danie. | |
| Razem surowe: 840 g · 1 274 kcal | Razem: 840 g · 1 274 kcal | |
| Masa gotowego dania (g) | Waga po ugotowaniu (g) | |
| zważ po przygotowaniu | np. 680 | podpowiedź w polu |
| Zważ gotowe danie, będzie dokładniej. Bez tego liczę od masy surowych składników. | Bez wagi po ugotowaniu wynik jest przybliżony – woda odparowuje albo wsiąka. | |
| Dodaj składniki, a aplikacja policzy wartości na 100 g. | Wynik pojawi się po dodaniu składników. | |
| Na 100 g gotowego dania | W 100 g dania | |
| Makro niepełne (brak danych w składniku) | Makroskładniki niepełne – brak danych w 1 składniku | |
| naleśnik 72 g = 135 kcal | 1 naleśnik (72 g) = 135 kcal | |
| Ugotuj jeszcze raz | Ugotuj ponownie | |
| Dodaj co najmniej jeden składnik. | Dodaj co najmniej 1 składnik. | |

## Zestaw

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Zestaw to kilka rzeczy jedzonych razem. Dodaje się jako osobne wpisy. | Kilka produktów dodawanych jednym dotknięciem, każdy jako osobny wpis. | |
| Dodaj pozycję | Dodaj produkt | |
| Razem 425 kcal | Razem: 425 kcal | |
| Zapisz jako zestaw (menu posiłku) | Zapisz jako zestaw – w menu „⋯” listy Jedzenie | posiłków już nie ma |

## Postępy

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Tydzień i waga (nad tytułem) | — | usunięte |
| Postępy | Postępy | większy tytuł (28 px) |
| Zapas kcal / Ponad limit kcal | Poniżej celu / Powyżej celu (kcal) | „zapas” był niejasny |
| Średnio kcal | Średnio dziennie (kcal) | |
| Dni z wpisami | Dni z wpisami | |
| Podsumowanie pojawi się po pierwszym zakończonym dniu tygodnia. | Podsumowanie od jutra – liczą się tylko zakończone dni. | |
| Trend · ostatnie ważenie 94,2 kg | Średnia z 7 dni · ostatnie ważenie 94,2 kg | „trend” zastąpiony opisem |
| Nie ma jeszcze ważeń. | Brak ważeń. | |
| Dodaj ważenie | bez zmian | |
| Ostatnie 14 dni / Waga (trend) / Z bilansu | Ostatnie 14 dni / Zmiana wagi / Wynika z kalorii | |

## Ważenie

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Najlepiej rano, przed jedzeniem. | Najlepiej rano, przed śniadaniem. | |
| Dzisiejsze ważenie – zapis je zastąpi. | Dzisiejsze ważenie zostanie zastąpione. | |
| Ostatnie ważenia | bez zmian | |
| Zostaw co najmniej jedno ważenie – od niego liczy się cel. | Nie można usunąć jedynego ważenia – cel jest liczony z wagi. | |
| Wpisz wagę od 30 do 300 kg. | bez zmian | |

## Produkty

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Twoja baza (nad tytułem) | — | usunięte |
| Szukaj | Szukaj | |
| Nie ma jeszcze produktów. Zeskanuj kod albo dodaj produkt. | Brak produktów. Zeskanuj kod albo dodaj nowy. | |
| Zestawy zapiszesz z posiłku w Dziś (przytrzymaj nazwę posiłku) albo tutaj. | Brak zestawów. | |
| Danie · 4 składniki | Danie · 4 składniki | |

## Ustawienia

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Cel dzienny + Zmień | bez zmian | |
| Chudnę 0,5 kg/tydz. · zapotrzebowanie 2 410 | Chudnę 0,5 kg tygodniowo · zapotrzebowanie 2 410 kcal | |
| Ustawiony ręcznie | Cel wpisany ręcznie | |
| Profil / Aktywność / Makro / Woda / Przypomnienia / Motyw / Kopia danych / Aktualizacja | bez zmian, „Makro” → „Makroskładniki” | |
| Mało ruchu · bez treningów | Mała · praca siedząca, bez treningów | jak w kreatorze |
| Białko 1,6 g/kg · tłuszcz 30% | Białko 1,6 g na kg · tłuszcz 30% kalorii | |
| Cel 3,25 l (ręcznie) | Cel 3,25 l · wpisany ręcznie | |
| posiłki · woda · ważenie · kopia | Jedzenie, woda, ważenie, kopia | |
| wyłączone | Wyłączone | |
| Jeszcze nie było kopii | Brak kopii | |
| Najnowsza · sprawdzono 8.12 14:45 | Aktualna wersja · sprawdzono 8.12, 14:45 | |
| Jest wersja 1.0.2 – dotknij, aby pobrać | Nowa wersja 1.0.2 – dotknij, aby pobrać | |
| Nowa wersja 1.0.2 – pobierz z GitHuba (baner) | bez zmian | |
| Auto (jak telefon) | Jak w telefonie | |

## Cel i profil

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Cel i profil | bez zmian | |
| O Tobie | Twoje dane | |
| Aktywność (razem z treningami) | Aktywność w ciągu tygodnia | treningi w opisach poziomów |
| W razie wątpliwości wybierz niższą. Po kilku tygodniach Postępy pokażą, czy pasuje. | W razie wątpliwości wybierz niższą. Po 2–3 tygodniach sprawdź w Postępach, czy waga zmienia się zgodnie z kaloriami. | |
| Plan | Cel wagi | |
| Chudnę / Utrzymuję / Tyję | Schudnąć / Utrzymać / Przytyć | |
| 0,5 kg/tydz. | 0,5 kg tygodniowo | |
| Cel ręcznie (opcjonalnie) / kcal dziennie – puste = wyliczony | Własny cel (kcal dziennie) / Puste pole = cel wyliczony | |
| Twój cel / Zapotrzebowanie 2 760 · −550 na 0,5 kg/tydz. | Twój cel: 2 210 kcal / Zapotrzebowanie 2 760 kcal, minus 550 kcal na 0,5 kg tygodniowo | |
| najniższy bezpieczny cel | ustawiono najniższy bezpieczny cel | |
| Uzupełnij dane, a policzę cel. | Uzupełnij dane, aby zobaczyć cel. | |
| Zmiana działa od dziś. Wcześniejsze dni zostają liczone ze starym celem. | Zmiana obowiązuje od dziś. Wcześniejsze dni zachowują poprzedni cel. | |
| Wpisz datę urodzenia | bez zmian | |

## Makroskładniki, woda, przypomnienia

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Makro (tytuł) | Makroskładniki | |
| Białko (g na kg masy ciała) | Białko: gramy na kg masy ciała | |
| Tłuszcz (% kalorii) | Tłuszcz: % dziennych kalorii | |
| Węglowodany to reszta kalorii. | Węglowodany wypełniają resztę kalorii. | |
| Cel dzienny (ml) – puste = z wagi | Cel dzienny (ml) / Puste pole = 35 ml na kg | |
| Z wagi: 35 ml na kg = 3,25 l | Z Twojej wagi: 3,25 l | |
| Posiłki + godziny śniadania, obiadu, kolacji | Jedzenie + „Przypomnij, gdy nic nie wpisano od 4 godzin, od 09:00 do 21:00.” | pola Od / Do / Bez wpisu (2–6 h) |
| Tylko gdy posiłek jest jeszcze pusty. | — | usunięte |
| Nie przychodzą, gdy cel wody na dziś jest osiągnięty. | Wyłączają się po osiągnięciu celu wody. | |
| Włączone / Wyłączone | Wł. / Wył. | w przełączniku brakuje miejsca |
| Wyślij próbne powiadomienie | Wyślij powiadomienie testowe | |
| Telefon jeszcze nie pozwolił na powiadomienia – zapytam przy zapisie. | Brak zgody na powiadomienia. Telefon poprosi o nią przy zapisie. | |
| Powiadomienia działają w aplikacji na telefonie. | bez zmian | tylko w przeglądarce |
| Zezwól na powiadomienia w ustawieniach telefonu. | Włącz powiadomienia dla Kalorio w ustawieniach telefonu. | |

## Powiadomienia

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Śniadanie: wpisz, co jesz. (i obiad, kolacja) | Od 4 godzin nic nie wpisano. | wersja 1.1 |
| Czas na wodę. | Pora na wodę – dziś 1,3 l z 3,5 l. | stan z chwili planowania |
| Zważ się – waga z tego tygodnia. | Czas na cotygodniowe ważenie. | |
| Zrób kopię danych. | Od 30 dni nie było kopii danych. | |

## Kopia danych

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Kopia to jeden plik ze wszystkimi danymi. Zapisz go poza telefonem (Dysk, mail), żeby nie stracić danych. | Kopia to jeden plik ze wszystkimi danymi. Trzymaj go poza telefonem, np. na Dysku. | |
| Zrób kopię / Wczytaj kopię | bez zmian | |
| Kopia gotowa | Kopia zapisana | |
| Kopia nie została zapisana. | Anulowano zapis kopii. | |
| Co 7 dni do folderu Dokumenty/Kalorio w telefonie (4 ostatnie pliki). Nie chroni przed zgubieniem telefonu. | Co 7 dni do Dokumenty/Kalorio, zostają 4 ostatnie. Nie chroni przed utratą telefonu. | |
| Wczytać kopię? Obecne dane w aplikacji zostaną zastąpione danymi z pliku. | Wczytać kopię? Obecne dane zostaną zastąpione danymi z pliku. | |
| To nie jest plik kopii aplikacji Kalorio albo jest uszkodzony. | Ten plik nie jest kopią Kalorio albo jest uszkodzony. | |

## Komunikaty ogólne

| Jest | Będzie | Uwagi |
| --- | --- | --- |
| Zapisano / Dodano / Usunięto / Cofnięto | bez zmian | |
| Nie udało się zapisać. Spróbuj jeszcze raz. | Nie udało się zapisać zmian. | |
| Odrzucić zmiany? Zmiany w tym formularzu nie zostaną zapisane. | Odrzucić zmiany? / Odrzuć · Wróć do edycji | |
| Dane zmieniły się w innym oknie. | Dane zmieniły się w innym oknie – pokazano aktualne. | |
| Szukam w Open Food Facts… | Szukanie w Open Food Facts… | |
| Nie udało się uruchomić aparatu. | Nie udało się uruchomić aparatu. Sprawdź zgodę na aparat. | |
| Gotowe. Smacznego! | Gotowe | |
