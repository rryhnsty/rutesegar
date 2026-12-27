"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  formatRemainingHours,
  formatRupiah,
  roundToHundred,
} from "@/lib/format";
import type { AiStatus, ProposalStatus, ProposalWithDetails } from "@/lib/types";

type FilterTab = "all" | "pending" | "live" | "done";

interface DraftEdit {
  discountPercent: number;
  promoCopy: string;
}

interface ProposalsResponse {
  proposals: ProposalWithDetails[];
  published_proposal_ids?: string[];
  ai?: AiStatus;
  error?: string;
}

interface AnalyzeResponse {
  usedAI: boolean;
  aiModel: string;
  trace: string[];
  proposals: ProposalWithDetails[];
  reasons?: Record<string, string>;
  createdCount?: number;
  error?: string;
}

function friendlyStatusLabel(
  status: ProposalStatus,
  isLive: boolean,
): { label: string; className: string } {
  if (isLive) {
    return {
      label: "Sedang Tayang",
      className: "bg-[#2E6A3B] text-white border border-[#2E6A3B]",
    };
  }
  switch (status) {
    case "approved":
      return {
        label: "Disetujui",
        className: "bg-[#2E6A3B] text-white border border-[#2E6A3B]",
      };
    case "donated":
      return {
        label: "Dialihkan ke Donasi",
        className: "bg-[#FFF4E8] text-[#2E6A3B] border border-[#2E6A3B]",
      };
    case "rejected":
      return {
        label: "Ditolak",
        className: "bg-[#FFFFFF] text-[#6E5544] border border-[#6E5544]",
      };
    default:
      return {
        label: "Menunggu Persetujuan",
        className: "bg-[#222222] text-white border border-[#222222]",
      };
  }
}

