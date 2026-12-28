"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { SiteChrome } from "@/components/SiteChrome";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  formatDateTime,
  formatRupiah,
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
      setNotice({
        type: "success",
        text: "Tautan katalog pelanggan tersalin.",
      });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setNotice({
        type: "error",
        text: "Tidak dapat menyalin tautan otomatis. Buka /katalog lalu salin dari address bar.",
      });
    }
  };

  const handleCopyWhatsApp = async (item: FlashSaleItem) => {
    try {
      await navigator.clipboard.writeText(item.promo_copy);
      setCopiedId(item.id);
      setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      setNotice({
        type: "error",
        text: "Tidak dapat menyalin pesan otomatis. Silakan salin manual.",
      });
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
      setNotice({
        type: "success",
        text: `Promo "${title}" berhasil ditarik dari katalog pelanggan.`,
      });
      await loadPromos();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SiteChrome>
      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">
        <PageHeader
          eyebrow="Khusus Pemilik Toko"
          title="Promo Aktif"
          description="Kelola promo yang sedang tayang di katalog pelanggan, salin tautan katalog, atau salin pesan WhatsApp siap kirim."
          actions={
            <>
              <Button variant="outline" onClick={() => void handleCopyLink()}>
                {copiedLink ? "Tersalin" : "Salin tautan katalog"}
              </Button>
              <Link
                href="/katalog"
                className={buttonClasses("primary", false)}
              >
                Lihat tampilan pelanggan
              </Link>
            </>
          }
        />

        {notice ? (
          <div
            role={notice.type === "error" ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
              notice.type === "success"
                ? "bg-safe-bg border-safe/30 text-safe"
                : "bg-[#FBE3E3] border-danger/30 text-danger"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        ) : null}

        <section
          className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4"
          aria-label="Ringkasan promo aktif"
        >
          <Card>
            <span className="text-xs font-medium text-ink-muted">
              Promo sedang tayang
            </span>
            <b className="mt-2 text-2xl font-bold text-safe tabular-nums">
              {items.length}
            </b>
            <small className="mt-1 text-xs text-ink-muted">
              Tampil otomatis di /katalog
            </small>
          </Card>
          <Card>
            <span className="text-xs font-medium text-ink-muted">
              Total stok promo
            </span>
            <b className="mt-2 text-2xl font-bold text-ink tabular-nums">
              {items.reduce((sum, it) => sum + it.qty_available, 0)}
            </b>
            <small className="mt-1 text-xs text-ink-muted">
              pcs / paket tersedia
            </small>
          </Card>
          <Card>
            <span className="text-xs font-medium text-ink-muted">
              Perkiraan hasil promo
            </span>
            <b className="mt-2 text-2xl font-bold text-ink tabular-nums">
              {formatRupiah(
                items.reduce((sum, it) => sum + it.total_promo, 0),
              )}
            </b>
            <small className="mt-1 text-xs text-ink-muted">
              Perkiraan bila seluruh kuota terjual
            </small>
          </Card>
        </section>

        {error ? (
          <Card variant="surface" className="border-danger/30 bg-[#FBE3E3]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-danger">
              <span>{error}</span>
              <Button variant="danger" onClick={() => void loadPromos()}>
                Coba lagi
              </Button>
            </div>
          </Card>
        ) : loading ? (
          <Card variant="surface">
            <p className="py-6 text-center text-sm text-ink-muted" role="status">
              Memuat promo aktif...
            </p>
          </Card>
        ) : items.length === 0 ? (
          <Card variant="surface">
            <div className="py-6 text-center space-y-3">
              <p className="text-lg font-semibold text-ink">
                Belum ada promo yang sedang tayang
              </p>
              <p className="text-sm text-ink-muted">
                Setujui usulan promo dari halaman Persetujuan agar tampil di
                sini dan di katalog pelanggan.
              </p>
              <div className="pt-1">
                <Link
                  href="/approval"
                  className={buttonClasses("primary", false)}
                >
                  Buka Persetujuan
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {items.map((item) => (
              <Card
                key={item.id}
                variant="surface"
                className="!p-0 overflow-hidden"
              >
                <div className="relative aspect-[1.18] bg-wheat/50 overflow-hidden">
                  <Image
                    src={getProductImage(
                      item.product.sku_name,
                      item.product.category,
                      item.product.image_url,
                    )}
                    alt={item.title}
                    fill
                    unoptimized
                    sizes="(max-width: 767px) 50vw, 25vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-x-2 top-2 flex flex-wrap gap-1.5 sm:inset-x-3 sm:top-3 sm:gap-2">
                    <Badge variant="safe">Sedang Tayang</Badge>
                    <Badge variant="accent">
                      {item.is_bundle ? "Paket Hemat" : "Diskon Satuan"}
                    </Badge>
                    <Badge variant="warning">
                      Hemat {item.discount_percent}%
                    </Badge>
                  </div>
                </div>

                <div className="min-w-0 p-3 sm:p-4 md:p-5 flex-1 flex flex-col gap-3 sm:gap-4">
                  <div className="space-y-1">
                    <p className="break-words text-xs font-medium uppercase tracking-wide text-ink-muted">
                      {item.bundle_items
                        .map((b) => b.product.sku_name)
                        .join(" + ")}
                    </p>
                    <h2 className="break-words text-base sm:text-lg font-semibold text-ink">
                      {item.title}
                    </h2>
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 pt-1">
                      <span className="break-all text-xl sm:text-2xl font-bold text-safe tabular-nums">
                        {formatRupiah(item.sale_price)}
                      </span>
                      <span className="break-all text-xs sm:text-sm text-ink-muted line-through tabular-nums">
                        {formatRupiah(item.normal_price_total)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-wheat/55 p-2.5 sm:gap-2.5 sm:p-3 text-xs">
                    <div className="min-w-0">
                      <span className="text-ink-muted">Sisa jumlah</span>
                      <p className="mt-0.5 break-words font-semibold text-ink tabular-nums">
                        {item.qty_available} {item.is_bundle ? "paket" : "pcs"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <span className="text-ink-muted">Batas aktif</span>
                      <p className="mt-0.5 break-words font-semibold text-ink">
                        {formatDateTime(item.active_until)} WIB
                      </p>
                    </div>
                  </div>

                  <div className="break-words [overflow-wrap:anywhere] rounded-xl border border-border-warm bg-cream p-3 text-xs text-ink leading-relaxed">
                    {item.promo_copy}
                  </div>

                  <div className="mt-auto grid grid-cols-1 gap-2 pt-1 lg:grid-cols-2">
                    <Button
                      variant="primary"
                      fullWidth
                      className="whitespace-normal px-2 text-xs sm:text-sm"
                      onClick={() => void handleCopyWhatsApp(item)}
                    >
                      {copiedId === item.id ? "Tersalin" : "Salin pesan WA"}
                    </Button>
                    <Button
                      variant="danger"
                      fullWidth
                      className="whitespace-normal px-2 text-xs sm:text-sm"
                      disabled={busyId === item.id}
                      onClick={() => setTargetUnpublish(item)}
                    >
                      Tarik promo
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </section>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(targetUnpublish)}
        onClose={() => setTargetUnpublish(null)}
        onConfirm={handleConfirmUnpublish}
        title={
          targetUnpublish
            ? `Tarik promo ${targetUnpublish.title}?`
            : "Tarik promo?"
        }
        description="Promo akan langsung disembunyikan dari katalog pelanggan dan dikembalikan ke status menunggu persetujuan."
        confirmLabel="Tarik"
        tone="danger"
      />
    </SiteChrome>
  );
}
