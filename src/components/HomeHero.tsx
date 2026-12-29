"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function HomeHero() {
  const router = useRouter();
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxHours: 48 }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "Belum berhasil menyiapkan rekomendasi.");
      }
      router.push("/approval");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat membuat saran.",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <section className="hero-bakery-bg border-b border-[#EAEAEA]">
      <div className="max-w-[1160px] mx-auto px-5 min-h-[410px] py-11 flex items-center">
        <div className="max-w-[470px]">
          <div className="text-[0.78rem] font-medium text-[#8E7462] tracking-[0.03em] mb-2">
            Asisten Usaha Kuliner Harian
          </div>
          <h1 className="m-0 mb-3 text-[2.1rem] sm:text-[2.65rem] font-bold leading-[1.12] tracking-[-0.025em] text-[#222222]">
            Stok segar tetap laku,
            <br />
            modal tetap aman
          </h1>
          <p className="m-0 mb-[22px] text-[0.85rem] text-[#55504C] max-w-[420px] leading-relaxed">
            Pantau produk yang mendekati batas simpan, dapatkan saran diskon yang pas tanpa jual rugi, lalu setujui sendiri sebelum dibagikan ke pelanggan.
          </p>
          <div className="flex flex-wrap items-center gap-[18px]">
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void handleAnalyze()}
              className="bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-65 text-white text-[0.78rem] font-semibold tracking-[0.03em] px-[22px] py-[11px] rounded-[2px] cursor-pointer transition-colors focus:outline-none"
            >
              {analyzing ? "Menyiapkan saran..." : "Buat rekomendasi promo"}
            </button>
            <Link
              href="/approval"
              className="text-[#222222] hover:text-[#CE9124] text-[0.78rem] font-semibold uppercase tracking-[0.04em] border-b border-[#222222] hover:border-[#CE9124] pb-0.5"
            >
              Lihat persetujuan &gt;
            </Link>
          </div>
          {error && (
            <p className="mt-3 text-[0.76rem] font-medium text-[#D91E26]" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
