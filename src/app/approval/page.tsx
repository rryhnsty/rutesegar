"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ProductImageCarousel } from "@/components/ProductImageCarousel";
import { SiteChrome } from "@/components/SiteChrome";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog, type LossWarningInfo } from "@/components/ui/ConfirmDialog";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  formatCountdown,
  formatRupiah,
  getProductImage,
  roundToHundred,
} from "@/lib/format";
import type { AiStatus, ProposalWithDetails } from "@/lib/types";

type FilterTab = "all" | "pending" | "live" | "done";

interface DraftEdit {
  discountPercent: number;
  promoCopy: string;
}

function syncPromoCopyPricing(
  copy: string,
  oldPromoPrice: number,
  newPromoPrice: number,
  oldDiscountPct: number,
  newDiscountPct: number,
  normalPrice: number,
): string {
  const oldPriceStr = formatRupiah(oldPromoPrice);
  const newPriceStr = formatRupiah(newPromoPrice);
  const normalPriceStr = formatRupiah(normalPrice);

  let updated = copy;

  if (oldPriceStr !== newPriceStr) {
    if (updated.includes(oldPriceStr)) {
      updated = updated.replaceAll(oldPriceStr, newPriceStr);
    } else {
      let replacedPrice = false;
      updated = updated.replace(/Rp\s?[\d.]+/g, (match) => {
        if (replacedPrice) return match;
        if (match.replace(/\s+/g, "") === normalPriceStr) return match;
        replacedPrice = true;
        return newPriceStr;
      });
    }
  }

  if (oldDiscountPct !== newDiscountPct) {
    const oldPctRegex = new RegExp(`\\b${oldDiscountPct}%`, "g");
    if (oldPctRegex.test(updated)) {
      updated = updated.replace(oldPctRegex, `${newDiscountPct}%`);
    } else {
      updated = updated.replace(
        /(diskon|hemat)\s+\d+%/gi,
        (_match, word: string) => `${word} ${newDiscountPct}%`,
      );
    }
  }

  return updated;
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

type PendingProposalConfirm =
  | {
      kind: "approve" | "donate" | "reject";
      proposal: ProposalWithDetails;
      draft: DraftEdit;
      promoPrice: number;
      isBelowModal: boolean;
      perUnitLoss: number;
      totalLoss: number;
    }
  | {
      kind: "unpublish";
      proposal: ProposalWithDetails;
    }
  | null;

export default function ApprovalPage() {
  const [proposals, setProposals] = useState<ProposalWithDetails[]>([]);
  const [publishedIds, setPublishedIds] = useState<Set<string>>(new Set());
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftEdit>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [trace, setTrace] = useState<string[]>([]);
  const [lastUsedAI, setLastUsedAI] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const PAGE_SIZE = 6;

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingProposalConfirm>(null);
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
    setLoadError(null);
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
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat memuat usulan promo.";
      setLoadError(message);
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
            ? `Berhasil menyiapkan ${created} usulan promo baru. Periksa terlebih dahulu sebelum ditayangkan.`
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
          prev.map((item) =>
            item.id === data.proposal?.id ? data.proposal : item,
          ),
        );
        syncDraftsFromProposals([data.proposal], [data.proposal.id]);
      }
      if (data.reason) {
        setReasons((prev) => ({ ...prev, [proposal.id]: data.reason ?? "" }));
      }
      const wasRejected = proposal.status === "rejected";
      if (wasRejected && activeTab === "done") {
        setActiveTab("pending");
      }
      setNotice({
        type: "success",
        text: wasRejected
          ? `Usulan "${proposal.title}" dirancang ulang dengan harga aman dan dikembalikan ke Menunggu Persetujuan.`
          : `Harga "${proposal.title}" sudah disesuaikan ke batas aman di atas HPP.`,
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

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const { proposal } = pendingConfirm;
    setBusyId(proposal.id);

    try {
      if (pendingConfirm.kind === "unpublish") {
        const res = await fetch(`/api/proposals/${proposal.id}/unpublish`, {
          method: "POST",
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error ?? "Gagal menarik promo dari katalog.");
        }
        setPendingConfirm(null);
        setNotice({
          type: "success",
          text: `Promo "${proposal.title}" sudah ditarik dari katalog dan kembali ke daftar tunggu.`,
        });
        await loadProposals();
        return;
      }

      const { kind, draft } = pendingConfirm;
      const res = await fetch(`/api/proposals/${proposal.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: kind,
          discount_percent: draft.discountPercent,
          promo_copy: draft.promoCopy,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal menyimpan keputusan Anda.");
      }

      const actionLabel =
        kind === "approve"
          ? `Promo "${proposal.title}" resmi ditayangkan ke katalog.`
          : kind === "donate"
            ? `Stok "${proposal.title}" dialihkan ke donasi.`
            : `Usulan "${proposal.title}" telah ditolak.`;

      setPendingConfirm(null);
      setNotice({ type: "success", text: actionLabel });
      await loadProposals();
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
        text: "Tidak dapat menyalin otomatis. Blok teks pesan lalu salin manual.",
      });
    }
  };

  const isProposalExpired = useCallback(
    (item: ProposalWithDetails) => {
      if (item.qty <= 0) return true;
      if (nowMs !== null) {
        const ts = Date.parse(item.expiry_at);
        if (!Number.isNaN(ts)) return ts <= nowMs;
      }
      return item.sisa_jam <= 0;
    },
    [nowMs],
  );

  const counts = useMemo(() => {
    let pending = 0;
    let live = 0;
    let done = 0;
    for (const item of proposals) {
      const expired = isProposalExpired(item);
      if (publishedIds.has(item.id) && !expired) {
        live += 1;
      } else if (item.status === "pending" && !expired) {
        pending += 1;
      } else {
        done += 1;
      }
    }
    return { all: proposals.length, pending, live, done };
  }, [proposals, publishedIds, isProposalExpired]);

  const filteredProposals = useMemo(() => {
    return proposals.filter((item) => {
      const expired = isProposalExpired(item);
      const isLive = publishedIds.has(item.id) && !expired;
      if (activeTab === "pending") return item.status === "pending" && !isLive && !expired;
      if (activeTab === "live") return isLive;
      if (activeTab === "done") return (item.status !== "pending" && !isLive) || expired;
      return true;
    });
  }, [proposals, publishedIds, activeTab, isProposalExpired]);

  const totalPages = Math.max(1, Math.ceil(filteredProposals.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleProposals = filteredProposals.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const goToPage = (next: number) => {
    setPage(next);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const engineLabel =
    lastUsedAI === true
      ? "Asisten Pintar Aktif"
      : lastUsedAI === false
        ? "Template Otomatis Aktif"
        : aiStatus?.configured
          ? "Asisten Pintar Siap"
          : "Template Otomatis Siap";

  const confirmConfig = useMemo(() => {
    if (!pendingConfirm) return null;

    if (pendingConfirm.kind === "unpublish") {
      return {
        title: `Tarik promo ${pendingConfirm.proposal.title}?`,
        description:
          "Promo akan langsung disembunyikan dari katalog pelanggan dan dikembalikan ke status menunggu persetujuan.",
        confirmLabel: "Tarik",
        tone: "danger" as const,
        lossWarning: null as LossWarningInfo | null,
      };
    }

    if (pendingConfirm.kind === "reject") {
      return {
        title: `Tolak usulan ${pendingConfirm.proposal.title}?`,
        description:
          "Usulan promo ini akan ditandai ditolak dan tidak akan ditayangkan ke katalog pelanggan.",
        confirmLabel: "Tolak",
        tone: "danger" as const,
        lossWarning: null as LossWarningInfo | null,
      };
    }

    if (pendingConfirm.kind === "donate") {
      return {
        title: `Alihkan ${pendingConfirm.proposal.title} ke donasi?`,
        description: `Stok sebanyak ${pendingConfirm.proposal.qty} ${
          pendingConfirm.proposal.is_bundle ? "paket" : "pcs"
        } akan dicatat sebagai donasi dan tidak dipromosikan di katalog jual.`,
        confirmLabel: "Alihkan",
        tone: "safe" as const,
        lossWarning: null as LossWarningInfo | null,
      };
    }

    const lossWarning: LossWarningInfo | null = pendingConfirm.isBelowModal
      ? {
          perUnitLoss: pendingConfirm.perUnitLoss,
          totalLoss: pendingConfirm.totalLoss,
          detail:
            "Anda dapat menekan Batal lalu memilih Sesuaikan harga aman agar tidak rugi modal.",
        }
      : null;

    return {
      title: `Tayangkan promo ${pendingConfirm.proposal.title}?`,
      description: `Promo akan tampil di katalog pelanggan seharga ${formatRupiah(
        pendingConfirm.promoPrice,
      )} (diskon ${pendingConfirm.draft.discountPercent}%) untuk ${
        pendingConfirm.proposal.qty
      } ${pendingConfirm.proposal.is_bundle ? "paket" : "pcs"}.`,
      confirmLabel: "Tayangkan",
      tone: pendingConfirm.isBelowModal
        ? ("danger" as const)
        : ("primary" as const),
      lossWarning,
    };
  }, [pendingConfirm]);

  return (
    <SiteChrome>
      <section className="w-full bg-[#FFF4E8] border-b border-[#E8DCCB]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[0.78rem] font-medium text-[#8E7462] tracking-[0.03em] mb-1">
              Tinjauan pemilik toko
            </div>
            <h1 className="m-0 mb-1 text-[1.7rem] font-bold text-[#222222] tracking-[-0.02em]">
              Persetujuan promo
            </h1>
            <p className="m-0 text-[0.76rem] text-[#666666] leading-relaxed">
              Periksa saran diskon satuan dan Paket Hemat untuk stok roti yang segera melewati batas simpan. Promo baru tayang setelah Anda menyetujuinya.
            </p>
          </div>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => void handleAnalyze()}
            className="shrink-0 self-start sm:self-end bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-65 text-white text-[0.78rem] font-semibold tracking-[0.03em] px-[22px] h-[38px] rounded-[2px] cursor-pointer focus:outline-none whitespace-nowrap inline-flex items-center justify-center"
          >
            {isAnalyzing ? "Memperbarui..." : "Perbarui rekomendasi"}
          </button>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">

        {notice ? (
          <div
            role={notice.type === "error" ? "alert" : "status"}
            className={`border-l-[3px] px-4 py-3 text-[0.8rem] font-medium flex items-center justify-between gap-3 ${
              notice.type === "success"
                ? "bg-[#F1F7F2] border-l-[#2E6A3B] text-[#2E6A3B]"
                : "bg-[#FDF2F2] border-l-[#D91E26] text-[#D91E26]"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0 focus:outline-none"
            >
              Tutup
            </button>
          </div>
        ) : null}

        <section
          className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
          aria-label="Ringkasan usulan promo"
        >
          <div className="bg-white border border-[#E8DCCB] px-4 py-3.5 rounded-[2px]">
            <div className="text-[0.72rem] text-[#666666]">Total Usulan</div>
            <div className="text-[1.4rem] font-bold text-[#222222] tabular-nums mt-0.5 leading-tight">
              {counts.all}
            </div>
          </div>
          <div className="bg-white border border-[#E8DCCB] px-4 py-3.5 rounded-[2px]">
            <div className="text-[0.72rem] text-[#666666]">Menunggu</div>
            <div className="text-[1.4rem] font-bold text-[#222222] tabular-nums mt-0.5 leading-tight">
              {counts.pending}
            </div>
          </div>
          <div className="bg-white border border-[#E8DCCB] px-4 py-3.5 rounded-[2px]">
            <div className="text-[0.72rem] text-[#666666]">Sedang Tayang</div>
            <div className="text-[1.4rem] font-bold text-[#2E6A3B] tabular-nums mt-0.5 leading-tight">
              {counts.live}
            </div>
          </div>
          <div className="bg-white border border-[#E8DCCB] px-4 py-3.5 rounded-[2px]">
            <div className="text-[0.72rem] text-[#666666]">Selesai / Arsip</div>
            <div className="text-[1.4rem] font-bold text-[#222222] tabular-nums mt-0.5 leading-tight">
              {counts.done}
            </div>
          </div>
        </section>

        {trace.length > 0 ? (
          <Card variant="surface" className="!p-0 overflow-hidden">
            <div className="bg-wheat px-4 md:px-5 py-3 border-b border-border-warm flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">
                Langkah Pemeriksaan Stok
              </h2>
              <span className="text-xs font-medium text-ink-muted">
                {trace.length} langkah
              </span>
            </div>
            <ol className="p-4 md:p-5 space-y-2.5 text-sm text-ink">
              {trace.map((step, index) => (
                <li key={`${index}-${step.slice(0, 12)}`} className="flex gap-3">
                  <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center rounded-[2px] bg-wheat border border-border-warm text-xs font-bold tabular-nums">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </Card>
        ) : null}

        {/* Clean Dropdown Filter (matching Next) */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative inline-flex items-center">
            <select
              value={activeTab}
              onChange={(e) => {
                setActiveTab(e.target.value as FilterTab);
                setPage(1);
              }}
              aria-label="Filter status usulan promo"
              className="clean-select border border-[#D5D5D5] bg-white h-[36px] leading-[34px] py-0 pl-3.5 pr-9 min-w-[200px] text-[0.78rem] font-medium text-[#222222] outline-none focus:border-[#E5A93B] cursor-pointer rounded-[2px]"
            >
              <option value="all">Semua ({counts.all})</option>
              <option value="pending">Menunggu ({counts.pending})</option>
              <option value="live">Sedang Tayang ({counts.live})</option>
              <option value="done">Selesai ({counts.done})</option>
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
          <span className="text-[0.74rem] text-[#666666] tabular-nums">
            Menampilkan {filteredProposals.length} usulan
          </span>
        </section>

        {loadError ? (
          <div className="border border-[#D91E26] bg-[#FDF2F2] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[0.82rem] text-[#D91E26]">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadProposals()}
              className="bg-[#D91E26] hover:bg-[#B81920] text-white text-[0.76rem] font-semibold px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              Coba lagi
            </button>
          </div>
        ) : isLoading ? (
          <div className="bg-white border border-[#EAEAEA] py-12 text-center text-[0.82rem] text-[#666666]" role="status">
            Sedang memuat daftar usulan promo...
          </div>
        ) : filteredProposals.length === 0 ? (
          <div className="bg-white border border-dashed border-[#D5D5D5] py-10 px-6 text-center space-y-2">
            <p className="text-[1rem] font-semibold text-[#222222]">
              Belum ada usulan promo di bagian ini.
            </p>
            <p className="text-[0.8rem] text-[#666666]">
              Tekan tombol Buat Rekomendasi di kanan atas untuk memeriksa stok yang perlu segera diselamatkan.
            </p>
          </div>
        ) : (
          <section className="space-y-5">
            {visibleProposals.map((proposal) => {
              const isExpired = isProposalExpired(proposal);
              const isLive = publishedIds.has(proposal.id) && !isExpired;
              const isPending = proposal.status === "pending" && !publishedIds.has(proposal.id);
              const canEditPending = isPending && !isExpired;
              const isBusy = busyId === proposal.id;

              const draft = drafts[proposal.id] ?? {
                discountPercent: Math.round(proposal.discount_percent),
                promoCopy: proposal.promo_copy,
              };

              const displayedDiscountPercent = canEditPending
                ? draft.discountPercent
                : Math.round(proposal.discount_percent);
              const liveDiscountRatio = displayedDiscountPercent / 100;
              const livePromoPrice = canEditPending
                ? roundToHundred(
                    proposal.normal_price_total * (1 - liveDiscountRatio),
                  )
                : proposal.promo_price;
              const liveIsBelowModal = livePromoPrice < proposal.hpp_price_total;
              const liveTotalPromo = livePromoPrice * proposal.qty;
              const liveTotalMargin = canEditPending
                ? liveTotalPromo - proposal.total_hpp
                : proposal.net_margin;

              const reasonText = reasons[proposal.id];
              const itemNames =
                proposal.is_bundle && proposal.bundle_items.length > 0
                  ? proposal.bundle_items.map((it) => it.product.sku_name).join(" + ")
                  : proposal.product.sku_name;
              const itemImages =
                proposal.is_bundle && proposal.bundle_items.length > 0
                  ? proposal.bundle_items.map((it) => ({
                      src: getProductImage(
                        it.product.sku_name,
                        it.product.category,
                        it.product.image_url,
                      ),
                      alt: it.product.sku_name,
                    }))
                  : [
                      {
                        src: getProductImage(
                          proposal.product.sku_name,
                          proposal.product.category,
                          proposal.product.image_url,
                        ),
                        alt: itemNames,
                      },
                    ];
              const itemQtyText =
                proposal.is_bundle && proposal.bundle_items.length > 0
                  ? proposal.bundle_items
                      .map((it) => `${it.product.sku_name} (${it.qty} pcs)`)
                      .join(" + ")
                  : `${proposal.product.sku_name} (${proposal.qty} pcs)`;
              const countdown = formatCountdown(proposal.expiry_at, nowMs);

              const minPct = 5;
              const maxPct = 70;
              const sliderVal = Math.min(maxPct, Math.max(minPct, displayedDiscountPercent));
              const ratio = (sliderVal - minPct) / (maxPct - minPct);
              const accentColor = liveIsBelowModal ? "#D91E26" : "#D98E32";

              return (
                <article
                  key={proposal.id}
                  className={`border bg-white flex flex-col overflow-hidden ${
                    canEditPending && liveIsBelowModal
                      ? "border-[#D91E26]"
                      : "border-[#D5D5D5]"
                  }`}
                >
                  {/* Top status bar */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2.5 px-5 py-2.5 border-b ${
                      canEditPending && liveIsBelowModal
                        ? "bg-[#FDF2F2] border-[#F4CECE]"
                        : "bg-[#F9F9F9] border-[#EAEAEA]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5 text-[0.74rem]">
                      <span className="font-semibold uppercase tracking-[0.05em] text-[#8E7462]">
                        {proposal.is_bundle
                          ? `Paket Hemat ${proposal.bundle_items.length} Produk`
                          : "Diskon Satuan"}
                      </span>
                      <span className="text-[#D5D5D5]" aria-hidden="true">|</span>
                      {proposal.status === "donated" ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#A06512]">
                          <span className="w-2 h-2 rounded-full bg-[#E5A93B] shrink-0" aria-hidden="true" />
                          <span>Dialihkan ke Donasi</span>
                        </span>
                      ) : proposal.status === "rejected" ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#666666]">
                          <span className="w-2 h-2 rounded-full bg-[#888888] shrink-0" aria-hidden="true" />
                          <span>Ditolak</span>
                        </span>
                      ) : isExpired ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#5C4738]">
                          <span className="w-2 h-2 rounded-full bg-[#8C7D70] shrink-0" aria-hidden="true" />
                          <span>Kedaluwarsa</span>
                        </span>
                      ) : isLive ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#2E6A3B]">
                          <span className="w-2 h-2 rounded-full bg-[#2E6A3B] shrink-0" aria-hidden="true" />
                          <span>Sedang Tayang</span>
                        </span>
                      ) : liveIsBelowModal ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#D91E26]">
                          <span className="w-2 h-2 rounded-full bg-[#D91E26] shrink-0" aria-hidden="true" />
                          <span>Di Bawah Modal</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#2E6A3B]">
                          <span className="w-2 h-2 rounded-full bg-[#2E6A3B] shrink-0" aria-hidden="true" />
                          <span>Harga Aman</span>
                        </span>
                      )}
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-[0.76rem] font-semibold tabular-nums ${
                        countdown.urgent ? "text-[#D91E26]" : "text-[#222222]"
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
                      <span>
                        {isExpired || countdown.expired
                          ? "Kedaluwarsa (00:00:00)"
                          : `Sisa waktu simpan: ${countdown.text}`}
                      </span>
                    </div>
                  </div>

                  {/* Main content grid: Image Carousel | Details & Slider | WA Draft */}
                  <div className="grid grid-cols-1 lg:grid-cols-[190px_minmax(0,1.35fr)_minmax(0,1fr)] gap-5 p-5 items-center">
                    <ProductImageCarousel
                      images={itemImages}
                      className="aspect-square w-full bg-white border border-[#F2F2F2] self-start lg:self-center"
                      imgClassName="object-cover"
                    />

                    <div className="flex flex-col gap-3.5 min-w-0">
                      <div>
                        <h3 className="m-0 text-[1.15rem] font-bold text-[#222222] leading-[1.3] tracking-[-0.01em]">
                          {proposal.title || itemNames}
                        </h3>
                        <div className="mt-1.5 text-[0.76rem] text-[#666666] leading-[1.55] space-y-0.5">
                          <div className="text-[0.72rem] font-semibold text-[#222222]">
                            Deskripsi:
                          </div>
                          <div>{itemQtyText}</div>
                          <div>
                            Jadwal tayang saran:{" "}
                            <strong className="text-[#222222] font-semibold">
                              {proposal.recommended_window}
                            </strong>
                          </div>
                        </div>
                      </div>

                      {reasonText ? (
                        <div className="border-l-[3px] border-l-[#E5A93B] bg-[#FAF6F0] px-3 py-2 text-[0.74rem] text-[#333333]">
                          <span className="font-semibold">Alasan saran: </span>
                          {reasonText}
                        </div>
                      ) : null}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="bg-[#FAF6F0] px-3 py-2.5">
                          <div className="text-[0.68rem] text-[#666666]">
                            Harga Normal
                          </div>
                          <div className="text-[0.95rem] font-bold text-[#222222] tabular-nums mt-0.5">
                            {formatRupiah(proposal.normal_price_total)}
                          </div>
                        </div>
                        <div className="bg-[#FAF6F0] px-3 py-2.5">
                          <div className="text-[0.68rem] text-[#666666]">
                            {proposal.is_bundle ? "Modal Paket" : "Modal / pcs"}
                          </div>
                          <div className="text-[0.95rem] font-bold text-[#222222] tabular-nums mt-0.5">
                            {formatRupiah(proposal.hpp_price_total)}
                          </div>
                        </div>
                        <div className="bg-[#FAF6F0] px-3 py-2.5">
                          <div className="text-[0.68rem] text-[#666666]">
                            Harga Promo
                          </div>
                          <div
                            className={`text-[0.95rem] font-bold tabular-nums mt-0.5 ${
                              liveIsBelowModal ? "text-[#D91E26]" : "text-[#2E6A3B]"
                            }`}
                          >
                            {formatRupiah(livePromoPrice)}
                          </div>
                        </div>
                        <div className="bg-[#FAF6F0] px-3 py-2.5">
                          <div className="text-[0.68rem] text-[#666666]">
                            Selisih Total
                          </div>
                          <div
                            className={`text-[0.95rem] font-bold tabular-nums mt-0.5 ${
                              liveTotalMargin < 0 ? "text-[#D91E26]" : "text-[#2E6A3B]"
                            }`}
                          >
                            {liveTotalMargin >= 0 ? "+" : ""}
                            {formatRupiah(liveTotalMargin)}
                          </div>
                        </div>
                      </div>

                      <div className="bg-[#FAF6F0] px-4 py-3 flex flex-col gap-2">
                        <div className="flex items-baseline justify-between text-[0.78rem]">
                          <span className="font-semibold text-[#222222]">
                            Atur Besaran Diskon
                          </span>
                          <span
                            className={`text-[0.95rem] font-bold tabular-nums ${
                              liveIsBelowModal ? "text-[#D91E26]" : "text-[#222222]"
                            }`}
                          >
                            {displayedDiscountPercent}%
                          </span>
                        </div>
                        <div
                          className={`relative h-[22px] flex items-center ${
                            !canEditPending ? "opacity-60" : ""
                          }`}
                        >
                          <div className="w-full h-[8px] rounded-full bg-[#3B3B3B] overflow-hidden">
                            <div
                              className="h-full"
                              style={{
                                width: `calc(${ratio} * (100% - 18px) + 9px)`,
                                backgroundColor: accentColor,
                              }}
                            />
                          </div>
                          <div
                            className="absolute top-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full pointer-events-none"
                            style={{
                              left: `calc(${ratio} * (100% - 18px))`,
                              backgroundColor: accentColor,
                            }}
                          />
                          <input
                            type="range"
                            min={minPct}
                            max={maxPct}
                            step={1}
                            value={sliderVal}
                            disabled={!canEditPending}
                            aria-label="Atur besaran diskon"
                            className="absolute inset-0 w-full h-full opacity-0 m-0 cursor-pointer disabled:cursor-not-allowed"
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              const nextPromoPrice = roundToHundred(
                                proposal.normal_price_total * (1 - val / 100),
                              );
                              setDrafts((prev) => {
                                const current = prev[proposal.id] ?? draft;
                                const prevPromoPrice = roundToHundred(
                                  proposal.normal_price_total *
                                    (1 - current.discountPercent / 100),
                                );
                                return {
                                  ...prev,
                                  [proposal.id]: {
                                    discountPercent: val,
                                    promoCopy: syncPromoCopyPricing(
                                      current.promoCopy,
                                      prevPromoPrice,
                                      nextPromoPrice,
                                      current.discountPercent,
                                      val,
                                      proposal.normal_price_total,
                                    ),
                                  },
                                };
                              });
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[0.7rem] text-[#666666] tabular-nums">
                          <span>{minPct}%</span>
                          <span>
                            Batas aman sekitar {proposal.break_even_pct}%
                          </span>
                          <span>{maxPct}%</span>
                        </div>
                      </div>

                      {liveIsBelowModal && (
                        <div className="px-3 py-2 text-[0.74rem] font-medium border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] text-[#D91E26]">
                          Perhatian: harga {formatRupiah(livePromoPrice)} berada di bawah modal {formatRupiah(proposal.hpp_price_total)} (rugi {formatRupiah(Math.abs(liveTotalMargin))}). Tekan Sesuaikan harga aman untuk kembali ke batas aman.
                        </div>
                      )}
                    </div>

                    {/* Right: Editable WhatsApp Draft */}
                    <div className="flex flex-col gap-2 min-w-0 lg:border-l lg:border-[#F0DFC8] lg:pl-5">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[0.78rem] font-semibold text-[#222222]">
                          Draf Pesan WhatsApp (Bisa Diedit)
                        </strong>
                        <div className="flex items-center gap-2 shrink-0">
                          {canEditPending &&
                            draft.promoCopy !== proposal.promo_copy && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [proposal.id]: {
                                      ...draft,
                                      promoCopy: proposal.promo_copy,
                                    },
                                  }))
                                }
                                className="text-[0.7rem] font-medium text-[#666666] hover:text-[#222222] cursor-pointer focus:outline-none"
                              >
                                Reset
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(proposal.id, draft.promoCopy)
                            }
                            className="inline-flex items-center gap-1.5 border border-[#D5D5D5] bg-white hover:border-[#E5A93B] text-[#222222] text-[0.73rem] font-semibold px-3 py-1.5 rounded-[2px] cursor-pointer focus:outline-none"
                          >
                            {copiedId === proposal.id ? (
                              <>
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="#2E6A3B"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                                <span className="text-[#2E6A3B]">Tersalin</span>
                              </>
                            ) : (
                              <span>Salin Pesan</span>
                            )}
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={5}
                        spellCheck={false}
                        readOnly={!canEditPending}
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
                        aria-label={`Edit pesan promo ${itemNames}`}
                        className={`flex-1 w-full min-h-[128px] border border-[#E6D4BC] px-3 py-2.5 text-[0.78rem] leading-[1.6] text-[#333333] outline-none focus:border-[#E5A93B] resize-y rounded-[2px] ${
                          canEditPending ? "bg-white" : "bg-[#FAF6F0]"
                        }`}
                      />
                      <p className="m-0 text-[0.7rem] text-[#666666] leading-[1.45]">
                        Pesan tidak dikirim otomatis. Salin lalu bagikan ke pelanggan atau grup WhatsApp toko Anda.
                      </p>
                    </div>
                  </div>

                  {/* Bottom Action Bar */}
                  {isLive ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#F0DFC8] bg-[#FFF4E8]">
                      <span className="text-[0.78rem] font-medium text-[#222222]">
                        Promo ini sedang tayang di katalog pelanggan.
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setPendingConfirm({ kind: "unpublish", proposal })
                        }
                        className="bg-[#8E2424] hover:bg-[#731C1C] disabled:opacity-60 text-white text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        Tarik dari promo
                      </button>
                    </div>
                  ) : proposal.status === "approved" && isExpired ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[#EAEAEA] bg-[#F7F3EE] text-[0.76rem] text-[#5C4738]">
                      <span>
                        Masa promo telah berakhir dan otomatis disembunyikan dari katalog pelanggan.
                      </span>
                    </div>
                  ) : proposal.status === "rejected" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#EAEAEA] bg-[#F9F9F9]">
                      <span className="text-[0.76rem] font-medium text-[#666666]">
                        Usulan ini telah ditolak. Anda bisa merancang ulang harga dan pesan promo untuk diajukan kembali.
                      </span>
                      <button
                        type="button"
                        disabled={isBusy || isExpired}
                        onClick={() => void handleReplan(proposal)}
                        className="bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-50 text-white text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        {isBusy
                          ? "Merancang ulang..."
                          : "Rancang ulang & ajukan kembali"}
                      </button>
                    </div>
                  ) : proposal.status !== "pending" ? (
                    <div className="px-5 py-3 border-t border-[#EAEAEA] bg-[#F9F9F9] text-[0.76rem] text-[#666666]">
                      {proposal.status === "donated"
                        ? "Stok dari usulan ini telah dialihkan ke donasi."
                        : "Usulan ini sudah selesai diproses."}
                    </div>
                  ) : isExpired ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#EAEAEA] bg-[#F7F3EE]">
                      <span className="text-[0.76rem] font-medium text-[#5C4738]">
                        Produk ini sudah melewati batas simpan sehingga tidak dapat ditayangkan atau didonasikan.
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setPendingConfirm({
                            kind: "reject",
                            proposal,
                            draft,
                            promoPrice: livePromoPrice,
                            isBelowModal: liveIsBelowModal,
                            perUnitLoss: 0,
                            totalLoss: 0,
                          })
                        }
                        className="border border-[#D91E26] bg-white hover:bg-[#D91E26] hover:text-white disabled:opacity-60 text-[#D91E26] text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        Arsipkan / Tolak
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 border-t border-[#EAEAEA] bg-[#FCFBF9]">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setPendingConfirm({
                            kind: "approve",
                            proposal,
                            draft,
                            promoPrice: livePromoPrice,
                            isBelowModal: liveIsBelowModal,
                            perUnitLoss: Math.max(
                              0,
                              proposal.hpp_price_total - livePromoPrice,
                            ),
                            totalLoss: Math.max(
                              0,
                              proposal.total_hpp - liveTotalPromo,
                            ),
                          })
                        }
                        className="bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-60 text-white text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        Setujui &amp; tayangkan
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReplan(proposal)}
                        className="bg-[#222222] hover:bg-black disabled:opacity-60 text-white text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        {isBusy ? "Memproses..." : "Sesuaikan harga aman"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setPendingConfirm({
                            kind: "donate",
                            proposal,
                            draft,
                            promoPrice: livePromoPrice,
                            isBelowModal: liveIsBelowModal,
                            perUnitLoss: 0,
                            totalLoss: 0,
                          })
                        }
                        className="border border-[#D5D5D5] bg-white hover:border-[#222222] disabled:opacity-60 text-[#333333] text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        Alihkan ke donasi
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setPendingConfirm({
                            kind: "reject",
                            proposal,
                            draft,
                            promoPrice: livePromoPrice,
                            isBelowModal: liveIsBelowModal,
                            perUnitLoss: 0,
                            totalLoss: 0,
                          })
                        }
                        className="border border-[#D91E26] bg-white hover:bg-[#D91E26] hover:text-white disabled:opacity-60 text-[#D91E26] text-[0.76rem] font-semibold px-4 h-[38px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center whitespace-nowrap"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </article>
              );
            })}

            {filteredProposals.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[0.74rem] text-[#666666]">
                <span className="tabular-nums">
                  Halaman {safePage} dari {totalPages} ({filteredProposals.length} usulan)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(Math.max(1, safePage - 1))}
                    className="h-[32px] px-3 border border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus:outline-none"
                  >
                    &lt;
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                    (num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => goToPage(num)}
                        className={`h-[32px] min-w-[32px] px-2 border text-[0.74rem] font-semibold tabular-nums cursor-pointer focus:outline-none ${
                          num === safePage
                            ? "bg-[#E5A93B] border-[#E5A93B] text-white"
                            : "bg-white border-[#D5D5D5] text-[#222222] hover:border-[#E5A93B]"
                        }`}
                      >
                        {num}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
                    className="h-[32px] px-3 border border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus:outline-none"
                  >
                    &gt;
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {confirmConfig ? (
        <ConfirmDialog
          open={Boolean(pendingConfirm)}
          onClose={() => setPendingConfirm(null)}
          onConfirm={executeConfirmedAction}
          title={confirmConfig.title}
          description={confirmConfig.description}
          confirmLabel={confirmConfig.confirmLabel}
          tone={confirmConfig.tone}
          lossWarning={confirmConfig.lossWarning}
        />
      ) : null}
    </SiteChrome>
  );
}
