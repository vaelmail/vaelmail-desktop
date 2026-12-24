export function formatSize(bytes: number) {
  if (bytes < 1000) return bytes + " B";
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1000,
    unit = 0;
  while (unit < units.length - 1 && Number(value.toFixed(1)) >= 1000) {
    value /= 1000;
    unit += 1;
  }
  return value.toFixed(1) + " " + units[unit];
}
