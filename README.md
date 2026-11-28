# Ledger Stream

> **SIMULATED DATA.** Every entry is generated in the browser by a seeded random generator. The accounts are generic chart-of-accounts names (Cash, Receivables, Revenue, …). There are no banks, merchants, people or currencies, and amounts are plain "units".

Ledger Stream is a live telemetry feed of **double-entry ledger entries**. Entries scroll in, account balances update with sparklines, and a trial balance panel shows total debit against total credit with a **BALANCED** indicator. The engine is seeded, so the same seed always produces the same entries in the same order.

Built with Vite and vanilla JavaScript. There is no framework and no chart library.

This is slot #02 of my portfolio: https://leon-trueman.vercel.app

## Features

- **Entry stream**, newest first. Each entry shows simulated time, entry id (`SIM-000123`), memo, and its lines: account, debit, credit. Credit lines are indented, as in a journal.
- **Trial balance panel:**
  - entry count, total debit, total credit, and the difference;
  - a BALANCED / UNBALANCED status computed from the real totals (not hard-coded);
  - a live check of the accounting equation.
- **Account balances:** the balance of each account in its normal direction, with an SVG sparkline of the last 60 entries.
- **Controls:**
  - play/pause, and step (one entry while paused);
  - speed: 1, 2, 4 or 8 entries per second;
  - seed and "new seed";
  - account filter, which shows only entries that touch the selected account.
- **Accessibility:**
  - Every control has a label, and everything works with the keyboard. Focus is clearly visible, and there is a skip link.
  - Screen readers get a short summary at most every 15 seconds, and right away after an action. Individual entries are never announced.
  - Amounts carry hidden "Debit"/"Credit" text.
- **Reduced motion:** with `prefers-reduced-motion: reduce` the stream starts **paused** and new entries do not animate.
- **Responsive:** no horizontal scroll at 390 px. On small screens the debit and credit columns become one amount column with a Dr/Cr marker.
- **Always labelled:** the "SIMULATED DATA" badge sits in a sticky top bar, so it is always on screen.

## How it works

### Double-entry in one paragraph

Every transaction touches at least two accounts, and **the debits of an entry always equal its credits**.

- Assets and expenses grow with debits (debit-normal).
- Liabilities, equity and revenue grow with credits (credit-normal).

Because each entry is balanced, the whole ledger stays balanced:

```
total debit = total credit
Assets + Expenses = Liabilities + Equity + Revenue
```

### Engine (`src/ledger.js`, pure, no DOM)

- **Accounts:** 1000 Cash, 1100 Receivables, 1200 Inventory, 2000 Payables, 3000 Equity, 4000 Revenue, 5000 Expenses.
- **Amounts are integers in minor units** (100 minor = 1 unit). Sums are exact, with no floating-point drift such as `0.1 + 0.2`.
- **Entry 1 is the opening entry:** Dr Cash, Dr Inventory, Cr Equity.
- **After that, a seeded PRNG** (`src/random.js`, mulberry32) picks a weighted template:

  | Template | Lines |
  |---|---|
  | Cash sale | Dr Cash · Cr Revenue |
  | Sale on credit | Dr Receivables · Cr Revenue |
  | Receivable collected | Dr Cash · Cr Receivables |
  | Stock purchased on credit | Dr Inventory · Cr Payables |
  | Payable settled | Dr Payables · Cr Cash |
  | Operating expense | Dr Expenses · Cr Cash |
  | Sale with cost of goods | Dr Cash · Cr Revenue · Dr Expenses · Cr Inventory (4 lines) |
  | Expense, part paid | Dr Expenses · Cr Cash · Cr Payables (3 lines) |

- **Guards** (`can`) keep balances realistic. For example, you cannot collect more than is owed or pay more cash than you have, so no balance goes below zero.
- **Every entry passes `assertBalanced()`** before it is applied. An unbalanced entry throws instead of being posted.
- **Determinism:** entry #n depends only on the seed and on n. Speed, pause and filter never change the content, they only change when entries appear.

### UI (`src/main.js`)

- A timer calls `next()` at the selected speed.
- The DOM keeps the last 40 entries, and memory keeps the last 300 (for the filter).
- Totals and sparklines update after each entry.
- The sparkline (`src/sparkline.js`) is a polyline scaled to the min and max of the account's last 60 balances.

## Tests

```bash
npm test
```

`scripts/check-ledger.mjs` generates 300 seeds × 1,500 entries and checks that:

- every entry is balanced, with integer amounts and exactly one side per line;
- the running totals stay equal and the accounting equation holds;
- no account balance goes below zero;
- the same seed gives identical entries and different seeds differ;
- simulated time never goes backwards.

## Project structure

```
index.html               UI markup (labelled controls, panels, live summary region)
src/main.js              timer, rendering, controls, screen-reader summary
src/ledger.js            accounts, templates, generator, balance helpers (pure)
src/random.js            seeded PRNG (pure)
src/format.js            amount and simulated-time formatting
src/sparkline.js         SVG sparkline
src/styles.css           UI styles (dark, same tokens as the portfolio)
scripts/check-ledger.mjs property test (Node, no dependencies)
vercel.json              security header: only my portfolio may embed this page in an iframe
```

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve dist/ locally
npm test          # ledger property test
```

## Stack

- Vite (dev server and build)
- Vanilla JavaScript (ES modules)
- SVG sparklines
- Fonts: Space Grotesk and JetBrains Mono, self-hosted through `@fontsource` (SIL Open Font License)
- Hosting: Vercel

## Embedding

`vercel.json` sends `Content-Security-Policy: frame-ancestors 'self' https://leon-trueman.vercel.app http://localhost:3000`. Only this site, my portfolio, and the portfolio's local dev server can show the page in an iframe.

## License

MIT © 2026 Leon Trueman Tambunan. See [LICENSE](LICENSE).
