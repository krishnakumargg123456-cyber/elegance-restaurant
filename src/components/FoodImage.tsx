import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

export function FoodImage({
  src,
  alt,
  className = '',
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FAF5ED] via-[#EFE5D5] to-[#E6D6BE] border border-[#2B1710]/10 text-center p-4 ${className}`}
        aria-label={alt}
      >
        <div className="w-11 h-11 rounded-2xl bg-[#2B1710] border border-[#E6B15C]/40 flex items-center justify-center mb-2 shadow-sm">
          <UtensilsCrossed className="w-5 h-5 text-[#E6B15C]" />
        </div>
        <span className="text-xs font-semibold text-[#2B1710]/80 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
