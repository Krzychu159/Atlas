# Dokumentacja treningowa klienta — wymagania dla backendu

Status: propozycja kontraktu do wdrożenia i przeglądu przez biznes oraz backend. Dokument opisuje wymagane zachowanie; wymienione niżej operacje **nie są jeszcze zaimplementowane**. Nazwy nowych zasobów i adresów można dostosować do konwencji serwera, zachowując reguły i zakres odpowiedzi.

Punkt odniesienia: demo na branchu `demo/client-coaching-workspace`, opis obsługi w [client-coaching-demo.md](client-coaching-demo.md). Obecnie ćwiczenia, plany, informacje i pomiary są przykładowe i zapisywane lokalnie. Grafik i uczestnicy są odczytywani z istniejącej aplikacji. Wdrożenie backendu nie oznacza importowania danych przykładowych.

## 1. Efekt dla użytkownika i zakres pierwszego wdrożenia

Najczęstsza praca to wpisywanie wykonanych serii, powtórzeń, czasu, dystansu i obciążeń podczas treningu. Formularz ma zachowywać zmiany na bieżąco, pozwalać wrócić do rozpoczętego zapisu oraz pokazywać poprzednie porównywalne wyniki. Informacje wstępne i pomiary są uzupełniane rzadziej.

Potrzebujemy pięciu obszarów:

| Obszar | Co zawiera | Do czego należy |
| --- | --- | --- |
| Szablony planów | Gotowe układy treningów A/B i kolejnych, ćwiczenia oraz planowane serie i obciążenia | Studio; szablon nie jest dokumentacją konkretnego klienta |
| Plan klienta | Nazwa, cel, okres, treningi i indywidualne zalecenia | Jeden klient w jednym studiu |
| Zapis treningu | Kopia ćwiczeń na daną wizytę, wykonane serie, uwagi i podsumowanie | Dokładnie jedna para: wizyta + klient |
| Informacje | Cele, wywiad, ważne wskazówki i historia ocen ruchu | Klient, niezależnie od aktualnego trenera |
| Pomiary i samopoczucie | Oddzielne, datowane wpisy; historia zmian i dane do wykresów | Klient; opcjonalne wskazanie wizyty |

Reguły obowiązujące w całym wdrożeniu:

1. Owner ma dostęp do wszystkich klientów swojej organizacji, również kiedy sam prowadzi trening.
2. Trener pracuje w zakresie przypisanych klientów i powierzonych wizyt; sama rola trenera nie daje dostępu do całej bazy klientów.
3. Ten sam zapis jest widoczny w profilu klienta i w oknie otwieranym z grafiku.
4. Wizyta kilku osób ma oddzielny zapis dla każdej osoby. Osoby z jednej wizyty nie otrzymują dostępu do swoich wzajemnych danych.
5. Zmiana daty, godziny, lokalizacji lub prowadzącego zachowuje zapis treningu. Dwie wizyty tego samego dnia mają osobne zapisy.
6. Edycja szablonu nie zmienia przypisanych planów. Edycja planu nie zmienia już przygotowanych ani zapisanych treningów.
7. Przygotowanie treningu wypełnia cele, a nie wyniki. Poprzednie wyniki są podpowiedzią i nie oznaczają wykonania nowych serii.
8. Zapis ćwiczeń nie potwierdza obecności, nie kończy wizyty, nie pobiera wejścia z pakietu, nie zmienia salda i nie wysyła zmian do Outlooka.

## 2. Model i powiązania

Poniższe nazwy opisują model logiczny. Backend może przechowywać część struktury jako dokument JSON, ale musi zachować identyfikatory, wersje, relacje i ograniczenia unikalności.

```mermaid
erDiagram
    Organization ||--o{ PlanTemplate : posiada
    PlanTemplate ||--|{ PlanTemplateRevision : ma_wersje
    Client ||--o{ ClientPlan : ma_plany
    ClientPlan ||--|{ ClientPlanRevision : ma_wersje
    ClientPlanRevision ||--|{ PlanRoutine : zawiera
    PlanRoutine ||--o{ PlannedExercise : zawiera
    Client ||--o{ SessionWorkout : ma_zapisy
    Session ||--o{ SessionWorkout : ma_zapisy_uczestnikow
    ClientPlanRevision o|--o{ SessionWorkout : zrodlo_kopii
    SessionWorkout ||--o{ WorkoutExercise : zawiera
    WorkoutExercise ||--o{ WorkoutSet : zawiera
    Client ||--o| CoachingInformation : ma_wywiad
    Client ||--o{ MovementAssessment : ma_oceny
    Client ||--o{ Measurement : ma_pomiary
    Client ||--o{ WellbeingEntry : ma_wpisy
```

### Pola wspólne

- Wszystkie zasoby należą do `organizationId`. Organizację, autora i uprawnienia ustala serwer na podstawie zalogowanej osoby. Nie wolno zaufać takim polom z treści zapisu.
- Istniejące `clientId`, `sessionId`, `trainerId` wskazują obecne dane; nie tworzymy ich kopii w nowym module. Nowe identyfikatory mogą być UUID. W JSON nie przekazywać dużych identyfikatorów jako liczb przekraczających bezpieczny zakres JavaScript.
- Każdy zmieniany agregat ma `version`, `createdAt`, `createdByUserId`, `updatedAt`, `updatedByUserId`. Odczyt zwraca także nazwy autorów do wyświetlenia.
- `createdByUserId`/`updatedByUserId` wskazują konto wykonujące zapis; `trainerId` wskazuje prowadzącego wizytę. To różne pojęcia. Owner może zapisywać dokumentację bez udawania konta przypisanego trenera.
- Daty pomiarów i okresu planu: `YYYY-MM-DD`. Zdarzenia, terminy i daty audytu: ISO 8601 w UTC. Odpowiedź kontekstu wizyty zawiera `timeZone` studia, np. `Europe/Warsaw`.
- Nowe stany opisane w tym dokumencie mają jedno jawne mapowanie w OpenAPI. Proponujemy wartości tekstowe z dokumentu; istniejących statusów wizyt, obecności i rozliczeń nie zmieniamy ani nie interpretujemy przez wyszukiwanie fragmentów nazw.
- Listy historyczne są stronicowane: `items`, `page`, `pageSize`, `totalCount`, `totalPages`, domyślnie 25, maksymalnie 100. Sortowanie stabilne, z `id` jako rozstrzygnięciem remisu.

### Szablon planu i jego wersja

`PlanTemplate`: `id`, `organizationId`, `name`, `description`, `currentRevisionId`, `isArchived`, pola autora i wersji.

`PlanTemplateRevision`: `id`, `templateId`, `revisionNumber`, pełna struktura treningów i ćwiczeń, autor i data zapisania wersji. Zapis nowej wersji nie zmienia poprzedniej.

