/**
 * Reader for the ';'-delimited test case CSV (same format as template.csv).
 * Fields with newlines are double-quoted; "" inside quotes is a literal quote.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** testcases-CDE-83165.csv sits in the ticket folder, one level above tests/. */
export const testcaseCsvPath = fileURLToPath(new URL("../../testcases-CDE-83165.csv", import.meta.url));

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ";") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

/** The Summary column of every data row, in file order. */
export function readCsvSummaries(path = testcaseCsvPath): string[] {
  const rows = parseCsv(readFileSync(path, "utf8"));
  const header = rows[0] ?? [];
  const summaryIndex = header.indexOf("Summary");
  if (summaryIndex === -1) throw new Error(`${path}: no "Summary" column in the header.`);
  return rows.slice(1).map((r) => (r[summaryIndex] ?? "").trim());
}
