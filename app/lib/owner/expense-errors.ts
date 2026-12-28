import { ApiError, getErrorMessage } from "../backend";

const messages: Record<string, string> = {
  ExpenseReportInvalidMonth: "Wybierz poprawny miesiąc i rok od 2000 do 2100.",
  ExpenseReportNoDocuments: "W tym miesiącu ta działalność nie ma dokumentów PDF, JPG ani PNG do pobrania.",
  LegalEntityNotFound: "Nie znaleziono działalności. Odśwież listę i wybierz ją ponownie.",
  ExpenseAttachmentFileRequired: "Wybierz plik do dodania.",
  ExpenseAttachmentEmpty: "Wybrany plik jest pusty. Wybierz inny plik.",
  ExpenseAttachmentTooLarge: "Wybrany plik jest zbyt duży. Wybierz mniejszy plik.",
  ExpenseAttachmentUnsupportedType: "Dodaj dokument w formacie PDF, JPG lub PNG.",
  ExpenseAttachmentLimitReached: "Osiągnięto limit dokumentów dodatkowych przy tym wydatku.",
  ExpenseAttachmentKindUnknown: "Wybierz rodzaj dokumentu.",
  ExpenseNotFound: "Nie znaleziono wydatku. Odśwież listę i spróbuj ponownie.",
  ExpenseAttachmentNotFound: "Nie znaleziono dokumentu. Odśwież wydatek i spróbuj ponownie.",
};

export function getExpenseErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError) || !error.payload || typeof error.payload !== "object") {
    return getErrorMessage(error, fallback);
  }

  const payload = error.payload as { code?: unknown; details?: { maxMb?: unknown; max?: unknown } };
  const code = typeof payload.code === "string" ? payload.code : "";
  if (code === "ExpenseAttachmentTooLarge") {
    const maxMb = payload.details?.maxMb;
    if (typeof maxMb === "number" && Number.isFinite(maxMb) && maxMb > 0) {
      return `Plik może mieć najwyżej ${new Intl.NumberFormat("pl-PL").format(maxMb)} MB.`;
    }
  }
  if (code === "ExpenseAttachmentLimitReached") {
    const max = payload.details?.max;
    if (typeof max === "number" && Number.isSafeInteger(max) && max > 0) {
      return `Przy tym wydatku możesz dodać najwyżej ${max} dokumentów dodatkowych.`;
    }
  }
  return Object.hasOwn(messages, code) ? messages[code] : getErrorMessage(error, fallback);
}

export async function withExpenseErrors<T>(operation: Promise<T>, fallback: string): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    throw new ApiError(getExpenseErrorMessage(error, fallback), {
      status: error.status,
      payload: error.payload,
      path: error.path,
    });
  }
}
