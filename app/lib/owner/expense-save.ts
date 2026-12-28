import { createExpense, updateExpense, uploadExpenseAdditionalAttachment, uploadExpenseAttachment,
  type CompanyExpense, type ExpensePayload } from "./expenses";
import { expenseAdditionalDocumentLimit, validateExpenseDocument, type ExpenseDocumentDraft } from "./expense-documents";

type Progress = {
  onExpense: (expense: CompanyExpense) => void;
  onMainUploaded: () => void;
  onAdditionalUploaded: (id: string) => void;
};

// Retained for one open form. Successful saves/uploads are not repeated after a later file fails.
export function createExpenseSaveSession(initialExpense: CompanyExpense | null, initialFormKey: string) {
  let expense = initialExpense;
  let savedFormKey: string | null = initialExpense ? initialFormKey : null;
  let mainUploaded: File | null = null;
  const uploaded = new Set<string>();
  let busy = false;
  let stage: "expense" | "documents" = "expense";

  return {
    getExpense: () => expense,
    getStage: () => stage,
    setExpense: (value: CompanyExpense) => { expense = value; },
    async save(payload: ExpensePayload, formKey: string, main: File | null, documents: ExpenseDocumentDraft[], progress: Progress) {
      if (busy) return null;
      stage = "expense";
      const pending = documents.filter(document => !uploaded.has(document.id));
      const files = [...(main ? [main] : []), ...pending.map(document => document.file)];
      for (const file of files) {
        const error = validateExpenseDocument(file);
        if (error) throw new Error(error);
      }
      if ((expense?.attachments?.length ?? 0) + pending.length > expenseAdditionalDocumentLimit) {
        throw new Error("Przy wydatku możesz dodać najwyżej 10 dokumentów dodatkowych.");
      }
      busy = true;
      try {
        if (!expense || savedFormKey !== formKey) {
          expense = expense ? await updateExpense(expense.id, payload) : await createExpense(payload);
          savedFormKey = formKey;
          progress.onExpense(expense);
        }
        stage = "documents";
        if (main && mainUploaded !== main) {
          expense = await uploadExpenseAttachment(expense.id, main);
          mainUploaded = main;
          progress.onExpense(expense);
          progress.onMainUploaded();
        }
        for (const document of pending) {
          expense = await uploadExpenseAdditionalAttachment(expense.id, document.file, document.kind);
          uploaded.add(document.id);
          progress.onExpense(expense);
          progress.onAdditionalUploaded(document.id);
        }
        return expense;
      } finally {
        busy = false;
      }
    },
  };
}
