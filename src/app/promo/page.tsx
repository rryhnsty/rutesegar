"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProductImageCarousel } from "@/components/ProductImageCarousel";
import { SiteChrome } from "@/components/SiteChrome";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  formatRupiah,
  formatValidUntilWib,
  getProductImage,
} from "@/lib/format";
import type { FlashSaleItem } from "@/lib/types";

export default function PromoPage() {
  const [items, setItems] = useState<FlashSaleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [targetUnpublish, setTargetUnpublish] = useState<FlashSaleItem | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const showNotice = useCallback((text: string, type: "success" | "error") => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const loadPromos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/flash-sales", { cache: "no-store" });
      const data = (await res.json()) as {
        flash_sales?: FlashSaleItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat daftar promo aktif.");
      }
      setItems(data.flash_sales ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat memuat daftar promo aktif.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPromos();
  }, [loadPromos]);

  const handleCopyLink = async () => {
    try {
      const url = `${window.location.origin}/katalog`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      showNotice("Tautan promo khusus pelanggan (/katalog) disalin.", "success");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showNotice(
        "Tidak dapat menyalin tautan otomatis. Buka /katalog lalu salin dari address bar.",
        "error",
      );
    }
  };

  const handleCopyWhatsApp = async (item: FlashSaleItem) => {
    try {
      await navigator.clipboard.writeText(item.promo_copy);
      setCopiedId(item.id);
      showNotice("Pesan promo WhatsApp berhasil disalin.", "success");
      setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      showNotice(
        "Tidak dapat menyalin pesan otomatis. Silakan salin manual.",
        "error",
      );
    }
  };

  const handleConfirmUnpublish = async () => {
    if (!targetUnpublish) return;
    setBusyId(targetUnpublish.id);
    try {
      const res = await fetch(
        `/api/proposals/${encodeURIComponent(targetUnpublish.proposal_id)}/unpublish`,
        { method: "POST" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal menarik promo dari katalog.");
      }
      const title = targetUnpublish.title;
      setTargetUnpublish(null);
      showNotice(
        `Promo "${title}" berhasil ditarik dari katalog pelanggan.`,
        "success",
      );
      await loadPromos();
    } catch (err) {
      showNotice(
        err instanceof Error
          ? err.message
          : "Gagal menarik promo dari katalog.",
        "error",
      );
    } finally {
      setBusyId(null);
    }
  };

  const totalPromoQty = items.reduce(
    (sum, it) => sum + (Number(it.qty_available) || 0),
    0,
  );
  const estimatedRevenue = items.reduce(
    (sum, it) =>
      sum + (Number(it.sale_price) || 0) * (Number(it.qty_available) || 0),
    0,
  );

  return (
    <SiteChrome>
      <div className="min-h-[70vh] flex flex-col bg-cream">
        {/* Editorial Hero Band (matching Next) */}
        <section className="bg-[#FFF4E8] border-b border-[#F0DFC8] py-10">
          <div className="max-w-[1160px] mx-auto px-5 flex flex-wrap items-center justify-between gap-[18px]">
            <div>
              <div className="text-[0.78rem] font-medium text-[#8E7462] tracking-[0.03em] mb-1">
                Penawaran spesial hari ini
              </div>
              <h1 className="m-0 mb-1 text-[1.7rem] font-bold text-[#222222] tracking-[-0.02em]">
                Roti hangat hemat dari Toko Roti Mentari
              </h1>
              <p className="m-0 text-[0.78rem] text-[#666666]">
                Dipanggang segar hari ini. Pengambilan langsung di toko sampai pukul 21.00 WIB.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="/katalog"
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#D5D5D5] bg-white hover:border-[#222222] text-[#333333] text-[0.76rem] font-semibold px-4 py-[11px] rounded-[2px] transition-colors"
              >
                Lihat tampilan pelanggan
              </a>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="bg-[#E5A93B] hover:bg-[#CE9124] text-white text-[0.78rem] font-semibold tracking-[0.03em] px-[22px] py-[11px] rounded-[2px] cursor-pointer focus:outline-none transition-colors"
              >
                {copiedLink ? "Tautan tersalin" : "Salin tautan pelanggan"}
              </button>
            </div>
          </div>
        </section>

        <main className="flex-1 max-w-[1160px] w-full mx-auto px-5 pt-8 pb-[52px]">
          {/* 3 Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <div className="bg-[#FFF4E8] border border-[#F0DFC8] px-5 py-4 rounded-[2px]">
              <div className="text-[0.74rem] text-[#666666]">
                Promo sedang tayang
              </div>
              <div className="text-[1.45rem] font-bold text-[#2E6A3B] tabular-nums mt-1 leading-tight">
                {items.length}
              </div>
              <div className="text-[0.7rem] text-[#666666] mt-1">
                Tampil otomatis di /katalog
              </div>
            </div>
            <div className="bg-[#FFF4E8] border border-[#F0DFC8] px-5 py-4 rounded-[2px]">
              <div className="text-[0.74rem] text-[#666666]">
                Total stok promo
              </div>
              <div className="text-[1.45rem] font-bold text-[#222222] tabular-nums mt-1 leading-tight">
                {totalPromoQty}
              </div>
              <div className="text-[0.7rem] text-[#666666] mt-1">
                pcs / paket tersedia
              </div>
            </div>
            <div className="bg-[#FFF4E8] border border-[#F0DFC8] px-5 py-4 rounded-[2px]">
              <div className="text-[0.74rem] text-[#666666]">
                Perkiraan hasil promo
              </div>
              <div className="text-[1.45rem] font-bold text-[#222222] tabular-nums mt-1 leading-tight">
                {formatRupiah(estimatedRevenue)}
              </div>
              <div className="text-[0.7rem] text-[#666666] mt-1">
                Perkiraan bila seluruh kuota terjual
              </div>
            </div>
          </div>

          {error ? (
            <div className="border border-[#D91E26] bg-[#FDF2F2] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[0.82rem] text-[#D91E26]">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadPromos()}
                className="bg-[#D91E26] hover:bg-[#B81920] text-white text-[0.76rem] font-semibold px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
              >
                Coba lagi
              </button>
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-[0.82rem] text-[#666666]">
              Memuat promo hari ini...
            </div>
          ) : items.length === 0 ? (
            <div className="bg-white border border-dashed border-[#D5D5D5] py-12 px-6 text-center">
              <h2 className="m-0 mb-1.5 text-[1rem] font-semibold text-[#222222]">
                Belum ada promo yang sedang tayang
              </h2>
              <p className="m-0 mb-4 text-[0.8rem] text-[#666666]">
                Setujui saran promo terlebih dahulu agar langsung tampil di halaman ini dan di tautan pelanggan.
              </p>
              <Link
                href="/approval"
                className="inline-block bg-[#E5A93B] hover:bg-[#CE9124] text-white text-[0.78rem] font-semibold px-[22px] py-[11px] rounded-[2px]"
              >
                Lihat persetujuan promo
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((item) => {
                const titleText =
                  item.is_bundle && item.bundle_items.length > 0
                    ? item.bundle_items.map((b) => b.product.sku_name).join(" + ")
                    : item.product.sku_name;
                const itemImages =
                  item.is_bundle && item.bundle_items.length > 0
                    ? item.bundle_items.map((b) => ({
                        src: getProductImage(
                          b.product.sku_name,
                          b.product.category,
                          b.product.image_url,
                        ),
                        alt: b.product.sku_name,
                      }))
                    : [
                        {
                          src: getProductImage(
                            item.product.sku_name,
                            item.product.category,
                            item.product.image_url,
                          ),
                          alt: titleText,
                        },
                      ];

                return (
                  <article
                    key={item.id}
                    className="group bg-white border border-[#EAEAEA] flex flex-col"
                  >
                    <ProductImageCarousel
                      images={itemImages}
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
                      <h2 className="mt-1.5 mb-3 text-[1.12rem] font-bold text-[#222222] leading-[1.25] tracking-[-0.01em]">
                        {item.title || titleText}
                      </h2>

                      <div className="flex items-baseline gap-2.5 mb-3.5">
                        <span className="text-[1.45rem] font-bold text-[#2E6A3B] tracking-[-0.02em] tabular-nums leading-none">
                          {formatRupiah(item.sale_price)}
                        </span>
                        <span className="text-[#888888] line-through text-[0.85rem] tabular-nums">
                          {formatRupiah(item.normal_price_total)}
                        </span>
                      </div>

                      <div className="bg-[#FFF4E8] px-3.5 py-2.5 grid grid-cols-2 gap-3 mb-3.5 rounded-[2px]">
                        <div className="min-w-0">
                          <div className="text-[0.68rem] text-[#666666]">
                            Sisa jumlah
                          </div>
                          <div className="text-[0.82rem] font-bold text-[#222222] tabular-nums mt-0.5">
                            {item.qty_available}{" "}
                            {item.is_bundle ? "paket" : "pcs"}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[0.68rem] text-[#666666]">
                            Batas aktif
                          </div>
                          <div className="text-[0.82rem] font-bold text-[#222222] tabular-nums mt-0.5 whitespace-nowrap">
                            {formatValidUntilWib(item.active_until)}
                          </div>
                        </div>
                      </div>

                      <p className="m-0 mb-3.5 text-[0.74rem] text-[#666666] border-l-2 border-[#E5A93B] pl-2.5 leading-[1.55] break-words [overflow-wrap:anywhere]">
                        {item.promo_copy}
                      </p>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EAEAEA]">
                        <button
                          type="button"
                          onClick={() => void handleCopyWhatsApp(item)}
                          className="text-[#CE9124] hover:text-[#222222] text-[0.72rem] font-semibold tracking-[0.04em] uppercase cursor-pointer focus:outline-none"
                        >
                          {copiedId === item.id
                            ? "Pesan tersalin"
                            : "Salin pesan WA >"}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => setTargetUnpublish(item)}
                          className="text-[0.72rem] font-semibold text-[#D91E26] hover:underline disabled:opacity-50 cursor-pointer focus:outline-none"
                        >
                          Tarik promo
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {notice && (
        <div className="fixed right-5 bottom-5 z-50" aria-live="polite">
          <div
            className={`bg-[#222222] text-white text-[0.78rem] px-4 py-[11px] border-l-[3px] max-w-[340px] ${
              notice.type === "success"
                ? "border-l-[#4DA663]"
                : "border-l-[#D91E26]"
            }`}
          >
            {notice.text}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(targetUnpublish)}
        onClose={() => setTargetUnpublish(null)}
        onConfirm={handleConfirmUnpublish}
        title="Tarik promo dari katalog?"
        description={
          targetUnpublish
            ? `Promo "${targetUnpublish.title}" akan disembunyikan dari katalog pelanggan (/katalog) dan dikembalikan ke daftar Persetujuan.`
            : ""
        }
        confirmLabel="Ya, tarik promo"
        tone="danger"
      />
    </SiteChrome>
  );
}
