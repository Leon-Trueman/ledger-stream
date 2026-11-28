// Display helpers. Amounts are integer minor units (100 minor = 1 unit); there is no currency on purpose.

export function formatAmount(minor) {
  const sign = minor < 0 ? "−" : "";
  const v = Math.abs(minor);
  return `${sign}${Math.floor(v / 100).toLocaleString("en-US")}.${String(v % 100).padStart(2, "0")}`;
}

/** Simulated clock: day 1 starts at 09:00:00. */
export function formatTime(seconds) {
  const t = 9 * 3600 + seconds;
  const day = 1 + Math.floor(t / 86400);
  const s = t % 86400;
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `D${day} ${hh}:${mm}:${ss}`;
}
