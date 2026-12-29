"use client";

import Link from "next/link";
import { formatExpiryCountdown, formatRupiah, getProductImage } from "@/lib/format";
import type {
  BatchWithProduct,
  FlashSaleItem,
  ProductRecord,
  ProposalWithDetails,
} from "@/lib/types";

interface ProductShowcaseProps {
  products: ProductRecord[];
  batches: BatchWithProduct[];
  flashSales?: FlashSaleItem[];
  proposals?: ProposalWithDetails[];
  loading: boolean;
  error: string | null;
  nowMs: number | null;
  onAnalyze?: () => void;
  onDeleteProduct?: (product: ProductRecord) => void;
}

export function ProductShowcase({
  products,
  batches,
  flashSales = [],
  proposals = [],
  loading,
  error,
  nowMs,
  onAnalyze,
  onDeleteProduct,
}: ProductShowcaseProps) {
  const earliestBatch = new Map<string, BatchWithProduct>();
  for (const batch of batches) {
    if (batch.qty_remaining > 0 && !earliestBatch.has(batch.product_id)) {
      earliestBatch.set(batch.product_id, batch);
    }
  }

  return (
    <section className="py-[48px]" aria-labelledby="catalog-title">
      <div className="max-w-[1160px] mx-auto px-5">
        <h2
          id="catalog-title"
          className="m-0 mb-7 text-center text-[1.45rem] font-bold text-[#222222] tracking-[-0.015em]"
        >
          Produk di Etalase
        </h2>

        {error ? (
          <div className="border border-[#D91E26] bg-[#FDF2F2] text-[#D91E26] p-5 text-[0.82rem] text-center" role="alert">
            {error}
          </div>
        ) : loading ? (
          <div className="text-center py-10 text-[0.82rem] text-[#666666]" role="status">
            Memuat etalase toko...
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white border border-dashed border-[#D5D5D5] py-10 px-6 text-center">
            <h3 className="m-0 mb-1 text-[1rem] font-semibold text-[#222222]">
              Produk tidak ditemukan
            </h3>
            <p className="m-0 text-[0.8rem] text-[#666666]">
              Coba pilih kategori lain atau hapus kata kunci pencarian.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.slice(0, 8).map((product) => {
              const batch = earliestBatch.get(product.id);
              const sale = batch
                ? flashSales.find((s) => s.batch_id === batch.id)
                : undefined;
              const pendingProp = batch
                ? proposals.find(
                    (p) => p.batch_id === batch.id && p.status === "pending",
                  )
                : undefined;
              const img = getProductImage(
                product.sku_name,
                product.category,
                product.image_url ?? batch?.product.image_url,
              );
              const cd = batch
                ? formatExpiryCountdown(batch.expiry_at, nowMs)
                : null;
              const isExpired = batch
                ? batch.status === "Kedaluwarsa" || Boolean(cd?.expired)
                : false;
              const shelfTimeText = cd
                ? cd.expired
                  ? cd.expiredLabel
                  : cd.days > 0
                    ? `${cd.days} hari ${cd.clock}`
                    : cd.clock
                : "";

              return (
                <article
                  key={product.id}
                  className="group bg-white border border-[#EAEAEA] flex flex-col p-3"
                >
                  <div className="relative aspect-square bg-white overflow-hidden border border-[#F2F2F2] mb-3">
                    <img
                      src={img}
                      alt={product.sku_name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    {isExpired ? (
                      <span className="absolute top-2.5 left-2.5 bg-[#5C534D] text-white text-[0.6rem] font-bold px-[7px] py-[3px] uppercase tracking-[0.04em]">
                        KEDALUWARSA
                      </span>
                    ) : batch?.status === "Kritis" ? (
                      <span className="absolute top-2.5 left-2.5 bg-[#D91E26] text-white text-[0.6rem] font-bold px-[7px] py-[3px] uppercase tracking-[0.04em]">
                        SEGERA JUAL
                      </span>
                    ) : batch?.status === "Waspada" ? (
                      <span className="absolute top-2.5 left-2.5 bg-[#D98E32] text-white text-[0.6rem] font-bold px-[7px] py-[3px] uppercase tracking-[0.04em]">
                        WASPADA
                      </span>
                    ) : batch?.status === "Aman" ? (
                      <span className="absolute top-2.5 left-2.5 bg-[#2E7D44] text-white text-[0.6rem] font-bold px-[7px] py-[3px] uppercase tracking-[0.04em]">
                        AMAN
                      </span>
                    ) : null}
                    {!isExpired && sale ? (
                      <span className="absolute top-2.5 right-2.5 bg-[#D91E26] text-white text-[0.65rem] font-bold px-[7px] py-[3px]">
                        -{sale.discount_percent}%
                      </span>
                    ) : null}
                  </div>

                  <div className="text-[0.68rem] text-[#888888] uppercase tracking-[0.05em]">
                    {product.category}
                  </div>
                  <h3 className="mt-0.5 mb-1 text-[0.88rem] font-semibold text-[#222222] truncate">
                    {product.sku_name}
                  </h3>
                  <div className="flex items-baseline gap-2 text-[0.84rem]">
                    {sale && !isExpired ? (
                      <>
                        <span className="font-bold text-[#222222] tabular-nums">
                          {formatRupiah(sale.sale_price)}
                        </span>
                        <span className="text-[#888888] line-through text-[0.78rem] tabular-nums">
                          {formatRupiah(product.normal_price)}
                        </span>
                      </>
                    ) : (
                      <span className="font-bold text-[#222222] tabular-nums">
                        {formatRupiah(product.normal_price)}
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[0.72rem] mt-1 mb-2 tabular-nums ${
                      cd && cd.urgent && !cd.expired
                        ? "text-[#D91E26] font-semibold"
                        : "text-[#666666]"
                    }`}
                  >
                    {batch
                      ? `Tersisa ${batch.qty_remaining} pcs | ${shelfTimeText}`
                      : "Belum ada stok aktif"}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    {isExpired ? (
                      <span className="text-[0.71rem] font-medium text-[#888888]">
                        Tidak dijual atau dipromosikan
                      </span>
                    ) : sale ? (
                      <Link
                        href="/promo"
                        className="text-[#CE9124] hover:text-[#222222] text-[0.73rem] font-semibold tracking-[0.04em] uppercase"
                      >
                        Tayang di promo &gt;
                      </Link>
                    ) : pendingProp ? (
                      <Link
                        href="/approval"
                        className="text-[#CE9124] hover:text-[#222222] text-[0.73rem] font-semibold tracking-[0.04em] uppercase"
                      >
                        Tinjau promo &gt;
                      </Link>
                    ) : batch && onAnalyze ? (
                      <button
                        type="button"
                        onClick={onAnalyze}
                        className="text-[#CE9124] hover:text-[#222222] text-[0.73rem] font-semibold tracking-[0.04em] uppercase cursor-pointer focus:outline-none"
                      >
                        Buat promo &gt;
                      </button>
                    ) : (
                      <span className="text-[0.71rem] font-medium text-[#888888]">
                        Stok kosong
                      </span>
                    )}

                    {onDeleteProduct ? (
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(product)}
                        title={`Hapus produk ${product.sku_name}`}
                        aria-label={`Hapus produk ${product.sku_name}`}
                        className="inline-flex items-center justify-center w-7 h-7 shrink-0 text-[#888888] hover:text-[#D91E26] hover:bg-[#FDF2F2] rounded-[2px] transition-colors cursor-pointer focus:outline-none"
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
