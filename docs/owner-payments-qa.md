# Płatności: podsumowanie i filtr paragonu

Miejsce w aplikacji: **Panel właściciela → Płatności** (`/owner/payments`).
Lokalnie po `npm run dev`: <http://localhost:3000/owner/payments>.
Na środowisku testowym lub produkcyjnym: ta sama ścieżka po zalogowaniu jako właściciel.

Filtr **Paragon** jest w rozwijanej sekcji **Filtry**, obok statusu.
Na telefonie przycisk **Filtry** przy wyszukiwarce odsłania wszystkie pola.
Podsumowanie jest u góry strony, pod nagłówkiem i nad filtrami, również przy braku wyników.
Krzyżyk w prawym górnym rogu zwija kartę do wąskiego paska. Przycisk **Pokaż**
(na większym ekranie **Pokaż podsumowanie**) ponownie rozwija kwoty.
Zmiana filtrów, sortowania, strony lub lokalizacji zachowuje wybrany stan karty.

## Scenariusze w aplikacji

1. Wybierz miesiąc z co najmniej 26 wpłatami. Zapisz sumę potwierdzonych wpłat
   i liczbę wpłat w podsumowaniu. Przejdź na stronę 2 i zmień sortowanie.
   Suma i liczba w podsumowaniu pozostają takie same, mimo zmiany wierszy listy.
2. Sprawdź **Paragon → Wszystkie**, następnie **Z paragonem** i **Bez paragonu**.
   Liczby wyników w nagłówku listy dla dwóch ostatnich opcji powinny razem dać liczbę
   dla „Wszystkie”, przy identycznych pozostałych filtrach.
   Porównuj liczbę wszystkich wyników, nie tylko potwierdzonych z podsumowania.
3. Na stronie 2 zmień filtr paragonu. Lista wraca na stronę 1.
   Wybierz dodatkowo status **Opłacone**, trenera lub lokalizację.
   Lista i podsumowanie odpowiadają wspólnemu zestawowi filtrów.
4. Wybierz **Bez paragonu** i status **Wszystkie**. Jeżeli takie wpłaty są dostępne,
   sprawdź obecność wpłat z anulowanym paragonem, oczekujących na potwierdzenie
   i niewymagających paragonu. **Bez paragonu + Opłacone** zawęża je do potwierdzonych.
5. Odśwież stronę z aktywnym filtrem paragonu albo skopiuj jej adres do nowej karty.
   Filtr jest zachowany, a sekcja filtrów otwarta. **Wyczyść** przywraca „Wszystkie”
   i bieżący miesiąc.
6. Wyszukaj nieistniejącego klienta. Pusta lista nadal pokazuje **Suma: 0,00 zł (0 wpłat)**.
   Jeżeli wyniki obejmują tylko oczekujące lub wykluczone wpłaty, suma potwierdzonych
   również wynosi zero; pozostałe kwoty są pokazane mniejszym tekstem.
7. Jeśli w danych występują różne waluty, każda ma osobny wiersz podsumowania,
   z PLN jako pierwszą. Kwoty w różnych walutach nie są ze sobą sumowane.
8. Sprawdź wąski ekran telefonu: podsumowanie mieści się w szerokości widoku,
   kwota jest wyróżniona, a dłuższe opisy zawijają się.

## Kontrola techniczna

- W narzędziach przeglądarki, w zakładce Network, znajdź `billing/payments`.
  „Wszystkie” pomija `HasReceipt`, „Z paragonem” wysyła `HasReceipt=true`,
  „Bez paragonu” wysyła `HasReceipt=false`. Nazwy parametrów zachowują dotychczasową
  konwencję aplikacji. `ReceiptStatus` nie jest wysyłany.
- Suma pochodzi z `totals` tej samej odpowiedzi. Porównaj wartości z podsumowaniem;
  pojedyncza strona może zawierać tylko część wpłat składających się na sumę.
- Podczas zmiany filtrów i w razie błędu pobierania nie pokazujemy poprzedniej sumy.
- Zwiń podsumowanie krzyżykiem, zmień filtr lub stronę i sprawdź, że karta pozostaje
  zwinięta. Następnie kliknij **Pokaż** — w karcie są aktualne kwoty. Samo zwinięcie
  i rozwinięcie nie wywołuje dodatkowego pobrania listy ani nie resetuje filtrów.
- Sprawdzenie automatyczne:

```powershell
node --test tests/owner-payments.test.mjs tests/owner-backend-integration.test.mjs tests/owner-frontend-fixes.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
```

Scenariusze wymagające wpłat w różnych stanach lub walutach najlepiej wykonywać
na środowisku testowym. Weryfikacja na produkcji może ograniczyć się do istniejących
danych, filtrów, sortowania i zmiany strony.
