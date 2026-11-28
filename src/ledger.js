// Simulated double-entry ledger. Pure: no DOM, no clock, no Math.random.
//
// Every entry is generated from a seeded PRNG, so entry #n is always the same for a given seed.
// Amounts are integers in minor units (1 unit = 100 minor), so sums are exact (no floating-point drift).
// Accounts are generic chart-of-accounts names; there are no banks, merchants, people or currencies.
import { createRng } from "./random.js";

/** Debit-normal accounts grow with debits; credit-normal accounts grow with credits. */
export const ACCOUNTS = [
  { id: "cash", code: "1000", name: "Cash", type: "asset", normal: "debit" },
  { id: "receivables", code: "1100", name: "Receivables", type: "asset", normal: "debit" },
  { id: "inventory", code: "1200", name: "Inventory", type: "asset", normal: "debit" },
  { id: "payables", code: "2000", name: "Payables", type: "liability", normal: "credit" },
  { id: "equity", code: "3000", name: "Equity", type: "equity", normal: "credit" },
  { id: "revenue", code: "4000", name: "Revenue", type: "revenue", normal: "credit" },
  { id: "expenses", code: "5000", name: "Expenses", type: "expense", normal: "debit" },
];
export const ACCOUNT = Object.fromEntries(ACCOUNTS.map((a) => [a.id, a]));

const dr = (account, amount) => ({ account, debit: amount, credit: 0 });
const cr = (account, amount) => ({ account, debit: 0, credit: amount });

/** Random amount in minor units, rounded to 50 minor (0.50 units). */
const amount = (rng, minUnits, maxUnits) => rng.int(minUnits * 2, maxUnits * 2) * 50;

// Entry templates. `can` keeps balances from going below zero (you cannot collect more than is owed);
// `lines` returns the posting, which is balanced by construction (and checked again by `assertBalanced`).
const TEMPLATES = [
  {
    kind: "cash-sale",
    memo: "Cash sale",
    weight: 5,
    lines: (rng) => {
      const a = amount(rng, 20, 900);
      return [dr("cash", a), cr("revenue", a)];
    },
  },
  {
    kind: "credit-sale",
    memo: "Sale on credit",
    weight: 3,
    lines: (rng) => {
      const a = amount(rng, 50, 1500);
      return [dr("receivables", a), cr("revenue", a)];
    },
  },
  {
    kind: "collection",
    memo: "Receivable collected",
    weight: 3,
    can: (b) => b.receivables >= 1000,
    lines: (rng, b) => {
      const a = Math.min(b.receivables, amount(rng, 50, 1500));
      return [dr("cash", a), cr("receivables", a)];
    },
  },
  {
    kind: "stock-purchase",
    memo: "Stock purchased on credit",
    weight: 3,
    lines: (rng) => {
      const a = amount(rng, 100, 2000);
      return [dr("inventory", a), cr("payables", a)];
    },
  },
  {
    kind: "supplier-payment",
    memo: "Payable settled",
    weight: 3,
    can: (b) => b.payables >= 1000 && b.cash >= 1000,
    lines: (rng, b) => {
      const a = Math.min(b.payables, b.cash, amount(rng, 100, 2000));
      return [dr("payables", a), cr("cash", a)];
    },
  },
  {
    kind: "expense",
    memo: "Operating expense",
    weight: 3,
    can: (b) => b.cash >= 2000,
    lines: (rng, b) => {
      const a = Math.min(b.cash, amount(rng, 10, 400));
      return [dr("expenses", a), cr("cash", a)];
    },
  },
  {
    // Four lines: the sale and its cost of goods in one entry.
    kind: "sale-with-cost",
    memo: "Sale with cost of goods",
    weight: 2,
    can: (b) => b.inventory >= 5000,
    lines: (rng, b) => {
      const price = amount(rng, 50, 1200);
      const cost = Math.min(b.inventory, Math.round((price * rng.int(40, 75)) / 100 / 50) * 50 || 50);
      return [dr("cash", price), cr("revenue", price), dr("expenses", cost), cr("inventory", cost)];
    },
  },
  {
    // Three lines: one debit split over two credits.
    kind: "split-expense",
    memo: "Expense, part paid",
    weight: 1,
    can: (b) => b.cash >= 2000,
    lines: (rng, b) => {
      const total = amount(rng, 40, 600);
      const paid = Math.min(b.cash, Math.round((total * rng.int(30, 70)) / 100 / 50) * 50 || 50);
      return [dr("expenses", total), cr("cash", paid), cr("payables", total - paid)];
    },
  },
];

const emptyBalances = () => Object.fromEntries(ACCOUNTS.map((a) => [a.id, 0]));

/** Signed change of an account's natural balance for one line. */
export const lineEffect = (line) => (ACCOUNT[line.account].normal === "debit" ? line.debit - line.credit : line.credit - line.debit);

export function entryTotals(entry) {
  let debit = 0;
  let credit = 0;
  for (const l of entry.lines) {
    debit += l.debit;
    credit += l.credit;
  }
  return { debit, credit };
}

export function assertBalanced(entry) {
  const { debit, credit } = entryTotals(entry);
  const linesOk = entry.lines.every((l) => Number.isInteger(l.debit) && Number.isInteger(l.credit) && l.debit >= 0 && l.credit >= 0 && (l.debit > 0) !== (l.credit > 0));
  if (debit !== credit || !linesOk) throw new Error(`Entry ${entry.id} is not balanced (Dr ${debit}, Cr ${credit})`);
  return entry;
}

/** Apply an entry to a balances object (mutates and returns it). */
export function applyEntry(balances, entry) {
  for (const l of entry.lines) balances[l.account] += lineEffect(l);
  return balances;
}

/**
 * Generator for one seed. `next()` returns entries 1, 2, 3, … in order; the content never depends on
 * timing, speed or pausing. Entry 1 is the opening entry (owner capital in cash + stock).
 */
export function createLedger(seed) {
  const rng = createRng(seed);
  const balances = emptyBalances();
  const totalWeight = TEMPLATES.reduce((s, t) => s + t.weight, 0);
  let seq = 0;
  let time = 0; // simulated seconds since 09:00:00

  function pickTemplate() {
    for (let tries = 0; tries < 20; tries++) {
      let r = rng.next() * totalWeight;
      const t = TEMPLATES.find((x) => (r -= x.weight) < 0) ?? TEMPLATES[0];
      if (!t.can || t.can(balances)) return t;
    }
    return TEMPLATES[0]; // a cash sale is always possible
  }

  function next() {
    seq += 1;
    let entry;
    if (seq === 1) {
      const cash = amount(rng, 20000, 40000);
      const stock = amount(rng, 5000, 15000);
      entry = { kind: "opening", memo: "Opening balance", lines: [dr("cash", cash), dr("inventory", stock), cr("equity", cash + stock)] };
    } else {
      time += rng.int(4, 90);
      const t = pickTemplate();
      entry = { kind: t.kind, memo: t.memo, lines: t.lines(rng, balances) };
    }
    entry = { id: `SIM-${String(seq).padStart(6, "0")}`, seq, time, ...entry };
    assertBalanced(entry);
    applyEntry(balances, entry);
    return entry;
  }

  return { next, balances: () => ({ ...balances }) };
}
