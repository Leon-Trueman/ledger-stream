// Ledger property test (Node, no dependencies): npm test
// For many seeds it checks that
//   1. every entry is balanced: total debit = total credit, integer minor units, one side per line,
//   2. running totals stay balanced and the accounting equation holds:
//      Assets + Expenses = Liabilities + Equity + Revenue,
//   3. no account balance goes below zero,
//   4. the generator is deterministic (same seed → identical entries) and different seeds differ,
//   5. time only moves forward.
import { createLedger, entryTotals, ACCOUNTS } from "../src/ledger.js";

const SEEDS = 300;
const ENTRIES = 1500;
const problems = [];
const fail = (msg) => problems.length < 50 && problems.push(msg);
const kinds = new Set();

for (let seed = 1; seed <= SEEDS; seed++) {
  const ledger = createLedger(seed);
  const again = createLedger(seed);
  let totalDebit = 0;
  let totalCredit = 0;
  let lastTime = -1;
  for (let i = 0; i < ENTRIES; i++) {
    const e = ledger.next();
    kinds.add(e.kind);
    const { debit, credit } = entryTotals(e);
    if (debit !== credit) fail(`seed ${seed} ${e.id}: Dr ${debit} ≠ Cr ${credit}`);
    for (const l of e.lines)
      if (!Number.isInteger(l.debit) || !Number.isInteger(l.credit) || l.debit < 0 || l.credit < 0 || (l.debit > 0) === (l.credit > 0))
        fail(`seed ${seed} ${e.id}: bad line ${JSON.stringify(l)}`);
    totalDebit += debit;
    totalCredit += credit;
    if (e.time < lastTime) fail(`seed ${seed} ${e.id}: time went backwards`);
    lastTime = e.time;
    if (JSON.stringify(again.next()) !== JSON.stringify(e)) fail(`seed ${seed} ${e.id}: not deterministic`);
    const b = ledger.balances();
    for (const a of ACCOUNTS) if (b[a.id] < 0) fail(`seed ${seed} ${e.id}: ${a.name} below zero (${b[a.id]})`);
  }
  if (totalDebit !== totalCredit) fail(`seed ${seed}: running totals differ`);
  const b = ledger.balances();
  const left = b.cash + b.receivables + b.inventory + b.expenses;
  const right = b.payables + b.equity + b.revenue;
  if (left !== right) fail(`seed ${seed}: accounting equation broken (${left} vs ${right})`);
}
const first = (seed) => JSON.stringify(Array.from({ length: 20 }, ((l) => () => l.next())(createLedger(seed))));
if (first(1) === first(2)) fail("seeds 1 and 2 produce the same entries");
if (kinds.size < 9) fail(`only ${kinds.size} entry kinds were generated`);

if (problems.length) {
  console.error(`✗ ledger check failed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`✓ ledger check passed: ${SEEDS} seeds × ${ENTRIES} entries, every entry balanced, equation holds, no negative balances, deterministic, ${kinds.size} entry kinds.`);
