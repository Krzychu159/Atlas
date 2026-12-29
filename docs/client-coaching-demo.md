# Demo dokumentacji treningowej

Branch: `demo/client-coaching-workspace`. Zapis ćwiczeń, plany, pomiary i informacje są przykładowe i pozostają w przeglądarce. Terminy i uczestnicy są odczytywani z istniejącego grafiku. Demo nie zapisuje obecności, rozliczeń ani zmian terminów.

Dokument do przeglądu przez biznes i backend: [wymagania, model danych, operacje i uprawnienia](client-coaching-backend-requirements.md). To proponowany zakres integracji; opisane tam nowe operacje nie są jeszcze podłączone do dema.

## Wejścia

- Profil klienta ownera i trenera → **Treningi** → **Zapis treningu**. Bez wskazanego terminu wybierana jest trwająca lub najbliższa przyszła wizyta; gdy brak kolejnych — ostatnia dostępna. Można wybrać inny termin. Zakres listy to ostatnie i kolejne 180 dni; bezpośrednio wskazana wizyta jest pobierana także poza tym zakresem.
- Grafik → szczegóły istniejącej wizyty → **Otwórz zapis treningu**. Wspólna wizyta ma osobne zakładki uczestników i osobne wyniki. Link do profilu zachowuje wskazaną wizytę.
- **Plan klienta** → ołówek edytuje cały plan. Nowy plan można zacząć od pustego, szablonu albo poprzedniego planu. W planie są osobne treningi A/B i kolejne warianty.
- **Szablony planów** → biblioteka wspólna dla klientów studia w tej przeglądarce. Wybór szablonu otwiera jego kopię do dopasowania klientowi. Edycja biblioteki nie zmienia wcześniej przypisanych planów.

## Reguły zapisu

- Klucz zapisu to `sessionId:clientId`, z przestrzenią lokalną organizacji. Zmiana godziny, dnia lub prowadzącego nie tworzy drugiego zapisu. Dwie wizyty tego samego dnia są niezależne.
- **Przygotuj trening** zachowuje kopię założeń na wizytę i puste wyniki. Pierwszy wpis wyniku rozpoczyna roboczy zapis; zmiany są zachowywane na bieżąco.
- **Zapisz trening** potwierdza wpisane serie. Brakujące serie pozostają puste; możliwy jest zapis częściowy i późniejsza edycja. Zapisany trening domyślnie otwiera się do podglądu.
- Zmiana planu wpływa na nieprzygotowane wizyty. Wcześniejsze przygotowania i wyniki zachowują własne ćwiczenia, cele i ciężary. **Zmień trening** jawnie zastępuje wyłącznie ćwiczenia wybranej wizyty, po potwierdzeniu.
- Wyniki i biblioteka synchronizują się między otwartymi widokami w tej samej przeglądarce. Nie ma współpracy między urządzeniami ani kontami na osobnych przeglądarkach.
- Odwołana wizyta lub nieobecny uczestnik mają zapis tylko do wglądu. Trener korzysta z istniejących uprawnień do wizyt; w kalendarzu wizyty dostępne tylko do podglądu mają również dokumentację tylko do wglądu.
- Dawne przykładowe wpisy bez przypisanej wizyty są oznaczone jako zapisy poza grafikiem. Nie przypisujemy ich automatycznie do prawdziwych terminów.
- Starsza wersja lokalnego dema zachowuje wcześniejsze szablony, roboczy wpis, pomiary i historię po przejściu na nowy układ.

## Edytor planu

Własne nazwy i podpowiedzi ćwiczeń, serie 1–12, dowolny cel (np. zakres lub wynik na stronę), ciężar/opór, przerwa, kolejność i kopiowanie wierszy. Szczegóły obejmują część treningu/superserię, powtórzenia/czas/dystans, jednostkę obciążenia, tempo i wskazówki. Enter w nazwie dodaje kolejny wiersz; Tab przechodzi po polach. Na małym ekranie każde ćwiczenie pokazuje pola z podpisami bez poziomego przewijania całego edytora.

## Weryfikacja

`node --test tests/coaching-demo.test.mjs tests/owner-ux-qa-fixes.test.mjs`, TypeScript i ESLint zmienionych komponentów. Testy logiki obejmują oddzielenie klientów i wizyt, przesunięcie terminu, zachowanie kopii planu, puste wyniki przygotowania, migrację i niezależność kopii szablonu.

Interfejs ownera sprawdzany na lokalnym zalogowanym koncie: grafik → zapis uczestnika → profil tej samej wizyty; przełączanie uczestników; zapis częściowy; edycja planu przy zachowaniu starego zapisu; zapis szablonu i użycie go u drugiego klienta. Widok trenera używa tych samych komponentów i jego istniejących odczytów wizyt; osobne zalogowane konto trenera jest potrzebne do pełnego sprawdzenia jego uprawnień w działającej aplikacji.
