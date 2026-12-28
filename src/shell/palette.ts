export function openPalette(): void {
  window.dispatchEvent(new Event("vael:launcher"));
}
