/**
 * Traceability check: the script must implement exactly the CSV test cases.
 *
 *   npm run check:trace
 *
 * Compares every CSV Summary with the order_history scenario titles and fails
 * (exit 1) when a case is missing from the script, the script has a case that
 * is not in the CSV, or the order differs. Run it after editing either side.
 */
import { readCsvSummaries, testcaseCsvPath } from "./csv.js";
import { orderHistoryScenarios } from "./scenarios/orderHistory.js";

const csv = readCsvSummaries();
const script = orderHistoryScenarios.map((s) => s.title);

const missingInScript = csv.filter((title) => !script.includes(title));
const notInCsv = script.filter((title) => !csv.includes(title));
const outOfOrder = csv.filter((title, i) => script.includes(title) && script[i] !== title);

console.log(`CSV:    ${testcaseCsvPath} (${csv.length} cases)`);
console.log(`Script: src/scenarios/orderHistory.ts (${script.length} scenarios)\n`);

csv.forEach((title, i) => {
  const scenario = orderHistoryScenarios.find((s) => s.title === title);
  console.log(`${scenario ? "OK     " : "MISSING"} ${String(i + 1).padStart(2)}  ${scenario?.id ?? "-"}  ${title}`);
});

for (const title of notInCsv) console.log(`EXTRA      not in CSV: ${title}`);
if (missingInScript.length === 0 && notInCsv.length === 0 && outOfOrder.length > 0) {
  console.log(`\nORDER  ${outOfOrder.length} case(s) are in a different position than in the CSV.`);
}

const aligned = missingInScript.length === 0 && notInCsv.length === 0 && outOfOrder.length === 0;
console.log(aligned ? "\nAligned: every CSV case has exactly one scenario, in the same order." : "\nNOT aligned. Fix the differences above.");
process.exit(aligned ? 0 : 1);
