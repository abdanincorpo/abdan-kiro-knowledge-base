/**
 * Reformat the CDE-83165 test cases and emit both:
 *   - testcases-CDE-83165.csv   (Gherkin steps on separate lines)
 *   - testcases-CDE-83165.xlsx  (styled, wrapped-text Excel)
 *
 * Source of truth is the existing CSV; this script only reformats the long
 * columns (Cucumber Scenario, Description) onto multiple lines and rewrites
 * both artifacts so they stay in sync. Delimiter is ';' with double-quoted
 * fields, matching template.csv.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", ".."); // ticket root (CDE-83165)
const csvPath = join(root, "testcases-CDE-83165.csv");
const xlsxPath = join(root, "testcases-CDE-83165.xlsx");

/** Parse a ';'-delimited CSV that uses double quotes for fields with newlines. */
function parseCsv(text) {
  const rows = [];
  let field = "";
  let row = [];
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
    } else if (c === "\r") {
      // ignore
    } else {
      field += c;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

/** Put each Gherkin step keyword on its own line. */
function formatGherkin(text) {
  return text
    .replace(/\s+(When|Then|And|But)\s+/g, "\n$1 ")
    .replace(/\s+So that\s+/g, "\nSo that ")
    .trim();
}

/** Put each description section marker on its own line. */
function formatDescription(text) {
  return text
    .replace(/\s*(Note :-)/g, "\n$1")
    .replace(/\s*(Example input :-)/g, "\n$1")
    .replace(/\s*(Expected :-)/g, "\n$1")
    .trim();
}

/** Escape a field for ';'-delimited CSV; always quote the long columns. */
function csvField(value, forceQuote) {
  const needsQuote = forceQuote || /[";\n\r]/.test(value);
  if (!needsQuote) return value;
  return '"' + value.replace(/"/g, '""') + '"';
}

const raw = readFileSync(csvPath, "utf8");
const rows = parseCsv(raw);
const header = rows[0];
const SCENARIO = 2;
const DESCRIPTION = 3;

const dataRows = rows.slice(1).map((r) => {
  const copy = [...r];
  copy[SCENARIO] = formatGherkin(copy[SCENARIO]);
  copy[DESCRIPTION] = formatDescription(copy[DESCRIPTION]);
  return copy;
});

// ---- Rewrite the CSV (quote scenario + description so newlines are valid) ----
const csvLines = [header.map((h) => csvField(h, false)).join(";")];
for (const r of dataRows) {
  csvLines.push(
    r
      .map((v, i) => csvField(v, i === SCENARIO || i === DESCRIPTION))
      .join(";"),
  );
}
writeFileSync(csvPath, csvLines.join("\n") + "\n", "utf8");

// ---- Build the XLSX ----
const wb = new ExcelJS.Workbook();
wb.creator = "QA - CDE-83165";
wb.created = new Date();
const ws = wb.addWorksheet("Test Cases", {
  views: [{ state: "frozen", ySplit: 1 }],
});

ws.columns = [
  { header: header[0], key: "key", width: 10 },
  { header: header[1], key: "summary", width: 48 },
  { header: header[2], key: "scenario", width: 60 },
  { header: header[3], key: "description", width: 70 },
  { header: header[4], key: "priority", width: 10 },
  { header: header[5], key: "issueType", width: 11 },
  { header: header[6], key: "l1", width: 12 },
  { header: header[7], key: "l2", width: 13 },
  { header: header[8], key: "l3", width: 10 },
  { header: header[9], key: "l4", width: 10 },
  { header: header[10], key: "l5", width: 12 },
  { header: header[11], key: "testType", width: 11 },
  { header: header[12], key: "repoPath", width: 42 },
];

const headerRow = ws.getRow(1);
headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
headerRow.fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF2F5496" },
};
headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
headerRow.height = 22;

for (const r of dataRows) {
  const row = ws.addRow(r);
  row.alignment = { vertical: "top", wrapText: true };
  // Light shade for negative cases (label column 10 == "negative").
  if (r[9] === "negative") {
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDECEA" } };
    });
  }
}

ws.autoFilter = { from: "A1", to: "M1" };

await wb.xlsx.writeFile(xlsxPath);

console.log(`CSV rewritten: ${csvPath}`);
console.log(`XLSX written:  ${xlsxPath}`);
console.log(`Data rows: ${dataRows.length}`);
