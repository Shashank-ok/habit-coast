import { expect, it } from "vitest";
import { fresh, update } from "../src/engine";
import { transactionsCSV } from "../src/download";
import { previewCSV } from "../src/importExpenses";

const today = "2026-12-24";
const now = new Date(today + "T12:00Z");
const row = {
  title: 'Snack, "tea"',
  category: "Food",
  date: today,
  amount: 1234,
};
const command = { type: "importExpenses", currency: "INR", items: [row] };
it("round trips escaped CSV, skips bill payments and prevents duplicate imports", () => {
  const csv = transactionsCSV(
    [
      { ...row, id: "a" },
      { ...row, id: "b" },
      { ...row, id: "c", link: "internet:" + today },
    ],
    "INR",
  );
  const s = fresh();
  const preview = previewCSV(csv, s, today);
  expect(preview.items).toEqual([row]);
  expect(preview.skipped).toHaveLength(2);
  const next = update(s, command, now);
  expect(next.rev).toBe(1);
  expect(previewCSV(csv, next, today).items).toHaveLength(0);
  expect(() => update(next, command, now)).toThrow();
});
it("rejects invalid batches atomically even when preview is bypassed", () => {
  const s = fresh();
  for (const bad of [
    row,
    { ...row, date: "2026-12-25" },
    { ...row, amount: 0 },
    { ...row, link: "id:" + today },
  ]) {
    expect(() => update(s, { ...command, items: [row, bad] }, now)).toThrow();
  }
  expect(() => update(s, { ...command, currency: "USD" }, now)).toThrow();
  expect(s.costs).toEqual([]);
});
it("handles reordered fields, keeps cents and reports invalid rows", () => {
  const header = "amount,name,date,category,currency\n";
  const csv =
    header +
    "0.29,Ticket,2026-12-01,Travel,INR\n2,Wrong,2026-11-01,Food,USD\n-2,Refund,2026-11-01,Food,INR";
  const preview = previewCSV(csv, fresh(), today);
  expect(preview.items[0].amount).toBe(29);
  expect(preview.skipped).toHaveLength(2);
  expect(() => previewCSV(header + "1,a,b", fresh(), today)).toThrow();
  expect(() =>
    previewCSV(header + "1,a,2026-01-01,b,INR\n".repeat(501), fresh(), today),
  ).toThrow();
});
