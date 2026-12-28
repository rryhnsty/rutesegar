"use client";

import { useEffect, useState } from "react";
import { ProductImageCarousel } from "@/components/ProductImageCarousel";
import type { PublicCatalogItem } from "@/lib/db";
import {
  formatCountdown,
  formatRupiah,
  formatValidUntilWib,
  getProductDescription,
  getProductImage,
} from "@/lib/format";

export function KatalogGrid({
  items,
  storeName,
}: {
  items: PublicCatalogItem[];
  storeName: string;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const visibleItems = items.filter((item) =>
    nowMs === null ? true : Date.parse(item.active_until) > nowMs,
  );

  if (visibleItems.length === 0) {
    return (
      <div className="bg-white border border-dashed border-[#D5D5D5] py-14 px-6 text-center">
        <h2 className="m-0 mb-1.5 text-[1.05rem] font-semibold text-[#222222]">
          Belum ada promo yang tersedia saat ini
        </h2>
        <p className="m-0 text-[0.8rem] text-[#666666]">
          Silakan cek kembali nanti untuk penawaran roti segar berikutnya dari{" "}
          {storeName}.
        </p>
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
      aria-label="Daftar promo untuk pelanggan"
    >
      {visibleItems.map((item) => {
        const images =
          item.item_images && item.item_images.length > 0
            ? item.item_images
            : [
                {
                  src: getProductImage(
                    item.sku_name,
                    item.category,
                    item.image_url,
                  ),
                  alt: item.title,
                },
              ];
        const desc =
          item.is_bundle && item.item_names.length > 0
            ? `Paket hemat berisi 1 ${item.item_names.join(" dan 1 ")}, cocok dinikmati bersama hari ini.`
            : getProductDescription(item.sku_name, item.category);
        const countdown = formatCountdown(item.active_until, nowMs);
        const titleText = item.item_names.join(" + ");

        return (
          <article
            key={item.id}
            className="group bg-white border border-[#EAEAEA] flex flex-col"
          >
            <ProductImageCarousel
              images={images}
              className="aspect-[4/3] bg-white border-b border-[#EAEAEA]"
              imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
            >
              <span className="absolute top-3 right-3 bg-[#D91E26] text-white text-[0.68rem] font-bold px-2 py-0.5 pointer-events-none">
                -{item.discount_percent}%
              </span>
              {item.is_bundle && (
                <span className="absolute top-3 left-3 bg-[#E5A93B] text-white text-[0.62rem] font-bold uppercase px-2 py-0.5 pointer-events-none">
                  Paket Hemat
                </span>
              )}
            </ProductImageCarousel>

            <div className="p-5 flex-1 flex flex-col">
              <div className="text-[0.68rem] font-semibold text-[#8E7462] uppercase tracking-[0.06em] leading-snug">
                {titleText}
              </div>
              <h2 className="mt-1.5 mb-2 text-[1.15rem] font-bold text-[#222222] leading-[1.25] tracking-[-0.01em]">
                {item.title || titleText}
              </h2>
              <p className="m-0 text-[0.78rem] text-[#666666] leading-[1.55] mb-4">
                {desc}
              </p>

              <div className="mt-auto pt-4 border-t border-[#EAEAEA]">
                <div className="flex items-baseline gap-2.5 mb-3.5">
                  <span className="text-[1.45rem] font-bold text-[#2E6A3B] tracking-[-0.02em] tabular-nums leading-none">
                    {formatRupiah(item.sale_price)}
                  </span>
                  <span className="text-[#888888] line-through text-[0.85rem] tabular-nums">
                    {formatRupiah(item.normal_price)}
                  </span>
                </div>

                <div className="bg-[#FFF4E8] border border-[#F3E4CE] px-3.5 py-2.5 grid grid-cols-2 gap-3 mb-3 rounded-[2px]">
                  <div className="min-w-0">
                    <div className="text-[0.68rem] text-[#666666]">
                      Sisa jumlah
                    </div>
                    <div className="text-[0.82rem] font-bold text-[#222222] tabular-nums mt-0.5">
                      {item.qty_available} {item.is_bundle ? "paket" : "pcs"}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[0.68rem] text-[#666666]">
                      Berlaku hingga
                    </div>
                    <div className="text-[0.82rem] font-bold text-[#222222] tabular-nums mt-0.5 whitespace-nowrap">
                      {formatValidUntilWib(item.active_until)}
                    </div>
                  </div>
                </div>

                <div
                  className={`text-[0.78rem] font-semibold flex items-center gap-1.5 tabular-nums ${
                    countdown.urgent ? "text-[#D91E26]" : "text-[#A06512]"
                  }`}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>Sisa waktu promo: {countdown.text}</span>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