export default function ApprovalPage() {
  const [proposals, setProposals] = useState<ProposalWithDetails[]>([]);
  const [publishedIds, setPublishedIds] = useState<Set<string>>(new Set());
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftEdit>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [trace, setTrace] = useState<string[]>([]);
  const [lastUsedAI, setLastUsedAI] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const syncDraftsFromProposals = useCallback(
    (items: ProposalWithDetails[], overwriteIds: string[] = []) => {
      const overwriteSet = new Set(overwriteIds);
      setDrafts((prev) => {
        const next: Record<string, DraftEdit> = { ...prev };
        for (const item of items) {
          if (!next[item.id] || overwriteSet.has(item.id)) {
            next[item.id] = {
              discountPercent: Math.round(item.discount_percent),
              promoCopy: item.promo_copy,
            };
          }
        }
        return next;
      });
    },
    [],
  );

  const loadProposals = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/proposals", { cache: "no-store" });
      const data = (await res.json()) as ProposalsResponse;
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat daftar usulan promo.");
      }
      const list = data.proposals ?? [];
      setProposals(list);
      setPublishedIds(new Set(data.published_proposal_ids ?? []));
      if (data.ai) setAiStatus(data.ai);
      syncDraftsFromProposals(list);
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat memuat usulan promo.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [syncDraftsFromProposals]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    setNotice(null);
    try {
      const res = await fetch("/api/agent/analyze", { method: "POST" });
      const data = (await res.json()) as AnalyzeResponse;
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal membuat rekomendasi promo.");
      }

      setTrace(data.trace ?? []);
      setLastUsedAI(Boolean(data.usedAI));
      if (data.reasons) {
        setReasons((prev) => ({ ...prev, ...data.reasons }));
      }
      const list = data.proposals ?? [];
      setProposals(list);
      syncDraftsFromProposals(list);

      const created = data.createdCount ?? 0;
      setNotice({
        type: "success",
        text:
          created > 0
            ? `Berhasil menyiapkan ${created} usulan promo baru. Silakan periksa sebelum ditayangkan.`
            : "Pemeriksaan selesai. Semua usulan stok mendesak sudah ada di daftar Anda.",
      });
      await loadProposals();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Kendala saat menjalankan pemeriksaan stok.",
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDecide = async (
    proposal: ProposalWithDetails,
    action: "approve" | "donate" | "reject",
  ) => {
    const draft = drafts[proposal.id] ?? {
      discountPercent: Math.round(proposal.discount_percent),
      promoCopy: proposal.promo_copy,
    };
    setBusyId(proposal.id);
    setNotice(null);

    try {
      const res = await fetch(`/api/proposals/${proposal.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          discount_percent: draft.discountPercent,
          promo_copy: draft.promoCopy,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        proposal?: ProposalWithDetails;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal menyimpan keputusan Anda.");
      }

      const actionLabel =
        action === "approve"
          ? `Promo "${proposal.title}" resmi ditayangkan ke katalog.`
          : action === "donate"
            ? `Stok "${proposal.title}" dialihkan ke donasi.`
            : `Usulan "${proposal.title}" telah ditolak.`;

      setNotice({ type: "success", text: actionLabel });
      await loadProposals();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat menyimpan keputusan.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReplan = async (proposal: ProposalWithDetails) => {
    setBusyId(proposal.id);
    setNotice(null);

    try {
      const res = await fetch(`/api/proposals/${proposal.id}/replan`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        proposal?: ProposalWithDetails;
        reason?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal menyesuaikan harga aman.");
      }

      if (data.proposal) {
        setProposals((prev) =>
          prev.map((item) => (item.id === data.proposal?.id ? data.proposal : item)),
        );
        syncDraftsFromProposals([data.proposal], [data.proposal.id]);
      }
      if (data.reason) {
        setReasons((prev) => ({ ...prev, [proposal.id]: data.reason ?? "" }));
      }
      setNotice({
        type: "success",
        text: `Harga "${proposal.title}" sudah disesuaikan ke batas aman di atas modal.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat menyesuaikan harga aman.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUnpublish = async (proposal: ProposalWithDetails) => {
    setBusyId(proposal.id);
    setNotice(null);

    try {
      const res = await fetch(`/api/proposals/${proposal.id}/unpublish`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        proposal?: ProposalWithDetails;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal menarik promo dari katalog.");
      }

      setNotice({
        type: "success",
        text: `Promo "${proposal.title}" sudah ditarik dari katalog dan kembali ke daftar tunggu.`,
      });
      await loadProposals();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat menarik promo.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyText = async (proposalId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(proposalId);
      setTimeout(() => {
        setCopiedId((current) => (current === proposalId ? null : current));
      }, 2000);
    } catch {
      setNotice({
        type: "error",
        text: "Tidak dapat menyalin otomatis. Silakan blok teks pesan lalu salin manual.",
      });
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let live = 0;
    let done = 0;
    for (const item of proposals) {
      if (publishedIds.has(item.id)) {
        live += 1;
      } else if (item.status === "pending") {
        pending += 1;
      } else {
        done += 1;
      }
    }
    return { all: proposals.length, pending, live, done };
  }, [proposals, publishedIds]);

  const filteredProposals = useMemo(() => {
    return proposals.filter((item) => {
      const isLive = publishedIds.has(item.id);
      if (activeTab === "pending") return item.status === "pending" && !isLive;
      if (activeTab === "live") return isLive;
      if (activeTab === "done") return item.status !== "pending" && !isLive;
      return true;
    });
  }, [proposals, publishedIds, activeTab]);

  const engineLabel =
    lastUsedAI === true
      ? "Asisten Pintar Aktif"
      : lastUsedAI === false
        ? "Template Otomatis Aktif"
        : aiStatus?.configured
          ? "Asisten Pintar Siap"
          : "Template Otomatis Siap";

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#2E1E14]">
      {/* Header Charcoal Flat */}
      <header className="bg-[#222222] text-white border-b border-[#222222]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/"
              className="text-base font-bold tracking-tight text-white whitespace-nowrap"
            >
              RuteSegar
            </Link>
            <span className="hidden sm:inline-block h-4 w-px bg-[#6E5544]" />
            <span className="hidden sm:inline text-sm text-[#FFF4E8] truncate">
              Meja Persetujuan Promo
            </span>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <Link
              href="/"
              className="text-[#FFF4E8] hover:text-[#E5A93B] transition-colors whitespace-nowrap"
            >
              Beranda
            </Link>
            <span className="text-[#E5A93B] font-semibold border-b-2 border-[#E5A93B] pb-0.5 whitespace-nowrap">
              Persetujuan
            </span>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Bagian Atas & Tombol Buat Rekomendasi */}
        <section className="border-b-2 border-[#222222] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#6E5544]">
              Kendali Penuh Pemilik Toko
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2E1E14]">
              Persetujuan Rekomendasi Promo
            </h1>
            <p className="text-sm sm:text-base text-[#6E5544] leading-relaxed">
              Periksa saran diskon satuan dan Paket Hemat untuk stok roti yang
              segera melewati batas simpan. Tidak ada promo yang tayang sebelum
              Anda menyetujuinya.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="inline-flex items-center px-3 py-2 text-xs font-semibold border border-[#222222] rounded-[2px] bg-[#FFF4E8] text-[#2E1E14] whitespace-nowrap">
              {engineLabel}
            </span>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing}
              className="px-5 py-2.5 text-sm font-bold rounded-[2px] bg-[#E5A93B] hover:bg-[#C88E24] text-[#2E1E14] border border-[#222222] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isAnalyzing ? "Sedang Memeriksa Stok..." : "Buat Rekomendasi"}
            </button>
          </div>
        </section>

        {/* Notifikasi Sukses / Peringatan */}
        {notice ? (
          <div
            role="status"
            className={`px-4 py-3 text-sm font-medium rounded-[2px] border flex items-center justify-between gap-3 ${
              notice.type === "success"
                ? "bg-[#FFF4E8] border-[#2E6A3B] text-[#2E6A3B]"
                : "bg-[#FFF4E8] border-[#D91E26] text-[#D91E26]"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-bold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {/* Ringkasan Angka */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6E5544]">
              Total Usulan
            </p>
            <p className="mt-1 text-2xl font-bold text-[#2E1E14] tabular-nums">
              {counts.all}
            </p>
          </div>
          <div className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6E5544]">
              Menunggu
            </p>
            <p className="mt-1 text-2xl font-bold text-[#2E1E14] tabular-nums">
              {counts.pending}
            </p>
          </div>
          <div className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2E6A3B]">
              Sedang Tayang
            </p>
            <p className="mt-1 text-2xl font-bold text-[#2E6A3B] tabular-nums">
              {counts.live}
            </p>
          </div>
          <div className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6E5544]">
              Selesai / Arsip
            </p>
            <p className="mt-1 text-2xl font-bold text-[#2E1E14] tabular-nums">
              {counts.done}
            </p>
          </div>
        </section>

        {/* Langkah Kerja Asisten (Trace) */}
        {trace.length > 0 ? (
          <section className="border border-[#222222] rounded-[2px] bg-[#FFFFFF]">
            <div className="bg-[#222222] text-white px-4 py-2.5 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider">
                Langkah Pemeriksaan Stok
              </h2>
              <span className="text-xs text-[#FFF4E8]">
                {trace.length} langkah
              </span>
            </div>
            <ol className="p-4 space-y-2 text-sm text-[#2E1E14]">
              {trace.map((step, index) => (
                <li key={`${index}-${step.slice(0, 12)}`} className="flex gap-3">
                  <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center bg-[#FFF4E8] border border-[#222222] rounded-[2px] text-xs font-bold tabular-nums">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {/* Filter Tab */}
        <section className="flex flex-wrap items-center gap-2 border-b border-[#222222] pb-3">
          {(
            [
              { id: "all", label: `Semua (${counts.all})` },
              { id: "pending", label: `Menunggu (${counts.pending})` },
              { id: "live", label: `Sedang Tayang (${counts.live})` },
              { id: "done", label: `Selesai (${counts.done})` },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide rounded-[2px] border cursor-pointer transition-colors ${
                  active
                    ? "bg-[#222222] text-white border-[#222222]"
                    : "bg-[#FFFFFF] text-[#2E1E14] border-[#222222] hover:bg-[#FFF4E8]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </section>

        {/* Daftar Kartu Usulan */}
        {isLoading ? (
          <div className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] p-8 text-center text-sm text-[#6E5544]">
            Sedang memuat daftar usulan promo...
          </div>
        ) : filteredProposals.length === 0 ? (
          <div className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] p-8 text-center space-y-3">
            <p className="text-base font-bold text-[#2E1E14]">
              Belum ada usulan promo di bagian ini.
            </p>
            <p className="text-sm text-[#6E5544]">
              Tekan tombol &ldquo;Buat Rekomendasi&rdquo; di kanan atas untuk
              memeriksa stok yang perlu segera diselamatkan.
            </p>
          </div>
        ) : (
          <section className="space-y-5">
            {filteredProposals.map((proposal) => {
              const isLive = publishedIds.has(proposal.id);
              const isBusy = busyId === proposal.id;
              const isExpired = proposal.sisa_jam <= 0 || proposal.qty <= 0;

              const draft = drafts[proposal.id] ?? {
                discountPercent: Math.round(proposal.discount_percent),
                promoCopy: proposal.promo_copy,
              };

              const liveDiscountRatio = draft.discountPercent / 100;
              const livePromoPrice = roundToHundred(
                proposal.normal_price_total * (1 - liveDiscountRatio),
              );
              const liveIsBelowModal = livePromoPrice < proposal.hpp_price_total;
              const liveTotalPromo = livePromoPrice * proposal.qty;
              const liveTotalMargin = liveTotalPromo - proposal.total_hpp;

              const statusBadge = friendlyStatusLabel(proposal.status, isLive);
              const reasonText = reasons[proposal.id];

              return (
                <article
                  key={proposal.id}
                  className="border border-[#222222] rounded-[2px] bg-[#FFF4E8] overflow-hidden"
                >
                  {/* Header Kartu */}
                  <div className="px-5 py-3.5 border-b border-[#222222] bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide rounded-[2px] ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                      <span className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide rounded-[2px] border border-[#222222] bg-[#FFF4E8] text-[#2E1E14]">
                        {proposal.is_bundle ? "Paket Hemat 2 Produk" : "Diskon Satuan"}
                      </span>
                      <span
                        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide rounded-[2px] border ${
                          liveIsBelowModal
                            ? "bg-[#D91E26] text-white border-[#D91E26]"
                            : "bg-[#2E6A3B] text-white border-[#2E6A3B]"
                        }`}
                      >
                        {liveIsBelowModal ? "Di Bawah Modal" : "Harga Aman"}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-[#6E5544] tabular-nums">
                      Sisa waktu simpan:{" "}
                      <span
                        className={
                          isExpired
                            ? "text-[#D91E26] font-bold"
                            : "text-[#2E1E14] font-bold"
                        }
                      >
                        {isExpired
                          ? "Sudah lewat batas"
                          : formatRemainingHours(proposal.sisa_jam)}
                      </span>
                    </p>
                  </div>

                  {/* Isi Kartu */}
                  <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Kolom Kiri: Info Produk & Slider Harga */}
                    <div className="lg:col-span-7 space-y-4">
                      <div>
                        <h3 className="text-lg font-bold text-[#2E1E14]">
                          {proposal.title}
                        </h3>
                        <p className="mt-1 text-sm text-[#6E5544]">
                          {proposal.bundle_items
                            .map((it) => `${it.product.sku_name} (${it.qty} pcs)`)
                            .join(" + ")}
                          {" · "}
                          Jadwal tayang saran:{" "}
                          <span className="font-semibold text-[#2E1E14]">
                            {proposal.recommended_window}
                          </span>
                        </p>
                      </div>

                      {reasonText ? (
                        <div className="border-l-2 border-[#E5A93B] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#2E1E14]">
                          <span className="font-bold">Alasan saran: </span>
                          {reasonText}
                        </div>
                      ) : null}

                      {/* Angka Utama */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="border border-[#222222] rounded-[2px] bg-[#FFFFFF] p-3">
                          <p className="text-[11px] uppercase tracking-wide text-[#6E5544]">
                            Harga Normal
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-[#2E1E14] tabular-nums">
                            {formatRupiah(proposal.normal_price_total)}
                          </p>
                        </div>
                        <div className="border border-[#222222] rounded-[2px] bg-[#FFFFFF] p-3">
                          <p className="text-[11px] uppercase tracking-wide text-[#6E5544]">
                            Batas Modal
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-[#2E1E14] tabular-nums">
                            {formatRupiah(proposal.hpp_price_total)}
                          </p>
                        </div>
                        <div className="border border-[#222222] rounded-[2px] bg-[#FFFFFF] p-3">
                          <p className="text-[11px] uppercase tracking-wide text-[#6E5544]">
                            Harga Promo
                          </p>
                          <p
                            className={`mt-0.5 text-sm font-bold tabular-nums ${
                              liveIsBelowModal ? "text-[#D91E26]" : "text-[#2E6A3B]"
                            }`}
                          >
                            {formatRupiah(livePromoPrice)}
                          </p>
                        </div>
                        <div className="border border-[#222222] rounded-[2px] bg-[#FFFFFF] p-3">
                          <p className="text-[11px] uppercase tracking-wide text-[#6E5544]">
                            Selisih Total
                          </p>
                          <p
                            className={`mt-0.5 text-sm font-bold tabular-nums ${
                              liveTotalMargin < 0 ? "text-[#D91E26]" : "text-[#2E6A3B]"
                            }`}
                          >
                            {liveTotalMargin >= 0 ? "+" : ""}
                            {formatRupiah(liveTotalMargin)}
                          </p>
                        </div>
                      </div>

                      {/* Slider Diskon Real-Time */}
                      <div className="border border-[#222222] rounded-[2px] bg-[#FFFFFF] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`discount-${proposal.id}`}
                            className="text-xs font-bold uppercase tracking-wide text-[#2E1E14]"
                          >
                            Atur Besaran Diskon
                          </label>
                          <span className="text-sm font-bold tabular-nums text-[#2E1E14]">
                            {draft.discountPercent}%
                          </span>
                        </div>
                        <input
                          id={`discount-${proposal.id}`}
                          type="range"
                          min={0}
                          max={65}
                          step={1}
                          value={draft.discountPercent}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDrafts((prev) => ({
                              ...prev,
                              [proposal.id]: {
                                ...draft,
                                discountPercent: val,
                              },
                            }));
                          }}
                          className="w-full accent-[#E5A93B] cursor-pointer"
                        />
                        <div className="flex items-center justify-between text-[11px] text-[#6E5544] tabular-nums">
                          <span>0%</span>
                          <span>
                            Batas aman sekitar {proposal.break_even_pct}%
                          </span>
                          <span>65%</span>
                        </div>
                        {liveIsBelowModal ? (
                          <p className="text-xs font-semibold text-[#D91E26]">
                            Perhatian: Harga promo saat ini berada di bawah modal.
                            Tekan &ldquo;Sesuaikan harga aman&rdquo; untuk
                            mengembalikan ke batas aman.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* Kolom Kanan: Draf Pesan WhatsApp */}
                    <div className="lg:col-span-5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`copy-${proposal.id}`}
                          className="text-xs font-bold uppercase tracking-wide text-[#2E1E14]"
                        >
                          Draf Pesan WhatsApp (Bisa Diedit)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(proposal.id, draft.promoCopy)
                          }
                          className="px-2.5 py-1 text-xs font-bold rounded-[2px] border border-[#222222] bg-[#FFFFFF] hover:bg-[#E5A93B] text-[#2E1E14] transition-colors cursor-pointer"
                        >
                          {copiedId === proposal.id ? "Tersalin!" : "Salin Pesan"}
                        </button>
                      </div>
                      <textarea
                        id={`copy-${proposal.id}`}
                        rows={7}
                        value={draft.promoCopy}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDrafts((prev) => ({
                            ...prev,
                            [proposal.id]: {
                              ...draft,
                              promoCopy: val,
                            },
                          }));
                        }}
                        className="w-full flex-1 border border-[#222222] rounded-[2px] bg-[#FFFFFF] p-3 text-sm text-[#2E1E14] leading-relaxed focus:outline-none focus:border-[#E5A93B]"
                      />
                      <p className="text-[11px] text-[#6E5544]">
                        Pesan tidak dikirim otomatis. Salin lalu bagikan ke
                        pelanggan atau grup WhatsApp toko Anda.
                      </p>
                    </div>
                  </div>

                  {/* Baris 5 Tombol Aksi */}
                  <div className="px-5 py-3.5 border-t border-[#222222] bg-[#FFFFFF] flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy || isExpired}
                      onClick={() => handleDecide(proposal, "approve")}
                      className="px-4 py-2 text-xs font-bold uppercase tracking-wide rounded-[2px] bg-[#E5A93B] hover:bg-[#C88E24] text-[#2E1E14] border border-[#222222] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Setujui &amp; tayangkan
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || isExpired}
                      onClick={() => handleReplan(proposal)}
                      className="px-4 py-2 text-xs font-bold uppercase tracking-wide rounded-[2px] bg-[#FFFFFF] hover:bg-[#FFF4E8] text-[#2E1E14] border border-[#222222] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Sesuaikan harga aman
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || isExpired}
                      onClick={() => handleDecide(proposal, "donate")}
                      className="px-4 py-2 text-xs font-bold uppercase tracking-wide rounded-[2px] bg-[#FFFFFF] hover:bg-[#FFF4E8] text-[#2E6A3B] border border-[#2E6A3B] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Alihkan ke donasi
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDecide(proposal, "reject")}
                      className="px-4 py-2 text-xs font-bold uppercase tracking-wide rounded-[2px] bg-[#FFFFFF] hover:bg-[#FFF4E8] text-[#6E5544] border border-[#6E5544] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Tolak
                    </button>

                    {isLive ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUnpublish(proposal)}
                        className="px-4 py-2 text-xs font-bold uppercase tracking-wide rounded-[2px] bg-[#D91E26] hover:bg-[#b5181f] text-white border border-[#D91E26] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed sm:ml-auto"
                      >
                        Batalkan &amp; tarik dari promo
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="Tombol aktif saat promo sedang tayang"
                        className="px-4 py-2 text-xs font-bold uppercase tracking-wide rounded-[2px] bg-[#FFFFFF] text-[#6E5544] border border-[#6E5544] opacity-40 cursor-not-allowed sm:ml-auto"
                      >
                        Batalkan &amp; tarik dari promo
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
