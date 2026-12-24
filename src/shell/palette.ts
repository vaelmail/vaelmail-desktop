import { create } from "zustand";

export type PaletteAction = { label: string; run: () => void };

type Palette = {
  context: PaletteAction[];
  setContext: (context: PaletteAction[]) => void;
};

export const usePalette = create<Palette>((set) => ({
  context: [],
  setContext: (context) => set({ context }),
}));

export function openPalette(): void {
  window.dispatchEvent(new Event("vael:launcher"));
}