Szablon może zawierać kilka treningów, np. A/B, a każdy trening dowolną kolejność ćwiczeń. Skopiowanie szablonu do klienta tworzy niezależny plan i identyfikatory jego elementów. `sourceTemplateId` i `sourceTemplateRevisionId` służą wyłącznie do wskazania pochodzenia. Usunięcie/archiwizacja źródła nie może usuwać planu klienta.

Szablon nie zawiera danych wywiadu, pomiarów, samopoczucia, wykonanych serii ani notatek z wizyt klienta. Przy operacji „Zapisz jako szablon” serwer kopiuje wyłącznie planowane treningi i ich instrukcje. Trzeba również umożliwić wpisanie neutralnej nazwy i opisu zamiast nazwy planu zawierającej nazwisko klienta.

### Plan klienta i jego wersja

`ClientPlan`: `id`, `organizationId`, `clientId`, `name`, `goal`, `startsOn`, `endsOn?`, `state: draft | active | archived`, `currentRevisionId`, opcjonalne pochodzenie z szablonu, autorzy i wersja.

`ClientPlanRevision`: niezmienna kopia zawartości planu po zapisaniu, `id`, `planId`, `revisionNumber`, dane okresu i celu, komplet treningów, autor i czas zapisu.

- Klient może mieć wiele planów historycznych i roboczych, ale **maksymalnie jeden aktywny plan**. Aktywacja nowego planu i archiwizacja poprzedniego są jedną transakcją.
- Samo otwarcie lub edytowanie nowego planu nie wyłącza obecnego. Zapis aktywnego planu tworzy nową wersję tego samego planu.
- Okres planu jest informacją do pracy trenera; upływ daty końcowej nie kasuje go ani nie odbiera dostępu do historii. Odczyt może zwrócić `isOutsideDateRange`.
- Nowy plan można przygotować od pustego, szablonu lub kopii poprzedniego planu klienta. Kopia ma nowe identyfikatory i puste wyniki.
- Zapisany trening wskazuje **konkretną wersję** planu, a nie tylko zmienny `currentRevisionId`.
- Zmiana aktywnego planu ani jego wersji nie przepisuje treści przygotowanych wizyt. Zastąpienie ćwiczeń wizyty jest odrębną, świadomą operacją.
- Biblioteka ćwiczeń jest opcjonalną pomocą; wpisanie własnej nazwy nie może wymagać wcześniejszego dodania ćwiczenia w innym panelu.

`PlanRoutine`: `id`, `name`, `description`, `sortOrder`, `exercises[]`. Trening A/B to warianty w planie, a nie kolejne wizyty ani rozliczeniowe typy zajęć.

Identyfikatory elementów wewnątrz planu są logicznie stabilne między jego wersjami. Wskazanie źródła w treningu obejmuje jednocześnie wersję planu i identyfikator elementu. Nie wolno zmieniać wierszy poprzedniej wersji, aby zachować ten sam fizyczny klucz tabeli; można zastosować klucz złożony lub osobne identyfikatory wersji wiersza.

`PlannedExercise`:

| Pole | Znaczenie |
| --- | --- |
| `id`, `sortOrder` | Tożsamość wiersza i kolejność; identyfikatory pozostają stałe przy przenoszeniu wierszy w edycji |
| `exerciseDefinitionId?`, `trackingKey` | Opcjonalne wskazanie katalogu; stabilny klucz porównania ćwiczenia, również dla własnych nazw |
| `name` | Nazwa widoczna trenerowi, również własna |
| `sectionName` | Część treningu / oznaczenie superserii, np. „Główne”, „Superseria A” |
| `measurementKind` | `reps`, `time`, `distance`; jednostki wyników odpowiednio powtórzenia, sekundy, metry |
| `plannedSets` | Liczba planowanych serii, od 1 do 12 |
| `targetText` | Swobodny cel, np. `8–10`, `10 na stronę`, `30–45`; nie przekształcać go w datę lub pojedynczą liczbę |
| `loadTargetText`, `loadUnit` | Planowany ciężar/opór; jednostki: `kg`, `kgPerHand`, `band`, `setting`, `none` |
| `restText`, `tempoText`, `instructions` | Przerwa w sekundach, także zakres; tempo i wskazówki tekstowe |

Katalog ćwiczeń, jeśli zostanie wydzielony: `id`, organizacja, nazwa, domyślny sposób pomiaru i jednostka obciążenia, instrukcje, autor, archiwizacja. Zmiana nazwy w katalogu nie zmienia historycznych nazw i wyników. Nie scalać własnych ćwiczeń wyłącznie na podstawie podobnej nazwy. `trackingKey` należy przenosić przy powtarzaniu ćwiczenia; zamiana na inne ćwiczenie nadaje inny klucz.

### Zapis treningu — najważniejsza relacja

`SessionWorkout`:

| Pole | Wymaganie |
| --- | --- |
| `id`, `organizationId`, `sessionId`, `clientId` | Unikalność w bazie: **`(organizationId, sessionId, clientId)`** |
| `sessionParticipantId?` | Dodatkowe wskazanie obecnego uczestnictwa, nie zastępuje unikalności wizyta + klient |
| `sourcePlanId?`, `sourcePlanRevisionId?`, `sourceRoutineId?` | Pochodzenie przygotowanego treningu; wszystkie wskazania muszą należeć do tego klienta i organizacji |
| `copiedFromWorkoutId?` | Opcjonalnie przy powtarzaniu poprzedniego treningu, z kontrolą dostępu do źródła |
| `name`, `exerciseSnapshot[]` | Niezależna kopia nazwy, ćwiczeń, kolejności, celów, serii, jednostek i instrukcji |
| `state` | `prepared`, `draft`, `partial`, `completed` |
| `note`, `nextNote` | Podsumowanie i wskazówka na następne spotkanie |
| `preparedAt?`, `firstEditedAt?`, `finalizedAt?` | Faktyczne czasy pracy z dokumentacją; nie zastępują czasu wizyty |
| `version`, autorzy i czas zmian | Aktualizowane przez serwer; autor wpisu może być inny niż prowadzący wizytę |

Backend sprawdza, czy klient należy do wskazanej wizyty. Nie można zapisać ćwiczeń przy dowolnym `clientId` podmienionym w żądaniu. Dla usuniętego uczestnika zachowujemy dotychczasową dokumentację do podglądu i audytu. Ponowne dodanie **tego samego klienta do tej samej wizyty** przywraca ten sam zapis, nawet jeśli zmieniło się `sessionParticipantId`.

Termin, aktualny prowadzący, lokalizacja i stan obecności są zwracane z istniejącej wizyty, nie z dowolnych pól edytowalnych przez formularz ćwiczeń. Audyt zachowuje kontekst wcześniejszych zapisów oraz osobę, która faktycznie wpisała wyniki. Przełożenie jednej instancji wizyty cyklicznej nie łączy jej z pozostałymi instancjami.

