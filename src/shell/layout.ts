import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ReaderPlace = "right" | "below";

type Layout = {
  folderWidth: number;
  listWidth: number;
  listHeight: number;
  foldersHidden: boolean;
  place: ReaderPlace;
  set: (patch: Partial<Omit<Layout, "set">>) => void;
};

export const limits = {
  folderWidth: { min: 160, max: 340 },
  listWidth: { min: 280, max: 720 },
  listHeight: { min: 160, max: 720 },
} as const;

export const useLayout = create<Layout>()(
  persist(
    (set) => ({
      folderWidth: 208,
      listWidth: 388,
      listHeight: 320,
      foldersHidden: false,
      place: "right",
      set,
    }),
    {
      name: "vael:layout",
      partialize: ({ folderWidth, listWidth, listHeight, foldersHidden, place }) => ({
        folderWidth,
        listWidth,
        listHeight,
        foldersHidden,
        place,
      }),
    },
  ),
);
