export function SanjuLogo({
  size = 36,
  showWordmark = true,
  variant = 'dark',
}: {
  size?: number;
  showWordmark?: boolean;
  variant?: 'dark' | 'cream';
}) {
  const width = Math.round(size * 1.5);
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <img
        src="/assets/aistudio/image_a56571b2.png"
        alt="ÉLÉGANCE RESTAURANT"
        width={width}
        height={size}
        style={{ width, height: size }}
        className={`rounded-lg object-cover shrink-0 bg-[#110D0A] ${
          variant === 'cream'
            ? 'border border-[#B4532A]/35 shadow-xs'
            : 'border border-[#E6B15C]/55 shadow-sm'
        }`}
      />
      {showWordmark && (
        <span
          className={`text-lg font-extrabold tracking-tight ${
            variant === 'cream' ? 'text-[#2B1710] font-editorial' : 'text-white'
          }`}
        >
          ÉLÉGANCE
        </span>
      )}
    </span>
  );
}