`WorkoutExercise`: osobne `id`, opcjonalne `sourcePlannedExerciseId`, pola planowane jak wyżej, `trackingKey`, `skipped`, `note`, opcjonalne `replacedExerciseName`, kolejne `sets[]`. Dodanie, zamiana lub pominięcie ćwiczenia dotyczy tej wizyty. Nie aktualizuje automatycznie planu klienta.

`WorkoutSet`:

| Pole | Znaczenie |
| --- | --- |
| `id`, `sortOrder` | Stałe identyfikatory i kolejność serii |
| `value` | `decimal` lub `null`; wykonane powtórzenia, sekundy albo metry |
| `loadValue` | `decimal` lub `null`, dla kg i kg na jedną hantlę |
| `loadText` | Tekst lub `null`, dla gumy/oporu albo ustawienia sprzętu |
| `confirmed` | Potwierdzenie wykonania tej serii; nie jest obecnością na wizycie |

- `null` to brak wpisu, `0` to wpisany wynik. Nie zastępować pustych wyników celami lub poprzednimi wynikami.
- Dla ciężaru w kg przyjmujemy liczbę nieujemną, także zero; dla gumy/ustawienia przechowujemy tekst. Dla `none` oba pola obciążenia pozostają puste.
- Liczby w JSON są liczbami; frontend normalizuje przecinek dziesiętny. `8 / 6 / 10` jest skrótem wprowadzania **trzech osobnych wyników**, nie datą i nie jedną wartością.
- Demo dopuszcza nieujemny wynik dziesiętny, również przy powtórzeniach. Zachować tę możliwość, o ile biznes nie zdecyduje o ograniczeniu powtórzeń do liczb całkowitych.
- Potwierdzenie pustego lub nieprawidłowego wyniku jest odrzucane. Zmiana wyniku potwierdzonej serii cofa jej potwierdzenie.
- Pominięte ćwiczenie zachowuje wpisane dane do audytu, ale jego serie nie są wliczane do wykonania. Odznaczenie pominięcia nie może samo potwierdzić serii.
- Liczba rzeczywistych serii może różnić się od `plannedSets`, maksymalnie 12 w pierwszym wdrożeniu. Nie przepisujemy planowanej liczby serii na podstawie wykonania.

## 3. Cykl pracy z treningiem

| Sytuacja / operacja | Wynik |
| --- | --- |
| Otwieram profil lub modal grafiku bez zapisu | Odczyt kontekstu i propozycji ćwiczeń; samo GET niczego nie tworzy |
| Wybieram „Przygotuj trening” | Powstaje `prepared`: kopia wybranego treningu z pustymi wynikami |
| Wpisuję pierwszą serię bez wcześniejszego przygotowania | Serwer atomowo tworzy kopię i zapisuje wpisane dane jako `draft` |
| Dopisuję lub poprawiam dane | Automatyczny zapis `draft`, bez potwierdzania niewpisanych serii |
| Wybieram „Zapisz trening” | Serwer waliduje i potwierdza wpisane poprawne wyniki; liczy `partial` albo `completed` |
| Wracam do zapisanego treningu | Domyślnie podgląd; jawna akcja „Edytuj zapis” ponownie otwiera edycję i pozostawia wyniki |
| Zmieniam trening danej wizyty | Jawna operacja zastąpienia kopii ćwiczeń; usuwa bieżące wyniki tej wizyty, zachowuje poprzednią treść w audycie |
| Usuwam rozpoczęty zapis | Wycofanie lokalnej dokumentacji tej pary wizyta + klient, z audytem; wizyta i plan pozostają |

`completed` oznacza: co najmniej jedna potwierdzona seria oraz wszystkie serie ćwiczeń niepominiętych mają potwierdzone wyniki. `partial`: co najmniej jedna potwierdzona seria i nie wszystkie wymagane serie uzupełnione. Bez potwierdzonej serii nie można zakończyć zapisu. Status i liczniki (`plannedSetCount`, `actualSetCount`, `confirmedSetCount`, `completionPercent`) oblicza backend według tej samej reguły; stan rozliczenia wizyty nie bierze udziału w obliczeniu.

Odwołana wizyta, nieobecny albo usunięty uczestnik: istniejący zapis dostępny do podglądu; brak nowych wpisów i zastępowania ćwiczeń. Owner może najpierw poprawić wizytę/obecność w istniejącym procesie. Operacja treningowa nie może sama odwracać anulowania lub nieobecności.

Zakończenie lub rozliczenie **odbytej** wizyty nie blokuje automatycznie późniejszego uzupełnienia ćwiczeń uprawnionej osobie. To inna czynność niż korekta finansowa.

Domyślnie odrzucamy wycofanie `partial/completed` przez zwykłą akcję usunięcia roboczego wpisu. Korekta zapisanych wyników wymaga ponownego otwarcia; unieważnienie całego zakończonego wpisu — ownera, powodu i audytu. Demo ma prostsze usuwanie; docelowy interfejs ma respektować `allowedActions` serwera.

Przy logicznym wycofaniu zachowujemy unikalną parę i monotoniczną wersję, także jeśli odczyt zwraca `workout: null`. Ponowne rozpoczęcie reaktywuje ten sam agregat. Nie powstają dwa aktywne zapisy, również po równoczesnym otwarciu z grafiku i profilu.

## 4. Informacje, ocena ruchu, pomiary i samopoczucie

### Informacje o kliencie

Jeden aktualny `CoachingInformation` na `(organizationId, clientId)`:

| Pole | Zawartość |
| --- | --- |
| `goal`, `priorities` | Cel główny i sposób pracy |
| `important` | Najważniejsza wskazówka widoczna także przy zapisie treningu |
| `injuries`, `limitations` | Zgłoszone urazy, historia i ograniczenia istotne dla treningu |
| `activity`, `work` | Aktywność poza studiem i charakter pracy |
| `sleep`, `nutrition`, `hydration` | Sen, regeneracja, odżywianie i nawodnienie |
| `version`, autor i czas zmiany | Rozpoznanie aktualnej wersji; historia poprzedniej treści w audycie |

Pola są opcjonalne; brak wywiadu nie blokuje zapisania ćwiczeń. Brak danych to puste wartości, nie wygenerowany opis. `goal` w wywiadzie i `goal` konkretnego planu są rozdzielone: pierwszy dotyczy współpracy, drugi danego bloku treningowego. Nie synchronizować ich automatycznie.

### Ocena ruchu

`MovementAssessment`: `id`, organizacja, klient, `assessmentDate`, `name`, `leftResult`, `rightResult`, `note`, opcjonalne `sessionId`, wersja i autorzy. Wyniki tekstowe, np. „9 cm” albo „Swobodnie”. Wymagane: nazwa, data oraz co najmniej wynik jednej strony lub obserwacja. Nowa ocena jest nowym wpisem, nie nadpisaniem poprzedniej.

