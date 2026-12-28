# UX i język aplikacji

- ATLAS jest produktem dla realnych klientów studia treningowego, trenerów i ownerów.
- Teksty w UI mają brzmieć naturalnie i po polsku, jak komunikaty gotowego produktu.
- Nie używaj wobec użytkownika terminów technicznych: backend, endpoint, request, DTO, API, rekord, encja, status enum itp.
- Nie opisuj mechaniki systemu, jeśli klient nie musi jej znać.
- Unikaj technicznych i sztucznych sformułowań typu:
  - „Pakiet został utworzony”
  - „Utworzysz pakiet do opłacenia”
  - „Operacja zakończona pomyślnie”
- Zamiast tego pisz językiem działania użytkownika:
  - „Pakiet czeka na opłacenie”
  - „Po opłaceniu pakietu możesz zapisać się na zajęcia”
  - „Płatność została potwierdzona”
- Toasty i błędy backendu tłumacz na zrozumiały komunikat użytkownika, jeśli znaczenie jest znane.
- Nie pokazuj klientowi surowych angielskich komunikatów backendu.
- CTA mają mówić jasno, co się stanie: „Przejdź do płatności”, „Opłać pakiet”, „Zapisz się na zajęcia”.
- Ownerowi można pokazywać więcej szczegółów operacyjnych, ale nadal bez niepotrzebnego technicznego żargonu.

# Publikacja na produkcję

- Stała procedura i identyfikatory projektu są w `docs/production-deploy.md`.
- Standardowa publikacja to commit i push do `origin/main`; połączenie Git uruchamia produkcję Vercel automatycznie.
- Przy rutynowym wdrożeniu korzystaj z tej procedury. Do dokumentacji Vercel wracaj dopiero przy błędzie lub zmianie sposobu publikacji.
- Nie powtarzaj zakończonych testów tylko z powodu publikacji. Jeśli użytkownik prosi o publikację bez dodatkowych testów, sprawdź jedynie wynik wdrożenia i właściwy commit.
