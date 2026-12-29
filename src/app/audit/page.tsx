"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteChrome } from "@/components/SiteChrome";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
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

const DECISION_INFO: Record<
  string,
  { label: string; variant: BadgeVariant }
> = {
  approved: { label: "Tayang", variant: "safe" },
  approved_cutloss: { label: "Tayang (< HPP)", variant: "danger" },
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

  const decisionCounts = useMemo(() => {
    const counts = {
      approved: 0,
      donated: 0,
      rejected: 0,
      unpublished: 0,
      other: 0,
    };
    for (const log of logs) {
      if (log.decision === "approved" || log.decision === "approved_cutloss") {
        counts.approved += 1;
      } else if (log.decision === "donated") {
        counts.donated += 1;
      } else if (log.decision === "rejected") {
        counts.rejected += 1;
      } else if (log.decision === "unpublished") {
        counts.unpublished += 1;
      } else {
        counts.other += 1;
      }
    }
    return [
      { label: "Tayang", value: counts.approved, color: "#2E5A36" },
      { label: "Donasi", value: counts.donated, color: "#8A5300" },
      { label: "Ditolak", value: counts.rejected, color: "#9B2C2C" },
      { label: "Ditarik", value: counts.unpublished, color: "#6E5544" },
      { label: "Lainnya", value: counts.other, color: "#D98E32" },
    ];
  }, [logs]);

  const maxDecisionValue = Math.max(
    1,
    ...decisionCounts.map((item) => item.value),
  );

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
            className="shrink-0 self-start sm:self-end inline-flex items-center justify-center bg-[#E5A93B] hover:bg-[#CE9124] text-white text-[0.78rem] font-semibold tracking-[0.03em] px-[22px] py-[11px] rounded-[2px] whitespace-nowrap transition-colors focus:outline-none"
          >
            Unduh laporan Excel
          </a>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">

        {error ? (
          <Card variant="surface" className="border-danger/30 bg-[#FBE3E3]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-danger">
              <span>{error}</span>
              <Button variant="danger" onClick={() => void loadData()}>
                Coba lagi
              </Button>
            </div>
          </Card>
        ) : loading ? (
          <Card variant="surface">
            <p className="py-6 text-center text-sm text-ink-muted" role="status">
              Memuat ringkasan dan riwayat aktivitas...
            </p>
          </Card>
        ) : (
          <>
            {/* 4 Kartu Utama */}
            <section
              className="grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4"
              aria-label="Ringkasan operasional"
            >
              <Card>
                <span className="text-xs font-medium text-ink-muted">
                  Produk aktif dipantau
                </span>
                <b className="mt-2 text-2xl font-bold text-ink tabular-nums">
                  {summary?.total_batches ?? 0}
                </b>
                <small className="mt-1 text-xs text-ink-muted">
                  Batch stok &gt; 0 pcs
                </small>
              </Card>
              <Card>
                <span className="text-xs font-medium text-ink-muted">
                  Perlu perhatian (&le; 48 jam)
                </span>
                <b className="mt-2 text-2xl font-bold text-warning tabular-nums">
                  {summary?.at_risk_count ?? 0}
                </b>
                <small className="mt-1 text-xs text-ink-muted">
                  {summary?.critical_count ?? 0} berstatus Kritis
                </small>
              </Card>
              <Card>
                <span className="text-xs font-medium text-ink-muted">
                  Promo sedang tayang
                </span>
                <b className="mt-2 text-2xl font-bold text-safe tabular-nums">
                  {summary?.live_promo_count ?? 0}
                </b>
                <small className="mt-1 text-xs text-ink-muted">
                  Aktif di /katalog
                </small>
              </Card>
              <Card>
                <span className="text-xs font-medium text-ink-muted">
                  Menunggu persetujuan
                </span>
                <b className="mt-2 text-2xl font-bold text-ink tabular-nums">
                  {summary?.pending_count ?? 0}
                </b>
                <small className="mt-1 text-xs text-ink-muted">
                  Belum tayang ke pelanggan
                </small>
              </Card>
            </section>

            {/* 3 Kartu Untung / Rugi */}
            <section
              className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4"
              aria-label="Ringkasan untung dan rugi perkiraan"
            >
              <Card variant="surface">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted">
                    Untung / rugi promo
                  </span>
                  <Badge variant="warning">Perkiraan</Badge>
                </div>
                <b
                  className={`mt-2 text-2xl font-bold tabular-nums ${
                    (summary?.promo_net_profit ?? 0) < 0
                      ? "text-danger"
                      : "text-safe"
                  }`}
                >
                  {(summary?.promo_net_profit ?? 0) >= 0 ? "+" : ""}
                  {formatRupiah(summary?.promo_net_profit ?? 0)}
                </b>
                <small className="mt-1 text-xs text-ink-muted">
                  Selisih perkiraan penjualan promo dibanding HPP-nya.
                </small>
              </Card>

              <Card variant="surface">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted">
                    Potensi rugi lewat batas
                  </span>
                  <Badge variant="warning">Perkiraan</Badge>
                </div>
                <b
                  className={`mt-2 text-2xl font-bold tabular-nums ${
                    (summary?.expired_loss_hpp ?? 0) > 0
                      ? "text-danger"
                      : "text-ink"
                  }`}
                >
                  {formatRupiah(summary?.expired_loss_hpp ?? 0)}
                </b>
                <small className="mt-1 text-xs text-ink-muted">
                  {summary?.expired_count ?? 0} batch kedaluwarsa belum terjual.
                </small>
              </Card>

              <Card variant="surface">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted">
                    Modal terselamatkan
                  </span>
                  <Badge variant="warning">Perkiraan</Badge>
                </div>
                <b className="mt-2 text-2xl font-bold text-safe tabular-nums">
                  {formatRupiah(savedSales)}
                </b>
                <small className="mt-1 text-xs text-ink-muted tabular-nums">
                  Pemulihan {summary?.recovery_rate_pct ?? 0}% dari HPP promo{" "}
                  {formatRupiah(savedHpp)}.
                </small>
              </Card>
            </section>

            {/* 2 Grafik SVG */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card variant="surface" className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-ink">
                      HPP vs Hasil Promo
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Perbandingan nilai modal dan perkiraan hasil promo aktif.
                    </p>
                  </div>
                  <Badge variant="warning">Perkiraan</Badge>
                </div>

                <svg
                  viewBox="0 0 420 190"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Grafik perbandingan HPP dan hasil promo"
                >
                  {[
                    { label: "HPP Berisiko", val: threatHpp, color: "#8A5300" },
                    { label: "HPP Promo", val: savedHpp, color: "#9C5221" },
                    { label: "Hasil Promo", val: savedSales, color: "#2E5A36" },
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
                          rx={6}
                          fill={bar.color}
                        />
                        <text
                          x={x + 36}
                          y={y - 8}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#2E1E14"
                        >
                          {formatRupiah(bar.val)}
                        </text>
                        <text
                          x={x + 36}
                          y={168}
                          textAnchor="middle"
                          fontSize="11"
                          fill="#6E5544"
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
                    stroke="#E2CBB0"
                    strokeWidth="1.5"
                  />
                </svg>
              </Card>

              <Card variant="surface" className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    Jumlah Keputusan per Status
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Ringkasan seluruh catatan keputusan dan aktivitas toko.
                  </p>
                </div>

                <svg
                  viewBox="0 0 420 190"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Grafik jumlah keputusan per status"
                >
                  {decisionCounts.map((item, idx) => {
                    const x = 22 + idx * 78;
                    const barHeight = Math.round(
                      (item.value / maxDecisionValue) * 115,
                    );
                    const y = 145 - barHeight;
                    return (
                      <g key={item.label}>
                        <rect
                          x={x}
                          y={y}
                          width={48}
                          height={Math.max(4, barHeight)}
                          rx={6}
                          fill={item.color}
                        />
                        <text
                          x={x + 24}
                          y={y - 8}
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fill="#2E1E14"
                        >
                          {item.value}
                        </text>
                        <text
                          x={x + 24}
                          y={168}
                          textAnchor="middle"
                          fontSize="11"
                          fill="#6E5544"
                        >
                          {item.label}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1="12"
                    y1="145"
                    x2="408"
                    y2="145"
                    stroke="#E2CBB0"
                    strokeWidth="1.5"
                  />
                </svg>
              </Card>
            </section>

            {/* Filter & Tabel Log */}
            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    Riwayat Aktivitas &amp; Keputusan
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Menampilkan {filteredLogs.length} dari {logs.length} catatan
                    terbaru.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => void loadData()}
                  disabled={loading}
                >
                  Muat ulang
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari aktivitas atau keterangan"
                  aria-label="Cari log aktivitas"
                />
                <Select
                  aria-label="Filter periode"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
                >
                  <option value="all">Semua periode</option>
                  <option value="today">Hari ini</option>
                  <option value="7d">7 hari terakhir</option>
                  <option value="30d">30 hari terakhir</option>
                </Select>
                <Select
                  aria-label="Filter status keputusan"
                  value={decisionFilter}
                  onChange={(e) => setDecisionFilter(e.target.value)}
                >
                  <option value="all">Semua status</option>
                  <option value="approved">Tayang</option>
                  <option value="approved_cutloss">Tayang (&lt; HPP)</option>
                  <option value="donated">Donasi</option>
                  <option value="rejected">Ditolak</option>
                  <option value="unpublished">Ditarik</option>
                  <option value="safe">Aman</option>
                  <option value="info">Tercatat</option>
                </Select>
              </div>

              {filteredLogs.length === 0 ? (
                <Card variant="surface">
                  <p className="py-6 text-center text-sm text-ink-muted">
                    Belum ada catatan aktivitas yang sesuai dengan filter.
                  </p>
                </Card>
              ) : (
                <Card variant="surface" className="!p-0 overflow-hidden">
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="bg-wheat text-accent-hover border-b border-border-warm text-xs font-semibold">
                          <th className="px-4 py-3">Waktu</th>
                          <th className="px-4 py-3">Aktivitas</th>
                          <th className="px-4 py-3 text-center">Status</th>
                          <th className="px-4 py-3">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-warm/60">
                        {pagedLogs.map((log) => {
                          const info = DECISION_INFO[log.decision] ?? {
                            label: log.decision,
                            variant: "neutral" as const,
                          };
                          return (
                            <tr key={log.id} className="hover:bg-wheat/35">
                              <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap tabular-nums">
                                {formatDateTime(log.decided_at)} WIB
                              </td>
                              <td className="px-4 py-3 font-semibold text-ink whitespace-nowrap">
                                {ACTION_LABEL[log.tool_name] ?? log.tool_name}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <Badge 
                                  className="w-26 justify-center"
                                  variant={info.variant}
                                >
                                  {info.label}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-ink leading-relaxed">
                                {log.summary}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-border-warm/60 md:hidden">
                    {pagedLogs.map((log) => {
                      const info = DECISION_INFO[log.decision] ?? {
                        label: log.decision,
                        variant: "neutral" as const,
                      };
                      return (
                        <article key={log.id} className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-semibold text-ink">
                                {ACTION_LABEL[log.tool_name] ?? log.tool_name}
                              </h3>
                              <p className="text-xs text-ink-muted tabular-nums">
                                {formatDateTime(log.decided_at)} WIB
                              </p>
                            </div>
                            <Badge variant={info.variant}>{info.label}</Badge>
                          </div>
                          <p className="text-xs text-ink leading-relaxed">
                            {log.summary}
                          </p>
                        </article>
                      );
                    })}
                  </div>

                  {totalPages > 1 ? (
                    <div className="flex items-center justify-between gap-3 border-t border-border-warm px-4 py-3 bg-wheat/40">
                      <span className="text-xs text-ink-muted tabular-nums">
                        Halaman {page} dari {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                          Sebelumnya
                        </Button>
                        <Button
                          variant="outline"
                          disabled={page >= totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                        >
                          Berikutnya
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </Card>
              )}
            </section>
          </>
        )}
      </main>
    </SiteChrome>
  );
}
