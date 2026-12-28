# Szybka publikacja ATLAS

## Stały cel

- Repozytorium: `https://github.com/Krzychu159/Atlas.git`.
- Gałąź produkcyjna: `main`; zdalne repozytorium: `origin`.
- Vercel: projekt `atlas`, ID `prj_LrveNMApWXApDJ4ONI3QLSxZsIZo`.
- Zespół: `krzychus-projects-fce7f036`, ID `team_jlosg4ic2Io7EjNzGQsuOKG9`.
- Produkcja: `https://atlassystem.pl` i `https://www.atlassystem.pl`.
- Publikacja jest podpięta do Git: push do `main` automatycznie rozpoczyna wdrożenie produkcyjne.

## Rutynowe wdrożenie

1. Sprawdź `git status --short` i dołącz do commita wyłącznie pliki bieżącego zadania.
   Nie dodawaj `.env*`, prywatnych audytów ani przypadkowych plików roboczych.
2. Utwórz commit, a następnie wykonaj `git push origin main`.
3. Przez istniejące połączenie Vercel odczytaj `list_deployments` z powyższymi
   `projectId`, `teamId`, `target: production` i SHA nowego commita.
4. Poczekaj na `READY`; potwierdź zgodny commit i produkcyjne domeny przez `get_deployment`.
   `ERROR` wymaga sprawdzenia logów. Nie uruchamiaj drugiego wdrożenia, gdy pierwsze już trwa.
5. Podaj użytkownikowi wynik i krótką listę sprawdzeń funkcjonalnych.

Gdy kod został już sprawdzony i użytkownik prosi o publikację bez dodatkowych testów,
nie uruchamiaj ponownie testów, ESLint, TypeScript ani lokalnej kompilacji.
Kompilacja wykonywana automatycznie przez Vercel jest częścią samej publikacji.
Nie trzeba czytać ogólnej dokumentacji Vercel ani uruchamiać jego CLI przy każdym wdrożeniu.

## Dokumenty dla księgowej — co sprawdzić po publikacji

1. Zaloguj się jako właściciel: „Wydatki” → „Dokumenty dla księgowej”.
   Sprawdź wybór działalności z NIP-em i domyślny poprzedni miesiąc.
2. Wybierz miesiąc z dokumentami. Porównaj kwotę i liczbę wydatków;
   paczka powinna obejmować wszystkie lokalizacje danej działalności, również „Bez lokalizacji”.
3. Kliknij „Pobierz PDF”, otwórz plik i sprawdź kolejność oraz kompletność dokumentów.
   Wydatki bez dokumentów mają pozostać widoczne na liście braków.
4. Przy wydatku dodaj prawidłową fakturę i potwierdzenie przelewu. Zapisz;
   sprawdź licznik dokumentów, ich pobieranie oraz odświeżone zestawienie miesiąca.
5. Spróbuj wybrać WEBP — powinien zostać odrzucony. Sprawdź też pusty miesiąc
   i brak możliwości pobrania paczki bez dokumentów.
6. Otwórz okno na telefonie: pola, lista i przycisk pobrania powinny być dostępne bez przewijania w bok.

Jeśli występują różne waluty albo pominięte pliki, dodatkowo sprawdź rozdzielenie kwot
oraz widoczną listę pominięć po pobraniu PDF.