Odczyt: historia według daty oraz ostatni wpis każdego testu. Przy remisie dat rozstrzygają `createdAt`, następnie `id`. W pierwszym wdrożeniu grupa testu może być określana dokładną znormalizowaną nazwą; zmiana nazwy nie może potajemnie scalać dwóch testów.

### Pomiary

`Measurement`: `id`, organizacja, klient, `measuredOn`, `values`, `note`, opcjonalne `sessionId`, wersja i autorzy.

| Klucze `values` | Znaczenie | Jednostka |
| --- | --- | --- |
| `weight` | Masa ciała | kg |
| `waist`, `abdomen`, `chest`, `hip` | Talia, pas, klatka piersiowa, biodra — osobne wartości | cm |
| `thighL`, `thighR` | Udo lewe / prawe | cm |
| `armL`, `armR` | Ramię lewe / prawe | cm |
| `calfL`, `calfR` | Łydka lewa / prawa | cm |
| `forearmL`, `forearmR` | Przedramię lewe / prawe | cm |

Każda podana wartość jest dodatnią liczbą dziesiętną; co najmniej jeden pomiar wymagany. Nieuzupełnione pozycje są pomijane albo mają `null`; nigdy zero. Nie uzupełniać ich automatycznie poprzednim pomiarem. Dwa pomiary w jednym dniu są dozwolone — nie stosować unikalności po dacie. Backend zwraca identyfikator każdego wpisu i jednoznaczne sortowanie.

Wykres wybranej wartości pomija brakujące wartości. Różnica odnosi się do poprzedniego wpisu zawierającego **tę samą wartość**, nie do niepełnego sąsiedniego wiersza. Opcjonalne powiązanie z wizytą wymaga tego samego klienta i organizacji.

### Samopoczucie

`WellbeingEntry`: `id`, organizacja, klient, `entryDate`, `sleep`, `energy`, `recovery`, `stress`, `pain?`, `area`, `note`, opcjonalne `sessionId`, wersja i autorzy.

- Sen, energia, regeneracja i stres: liczby całkowite 1–5. Dla pierwszych trzech 1 oznacza bardzo słabo, 5 bardzo dobrze; dla stresu 1 niewielki, 5 bardzo duży.
- Dolegliwości: opcjonalna liczba 0–10; brak odpowiedzi różni się od zera.
- Obszar dolegliwości i uwagi: tekst. Dodanie wpisu nie jest diagnozą ani warunkiem wejścia na trening.
- Pomiary, oceny i samopoczucie można poprawiać z kontrolą wersji i zachowaniem poprzedniej treści. Usunięcie jest logiczne i audytowane, nie kasuje sąsiednich wpisów.
- Daty przyszłe dla tych trzech typów wpisów są odrzucane w odniesieniu do dnia w strefie studia. Plan i przygotowanie przyszłej wizyty mogą dotyczyć przyszłości.

## 5. Uprawnienia

Poniższe zasady są proponowanym minimum do zaakceptowania przed wdrożeniem. Mają być egzekwowane na serwerze dla każdego odczytu i zapisu, niezależnie od widoczności przycisków.

Definicje:

- **Owner**: właściciel w aktualnej organizacji; ma prawa również do klientów przypisanych innym trenerom i innych lokalizacji tej organizacji.
- **Trener prowadzący**: trener jawnie przypisany do prowadzenia klienta. Wykorzystać obecne powiązanie klient–trener; jeśli dopuszczamy kilku prowadzących, potrzebne `ClientCoachingAccess` z aktywnym zakresem dostępu, a nie porównanie nazwisk.
- **Trener zastępujący**: prowadzi konkretną wizytę, ale nie jest stałym prowadzącym klienta. Ma zakres tej wizyty, nie całego profilu. Proponowane okno robocze: od przydzielenia wizyty do 7 dni po jej zakończeniu; wcześniejsze odwołanie/odebranie przydziału kończy możliwość edycji. Dłuższy dostęp wymaga jawnego nadania przez ownera. To polityka do potwierdzenia przez biznes, nie funkcja obecnego dema.
- **Były prowadzący**: nie ma już bieżącego przypisania ani zastępstwa. Samo autorstwo dawnego wpisu nie daje dostępu do aktualnego wywiadu i pomiarów.

| Operacja | Owner | Trener prowadzący | Zastępstwo w swoim zakresie | Inny / były trener | Klient |
| --- | --- | --- | --- | --- | --- |
| Bieżące plany klienta i historia jego treningów | Odczyt | Odczyt | Bieżący plan i wyniki niezbędne do swojej wizyty | Brak | Brak w tym wdrożeniu |
| Przygotowanie, edycja i aktywacja planu klienta | Tak | Tak | Nie; może zmienić ćwiczenia swojej wizyty | Nie | Nie |
| Przygotowanie i zapis wyników swojej wizyty | Tak, każdej wizyty | Tak, gdy jest prowadzącym tej wizyty | Tak, swojej wizyty | Nie | Nie |
| Zmiana zapisu wizyty innego trenera | Tak | Tylko odczyt | Nie | Nie | Nie |
| Wywiad, oceny, pomiary i samopoczucie klienta | Odczyt i edycja | Odczyt i edycja | Odczyt wskazówek i ograniczeń w kontekście wizyty; dodanie własnego pomiaru/obserwacji, bez zmieniania cudzego wywiadu | Brak | Brak |
| Odczyt aktywnych szablonów studia i tworzenie kopii | Tak | Tak | Tak, jeśli jest aktywnym trenerem organizacji | Aktywny trener: tak, bez danych klienta | Nie |
| Dodanie szablonu | Tak | Tak | Tak, jako aktywny trener | Aktywny trener: tak | Nie |
| Zmiana/archiwizacja szablonu | Każdego | Własnego; cudzy można skopiować | Własnego | Własnego, jeśli nadal jest aktywnym trenerem | Nie |
| Logiczne usunięcie pomiaru/oceny/samopoczucia | Każdego | Własnego wpisu przy bieżącym dostępie | Własnego wpisu w oknie zastępstwa | Nie | Nie |
| Unieważnienie zakończonego zapisu treningu | Tak, z powodem | Nie; może poprawić własny uprawniony zapis | Nie | Nie | Nie |

Doprecyzowania:

