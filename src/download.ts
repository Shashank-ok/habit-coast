import type { Cost, State } from "./engine";
export function download(filename: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function backup(s: State) {
  download("habit-export.json", JSON.stringify(s), "application/json");
}
export function transactionsCSV(items: Cost[], currency: string) {
  const cell = (value: string) => {
    const safe = /^\s*[=+@-]/u.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFFDate,Name,Category,Amount,Currency,Bill due\r\n" +
    items
      .map((c) =>
        [
          c.date,
          c.title,
          c.category,
          (c.amount / 100).toFixed(2),
          currency,
          c.link?.split(":")[1] || "",
        ]
          .map(cell)
          .join(","),
      )
      .join("\r\n")
  );
}
