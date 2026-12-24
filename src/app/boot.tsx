import { BrandMark } from "@/shell/brand";

export function BootScreen() {
  return (
    <div className="vx-boot" role="status" aria-live="polite">
      <BrandMark size={52} />
      <p>Opening your mailbox…</p>
    </div>
  );
}