- Nowy prowadzący z bieżącym uprawnieniem widzi wcześniejszą dokumentację klienta, aby zachować ciągłość pracy. Autor pozostaje widoczny; nie przepisujemy autorstwa na nowego trenera.
- Proponujemy byłemu prowadzącemu pozostawić wyłącznie odczyt historycznej kopii **własnej wizyty**, jeśli nadal jest aktywnym pracownikiem organizacji i ma prawo jej odczytu w grafiku. Bez dostępu do bieżących informacji, pomiarów oraz cudzych treningów. Owner może odebrać także ten zakres. Decyzja o tej retencji dostępu wymaga potwierdzenia przez biznes.
- Podgląd grafiku, wspólna lokalizacja, rola `trainer`, znajomość `clientId` ani autorstwo szablonu **nie są** samodzielnymi uprawnieniami do danych zdrowotnych klienta.
- Archiwalny klient: odczyt według dotychczasowych praw, brak nowych zapisów i edycji do przywrócenia klienta. Dezaktywowany pracownik nie uzyskuje dostępu historycznego.
- Bez dostępu do innej organizacji dla wszystkich ról. Wszystkie referencje źródłowe, kopie, listy, wyszukiwarki i wykresy muszą stosować tę samą izolację.
- Prawa do finansowej korekty sesji i `Session.canEdit` nie mogą zastępować praw do ćwiczeń. Demo miejscami używa obecnego `canEdit`; przy integracji zastępujemy to osobnymi możliwościami zwracanymi przez backend.

Odczyt zwraca `allowedActions` odpowiedniego zasobu, np. `canView`, `canEditPlan`, `canViewInformation`, `canEditInformation`, `canAddMeasurement`, `canEditWorkout`, `canPrepareWorkout`, `canFinalizeWorkout`, `canReopenWorkout`, `canReplaceWorkout`, `canDiscardWorkout`. Przy zablokowaniu operacji zwraca także stabilny `reasonCode`, np. `ClientArchived`, `SessionCancelled`, `ParticipantAbsent`, `ParticipantRemoved`, `AssignedTrainerRequired`, `SubstitutionExpired`.

Zbiorczy odczyt uczestników nie może przez przypadek zwrócić pełnych wywiadów wszystkich osób osobie uprawnionej tylko do jednej z nich. Dla braku prawa do szczegółów zwracamy ograniczoną informację o dostępności; wrażliwe dane pobieramy po sprawdzeniu prawa do wybranego klienta.

## 6. Potrzebne operacje i proponowane adresy

Ścieżki są względne wobec obecnego `/api`. Proponowany wspólny prefiks `coaching` dla ownera i trenera; role różnią się zakresem dostępu, a nie kopią danych. Obecny frontend komunikuje się przez `/api/backend/...`; po integracji zachowuje ten mechanizm. Nie wywołuje nowej bazy bezpośrednio.

### Kontekst profilu i grafiku

| Metoda i ścieżka | Zawartość / działanie |
| --- | --- |
| `GET coaching/clients/{clientId}/overview` | Uprawnienia sekcji, skrót aktywnego planu, najbliższa/trwająca wizyta, rozpoczęte zapisy, ważna wskazówka i ostatni dostępny pomiar według uprawnień |
| `GET coaching/clients/{clientId}/visits?from=&to=&page=&pageSize=&order=` | Wizyty tego klienta, kompletne identyfikatory, termin, prowadzący, lokalizacja, obecność, stan jego treningu i możliwości działania. Identyczny kontrakt dla uprawnionego trenera i ownera |
| `GET coaching/sessions/{sessionId}/participants` | Osoby tej wizyty: `clientId`, nazwa, obecność, `workoutId?`, stan, liczniki i dostępne działania; bez pełnych wywiadów i wyników wszystkich klientów |
| `GET coaching/sessions/{sessionId}/clients/{clientId}/workout` | Jedna odpowiedź: kontekst wizyty i klienta, `workout` lub `null`, `workoutVersion`, propozycja przygotowania, poprzednie porównywalne wyniki, najważniejsza wskazówka, uprawnienia |

To zastępuje obecne obejście dema: pobieranie wielu stron wizyt ownera i łączenie przez frontend listy grafiku z ostatnimi sesjami trenera. Backend filtruje **po `clientId`**, nie po tytule wizyty, nazwisku lub `clientsDisplayName`. `recent` nie zastępuje listy przyszłych wizyt. Bezpośredni adres z `sessionId` działa także poza aktualnym zakresem listy.

Domyślny wybór: wskazana w adresie wizyta → trwająca → najbliższa przyszła nieodwołana → ostatnia nieodwołana. Brak wizyt daje pusty stan i możliwość pracy nad planem. Sam brak wizyty nie tworzy treningu „na dzisiaj”. W pierwszym wdrożeniu nie dodajemy samodzielnego dziennika treningów poza grafikiem.

Propozycja A/B musi być jawna: pierwsza wersja może sugerować wariant na podstawie ostatniego zakończonego treningu w tym samym planie, z możliwością ręcznego wyboru. Odczyt i samo przygotowanie nie oznaczają wykonania treningu i nie zaliczają go do postępów.

### Plany i szablony

| Metoda i ścieżka | Działanie |
| --- | --- |
| `GET coaching/clients/{id}/plans?state=&page=&pageSize=` | Aktywny, robocze i archiwalne plany; aktywny również w overview |
| `POST coaching/clients/{id}/plans` | Nowy roboczy plan: pełna treść lub wskazanie wersji szablonu / planu źródłowego do skopiowania |
| `GET coaching/clients/{id}/plans/{planId}` | Pełny plan, bieżąca wersja, numer wersji i uprawnienia |
| `PUT coaching/clients/{id}/plans/{planId}` | Atomowy zapis struktury: nazwy, okres, treningi, ćwiczenia, kolejność i szczegóły. Nowa niezmienna wersja treści |
| `POST .../plans/{planId}/activate` | Atomowe zastąpienie aktywnego planu; wymagane wersje planu docelowego i aktualnego aktywnego planu |
| `POST .../plans/{planId}/archive` | Archiwizacja planu, bez usuwania zapisanych wizyt; aktywny może zostać zarchiwizowany również bez następcy |
| `GET .../plans/{planId}/revisions` | Historia wersji, autorów i dat; pojedyncza wersja do podglądu/kopii |
| `GET coaching/plan-templates?search=&includeArchived=&page=&pageSize=` | Szablony studia, liczby treningów/ćwiczeń i prawa do edycji |
| `POST coaching/plan-templates` | Nowy szablon: treść lub wskazanie dozwolonej wersji planu klienta; kopiowane są wyłącznie założenia |
| `GET/PUT coaching/plan-templates/{templateId}` | Pełna treść / zapis nowej wersji z kontrolą uprawnień i wersji |
| `POST coaching/plan-templates/{templateId}/archive` | Archiwizacja, bez zmiany planów utworzonych na jego podstawie |
| `GET coaching/exercises?search=&page=&pageSize=` | Wyszukiwanie podpowiedzi ćwiczeń bez konieczności pobierania całego katalogu |

Jeśli backend wydziela katalog ćwiczeń, potrzebne także tworzenie i edycja własnej pozycji oraz archiwizacja; trener zmienia własne, owner wszystkie. Własne ćwiczenie wpisane w planie można zapisać bez publikowania go jako wspólnego szablonu lub elementu katalogu.

