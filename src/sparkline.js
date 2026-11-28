// Tiny SVG sparkline: a polyline scaled to the min/max of the values. Decorative (the number is shown as text).

export function sparkline(values, { width = 96, height = 24, pad = 2 } = {}) {
  if (values.length < 2) return `<svg class="spark" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false"></svg>`;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = (width - pad * 2) / (values.length - 1);
  const pts = values
    .map((v, i) => `${(pad + i * step).toFixed(1)},${(height - pad - ((v - min) / range) * (height - pad * 2)).toFixed(1)}`)
    .join(" ");
  const [lx, ly] = pts.split(" ").at(-1).split(",");
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="1.75" fill="currentColor"/></svg>`;
}
