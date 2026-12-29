"use client";

import { useRef, useState, type ReactNode } from "react";

export interface CarouselImageItem {
  src: string;
  alt: string;
}

export function ProductImageCarousel({
  images,
  className = "",
  imgClassName = "",
  children,
}: {
  images: CarouselImageItem[];
  className?: string;
  imgClassName?: string;
  children?: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const count = images.length;
  const safeIndex = count > 0 ? Math.min(index, count - 1) : 0;

  if (count === 0) return null;

  const prev = () => setIndex((i) => (i - 1 + count) % count);
  const next = () => setIndex((i) => (i + 1) % count);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null || count <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 36) {
      if (delta < 0) next();
      else prev();
    }
  };

  return (
    <div
      className={`relative overflow-hidden bg-wheat/45 group/carousel select-none ${className}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="flex w-full h-full transition-transform duration-300 ease-out"
        style={{ transform: `translateX(-${safeIndex * 100}%)` }}
      >
        {images.map((item, idx) => (
          <img
            key={`${item.src}-${idx}`}
            src={item.src}
            alt={item.alt}
            draggable={false}
            className={`w-full h-full shrink-0 object-cover ${imgClassName}`}
          />
        ))}
      </div>

      {children}

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            aria-label="Foto sebelumnya"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-ink border border-border-warm inline-flex items-center justify-center shadow-sm opacity-90 sm:opacity-0 sm:group-hover/carousel:opacity-100 focus:opacity-100 transition-opacity cursor-pointer focus:outline-none"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            aria-label="Foto berikutnya"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-ink border border-border-warm inline-flex items-center justify-center shadow-sm opacity-90 sm:opacity-0 sm:group-hover/carousel:opacity-100 focus:opacity-100 transition-opacity cursor-pointer focus:outline-none"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <div className="absolute bottom-2 inset-x-0 flex items-center justify-center pointer-events-none">
            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#222222]/45 pointer-events-auto">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(idx);
                  }}
                  aria-label={`Lihat foto ${idx + 1} dari ${count}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer focus:outline-none ${
                    idx === safeIndex
                      ? "w-4 bg-white"
                      : "w-1.5 bg-white/60 hover:bg-white/90"
                  }`}
                />
              ))}
            </div>
          </div>

          <span className="absolute bottom-2 right-2.5 bg-ink/70 text-white text-[11px] font-semibold px-1.5 py-0.5 rounded tabular-nums pointer-events-none">
            {safeIndex + 1}/{count}
          </span>
        </>
      )}
    </div>
  );
}