### Trening jednej osoby z jednej wizyty

Dla poniższych operacji `W = coaching/sessions/{sessionId}/clients/{clientId}/workout`.

| Metoda i ścieżka | Działanie |
| --- | --- |
| `POST W/prepare` | Tworzy kopię wskazanej wersji planu i wariantu albo poprzedniego treningu. Wyniki puste. Istniejącego zapisu nie nadpisuje |
| `PUT W` | Automatyczny zapis pełnego dokumentu **tego jednego treningu**. Pierwszy zapis z `expectedVersion: 0` może atomowo utworzyć `draft` z pierwszą wpisaną serią |
| `POST W/finalize` | Waliduje i potwierdza wpisane wyniki, ustala `partial/completed`; zwraca kanoniczną treść i liczniki |
| `POST W/reopen` | Jawne otwarcie zapisu do poprawy; zachowuje wyniki i poprzednie zatwierdzenie w audycie |
| `POST W/replace` | Zastępuje ćwiczenia na tej wizycie nową kopią z planu; wersja i jawne potwierdzenie wyczyszczenia wyników są wymagane |
| `POST W/discard` | Logiczne wycofanie `prepared/draft` przy zachowaniu audytu i tożsamości pary; zakończony wpis wymaga osobnego prawa ownera i powodu |
| `GET coaching/clients/{id}/workouts?state=&from=&to=&page=&pageSize=` | Historia i rozpoczęte wpisy z kontekstem wizyt; nie sama lista wizyt rozliczeniowych |
| `GET coaching/clients/{id}/exercise-progress?trackingKey=&measurementKind=&loadUnit=&from=&to=&page=&pageSize=` | Porównywalne wyniki danego ćwiczenia z zakończonych zapisów, z datą, jednostką i referencją do wizyty |

Nie zapisujemy na każdą serię całej kartoteki klienta, jego pomiarów ani wszystkich wizyt. `prepare/replace` przyjmuje identyfikator **wersji** źródła; źródło sprawdzane jest po stronie serwera. Przy pierwszym automatycznym `PUT` frontend może przesłać kopię widoczną w edytorze wraz z pochodzeniem. Źródło musi być dostępne i zgodne z klientem; dopuszczamy świadome zmiany ćwiczeń dla tej wizyty. Starsza istniejąca wersja planu nie jest po cichu zastępowana najnowszą.

### Informacje i pomiary

| Metoda i ścieżka | Działanie |
| --- | --- |
| `GET/PUT coaching/clients/{id}/information` | Aktualny wywiad / zapis z kontrolą wersji; brak wpisu daje pusty formularz i wersję 0 |
| `GET/POST coaching/clients/{id}/movement-assessments` | Historia i utworzenie oceny; filtry po nazwie/testach i dacie, opcjonalnie `latestPerTest` |
| `PUT/DELETE .../movement-assessments/{assessmentId}` | Korekta / logiczne usunięcie z kontrolą wersji i praw do konkretnego wpisu |
| `GET/POST coaching/clients/{id}/measurements` | Historia / nowy pomiar |
| `PUT/DELETE .../measurements/{measurementId}` | Korekta / logiczne usunięcie |
| `GET coaching/clients/{id}/measurement-progress?field=&from=&to=&page=&pageSize=` | Punkty jednej miary, jej jednostka, ostatni wynik i poprzedni dostępny wynik |
| `GET/POST coaching/clients/{id}/wellbeing` | Historia / nowy wpis samopoczucia |
| `PUT/DELETE .../wellbeing/{entryId}` | Korekta / logiczne usunięcie |

Nowe wpisy okresowe przyjmują `commandId`. Wszystkie modyfikacje wymagają wersji. Jeśli dotychczasowy mechanizm usuwania nie obsługuje body/nagłówka wersji, użyć komendy `POST .../archive` zamiast usuwać bez kontroli konfliktu. Zapis opcjonalnego `sessionId` zawsze sprawdza przynależność klienta do wizyty.

## 7. Kontrakt zapisu, ponowienia i równoczesna praca

Przykładowy zapis pierwszej serii — identyfikatory są wyłącznie ilustracją kontraktu:

```json
{
  "commandId": "72d8c427-743b-4b9f-aaf9-c86a20d903f6",
  "expectedVersion": 0,
  "source": {
    "planId": "b5385f6c-bd55-4984-85c3-bff30e38b997",
    "planRevisionId": "90e66c5f-dfa3-405a-92e1-7c81f4f28c87",
    "routineId": "b0b1695b-e58c-4c87-89e2-7f977af29c37"
  },
  "name": "Trening A",
  "note": "",
  "nextNote": "",
  "exercises": [
    {
      "id": "0fd92ca6-b70b-46c1-8c46-c6a2c05347ea",
      "sourcePlannedExerciseId": "9e809822-1ad1-413f-a608-13edccf18054",
      "exerciseDefinitionId": null,
      "trackingKey": "d5620bb5-03e3-469e-809c-3a8bcd8d7f0d",
      "sortOrder": 0,
      "name": "Przysiad goblet",
      "sectionName": "Główne",
      "measurementKind": "reps",
      "plannedSets": 3,
      "targetText": "8–10",
      "loadTargetText": "16",
      "loadUnit": "kg",
      "restText": "90",
      "tempoText": "",
      "instructions": "Spokojne zejście",
      "skipped": false,
      "note": "",
      "sets": [
        { "id": "98222238-243d-4ed1-8ef4-b69e12b9f2f1", "sortOrder": 0, "value": 9, "loadValue": 14, "loadText": null, "confirmed": false },
        { "id": "09a498e0-788c-45e3-9bc5-5476dc5517ef", "sortOrder": 1, "value": null, "loadValue": null, "loadText": null, "confirmed": false },
        { "id": "530cfbd0-c730-4ecd-98c1-4f02ea4b58d8", "sortOrder": 2, "value": null, "loadValue": null, "loadText": null, "confirmed": false }
      ]
    }
  ]
}
```

Zasady:

