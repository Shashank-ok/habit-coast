import { useState } from "react";
import { Modal, useApp } from "./shared";
import { download, transactionsCSV } from "./download";
import type { previewCSV } from "./importExpenses";

export function ExpenseImport({
  money,
  finish,
}: {
  money: (amount: number) => string;
  finish: (month?: string) => void;
}) {
  const { s, d, save, notify } = useApp();
  const [preview, setPreview] = useState<
    (ReturnType<typeof previewCSV> & { rev: number }) | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const currency = s.prefs.currency;
  async function read(file?: File) {
    setPreview(null);
    setError("");
    if (!file) return;
    if (file.size > 512 * 1024) return setError("Choose a file under 512 KB.");
    setBusy(true);
    try {
      const { previewCSV } = await import("./importExpenses");
      setPreview({ ...previewCSV(await file.text(), s, d), rev: s.rev });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const stale = preview && preview.rev !== s.rev;
  async function confirm() {
    if (!preview || stale || busy) return;
    setBusy(true);
    const { items } = preview;
    if (await save({ type: "importExpenses", currency, items })) {
      finish(
        items
          .map((c) => c.date)
          .sort()
          .at(-1)!
          .slice(0, 7),
      );
      notify(
        "Imported " +
          items.length +
          (items.length === 1 ? " expense" : " expenses"),
      );
    } else
      setError(
        "Import could not be confirmed. Refresh and reselect the file to check for duplicates.",
      );
    setBusy(false);
  }
  return (
    <Modal
      title="Import expenses"
      close={() => {
        if (!busy) finish();
      }}
    >
      <p>
        Use Date (YYYY-MM-DD), Name, Category and Amount in {currency}. Up to
        500 rows per file.
      </p>
      <button
        className="link"
        onClick={() =>
          download(
            "expenses-template.csv",
            transactionsCSV(
              [
                {
                  id: "example",
                  date: d,
                  title: "Sample lunch",
                  category: "Food",
                  amount: 12550,
                },
              ],
              currency,
            ),
            "text/csv;charset=utf-8",
          )
        }
      >
        Download example CSV
      </button>
      <label>
        Expense CSV
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {preview && (
        <>
          <h2>
            {preview.items.length} ready · {preview.skipped.length} skipped
          </h2>
          {preview.skipped.length > 0 && (
            <details open>
              <summary>Skipped rows</summary>
              <div className="csv-list">
                {preview.skipped.map((msg) => (
                  <small key={msg}>{msg}</small>
                ))}
              </div>
            </details>
          )}
          {preview.items.length > 0 && (
            <>
              <div
                className="csv-list"
                tabIndex={0}
                aria-label="Expense preview"
              >
                {preview.items.map((item, i) => (
                  <div className="row" key={i}>
                    <span>
                      {item.title}
                      <small>
                        {item.category} · {item.date}
                      </small>
                    </span>
                    <span>{money(item.amount)}</span>
                  </div>
                ))}
              </div>
              <div className="line">
                <strong>
                  Total ·{" "}
                  {money(preview.items.reduce((sum, c) => sum + c.amount, 0))}
                </strong>
                <button
                  disabled={busy || !!stale}
                  className="primary"
                  onClick={confirm}
                >
                  Import {preview.items.length}{" "}
                  {preview.items.length === 1 ? "expense" : "expenses"}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {(error || stale) && (
        <p role="alert">
          {stale ? "Data changed. Select the file again." : error}
        </p>
      )}
    </Modal>
  );
}
