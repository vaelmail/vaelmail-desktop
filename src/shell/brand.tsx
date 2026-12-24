export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg className="vx-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path className="vx-mark-left" d="M1.5 2h6.1l6.2 20H8.3z" />
      <path className="vx-mark-right" d="M17 2h5.5l-6.7 20h-3.6l-1.5-4.6z" />
    </svg>
  );
}
