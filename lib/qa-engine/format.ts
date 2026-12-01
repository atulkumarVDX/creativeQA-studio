export function formatBytes(value: number, decimalPlaces: 1 | 2 = 1) {
  if (!value) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let power = Math.min(Math.floor(Math.log(value) / Math.log(1000)), units.length - 1);
  let amount = value / 1000 ** power;
  let decimals = power === 0 ? 0 : amount >= 10 ? 1 : decimalPlaces;
  if (power < units.length - 1 && Number(amount.toFixed(decimals)) >= 1000) {
    power += 1;
    amount = value / 1000 ** power;
    decimals = amount >= 10 ? 1 : decimalPlaces;
  }
  const formatted = amount.toFixed(decimals);
  const display = decimals ? formatted.replace(/\.?0+$/, "") : formatted;
  return `${display} ${units[power]}`;
}