- `sessionId` i `clientId` pochodzą ze ścieżki. Identyfikatory nowych wierszy/serii mogą być UUID nadanymi przez frontend; serwer sprawdza ich zakres i nie pozwala przejąć wiersza innej wizyty.
- Każdy zapis wysyła `expectedVersion` odczytaną z ostatniej zaakceptowanej odpowiedzi. Pierwszy nieistniejący zasób ma wersję 0. Po wycofaniu treningu nadal obowiązuje wersja zwrócona obok `workout: null`, a nie ponownie 0.
- Serwer zapisuje cały pojedynczy agregat atomowo, zwiększa `version` i zwraca aktualną treść, liczniki, datę, autora oraz `allowedActions`.
- Niezgodna wersja: `409 VersionConflict` z aktualnym numerem wersji, autorem i czasem zmiany. Bez cichego nadpisania i bez automatycznego scalenia różnych wyników tej samej serii. Front zachowuje własny tekst i pozwala porównać zmiany.
- Każda komenda ma `commandId`, unikalne w kontekście organizacji i użytkownika. Identyczne ponowienie zwraca ten sam rezultat bez kolejnego wpisu/audytu. Ten sam klucz z inną treścią: `409 CommandConflict`. Sprawdzenie powtórzonej komendy poprzedza kontrolę starej wersji, ale następuje po aktualnej autoryzacji — odebranie dostępu musi blokować także odczyt zapamiętanego wyniku komendy.
- Błąd/zerwane połączenie nie może skasować pól. Front zachowuje niezapisany tekst w pamięci, pokazuje stan zapisu i ponawia identyczną komendę. Rzeczywiste informacje zdrowotne i pomiary nie są automatycznie przenoszone do stałego `localStorage` tak jak dane dema.
- Front kolejkuje zapisy jednego treningu: debounce ok. 500–800 ms, zapis po opuszczeniu pola, opróżnienie kolejki przed finalizacją. Nie wysyła równolegle kolejnych pełnych wersji tego samego treningu.
- Przed finalizacją i zmianą/wycofaniem treningu musi zakończyć się poprzedni zapis. `finalize` działa na oczekiwanej wersji i jest transakcyjne; nie zatwierdza przypadkiem starszego zestawu wyników.
- Dwa widoki / urządzenia: odczyt po powrocie do karty oraz po zmianach, kontrola wersji i konflikt obowiązkowe. Powiadomienia na żywo mogą być późniejszym rozszerzeniem; nie są konieczne do pierwszego wdrożenia.
- `activate` dodatkowo przyjmuje `expectedActivePlanId` oraz jego wersję (albo `null` i wersję stanu przypisania, gdy brak aktywnego). Konflikt równoczesnych aktywacji nie może wyłączyć planu wybranego przez drugą osobę.
- `overview` zwraca `activePlanAssignmentVersion`; zmiana albo wyłączenie aktywnego planu zwiększa ten numer, również przy przejściu do braku aktywnego planu.

Odpowiedź szczegółów treningu musi zawierać co najmniej:

```text
client: id, fullName
visit: sessionId, startAt, endAt, trainerId, trainerFullName,
       locationId, locationName, status, attendanceStatus, timeZone
workout: null | pełny SessionWorkout z ćwiczeniami i seriami
workoutVersion: liczba, również przy workout=null po wycofaniu
suggestion: null | planId, planRevisionId, routineId, name, exerciseSnapshot
previousResults: ostatnie porównywalne potwierdzone serie z datą i sessionId
important: najważniejsza aktualna wskazówka, tylko przy odpowiednim dostępie
allowedActions: możliwości i przyczyny blokad
```

Gdy użytkownik ma dostęp do treningu, ale nie do wywiadu, otrzymuje dozwoloną część odpowiedzi i jawną niedostępność pozostałych sekcji, nie cały wywiad ukryty wyłącznie CSS.

### Błędy i walidacja

- `400`: błędne pole, z `code`, `fieldErrors` i identyfikatorem śledzenia błędu; frontend tłumaczy znane kody na komunikaty po polsku.
- `401`: wygasłe logowanie; `403`: niedozwolona czynność w dostępnym zakresie; `404`: nieistniejący lub niedostępny zasób, w szczególności inna organizacja; `409`: konflikt wersji, komendy albo reguły biznesowej.
- Potrzebne kody: `VersionConflict`, `CommandConflict`, `WorkoutAlreadyExists`, `ActivePlanChanged`, `ClientArchived`, `SessionCancelled`, `ParticipantAbsent`, `ParticipantRemoved`, `SourceUnavailable`, `NoPerformedSets`, `InvalidSetValue`.
- Nie traktować błędu odczytu jak pustej historii ani braku pomiarów. Listy naprawdę puste zwracają `items: []`.
- Limity proponowane dla pierwszej wersji: nazwa 200 znaków, cel/opis/wskazówki do 4000, pozostałe długie notatki do 10000; do 20 treningów w planie, do 50 ćwiczeń w treningu, od 1 do 12 serii w ćwiczeniu. Błędy limitów jawne, bez obcinania treści. Backend publikuje limity, aby formularze stosowały te same zasady.

## 8. Historia, wykresy i wydajność

- Zapis `prepared/draft` jest widoczny jako przygotowany/rozpoczęty, ale nie wchodzi do wykresu wykonania. Do postępów wchodzą tylko potwierdzone serie niepominiętych ćwiczeń z `partial/completed`, po uwzględnieniu aktualnego stanu anulowania/obecności wizyty.
- Porównujemy wyniki tego klienta dla tego samego `trackingKey`, sposobu pomiaru i jednostki obciążenia. Nie porównujemy automatycznie kg łącznie z kg na hantlę, czasu z liczbą powtórzeń ani dwóch różnych ćwiczeń o podobnych nazwach.
- „Poprzedni wynik” pochodzi z ostatniej **wcześniejszej** wizyty z poprawnym porównywalnym wynikiem; wykluczamy aktualną i późniejsze wizyty. Zwracamy datę i źródłowy zapis, nie samą liczbę.
- Przy kg wykres dema pokazuje największy potwierdzony ciężar; bez kg najwyższy wynik serii w danej jednostce. To opis wartości, nie automatyczna ocena, czy większy wynik oznacza lepszą technikę lub postęp.
- Dane wykresu nie mogą pochodzić wyłącznie z bieżącej strony historii. Backend zapewnia osobny zakres punktów i informację o paginacji/kompletności.
- Kalendarz otrzymuje lekkie stany zapisów uczestników w odpowiedzi zbiorczej lub jednym odczycie podsumowań dla zakresu. Nie pobiera każdego planu i wszystkich serii osobno dla każdej karty.
- Otwarcie zapisu jednej osoby ma wymagać jednego głównego odczytu kontekstu. Nie dociągamy osobno nazwy, uprawnień i poprzedniej serii dla każdego ćwiczenia.
- Indeksy: unikalny zapis wizyta–klient–organizacja; jeden aktywny plan klienta; listy po organizacji, kliencie i dacie; ćwiczenia i serie po rodzicu i kolejności. Zapytania muszą filtrować organizację i uprawnienia przed stronicowaniem.

## 9. Audyt, istniejące funkcje i uruchomienie

