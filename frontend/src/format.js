// Keep a number and its unit on one line ("100 m", "2 min", "20.9%").
export function keepUnits(text) {
  return text.replace(/(\d) (m|min|km)\b/g, "$1\u00a0$2");
}

export function percent(x) {
  return `${(x * 100).toFixed(1)}%`;
}
