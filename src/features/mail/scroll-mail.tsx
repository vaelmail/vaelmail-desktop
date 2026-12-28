import { useEffect, useRef, type ComponentProps } from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import type { MailItem } from "@/lib/mail/types";
import { useScrollPositions } from "./scroll-positions";

export function ScrollMail({
  cacheKey,
  activeIndex,
  ...props
}: ComponentProps<typeof Virtuoso<MailItem>> & { cacheKey: string; activeIndex: number }) {
  const ref = useRef<VirtuosoHandle>(null);
  const positions = useScrollPositions();
  useEffect(() => {
    const instance = ref.current;
    return () => {
      instance?.getState((snapshot) => {
        positions.delete(cacheKey);
        positions.set(cacheKey, snapshot);
        if (positions.size > 20) positions.delete(positions.keys().next().value!);
      });
    };
  }, [cacheKey, positions]);
  const shown = useRef(activeIndex);
  useEffect(() => {
    if (shown.current === activeIndex) return;
    shown.current = activeIndex;
    if (activeIndex >= 0) ref.current?.scrollIntoView({ index: activeIndex, behavior: "auto" });
  }, [activeIndex]);
  return <Virtuoso {...props} ref={ref} restoreStateFrom={positions.get(cacheKey)} />;
}
