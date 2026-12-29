"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteChrome } from "@/components/SiteChrome";
import { formatDateTime, formatRupiah } from "@/lib/format";
import type {
  AuditLogItem,
  SummaryApiResponse,
} from "@/lib/types";

type PeriodFilter = "all" | "today" | "7d" | "30d";

const PAGE_SIZE = 10;

const ACTION_LABEL: Record<string, string> = {
  query_expiring_batches: "Pengecekan stok",
  calc_expiry_risk: "Hitung prioritas",
  calc_safe_discount: "Cek batas harga",
  generate_promo_copy: "Buat pesan promo",
  generate_bundle_recommendation: "Rekomendasi paket hemat",
  replan_bundle_options: "Penyesuaian harga aman",
  human_approval_gate: "Keputusan pemilik",
  publish_flash_sale: "Promo ditayangkan",
  unpublish_flash_sale: "Promo ditarik",
  divert_to_donation: "Dialihkan ke donasi",
  reject_proposal: "Promo ditolak",
  create_batch: "Tambah produk baru",
  bulk_restock: "Isi stok harian",
  import_csv: "Impor daftar stok",
  update_batch: "Perbarui data stok",
  delete_batch: "Hapus stok",
  delete_product: "Hapus produk",
};

type FlatBadgeTone = "safe" | "warning" | "danger" | "neutral";

const FLAT_BADGE_CLASSES: Record<FlatBadgeTone, string> = {
  safe: "bg-[#2E7D44] text-white",
  warning: "bg-[#D98E32] text-white",
  danger: "bg-[#D91E26] text-white",
  neutral: "bg-[#5C534D] text-white",
};

const DECISION_INFO: Record<
  string,
  { label: string; variant: FlatBadgeTone }
> = {
  approved: { label: "Tayang", variant: "safe" },
  approved_cutloss: { label: "Rugi (< HPP)", variant: "danger" },
  safe: { label: "Aman", variant: "safe" },
  donated: { label: "Donasi", variant: "warning" },
  rejected: { label: "Ditolak", variant: "danger" },
  unpublished: { label: "Ditarik", variant: "neutral" },
  waiting: { label: "Menunggu", variant: "warning" },
  warning: { label: "Perhatian", variant: "warning" },
  info: { label: "Tercatat", variant: "neutral" },
  done: { label: "Selesai", variant: "safe" },
};

