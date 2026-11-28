import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./styles.css";
import { ACCOUNTS, ACCOUNT, createLedger, entryTotals } from "./ledger.js";
import { formatAmount, formatTime } from "./format.js";
import { sparkline } from "./sparkline.js";
import { MAX_SEED, randomSeed } from "./random.js";

const MAX_VISIBLE = 40; // entries kept in the DOM
const MAX_KEPT = 300; // entries kept in memory (for the account filter)
const HISTORY = 60; // sparkline points per account
const WARMUP = 12; // entries posted at start so the screen is not empty
const SUMMARY_EVERY_MS = 15000; // screen-reader summary while playing (individual entries are never announced)

const $ = (id) => document.getElementById(id);
const els = {
  play: $("play"),
  step: $("step"),
  speed: $("speed"),
  filter: $("filter"),
  seed: $("seed"),
  randomSeed: $("random-seed"),
  entries: $("entries"),
  empty: $("empty"),
  streamState: $("stream-state"),
  balanced: $("balanced"),
  count: $("t-count"),
  debit: $("t-debit"),
  credit: $("t-credit"),
  diff: $("t-diff"),
  eqLeft: $("eq-left"),
  eqRight: $("eq-right"),
  balBody: $("bal-body"),
  summary: $("summary"),
  motionNote: $("motion-note"),
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let state;
let playing = !reducedMotion;
let timer = null;
let lastSummary = 0;

for (const a of ACCOUNTS) els.filter.add(new Option(`${a.code} ${a.name}`, a.id));
els.balBody.innerHTML = ACCOUNTS.map(
  (a) => `<tr data-account="${a.id}">
    <th scope="row"><span class="code mono">${a.code}</span> ${a.name}</th>
    <td class="num mono" data-balance>0.00</td>
    <td class="trend-col" data-trend></td>
  </tr>`,
).join("");
const balCells = Object.fromEntries(
  ACCOUNTS.map((a) => {
    const row = els.balBody.querySelector(`tr[data-account="${a.id}"]`);
    return [a.id, { row, balance: row.querySelector("[data-balance]"), trend: row.querySelector("[data-trend]") }];
  }),
);

function reset(seed) {
  state = {
    seed,
    ledger: createLedger(seed),
    kept: [],
    count: 0,
    debit: 0,
    credit: 0,
    history: Object.fromEntries(ACCOUNTS.map((a) => [a.id, [0]])),
  };
  els.entries.replaceChildren();
  for (let i = 0; i < WARMUP; i++) post({ animate: false });
  renderStream();
  renderTotals();
  announce(true);
}

function entryEl(e, animate) {
  const li = document.createElement("li");
  li.className = animate && !reducedMotion ? "entry is-new" : "entry";
  const lines = e.lines
    .map((l) => {
      const a = ACCOUNT[l.account];
      const side = l.debit ? "dr" : "cr";
      return `<li class="line ${side}${els.filter.value === l.account ? " hit" : ""}">
        <span class="acct"><span class="code">${a.code}</span> ${a.name}</span>
        <span class="amt">${l.debit ? `<span class="sr-only">Debit </span>${formatAmount(l.debit)}` : ""}</span>
        <span class="amt">${l.credit ? `<span class="sr-only">Credit </span>${formatAmount(l.credit)}` : ""}</span>
      </li>`;
    })
    .join("");
  li.innerHTML = `<p class="entry-head mono"><span class="time">${formatTime(e.time)}</span><span class="id">${e.id}</span><span class="memo">${e.memo}</span></p><ul class="lines">${lines}</ul>`;
  return li;
}

const matchesFilter = (e) => !els.filter.value || e.lines.some((l) => l.account === els.filter.value);

function post({ animate = true } = {}) {
  const e = state.ledger.next();
  const { debit, credit } = entryTotals(e);
  state.count += 1;
  state.debit += debit;
  state.credit += credit;
  state.kept.unshift(e);
  if (state.kept.length > MAX_KEPT) state.kept.pop();
  const balances = state.ledger.balances();
  for (const a of ACCOUNTS) {
    const h = state.history[a.id];
    h.push(balances[a.id]);
    if (h.length > HISTORY) h.shift();
  }
  if (matchesFilter(e)) {
    els.entries.prepend(entryEl(e, animate));
    while (els.entries.children.length > MAX_VISIBLE) els.entries.lastElementChild.remove();
  }
  return e;
}

function renderStream() {
  const visible = state.kept.filter(matchesFilter).slice(0, MAX_VISIBLE);
  els.entries.replaceChildren(...visible.map((e) => entryEl(e, false)));
  els.empty.hidden = visible.length > 0;
}

function renderTotals() {
  const b = state.ledger.balances();
  const diff = state.debit - state.credit;
  els.count.textContent = state.count.toLocaleString("en-US");
  els.debit.textContent = formatAmount(state.debit);
  els.credit.textContent = formatAmount(state.credit);
  els.diff.textContent = formatAmount(diff);
  // Computed from the real totals, not hard-coded.
  const balanced = diff === 0;
  els.balanced.className = `status ${balanced ? "ok" : "bad"}`;
  els.balanced.innerHTML = `<span class="dot" aria-hidden="true"></span>${balanced ? "Balanced" : "Unbalanced"}`;
  els.eqLeft.textContent = formatAmount(b.cash + b.receivables + b.inventory + b.expenses);
  els.eqRight.textContent = formatAmount(b.payables + b.equity + b.revenue);
  for (const a of ACCOUNTS) {
    balCells[a.id].balance.textContent = formatAmount(b[a.id]);
    balCells[a.id].trend.innerHTML = sparkline(state.history[a.id]);
    balCells[a.id].row.classList.toggle("hit", els.filter.value === a.id);
  }
  els.empty.hidden = els.entries.children.length > 0;
}

function summaryText() {
  const filter = els.filter.value ? ` Showing entries for ${ACCOUNT[els.filter.value].name}.` : "";
  return `Simulated ledger, seed ${state.seed}: ${state.count} entries. Total debit ${formatAmount(state.debit)}, total credit ${formatAmount(state.credit)}, ${
    state.debit === state.credit ? "balanced" : "not balanced"
  }. Stream ${playing ? "playing" : "paused"}.${filter}`;
}

function announce(force = false) {
  const now = Date.now();
  if (!force && now - lastSummary < SUMMARY_EVERY_MS) return;
  lastSummary = now;
  els.summary.textContent = summaryText();
}

function tick() {
  post();
  renderTotals();
  announce();
}

function schedule() {
  clearInterval(timer);
  timer = playing ? setInterval(tick, 1000 / Number(els.speed.value)) : null;
  els.play.textContent = playing ? "Pause" : "Play";
  els.play.setAttribute("aria-label", playing ? "Pause stream" : "Play stream");
  els.step.disabled = playing;
  els.streamState.textContent = playing ? `Live · ${els.speed.selectedOptions[0].textContent.split(" · ")[1]}` : "Paused";
}

els.play.addEventListener("click", () => {
  playing = !playing;
  els.motionNote.hidden = true;
  schedule();
  announce(true);
});
els.step.addEventListener("click", () => {
  post();
  renderTotals();
  announce(true);
});
els.speed.addEventListener("change", schedule);
els.filter.addEventListener("change", () => {
  renderStream();
  renderTotals();
  announce(true);
});
function applySeed(value) {
  const seed = Math.min(MAX_SEED, Math.max(1, Math.round(Number(value)) || 1));
  els.seed.value = seed;
  reset(seed);
}
els.seed.addEventListener("change", () => applySeed(els.seed.value));
els.randomSeed.addEventListener("click", () => applySeed(randomSeed()));

if (reducedMotion) els.motionNote.hidden = false;
reset(Number(els.seed.value));
schedule();
