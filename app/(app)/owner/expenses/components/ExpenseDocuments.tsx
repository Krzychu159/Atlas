"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, FileText, LoaderCircle, Paperclip, Plus, Trash2, Upload, X } from "lucide-react";
import { expenseAdditionalDocumentLimit, expenseDocumentAccept, expenseDocumentKindLabel, hasExpenseMainDocument,
  validateExpenseDocument, type ExpenseDocumentDraft } from "@/app/lib/owner/expense-documents";
import type { CompanyExpense, ExpenseAttachmentKind } from "@/app/lib/owner/expenses";
import { getExpenseErrorMessage } from "@/app/lib/owner/expense-errors";

type Props = {
  expense: CompanyExpense | null;
  mainFile: File | null;
  documents: ExpenseDocumentDraft[];
  busy: boolean;
  focusOnOpen: boolean;
  onMainChange: (file: File | null) => void;
  onDocumentsChange: (documents: ExpenseDocumentDraft[]) => void;
  onDownload: (attachmentId: number | null) => Promise<void>;
  onDelete: (attachmentId: number | null) => Promise<void>;
};

export default function ExpenseDocuments({ expense, mainFile, documents, busy, focusOnOpen, onMainChange,
  onDocumentsChange, onDownload, onDelete }: Props) {
  const root = useRef<HTMLElement>(null);
  const mainInput = useRef<HTMLInputElement>(null);
  const extraInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<ExpenseAttachmentKind>(1);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number | null; name: string } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const stored = expense?.attachments ?? [];
  const count = stored.length + documents.length;
  const locked = busy || active !== null;
  const hasMain = hasExpenseMainDocument(expense);
  const oldWebp = expense?.attachmentContentType?.toLowerCase() === "image/webp" || /\.webp$/i.test(expense?.attachmentFileName ?? "");

  useEffect(() => {
    if (focusOnOpen) {
      root.current?.scrollIntoView({ block: "nearest" });
      root.current?.focus({ preventScroll: true });
    }
  }, [focusOnOpen]);

  function chooseMain(file: File | undefined) {
    if (!file || locked) return;
    const problem = validateExpenseDocument(file);
    setError(problem);
    if (!problem) onMainChange(file);
  }

  function chooseAdditional(files: File[]) {
    if (!files.length || locked) return;
    if (count + files.length > expenseAdditionalDocumentLimit) {
      setError("Przy wydatku możesz dodać najwyżej 10 dokumentów dodatkowych.");
      return;
    }
    for (const file of files) {
      const problem = validateExpenseDocument(file);
      if (problem) { setError(`${file.name}: ${problem}`); return; }
    }
    setError(null);
    onDocumentsChange([...documents, ...files.map(file => ({ id: crypto.randomUUID(), file, kind }))]);
  }

  async function run(action: "download" | "delete", id: number | null) {
    if (locked) return;
    setError(null);
    setActive(`${action}:${id ?? "main"}`);
    try {
      await (action === "download" ? onDownload(id) : onDelete(id));
      if (action === "delete") setConfirmDelete(null);
    } catch (error) {
      setError(getExpenseErrorMessage(error, action === "download" ? "Nie udało się pobrać dokumentu." : "Nie udało się usunąć dokumentu."));
    } finally { setActive(null); }
  }

  return <section ref={root} tabIndex={-1} aria-label="Dokumenty wydatku" className="space-y-3 outline-none">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-label text-on-surface-muted">Dokumenty</h3>
      <span className="text-[11px] text-on-surface-muted">PDF, JPG, PNG</span>
    </div>
    <input ref={mainInput} type="file" accept={expenseDocumentAccept} aria-label="Wybierz fakturę główną" className="hidden"
      onChange={event => { chooseMain(event.target.files?.[0]); event.target.value = ""; }} />
    <input ref={extraInput} type="file" multiple accept={expenseDocumentAccept} aria-label="Wybierz dokumenty dodatkowe" className="hidden"
      onChange={event => { chooseAdditional(Array.from(event.target.files ?? [])); event.target.value = ""; }} />

    {hasMain || mainFile ? <div className="rounded-[var(--radius-lg)] border border-white/8 bg-surface-container-lowest p-3">
      <div className="flex items-start gap-2">
        <FileText size={17} className="mt-0.5 shrink-0 text-primary-light" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium" title={mainFile?.name || expense?.attachmentFileName || undefined}>
            {mainFile?.name || expense?.attachmentFileName || "Dokument pod linkiem"}
          </p>
          <p className="mt-1 text-[11px] text-on-surface-muted">Faktura główna{mainFile ? hasMain ? " · Do podmiany" : " · Do dodania" : ""}</p>
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-1">
        {mainFile ? <IconAction label="Usuń wybraną fakturę" disabled={locked} onClick={() => onMainChange(null)}><X size={14} /></IconAction> : <>
          {expense?.attachmentFileName ? <IconAction label="Pobierz fakturę główną" disabled={locked} onClick={() => void run("download", null)}><Download size={14} /></IconAction> : null}
          <IconAction label="Zmień fakturę główną" disabled={locked} onClick={() => mainInput.current?.click()}><Upload size={14} /></IconAction>
          <IconAction label="Usuń fakturę główną" disabled={locked} onClick={() => setConfirmDelete({ id: null, name: expense?.attachmentFileName || "Faktura główna" })} danger><Trash2 size={14} /></IconAction>
        </>}
      </div>
      {oldWebp && !mainFile ? <p className="mt-2 text-[11px] leading-5 text-warning-light">WEBP nie trafi do miesięcznego PDF. Podmień fakturę.</p> : null}
      {!expense?.attachmentFileName && expense?.attachmentUrl && !mainFile ? <p className="mt-2 text-[11px] leading-5 text-warning-light">Do miesięcznego PDF potrzebny jest plik zamiast samego linku.</p> : null}
    </div> : <button type="button" disabled={locked} onClick={() => mainInput.current?.click()}
      onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); chooseMain(event.dataTransfer.files[0]); }}
      className="flex min-h-20 w-full items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-white/15 bg-surface-container-lowest px-3 text-xs font-medium text-on-surface-variant transition hover:border-primary-light/40 disabled:opacity-50">
      <Upload size={17} /> Dodaj fakturę
    </button>}

    <div className="border-t border-white/7 pt-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-on-surface-muted">
        <span>Dokumenty dodatkowe</span><span>{count}/{expenseAdditionalDocumentLimit}</span>
      </div>
      {stored.length || documents.length ? <ul className="mb-3 divide-y divide-white/5">
        {stored.map(document => <li key={document.id} className="flex items-center gap-2 py-2">
          <Paperclip size={14} className="shrink-0 text-on-surface-muted" />
          <div className="min-w-0 flex-1"><p className="truncate text-xs" title={document.fileName || undefined}>{document.fileName || "Dokument bez nazwy"}</p>
            <p className="mt-0.5 text-[10px] text-on-surface-muted">{expenseDocumentKindLabel(document.kind)}</p></div>
          <IconAction label={`Pobierz dokument: ${document.fileName || "dokument"}`} disabled={locked} onClick={() => void run("download", document.id)}><Download size={13} /></IconAction>
          <IconAction label={`Usuń dokument: ${document.fileName || "dokument"}`} disabled={locked} onClick={() => setConfirmDelete({ id: document.id, name: document.fileName || "Dokument" })} danger><Trash2 size={13} /></IconAction>
        </li>)}
        {[...documents].sort((a, b) => a.kind - b.kind).map(document => <li key={document.id} className="flex items-start gap-2 py-2">
          <Paperclip size={14} className="mt-1 shrink-0 text-primary-light" />
          <div className="min-w-0 flex-1"><p className="truncate text-xs" title={document.file.name}>{document.file.name}</p>
            <select aria-label={`Rodzaj dokumentu: ${document.file.name}`} value={document.kind} disabled={locked}
              onChange={event => onDocumentsChange(documents.map(item => item.id === document.id ? { ...item, kind: Number(event.target.value) as ExpenseAttachmentKind } : item))}
              className="mt-1 w-full rounded bg-surface-container-lowest py-1 text-[10px] text-on-surface-muted outline-none">
              <option value="0">Faktura / korekta</option><option value="1">Potwierdzenie przelewu</option><option value="2">Inny dokument</option>
            </select>
            <span className="text-[10px] text-primary-light">Do dodania</span>
          </div>
          <IconAction label={`Usuń wybrany plik: ${document.file.name}`} disabled={locked} onClick={() => onDocumentsChange(documents.filter(item => item.id !== document.id))}><X size={13} /></IconAction>
        </li>)}
      </ul> : null}
      <fieldset disabled={locked || count >= expenseAdditionalDocumentLimit} className="flex min-w-0 gap-2 disabled:opacity-50">
        <select aria-label="Rodzaj dodawanych dokumentów" value={kind} onChange={event => setKind(Number(event.target.value) as ExpenseAttachmentKind)}
          className="min-w-0 flex-1 rounded-[var(--radius-md)] border border-white/7 bg-surface-container-lowest px-2 py-2 text-[11px] outline-none focus:border-primary-light/40">
          <option value="0">Faktura / korekta</option><option value="1">Potwierdzenie przelewu</option><option value="2">Inny dokument</option>
        </select>
        <button type="button" onClick={() => extraInput.current?.click()} className="flex h-9 shrink-0 items-center gap-1 rounded-[var(--radius-md)] bg-surface-container-high px-3 text-xs font-medium">
          <Plus size={14} /> Dodaj
        </button>
      </fieldset>
    </div>
    {confirmDelete ? <div role="alert" className="rounded-[var(--radius-md)] border border-error-light/20 bg-error-container/15 p-3">
      <p className="break-words text-xs">Usunąć „{confirmDelete.name}”?</p>
      <div className="mt-2 flex gap-3 text-xs font-semibold">
        <button type="button" disabled={locked} onClick={() => void run("delete", confirmDelete.id)} className="text-error-light">Usuń dokument</button>
        <button type="button" disabled={locked} onClick={() => setConfirmDelete(null)} className="text-on-surface-muted">Zostaw</button>
      </div>
    </div> : null}
    {active ? <p role="status" className="flex items-center gap-2 text-[11px] text-on-surface-muted"><LoaderCircle size={12} className="animate-spin" />
      {active.startsWith("download") ? "Pobieranie dokumentu…" : "Usuwanie dokumentu…"}</p> : null}
    {error ? <p role="alert" className="text-xs leading-5 text-error-light">{error}</p> : null}
    {mainFile || documents.length ? <p className="text-[11px] leading-5 text-on-surface-muted">Wybrane pliki dodasz razem z zapisem wydatku.</p> : null}
  </section>;
}

function IconAction({ label, disabled, onClick, danger, children }: {
  label: string; disabled: boolean; onClick: () => void; danger?: boolean; children: ReactNode;
}) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition hover:bg-white/5 disabled:opacity-40 ${danger ? "text-on-surface-muted hover:text-error-light" : "text-on-surface-muted hover:text-on-surface"}`}>{children}</button>;
}