- Historia zmian obejmuje tworzenie/zmianę/aktywację/archiwizację planów i szablonów, przygotowanie/zapis/finalizację/ponowne otwarcie/wycofanie treningu, zamianę ćwiczeń oraz zmiany informacji, pomiarów, ocen i samopoczucia.
- Zachowujemy autora, czas, wersję przed/po i powód tam, gdzie jest wymagany. Zmiana przez ownera nie podszywa się pod trenera prowadzącego.
- Audyt zawierający treść wywiadu i pomiarów ma odpowiednie ograniczenia odczytu. Ogólny dziennik aktywności, log błędu i telemetria nie powinny kopiować pełnych informacji zdrowotnych, notatek ani treści formularzy.
- Archiwizacja klienta, trenera, szablonu lub planu nie uruchamia kaskadowego usuwania dokumentacji. Fizyczne usunięcie wizyty z dokumentacją wymaga zachowania powiązania historycznego/tombstone i podlega obecnym zasadom usuwania danych.
- Zmiana wizyty/obecności aktualizuje kontekst oraz możliwości działania i wyłącza nieaktualny wpis z postępów; zachowuje samą historię ćwiczeń. Bez kaskadowego kasowania wyników i bez automatycznej zmiany rozliczeń przez ten moduł.
- Dotychczasowy plik z planem klienta pozostaje osobną funkcją. Nie zakładamy automatycznego odczytu zawartości Excela/PDF ani odtworzenia historycznych treningów z pliku.
- Baza produkcyjna zaczyna z pustymi nowymi sekcjami. Przykładowych wywiadów, pomiarów i treningów z przeglądarki nie importujemy do rzeczywistych klientów. Migracja danych historycznych to oddzielne zadanie z potwierdzonym źródłem i mapowaniem.
- Podgląd Vercel tego brancha pozostaje demem zapisu ćwiczeń. Korzysta z dotychczasowego logowania i odczytów profili/grafiku; sam link do podglądu nie nadaje uprawnień do studia. Udostępnienie biznesowi wymaga właściwego konta i ustawionego dostępu do podglądu.

## 10. Kolejność realizacji

1. Izolacja organizacji, uprawnienia, modele i wersjonowanie; szczegóły uczestnika wizyty oraz lista wizyt po `clientId` dla obu ról.
2. Plany klienta, warianty treningów, niezależne kopie i biblioteka szablonów.
3. Przygotowanie wizyty, automatyczny zapis serii, potwierdzanie częściowego/pełnego treningu, ponowne otwarcie i konflikty.
4. Informacje o kliencie, oceny ruchu, pomiary i samopoczucie z historią.
5. Podsumowania do grafiku, poprzednie wyniki, historia i wykresy; pełne scenariusze dostępu i regresja obecnych rozliczeń.

Każdy etap obejmuje kontrolę uprawnień i audyt. OpenAPI ma zawierać schematy, przykłady, mapowanie stanów, ograniczenia i błędy. Do integracji potrzebne konta ownera, dwóch trenerów z różnymi przypisaniami, przypadek zastępstwa oraz dwie organizacje na danych testowych.

## 11. Kryteria odbioru

1. Wpis serii z grafiku jest widoczny po otwarciu dokładnie tej wizyty w profilu, po odświeżeniu i na drugim urządzeniu uprawnionej osoby.
2. Dwie osoby jednej wizyty i dwie wizyty jednej osoby tego samego dnia mają niezależne wyniki.
3. Przełożenie wizyty lub zmiana prowadzącego zachowuje wyniki, autora i pochodzenie planu; nowe prawa dostępu uwzględniają zmianę prowadzącego.
4. Równoczesne pierwsze wpisy z dwóch okien nie tworzą dwóch zapisów. Powtórzenie komendy po utracie odpowiedzi nie dubluje pomiaru ani planu.
5. Przygotowanie treningu oraz kopiowanie poprzedniego nie wypełniają wykonanych wyników. `0` i pusta seria mają różne znaczenie.
6. Zapis częściowy pozostawia brakujące serie puste; zamiana ćwiczenia i pominięcie nie przepisują planu ani nie fałszują liczników.
7. Zmiana planu i szablonu zachowuje treść wcześniejszych wizyt. Świadome „Zmień trening” działa tylko na wybraną wizytę i ma historię poprzedniej treści.
8. Po konflikcie wersji własne niezapisane wartości pozostają w edytorze; cudze wyniki nie są nadpisywane po cichu.
9. Trener nie edytuje dokumentacji cudzej wizyty, własnego zakończonego zastępstwa poza zakresem ani profilu obcego klienta przez zmianę identyfikatora. Owner widzi i prowadzi dowolnego klienta swojej organizacji.
10. Żadna rola nie pobiera danych innej organizacji, również przez źródłowy plan, szablon, historię wersji, wykres lub identyfikator wiersza serii.
11. Zapis ćwiczeń nie zmienia obecności, pakietu, salda, rozliczenia trenera, stanu wizyty ani Outlooka. Odbyta i rozliczona wizyta nadal pozwala uprawnionej osobie uzupełnić wyniki.
12. Anulowanie/nieobecność nie kasuje dokumentacji; blokuje edycję i wyłącza taki trening z postępów. Przywrócenie udziału zachowuje ten sam zapis.
13. Wywiad i oceny pozostają przy kliencie po zmianie trenera. Niepełny wywiad nie blokuje treningu. Klient nie widzi wewnętrznych notatek w swoim panelu w tym wdrożeniu.
14. Pomiar z samą talią nie zeruje masy ciała. Dwa wpisy z tą samą datą pozostają rozróżnialne. Wykres pomija brakujące wartości i rozróżnia jednostki.
15. Przykładowe dane dema nie pojawiają się w bazie rzeczywistych klientów po podłączeniu integracji.

## 12. Decyzje do potwierdzenia przez biznes

Dokument podaje konkretne rekomendacje, aby backend mógł oszacować i zaplanować pracę. Przed włączeniem zapisu na rzeczywistych danych potwierdzić:

- Czy klient może mieć kilku stałych prowadzących, czy tylko obecne pojedyncze przypisanie? Rekomendacja: model dostępu gotowy na kilku, początkowo z obecnym trenerem głównym.
- Okno i zakres zastępstwa: rekomendacja do 7 dni po wizycie, odczyt niezbędnego kontekstu, edycja własnej wizyty i dodawanie własnych obserwacji, bez zmiany planu i wywiadu klienta.
- Odczyt własnych historycznych wizyt przez byłego prowadzącego: rekomendacja ograniczona kopia własnego treningu, bez bieżącej kartoteki; owner może odebrać dostęp.
- Edycja wspólnych szablonów: rekomendacja trener zmienia własne, kopiuje cudze; owner zarządza wszystkimi.
- Udostępnienie planu lub wyników w panelu klienta: poza tym wdrożeniem; domyślnie brak dostępu do nowej dokumentacji.

Pozostałe reguły, szczególnie powiązanie wizyta + klient, niezależne kopie, brak wpływu na rozliczenia i odporność na utratę wyników, są wymaganiami bazowymi do wdrożenia.
