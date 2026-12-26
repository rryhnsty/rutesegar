"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  BatchesApiResponse,
  BatchWithProduct,
  RiskStatus,
} from "@/lib/types";

const STATUS_STYLE: Record<RiskStatus, string> = {
  Aman: "bg-[#E8F0E4] text-[#2E5A36] border-[#B8D4AD]",
  Waspada: "bg-[#FDECC8] text-[#8A5300] border-[#E8C67D]",
  Kritis: "bg-[#FBE3E3] text-[#9B2C2C] border-[#E5A9A9]",
  Kedaluwarsa: "bg-[#E9DFD5] text-[#5C4738] border-[#C9B5A3]",
};

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatRemainingHours(sisaJam: number): string {
  if (sisaJam <= 0) {
    const lewat = Math.abs(sisaJam);
    return lewat === 0 ? "0 jam (Kedaluwarsa)" : `Lewat ${lewat.toFixed(1)} jam`;
  }
  return `${sisaJam.toFixed(1)} jam`;
}

function formatExpiryDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

export function BatchStockTable() {
  const [batches, setBatches] = useState<BatchWithProduct[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/batches", {
        cache: "no-store",
      });
      const payload = (await response.json()) as Partial<BatchesApiResponse> & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          payload.error ?? "Terjadi kesalahan saat memuat daftar stok.",
        );
      }

      setBatches(payload.batches ?? []);
      setGeneratedAt(payload.generated_at ?? null);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  return (
    <section className="rounded-2xl border border-[#9C5221]/25 bg-[#F7E8D0]/60 shadow-sm overflow-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-5 py-4 bg-[#F7E8D0] border-b border-[#9C5221]/20">
        <div>
          <h2 className="text-lg font-bold text-[#2E1E14]">
            Daftar Stok Batch Produk
          </h2>
          <p className="text-sm text-[#2E1E14]/75">
            Status risiko dihitung otomatis dari waktu kedaluwarsa saat data
            dibaca.
            {generatedAt ? ` Diperbarui: ${formatExpiryDate(generatedAt)}` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBatches()}
          disabled={loading}
          className="inline-flex items-center justify-center rounded-xl bg-[#D98E32] px-4 py-2 text-sm font-semibold text-[#2E1E14] transition-colors hover:bg-[#9C5221] hover:text-[#FBF6EE] disabled:opacity-60 cursor-pointer"
        >
          {loading ? "Memuat..." : "Muat Ulang"}
        </button>
      </div>

      {loading && (
        <div className="p-8 text-center" role="status" aria-live="polite">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-[#F7E8D0] border-t-[#D98E32]" />
          <p className="text-sm font-medium text-[#2E1E14]">
            Memuat data stok roti dari basis data...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="p-6 m-4 rounded-xl border border-[#9B2C2C]/30 bg-[#FBE3E3] text-[#9B2C2C]">
          <p className="font-semibold">Gagal Memuat Data Stok</p>
          <p className="mt-1 text-sm">{error}</p>
          <button
            type="button"
            onClick={() => void loadBatches()}
            className="mt-3 rounded-lg bg-[#9C5221] px-3.5 py-1.5 text-xs font-semibold text-[#FBF6EE] hover:bg-[#2E1E14] cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!loading && !error && batches.length === 0 && (
        <div className="p-8 text-center">
          <p className="text-base font-semibold text-[#2E1E14]">
            Belum ada batch stok tersedia
          </p>
          <p className="mt-1 text-sm text-[#2E1E14]/75">
            Jalankan perintah{" "}
            <code className="rounded bg-[#F7E8D0] px-1.5 py-0.5 font-mono text-xs">
              npm run seed
            </code>{" "}
            untuk mengisi data contoh produk roti ke Supabase.
          </p>
        </div>
      )}

      {!loading && !error && batches.length > 0 && (
        <>
          {/* Tampilan tabel untuk layar sedang & lebar */}
          <div className="hidden md:block overflow-x-auto bg-[#FBF6EE]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#F7E8D0]/80 text-[#9C5221] border-b border-[#9C5221]/20">
                  <th className="px-5 py-3.5 font-semibold">Produk</th>
                  <th className="px-4 py-3.5 font-semibold">Kategori</th>
                  <th className="px-4 py-3.5 font-semibold text-right">
                    HPP / pcs
                  </th>
                  <th className="px-4 py-3.5 font-semibold text-right">
                    Harga Normal
                  </th>
                  <th className="px-4 py-3.5 font-semibold text-right">
                    Sisa Stok
                  </th>
                  <th className="px-4 py-3.5 font-semibold text-right">
                    Sisa Jam
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-center">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#9C5221]/15">
                {batches.map((batch) => (
                  <tr
                    key={batch.id}
                    className="transition-colors hover:bg-[#F7E8D0]/45"
                  >
                    <td className="px-5 py-3.5 font-semibold text-[#2E1E14]">
                      <div>{batch.product.sku_name}</div>
                      <div className="text-xs font-normal text-[#2E1E14]/65">
                        Kedaluwarsa: {formatExpiryDate(batch.expiry_at)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#2E1E14]/85">
                      {batch.product.category}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[#2E1E14]/85">
                      {formatRupiah(batch.product.hpp_price)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[#2E1E14]">
                      {formatRupiah(batch.product.normal_price)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-[#2E1E14]">
                      {batch.qty_remaining} pcs
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[#2E1E14]">
                      {formatRemainingHours(batch.sisa_jam)}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[batch.status]}`}
                      >
                        {batch.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tampilan kartu responsif untuk layar ponsel */}
          <div className="divide-y divide-[#9C5221]/15 bg-[#FBF6EE] md:hidden">
            {batches.map((batch) => (
              <article key={batch.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-[#2E1E14]">
                      {batch.product.sku_name}
                    </h3>
                    <p className="text-xs text-[#2E1E14]/70">
                      {batch.product.category}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[batch.status]}`}
                  >
                    {batch.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7E8D0]/60 p-3 text-xs">
                  <div>
                    <span className="text-[#2E1E14]/70">Sisa Stok</span>
                    <p className="font-semibold tabular-nums text-[#2E1E14]">
                      {batch.qty_remaining} pcs
                    </p>
                  </div>
                  <div>
                    <span className="text-[#2E1E14]/70">Sisa Waktu</span>
                    <p className="font-semibold tabular-nums text-[#2E1E14]">
                      {formatRemainingHours(batch.sisa_jam)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#2E1E14]/70">HPP / pcs</span>
                    <p className="font-medium tabular-nums text-[#2E1E14]">
                      {formatRupiah(batch.product.hpp_price)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#2E1E14]/70">Harga Normal</span>
                    <p className="font-medium tabular-nums text-[#2E1E14]">
                      {formatRupiah(batch.product.normal_price)}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
