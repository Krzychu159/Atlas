# VAT — poprawki i pytania do backendu

Frontend korzysta z kontraktu „VAT — rozliczenie i prognoza miesięczna (2026-11)”. Nie zmienia zasad naliczania podatku ani nie wylicza samodzielnie sum miesięcznych, terminów lub przenoszonych nadwyżek. Wszystkie widoki VAT są oznaczone jako prognoza.

## Przed uznaniem prognozy za wiarygodną

1. **Wpłaty bez paragonu.** Potwierdzić z księgową zasadę `Confirmed && receiptStatus == Issued`. Obecnie pozostałe potwierdzone wpłaty nie zwiększają VAT należnego. Dla zaliczki obowiązek podatkowy co do zasady wiąże się z otrzymaniem pieniędzy, a nie wystawieniem paragonu. Ustalić także zachowanie przy braku obowiązku fiskalizacji, wyłączonej kasie i paragonie wystawionym w kolejnym miesiącu. Front ostrzega o pominiętych wpłatach i możliwym zaniżeniu kwoty; nie dopisuje hipotetycznego VAT do sumy. Źródło zasad ogólnych: [Ministerstwo Finansów](https://podatki.gov.pl/podatki-firmowe/vat/poradniki-i-informatory/kiedy-powstaje-obowiazek-podatkowy).

2. **Historyczne stawki i zgodność z paragonem.** Zmiana pakietu obecnie przelicza także dawne wpłaty, zwroty i cały łańcuch nadwyżek, ale nie zmienia paragonów. Uzgodnić wersjonowanie stawek, zachowanie stawki z momentu sprzedaży oraz rozdzielenie „nowej stawki na przyszłość” od „korekty historii”. Potrzebny jest audyt: kto, kiedy, jaka stara i nowa wartość, jakie miesiące zostały zmienione. Front pokazuje zakres skutków i wymaga potwierdzenia przed zapisem.

3. **Zwroty przy kilku stawkach.** Doprecyzować przypisanie zwrotu do konkretnych opodatkowanych wpłat, częściowe i wielokrotne zwroty, limity łączne oraz przypadek różnych firm lub różnych stawek dla jednego pakietu. „Stawka ostatniej wpłaty” nie rozstrzyga tych sytuacji. Potwierdzić też wymagane dokumenty korekty i moment zmniejszenia VAT; data potwierdzenia zwrotu nie jest samodzielnym dowodem spełnienia warunków podatkowych.

4. **Odliczenie z wydatku.** Zweryfikować domyślne `issueDate`, moment otrzymania faktury, dokumenty z metodą kasową i ewentualne inne ograniczenia. Dodać datę otrzymania lub jasno określić odpowiedzialność za wskazanie `vatDeductionMonth`. Obecny frontend pozwala wybrać miesiąc, pokazuje domyślny miesiąc wystawienia i zaleca uzgodnienie później otrzymanej faktury z księgową. Źródło zasad ogólnych: [Ministerstwo Finansów](https://podatki.gov.pl/podatki-firmowe/vat/poradniki-i-informatory/odliczenie-i-zwrot-podatku-vat).

5. **Stawki domyślne i saldo klienta.** Potwierdzić klasyfikację faktycznie sprzedawanych usług, w szczególności grupowych, personalnych, mieszanych i okresowych. Typ pakietu nie zastępuje ustalenia właściwej stawki. Osobno wyjaśnić nieprzypisane środki na saldzie, ich użycie do usług o innej stawce lub w innej firmie oraz zwrot takiego salda. Front nie dodaje własnych reguł podatkowych.

6. **Przenoszenie nadwyżki a faktyczne rozliczenie.** Potwierdzić rozbieżności po korekcie historii, zakończeniu rozliczania VAT oraz przejściu między latami. Docelowo potrzebny jest punkt odniesienia do kwoty zadeklarowanej przez księgową. Łańcuch samych prognoz może różnić się od rzeczywistych deklaracji. Uzgodnić również dokładny sposób zaokrąglania pozycji, odliczeń częściowych, kwoty do zapłaty i nadwyżki.

## Braki i niejednoznaczności kontraktu

7. **Usunięcie stawki wydatku.** W `PUT /api/expenses/{id}` wartość `vatRate: null` oznacza „bez zmian”. Nie ma więc możliwości przywrócenia braku stawki po zapisaniu konkretnej wartości. Potrzebna jest jawna operacja wyczyszczenia albo semantyka: brak pola = bez zmian, `null` = wyczyść. Do tego czasu front blokuje usunięcie zapisanej stawki, pozwala ją zmieniać i wyjaśnia ograniczenie.

8. **Pozycje powodujące ostrzeżenia.** `warnings` zwraca liczniki, nie identyfikatory. Potrzebna jest lista lub filtrowany, stronicowany odczyt wpłat i wydatków pominiętych z konkretnych powodów, z ograniczeniem do `legalEntityId` i miesiąca. Obecny ekran płatności potrafi filtrować brak paragonu i miesiąc, ale nie zapewnia filtra firmy; dodatkowo działa na nim globalny filtr lokalizacji. Front jawnie informuje, że przejście do płatności może pokazać inne firmy i trzeba sprawdzić lokalizację. Wydatki bez stawki można edytować z listy szczegółów VAT.

9. **Wynik zmiany stawki pakietu.** Opis nie definiuje odpowiedzi `PUT /api/owner/vat/packages/{id}/rate`. Front akceptuje udany zapis bez odczytywania odpowiedzi, a następnie ponownie pobiera listy. Docelowo opisać odpowiedź i najlepiej zwrócić aktualną stawkę, jej źródło oraz zakres zmienionych miesięcy.

10. **Błędy i pola opcjonalne.** Ustalić kody błędów dla błędnego miesiąca, zakresu, stawki, ustawień firmy i braku wpłaty/pakietu. Potwierdzić `null` w `paymentDueDate` dla miesiąca bez VAT, kształt zerowych `warnings`, `rateSource` dla zwrotu i rodzaj `billingType`. Front tłumaczy błędy operacji na polski i nie wyświetla nieznanych komunikatów serwera.

11. **Faktury obejmujące kilka stawek i korekty ujemne.** `vatRate` jest informacyjne, `vatAmount` jest nadrzędne. Potwierdzić obsługę faktury bez jednej stawki, korekt z ujemnymi kwotami, walidację zależności netto + VAT = brutto oraz sposób zaokrąglania odliczenia ujemnego. Front umożliwia wpisanie kwoty VAT zgodnie z fakturą, zachowuje ją przy edycji opisu i nie wyznacza stawki z ilorazu kwot.

12. **Serie wydatków.** Potwierdzić, że `vatRate` i `vatDeductionPercent` stosują się do wybranego zakresu serii, natomiast `vatDeductionMonth` dotyczy tylko edytowanej pozycji i nie wycieka na pozostałe miesiące. `""` musi usuwać wcześniejsze nadpisanie miesiąca. Wartości 0% odliczenia i 0% stawki muszą być zachowane, nie zastępowane wartościami domyślnymi.

13. **Granice okresu VAT.** `yyyy-MM` nie opisuje rozpoczęcia VAT w środku miesiąca ani ponownej rejestracji po przerwie. Potwierdzić, że zakres produktu świadomie ogranicza się do jednego ciągłego okresu obejmującego pełne miesiące; w przeciwnym razie rozbudować model dat. `isPartialMonth` obecnie oznacza trwający miesiąc, nie rejestrację w połowie miesiąca.

14. **Kompletność odczytów i większe miesiące.** Potwierdzić, że szczegóły miesiąca zwracają wszystkie wpłaty, zwroty i wydatki, bez niejawnego limitu. Front dzieli otrzymaną listę na strony lokalnie. Przy dużych zbiorach potrzebna będzie paginacja serwera z sumami dla pełnego miesiąca. Potwierdzić również znaczenie `paymentDate` i strefę Europe/Warsaw na granicy miesiąca.

## Osobny, późniejszy etap

- Przychód bez VAT w dashboardzie, statystykach i rentowności; obecne `netAmount` oznacza kwotę po prowizji. Front poprawia mylące podpisy, ale nie odejmuje podatku samodzielnie.
- Wynik operacyjny bez VAT i rezerwa na VAT w zamknięciu miesiąca ownera.
- Kwota faktycznie zadeklarowana i uzgodniona z księgową, historia korekt oraz ewentualne zamknięcie miesiąca.
- Sprzedaż fakturowana B2B, rozliczenia pomiędzy firmami studia, rozliczenie kwartalne, waluty obce i zwrot nadwyżki na rachunek.

## Przypadki do sprawdzenia po stronie serwera

- Przykład listopada 2026: należny 2 231,66 zł, odliczenie 1 196,00 zł, wynik 1 035,66 zł, do zapłaty 1 036 zł, termin 28.12.2026.
- Wpłata na granicy miesięcy w Europe/Warsaw, paragon wystawiony później, paragon anulowany i wpłata cofnięta.
- Kilka wpłat i zwrotów o różnych stawkach, zwrot większy od pozostającej opodatkowanej kwoty, powtórzenie potwierdzenia zwrotu.
- Zmiana stawki lub kosztu wiele miesięcy wstecz oraz poprawność całego łańcucha nadwyżek, również spoza wybranego zakresu 12/36 miesięcy.
- Odliczenie 0/50/100%, VAT 0%, brak jednej stawki, ujemna korekta, faktura otrzymana później, czyszczenie miesiąca i zmiana całej serii.
- Brak dostępu trenera/klienta, identyfikatory innej organizacji, pusty miesiąc, firma poza okresem VAT i pominięte waluty.