export default function AuditPage() {
  const [summaryData, setSummaryData] = useState<SummaryApiResponse | null>(
    null,
  );
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [decisionFilter, setDecisionFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, logsRes] = await Promise.all([
        fetch("/api/summary", { cache: "no-store" }),
        fetch("/api/audit-logs", { cache: "no-store" }),
      ]);
      const [summaryJson, logsJson] = (await Promise.all([
        summaryRes.json(),
        logsRes.json(),
      ])) as [
        SummaryApiResponse & { error?: string },
        { audit_logs?: AuditLogItem[]; error?: string },
      ];
      if (!summaryRes.ok) {
        throw new Error(summaryJson.error ?? "Gagal memuat ringkasan laporan.");
      }
      if (!logsRes.ok) {
        throw new Error(logsJson.error ?? "Gagal memuat riwayat aktivitas.");
      }
      setSummaryData(summaryJson);
      setLogs(logsJson.audit_logs ?? summaryJson.audit_logs ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat memuat riwayat dan laporan.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [period, decisionFilter, search]);

  const filteredLogs = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const d7 = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const d30 = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const q = search.trim().toLowerCase();

    return logs.filter((log) => {
      const ts = new Date(log.decided_at).getTime();
      if (period === "today" && ts < startOfToday) return false;
      if (period === "7d" && ts < d7) return false;
      if (period === "30d" && ts < d30) return false;

      if (decisionFilter !== "all" && log.decision !== decisionFilter) {
        return false;
      }

      if (q) {
        const actionText = (ACTION_LABEL[log.tool_name] ?? log.tool_name).toLowerCase();
        const decisionText = (
          DECISION_INFO[log.decision]?.label ?? log.decision
        ).toLowerCase();
        const combined = `${actionText} ${decisionText} ${log.summary.toLowerCase()}`;
        if (!combined.includes(q)) return false;
      }
      return true;
    });
  }, [logs, period, decisionFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const pagedLogs = filteredLogs.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const summary = summaryData?.summary ?? null;

  const stockBreakdown = useMemo(() => {
    const all = summaryData?.batches ?? [];
    const total = Math.max(1, all.length);
    const items = [
      {
        label: "Aman (> 48 jam)",
        count: all.filter((b) => b.status === "Aman").length,
        color: "#2E7D44",
      },
      {
        label: "Waspada (25 - 48 jam)",
        count: all.filter((b) => b.status === "Waspada").length,
        color: "#D98E32",
      },
      {
        label: "Segera Jual (1 - 24 jam)",
        count: all.filter((b) => b.status === "Kritis").length,
        color: "#D91E26",
      },
      {
        label: "Kedaluwarsa",
        count: all.filter((b) => b.status === "Kedaluwarsa").length,
        color: "#5C534D",
      },
    ];
    return items.map((item) => ({
      ...item,
      pct: all.length === 0 ? 0 : Math.round((item.count / total) * 100),
    }));
  }, [summaryData?.batches]);

  const savedHpp = summary?.saved_hpp ?? 0;
  const savedSales = summary?.saved_sales ?? 0;
  const threatHpp = summary?.threat_hpp ?? 0;
  const maxMoneyValue = Math.max(1, savedHpp, savedSales, threatHpp);

  return (
    <SiteChrome>
      <section className="w-full bg-[#FFF4E8] border-b border-[#E8DCCB]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[0.78rem] font-medium text-[#8E7462] tracking-[0.03em] mb-1">
              Transparansi &amp; Laporan
            </div>
            <h1 className="m-0 mb-1 text-[1.7rem] font-bold text-[#222222] tracking-[-0.02em]">
              Riwayat &amp; Laporan
            </h1>
            <p className="m-0 text-[0.76rem] text-[#666666] leading-relaxed">
              Pantau ringkasan penyelamatan stok, perkiraan untung/rugi promo, grafik kondisi, dan jejak keputusan pemilik.
            </p>
          </div>
          <a
            href={`/api/report/xlsx?period=${period}`}
            className="shrink-0 self-start sm:self-end inline-flex items-center justify-center bg-[#E5A93B] hover:bg-[#CE9124] text-white text-[0.78rem] font-semibold tracking-[0.03em] px-[22px] h-[38px] rounded-[2px] whitespace-nowrap transition-colors focus:outline-none"
          >
            Unduh laporan Excel
          </a>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {error ? (
          <div
            role="alert"
            className="border border-[#D91E26] bg-[#FDF2F2] px-5 py-4 rounded-[2px] flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-[0.82rem] text-[#D91E26]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="shrink-0 bg-[#D91E26] hover:bg-[#B81920] text-white text-[0.76rem] font-semibold px-4 h-[36px] rounded-[2px] cursor-pointer focus:outline-none whitespace-nowrap"
            >
              Coba lagi
            </button>
          </div>
        ) : loading ? (
          <div
            role="status"
            className="bg-white border border-[#E8DCCB] rounded-[2px] px-5 py-10 text-center text-[0.82rem] text-[#666666]"
          >
            Memuat ringkasan dan riwayat aktivitas...
          </div>
        ) : (
          <>
            {/* 4 Kartu Utama */}
            <section
              className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
              aria-label="Ringkasan operasional"
            >
              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <span className="text-[0.72rem] text-[#666666]">
                  Produk aktif dipantau
                </span>
                <b className="mt-1 text-[1.45rem] font-bold text-[#222222] tabular-nums leading-tight">
                  {summary?.total_batches ?? 0}
                </b>
                <small className="mt-1 text-[0.7rem] text-[#888888]">
                  Batch stok &gt; 0 pcs
                </small>
              </div>
              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <span className="text-[0.72rem] text-[#666666]">
                  Perlu perhatian (&le; 48 jam)
                </span>
                <b className="mt-1 text-[1.45rem] font-bold text-[#CE9124] tabular-nums leading-tight">
                  {summary?.at_risk_count ?? 0}
                </b>
                <small className="mt-1 text-[0.7rem] text-[#888888]">
                  {summary?.critical_count ?? 0} berstatus Kritis
                </small>
              </div>
              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <span className="text-[0.72rem] text-[#666666]">
                  Promo sedang tayang
                </span>
                <b className="mt-1 text-[1.45rem] font-bold text-[#2E6A3B] tabular-nums leading-tight">
                  {summary?.live_promo_count ?? 0}
                </b>
                <small className="mt-1 text-[0.7rem] text-[#888888]">
                  Aktif di /katalog
                </small>
              </div>
              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <span className="text-[0.72rem] text-[#666666]">
                  Menunggu persetujuan
                </span>
                <b className="mt-1 text-[1.45rem] font-bold text-[#222222] tabular-nums leading-tight">
                  {summary?.pending_count ?? 0}
                </b>
                <small className="mt-1 text-[0.7rem] text-[#888888]">
                  Belum tayang ke pelanggan
                </small>
              </div>
            </section>

            {/* 3 Kartu Untung / Rugi */}
            <section
              className="grid grid-cols-1 gap-3.5 md:grid-cols-3"
              aria-label="Ringkasan untung dan rugi perkiraan"
            >
              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-medium text-[#666666]">
                    Untung / rugi promo
                  </span>
                  <span className="inline-flex items-center justify-center rounded-[2px] bg-[#FEF3DC] border border-[#E8D0A9] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.04em] text-[#9C5221] whitespace-nowrap">
                    Perkiraan
                  </span>
                </div>
                <b
                  className={`mt-2 text-[1.45rem] font-bold tabular-nums leading-tight ${
                    (summary?.promo_net_profit ?? 0) < 0
                      ? "text-[#D91E26]"
                      : "text-[#2E6A3B]"
                  }`}
                >
                  {(summary?.promo_net_profit ?? 0) >= 0 ? "+" : ""}
                  {formatRupiah(summary?.promo_net_profit ?? 0)}
                </b>
                <small className="mt-1.5 text-[0.7rem] text-[#888888]">
                  Selisih perkiraan penjualan promo dibanding HPP-nya.
                </small>
              </div>

              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-medium text-[#666666]">
                    Potensi rugi lewat batas
                  </span>
                  <span className="inline-flex items-center justify-center rounded-[2px] bg-[#FEF3DC] border border-[#E8D0A9] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.04em] text-[#9C5221] whitespace-nowrap">
                    Perkiraan
                  </span>
                </div>
                <b
                  className={`mt-2 text-[1.45rem] font-bold tabular-nums leading-tight ${
                    (summary?.expired_loss_hpp ?? 0) > 0
                      ? "text-[#D91E26]"
                      : "text-[#222222]"
                  }`}
                >
                  {formatRupiah(summary?.expired_loss_hpp ?? 0)}
                </b>
                <small className="mt-1.5 text-[0.7rem] text-[#888888]">
                  {summary?.expired_count ?? 0} batch kedaluwarsa belum terjual.
                </small>
              </div>

              <div className="bg-white border border-[#E8DCCB] rounded-[2px] px-4 py-3.5 flex flex-col h-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-medium text-[#666666]">
                    Modal terselamatkan
                  </span>
                  <span className="inline-flex items-center justify-center rounded-[2px] bg-[#FEF3DC] border border-[#E8D0A9] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.04em] text-[#9C5221] whitespace-nowrap">
                    Perkiraan
                  </span>
                </div>
                <b className="mt-2 text-[1.45rem] font-bold text-[#2E6A3B] tabular-nums leading-tight">
                  {formatRupiah(savedSales)}
                </b>
                <small className="mt-1.5 text-[0.7rem] text-[#888888] tabular-nums">
                  Pemulihan {summary?.recovery_rate_pct ?? 0}% dari HPP promo{" "}
                  {formatRupiah(savedHpp)}.
                </small>
              </div>
            </section>

            {/* 2 Grafik SVG */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="bg-white border border-[#E8DCCB] rounded-[2px] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[0.98rem] font-bold text-[#222222]">
                      HPP vs Hasil Promo
                    </h2>
                    <p className="text-[0.74rem] text-[#666666] mt-0.5">
                      Perbandingan nilai modal dan perkiraan hasil promo aktif.
                    </p>
                  </div>
                  <span className="shrink-0 inline-flex items-center justify-center rounded-[2px] bg-[#FEF3DC] border border-[#E8D0A9] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.04em] text-[#9C5221] whitespace-nowrap">
                    Perkiraan
                  </span>
                </div>

                <svg
                  viewBox="0 0 420 190"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Grafik perbandingan HPP dan hasil promo"
                >
                  {[
                    { label: "HPP Berisiko", val: threatHpp, color: "#D98E32" },
                    { label: "HPP Promo", val: savedHpp, color: "#222222" },
                    { label: "Hasil Promo", val: savedSales, color: "#2E7D44" },
                  ].map((bar, idx) => {
                    const x = 42 + idx * 124;
                    const barHeight = Math.round((bar.val / maxMoneyValue) * 115);
                    const y = 145 - barHeight;
                    return (
                      <g key={bar.label}>
                        <rect
                          x={x}
                          y={y}
                          width={72}
                          height={Math.max(4, barHeight)}
                          rx={2}
                          fill={bar.color}
                        />
                        <text
                          x={x + 36}
                          y={y - 8}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#222222"
                        >
                          {formatRupiah(bar.val)}
                        </text>
                        <text
                          x={x + 36}
                          y={168}
                          textAnchor="middle"
                          fontSize="11"
                          fill="#666666"
                        >
                          {bar.label}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1="24"
                    y1="145"
                    x2="396"
                    y2="145"
                    stroke="#E8DCCB"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>

              <div className="bg-white border border-[#E8DCCB] rounded-[2px] p-5 flex flex-col">
                <div className="mb-4">
                  <h2 className="text-[0.98rem] font-bold text-[#222222]">
                    Kondisi stok saat ini
                  </h2>
                  <p className="text-[0.74rem] text-[#666666] mt-0.5">
                    Sebaran status batch stok aktif berdasarkan sisa waktu simpan.
                  </p>
                </div>

                <div className="flex flex-col gap-3.5 my-auto">
                  {stockBreakdown.map((item) => (
                    <div key={item.label} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-[0.76rem]">
                        <span className="font-medium text-[#222222]">
                          {item.label}
                        </span>
                        <span className="text-[#666666] tabular-nums">
                          {item.count} produk ({item.pct}%)
                        </span>
                      </div>
                      <div className="h-[8px] w-full bg-[#F5F1EB] rounded-[2px] overflow-hidden">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${item.pct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Filter & Tabel Log */}
            <section className="space-y-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-[1.05rem] font-bold text-[#222222]">
                    Riwayat Aktivitas &amp; Keputusan
                  </h2>
                  <p className="text-[0.74rem] text-[#666666] mt-0.5 tabular-nums">
                    Menampilkan {filteredLogs.length} dari {logs.length} catatan
                    terbaru.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  disabled={loading}
                  className="shrink-0 self-start sm:self-end border border-[#D5D5D5] bg-white hover:border-[#222222] disabled:opacity-50 text-[#222222] text-[0.76rem] font-semibold px-3.5 h-[36px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                >
                  Muat ulang
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="relative flex items-center border border-[#D5D5D5] bg-white h-[36px] w-full rounded-[2px] focus-within:border-[#E5A93B]">
                  <svg
                    className="pointer-events-none ml-3 text-[#888888] shrink-0"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari aktivitas atau keterangan"
                    aria-label="Cari log aktivitas"
                    className="w-full h-full bg-transparent px-2.5 text-[0.76rem] text-[#222222] placeholder:text-[#888888] outline-none"
                  />
                </div>
                <div className="relative inline-flex items-center w-full">
                  <select
                    aria-label="Filter periode"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
                    className="clean-select border border-[#D5D5D5] bg-white h-[36px] leading-[34px] py-0 pl-3 pr-9 w-full text-[0.76rem] font-medium text-[#222222] outline-none focus:border-[#E5A93B] cursor-pointer rounded-[2px]"
                  >
                    <option value="all">Semua periode</option>
                    <option value="today">Hari ini</option>
                    <option value="7d">7 hari terakhir</option>
                    <option value="30d">30 hari terakhir</option>
                  </select>
                  <svg
                    className="pointer-events-none absolute right-2.5 text-[#666666]"
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
                <div className="relative inline-flex items-center w-full">
                  <select
                    aria-label="Filter status keputusan"
                    value={decisionFilter}
                    onChange={(e) => setDecisionFilter(e.target.value)}
                    className="clean-select border border-[#D5D5D5] bg-white h-[36px] leading-[34px] py-0 pl-3 pr-9 w-full text-[0.76rem] font-medium text-[#222222] outline-none focus:border-[#E5A93B] cursor-pointer rounded-[2px]"
                  >
                    <option value="all">Semua status</option>
                    <option value="approved">Tayang</option>
                    <option value="approved_cutloss">Rugi (&lt; HPP)</option>
                    <option value="donated">Donasi</option>
                    <option value="rejected">Ditolak</option>
                    <option value="unpublished">Ditarik</option>
                    <option value="safe">Aman</option>
                    <option value="info">Tercatat</option>
                  </select>
                  <svg
                    className="pointer-events-none absolute right-2.5 text-[#666666]"
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="bg-white border border-dashed border-[#D5D5D5] rounded-[2px] px-5 py-10 text-center text-[0.8rem] text-[#666666]">
                  Belum ada catatan aktivitas yang sesuai dengan filter.
                </div>
              ) : (
                <div className="bg-white border border-[#E8DCCB] rounded-[2px] overflow-hidden">
                  <div className="hidden md:block overflow-x-auto min-h-[480px]">
                    <table className="w-full min-w-[820px] table-fixed border-collapse text-left text-[0.78rem]">
                      <colgroup>
                        <col className="w-[19%]" />
                        <col className="w-[22%]" />
                        <col className="w-[15%]" />
                        <col className="w-[44%]" />
                      </colgroup>
                      <thead>
                        <tr className="bg-wheat text-accent-hover border-b border-border-warm text-[0.7rem] font-semibold uppercase tracking-[0.05em]">
                          <th className="px-4 py-3.5 whitespace-nowrap">Waktu</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Aktivitas</th>
                          <th className="px-4 py-3.5 text-center whitespace-nowrap">Status</th>
                          <th className="px-4 py-3.5">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAEAEA]">
                        {pagedLogs.map((log) => {
                          const info = DECISION_INFO[log.decision] ?? {
                            label: log.decision,
                            variant: "neutral" as const,
                          };
                          return (
                            <tr key={log.id} className="hover:bg-[#FAF6F0]">
                              <td className="px-4 py-3 text-[0.74rem] text-[#666666] whitespace-nowrap tabular-nums align-top">
                                {formatDateTime(log.decided_at)} WIB
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#222222] break-words align-top">
                                {ACTION_LABEL[log.tool_name] ?? log.tool_name}
                              </td>
                              <td className="px-4 py-3 text-center align-top">
                                <span
                                  className={`inline-flex w-28 items-center justify-center whitespace-nowrap rounded-[2px] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.04em] ${FLAT_BADGE_CLASSES[info.variant]}`}
                                >
                                  {info.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-[#333333] leading-relaxed break-words [overflow-wrap:anywhere] align-top">
                                {log.summary}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-[#EAEAEA] md:hidden">
                    {pagedLogs.map((log) => {
                      const info = DECISION_INFO[log.decision] ?? {
                        label: log.decision,
                        variant: "neutral" as const,
                      };
                      return (
                        <article key={log.id} className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-[0.82rem] font-semibold text-[#222222]">
                                {ACTION_LABEL[log.tool_name] ?? log.tool_name}
                              </h3>
                              <p className="text-[0.72rem] text-[#666666] tabular-nums">
                                {formatDateTime(log.decided_at)} WIB
                              </p>
                            </div>
                            <span
                              className={`shrink-0 inline-flex w-28 items-center justify-center whitespace-nowrap rounded-[2px] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.04em] ${FLAT_BADGE_CLASSES[info.variant]}`}
                            >
                              {info.label}
                            </span>
                          </div>
                          <p className="text-[0.76rem] text-[#333333] leading-relaxed">
                            {log.summary}
                          </p>
                        </article>
                      );
                    })}
                  </div>

                  {totalPages > 1 ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DCCB] px-4 py-3 bg-[#FAF6F0]">
                      <span className="text-[0.74rem] text-[#666666] tabular-nums">
                        Halaman {page} dari {totalPages} ({filteredLogs.length} catatan)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="h-[32px] px-3 border border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222] disabled:opacity-40 disabled:cursor-not-allowed text-[0.74rem] font-semibold rounded-[2px] cursor-pointer focus:outline-none whitespace-nowrap"
                        >
                          Sebelumnya
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                          (pageNum) => (
                            <button
                              key={pageNum}
                              type="button"
                              onClick={() => setPage(pageNum)}
                              className={`h-[32px] min-w-[32px] px-2 border text-[0.74rem] font-semibold tabular-nums rounded-[2px] cursor-pointer focus:outline-none ${
                                pageNum === page
                                  ? "border-[#222222] bg-[#222222] text-white"
                                  : "border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222]"
                              }`}
                            >
                              {pageNum}
                            </button>
                          ),
                        )}
                        <button
                          type="button"
                          disabled={page >= totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                          className="h-[32px] px-3 border border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222] disabled:opacity-40 disabled:cursor-not-allowed text-[0.74rem] font-semibold rounded-[2px] cursor-pointer focus:outline-none whitespace-nowrap"
                        >
                          Berikutnya
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </SiteChrome>
  );
}
