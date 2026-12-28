# Dokumenty dla księgowej — etapy 1–10

Właściciel otwiera „Wydatki” → „Dokumenty dla księgowej”, wybiera działalność
z NIP-em i miesiąc. Domyślnie wybrany jest poprzedni miesiąc; jedna dostępna
działalność wybiera się automatycznie. Lista obejmuje również nieaktywne działalności.

## Zakres zestawienia

- Działalność i miesiąc są niezależne od filtrów listy wydatków oraz globalnej lokalizacji.
- Uwzględnione są wszystkie lokalizacje działalności i wydatki bez lokalizacji.
- Obowiązuje data wystawienia. Nieopłacone wydatki są uwzględnione,
  anulowane wydatki i wypłaty na umowę zlecenie są pomijane przez usługę raportu.
- Nowa funkcja nie zmienia zapisu dat wystawienia: pozostają w formacie `YYYY-MM-DD`.
- Korekta jest na razie dodatkowym dokumentem w miesiącu przypisanego wydatku.
  Zasady rozliczenia korekt z innego miesiąca pozostają do ustalenia z biznesem.

## Co pokazuje okno

- Kwotę kosztów miesiąca i krótkie liczniki wydatków oraz dokumentów do PDF.
- Netto, VAT, brutto, opłacone i do zapłaty, osobno dla każdej waluty.
  Kwoty w różnych walutach nigdy nie są pokazywane jako jedna suma.
  Brak waluty nie jest zastępowany automatycznie PLN.
- Osobną informację o braku faktury w PDF. Samo potwierdzenie przelewu
  nie powoduje uznania faktury za dostępną.
- Listę braków pogrupowaną według przyczyny. Wyjaśnienia są wspólne dla grupy,
  a kliknięcie wiersza przenosi bezpośrednio do dokumentów wydatku.
  Zapis wydatku odświeża zestawienie, zachowując działalność i miesiąc.
- Podział na lokalizacje i kategorie z kwotami osobno dla walut.
- Pusty miesiąc, ładowanie i możliwość ponowienia nieudanego odczytu.

## Pobieranie i dokumenty wydatku

- Przycisk „Pobierz PDF” pobiera dokumenty z wybranej działalności i miesiąca.
  Podczas przygotowania wybór zakresu jest zablokowany; przygotowanie można anulować.
  Zamknięcie okna również anuluje oczekiwanie. Spóźniona odpowiedź nie zapisze pliku.
- Po pobraniu zostaje widoczna rzeczywista liczba dołączonych dokumentów i lista pominięć,
  również uszkodzonych lub zabezpieczonych plików (`Failed`). Plik jest sprawdzany jako PDF.
- Przy wydatku można wybrać fakturę główną i do 10 dokumentów dodatkowych,
  również wiele plików naraz. Rodzaj każdego oczekującego dokumentu można zmienić.
- Nowe WEBP, puste pliki i nieobsługiwane formaty są odrzucane przed zapisem.
  Limit rozmiaru jest egzekwowany przez usługę; komunikat wykorzystuje bieżącą wartość.
- Pobieranie i usuwanie dokumentów jest dostępne w formularzu. Usunięcie wymaga potwierdzenia.
- Pliki wybrane w formularzu są wysyłane przy jego zapisie. Po częściowym błędzie
  udane zapisy nie są powtarzane: ponowienie dotyczy pozostałych plików, z zachowaniem
  istniejącego wydatku. Nie tworzy to drugiego kosztu ani nie ponawia edycji serii.
- Lista wydatków pokazuje licznik faktury głównej i dokumentów dodatkowych.
  Kliknięcie otwiera sekcję dokumentów; zmiany odświeżają listę i raport.
- Pośrednik przekazuje `X-Expense-Packet-Documents` i `X-Expense-Packet-Skipped`
  wyłącznie dla pobierania miesięcznego PDF.
- Odczyt metadanych rozróżnia brak informacji (`null`) od potwierdzonego zera
  i pustej listy. Obsługuje dokument główny (`main`), dokument dodatkowy i `Failed`.
- Znane kody błędów są tłumaczone na polski. Limity wielkości i liczby plików
  korzystają z wartości zwróconych przez usługę, jeśli zostały podane.

## Weryfikacja

- Dokumentacja działającej usługi zawiera raport JSON, miesięczny PDF i obsługę
  dokumentów dodatkowych. Raport przyjmuje `legalEntityId`, `year`, `month`.
- Oba adresy raportu bez zalogowania zwracają `401`.
- Na zalogowanym koncie właściciela sprawdzono odczyt raportu (`200`),
  listopad 2026, pusty styczeń 2020 i przejście z braków do właściwego wydatku.
  Podczas sprawdzenia nie zapisywano ani nie usuwano wydatków i dokumentów.
- Sprawdzono nowy, zwężony widok na rzeczywistych danych i pobrano miesięczny PDF.
  Wynik potwierdził jeden dołączony dokument. Dodawanie, usuwanie, ponawianie częściowego
  zapisu i anulowanie sprawdzono testami, bez modyfikowania dokumentów studia.
- Testy raportu i dokumentów: 25 scenariuszy. Pełny zestaw uruchamia
  `node --test tests/*.test.mjs` — 422 zaliczone, 1 pominięty.
- TypeScript, ESLint zmienionych plików i kompilacja produkcyjna przechodzą.

Lokalny podgląd należy otwierać pod `http://localhost:3000`, zgodnie z adresem,
który rozpoznaje aplikacja. Przy uruchomieniu z tej sesji adres `127.0.0.1`
powodował odrzucenie logowania przez kontrolę pochodzenia żądania.
