import { parse } from "csv-parse/browser/esm/sync";
import {
  cost,
  expenseKey,
  shift,
  type State,
  type ExpenseInput,
} from "./engine";

export function previewCSV(text: string, s: State, today: string) {
  let records: string[][];
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 4096,
      to: 502,
    });
  } catch {
    throw Error(
      "Check the CSV quotes and column counts. Each row must match the header.",
    );
  }
  const [headers, ...rows] = records;
  const fields = headers?.map((h) => h.trim().toLowerCase()) ?? [];
  if (
    new Set(fields).size !== fields.length ||
    !["date", "name", "category", "amount"].every((k) => fields.includes(k))
  )
    throw Error(
      "Use unique column names including Date, Name, Category and Amount.",
    );
  if (!rows.length || rows.length > 500)
    throw Error("Choose a CSV with 1 to 500 expense rows.");
  const seen = new Set(s.costs.map(expenseKey));
  const earliest = shift(today, -3650);
  const items: ExpenseInput[] = [];
  const skipped: string[] = [];
  rows.forEach((row, index) => {
    const field = (key: string) => row[fields.indexOf(key)]?.trim() ?? "";
    const skip = (why: string) => {
      skipped.push("Row " + (index + 2) + " · " + why);
    };
    if (field("bill due")) return skip("Confirm bill payments manually");
    if (
      field("currency") &&
      field("currency").toUpperCase() !== s.prefs.currency
    )
      return skip("Expected " + s.prefs.currency);
    const amount = field("amount");
    if (!/^\d+(\.\d{1,2})?$/.test(amount))
      return skip("Use a positive decimal amount");
    const decode = (value: string) => value.replace(/^'(?=[=+@-])/, "");
    const result = cost.safeParse({
      title: decode(field("name")),
      category: decode(field("category")),
      date: field("date"),
      amount: Math.round(Number(amount) * 100),
    });
    if (!result.success)
      return skip("Check " + String(result.error.issues[0].path[0]));
    const item = result.data;
    if (item.date < earliest || item.date > today)
      return skip("Date outside the allowed range");
    const key = expenseKey(item);
    if (seen.has(key)) return skip("Duplicate expense");
    seen.add(key);
    items.push(item);
  });
  return { items, skipped };
}
