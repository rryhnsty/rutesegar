"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteChrome } from "@/components/SiteChrome";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog, type LossWarningInfo } from "@/components/ui/ConfirmDialog";
import { Textarea } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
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

function statusBadgeInfo(
  status: ProposalStatus,
  isLive: boolean,
): { label: string; variant: BadgeVariant } {
  if (isLive) {
    return { label: "Sedang Tayang", variant: "safe" };
  }
  switch (status) {
    case "approved":
      return { label: "Disetujui", variant: "safe" };
    case "donated":
      return { label: "Dialihkan ke Donasi", variant: "warning" };
    case "rejected":
      return { label: "Ditolak", variant: "danger" };
    default:
      return { label: "Menunggu Persetujuan", variant: "neutral" };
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
      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">
        <PageHeader
          eyebrow="Kendali Penuh Pemilik Toko"
          title="Persetujuan Rekomendasi Promo"
          description="Periksa saran diskon satuan dan Paket Hemat untuk stok roti yang segera melewati batas simpan. Promo baru tayang setelah Anda menyetujuinya."
          actions={
            <div className="approval-actions">
              <span className="inline-flex items-center justify-center px-4 rounded-lg border border-accent/40 bg-accent/20 text-sm font-semibold text-accent-hover">
                {engineLabel}
              </span>
              <Button
                variant="primary"
                onClick={handleAnalyze}
                disabled={isAnalyzing}
              >
                {isAnalyzing ? "Memeriksa Stok..." : "Buat Rekomendasi"}
              </Button>
            </div>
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
          className="grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4"
          aria-label="Ringkasan usulan promo"
        >
          <Card>
            <p className="text-xs font-medium text-ink-muted">Total Usulan</p>
            <p className="mt-2 text-2xl font-bold text-ink tabular-nums">
              {counts.all}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-ink-muted">Menunggu</p>
            <p className="mt-2 text-2xl font-bold text-ink tabular-nums">
              {counts.pending}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-safe">Sedang Tayang</p>
            <p className="mt-2 text-2xl font-bold text-safe tabular-nums">
              {counts.live}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-medium text-ink-muted">Selesai / Arsip</p>
            <p className="mt-2 text-2xl font-bold text-ink tabular-nums">
              {counts.done}
            </p>
          </Card>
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
                  <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center rounded-lg bg-wheat border border-border-warm text-xs font-bold tabular-nums">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </Card>
        ) : null}

        <section className="flex flex-wrap items-center gap-2 border-b border-border-warm pb-4">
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
              <Button
                key={tab.id}
                variant={active ? "primary" : "outline"}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </Button>
            );
          })}
        </section>

        {loadError ? (
          <Card variant="surface" className="border-danger/30 bg-[#FBE3E3]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm text-danger">
              <span>{loadError}</span>
              <Button variant="danger" onClick={() => void loadProposals()}>
                Coba lagi
              </Button>
            </div>
          </Card>
        ) : isLoading ? (
          <Card variant="surface">
            <p className="py-4 text-center text-sm text-ink-muted" role="status">
              Sedang memuat daftar usulan promo...
            </p>
          </Card>
        ) : filteredProposals.length === 0 ? (
          <Card variant="surface">
            <div className="py-4 text-center space-y-2">
              <p className="text-lg font-semibold text-ink">
                Belum ada usulan promo di bagian ini.
              </p>
              <p className="text-sm text-ink-muted">
                Tekan tombol Buat Rekomendasi di kanan atas untuk memeriksa stok
                yang perlu segera diselamatkan.
              </p>
            </div>
          </Card>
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

              const displayedDiscountPercent = isLive
                ? Math.round(proposal.discount_percent)
                : draft.discountPercent;
              const liveDiscountRatio = displayedDiscountPercent / 100;
              const livePromoPrice = isLive
                ? proposal.promo_price
                : roundToHundred(
                    proposal.normal_price_total * (1 - liveDiscountRatio),
                  );
              const liveIsBelowModal = livePromoPrice < proposal.hpp_price_total;
              const liveTotalPromo = livePromoPrice * proposal.qty;
              const liveTotalMargin = isLive
                ? proposal.net_margin
                : liveTotalPromo - proposal.total_hpp;

              const statusBadge = statusBadgeInfo(proposal.status, isLive);
              const reasonText = reasons[proposal.id];

              return (
                <Card
                  key={proposal.id}
                  variant="surface"
                  className="!p-0 overflow-hidden"
                >
                  <div className="px-4 md:px-5 py-3.5 border-b border-border-warm bg-wheat/65 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusBadge.variant}>
                        {statusBadge.label}
                      </Badge>
                      <Badge variant="accent">
                        {proposal.is_bundle
                          ? "Paket Hemat 2 Produk"
                          : "Diskon Satuan"}
                      </Badge>
                      <Badge variant={liveIsBelowModal ? "danger" : "safe"}>
                        {liveIsBelowModal ? "Di Bawah HPP" : "Harga Aman"}
                      </Badge>
                    </div>

                    <p className="text-xs font-semibold text-ink-muted tabular-nums">
                      Sisa waktu simpan:{" "}
                      <span
                        className={
                          isExpired
                            ? "text-danger font-bold"
                            : "text-ink font-bold"
                        }
                      >
                        {isExpired
                          ? "Sudah lewat batas"
                          : formatRemainingHours(proposal.sisa_jam)}
                      </span>
                    </p>
                  </div>

                  <div className="p-4 md:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 space-y-4">
                      <div>
                        <h3 className="text-lg font-semibold text-ink">
                          {proposal.title}
                        </h3>
                        <p className="mt-1 text-sm text-ink-muted">
                          {proposal.bundle_items
                            .map(
                              (it) => `${it.product.sku_name} (${it.qty} pcs)`,
                            )
                            .join(" + ")}
                          {" · "}
                          Jadwal tayang saran:{" "}
                          <span className="font-semibold text-ink">
                            {proposal.recommended_window}
                          </span>
                        </p>
                      </div>

                      {reasonText ? (
                        <div className="rounded-lg border-l-4 border-accent bg-wheat/45 px-3.5 py-2.5 text-sm text-ink">
                          <span className="font-semibold">Alasan saran: </span>
                          {reasonText}
                        </div>
                      ) : null}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-border-warm bg-cream p-3">
                          <p className="text-xs text-ink-muted">Harga Normal</p>
                          <p className="mt-1 text-sm font-bold text-ink tabular-nums">
                            {formatRupiah(proposal.normal_price_total)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border-warm bg-cream p-3">
                          <p className="text-xs text-ink-muted">Batas HPP</p>
                          <p className="mt-1 text-sm font-bold text-ink tabular-nums">
                            {formatRupiah(proposal.hpp_price_total)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border-warm bg-cream p-3">
                          <p className="text-xs text-ink-muted">Harga Promo</p>
                          <p
                            className={`mt-1 text-sm font-bold tabular-nums ${
                              liveIsBelowModal ? "text-danger" : "text-safe"
                            }`}
                          >
                            {formatRupiah(livePromoPrice)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border-warm bg-cream p-3">
                          <p className="text-xs text-ink-muted">
                            Selisih Total
                          </p>
                          <p
                            className={`mt-1 text-sm font-bold tabular-nums ${
                              liveTotalMargin < 0 ? "text-danger" : "text-safe"
                            }`}
                          >
                            {liveTotalMargin >= 0 ? "+" : ""}
                            {formatRupiah(liveTotalMargin)}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border-warm bg-cream p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          {isLive ? (
                            <span className="text-xs font-semibold text-ink">
                              Diskon tayang
                            </span>
                          ) : (
                            <label
                              htmlFor={`discount-${proposal.id}`}
                              className="text-xs font-semibold text-ink"
                            >
                              Atur Besaran Diskon
                            </label>
                          )}
                          <span className="text-sm font-bold tabular-nums text-ink">
                            {displayedDiscountPercent}%
                          </span>
                        </div>
                        {!isLive ? (
                          <>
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
                              className="w-full accent-accent cursor-pointer"
                            />
                            <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums">
                              <span>0%</span>
                              <span>
                                Batas aman sekitar {proposal.break_even_pct}%
                              </span>
                              <span>65%</span>
                            </div>
                          </>
                        ) : null}
                        {liveIsBelowModal ? (
                          <p className="text-xs font-semibold text-danger">
                            Perhatian: Harga promo saat ini berada di bawah HPP
                            (rugi {formatRupiah(Math.abs(liveTotalMargin))}).
                            Tekan Sesuaikan harga aman untuk mengembalikan ke
                            batas aman.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="lg:col-span-5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`copy-${proposal.id}`}
                          className="text-xs font-semibold text-ink"
                        >
                          Draf Pesan WhatsApp (Bisa Diedit)
                        </label>
                        <Button
                          variant="outline"
                          onClick={() =>
                            handleCopyText(proposal.id, draft.promoCopy)
                          }
                        >
                          {copiedId === proposal.id
                            ? "Tersalin!"
                            : "Salin Pesan"}
                        </Button>
                      </div>
                      <Textarea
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
                        className="flex-1 leading-relaxed"
                      />
                      <p className="text-xs text-ink-muted">
                        Pesan tidak dikirim otomatis. Salin lalu bagikan ke
                        pelanggan atau grup WhatsApp toko Anda.
                      </p>
                    </div>
                  </div>

                  <div className="px-4 md:px-5 py-3.5 border-t border-border-warm bg-wheat/45 flex flex-wrap items-center gap-2.5">
                    {isLive ? (
                      <>
                        <p className="text-xs font-medium text-safe">
                          Promo ini sedang tayang di katalog pelanggan.
                        </p>
                        <Button
                          variant="danger"
                          disabled={isBusy}
                          title="Tarik promo dari katalog"
                          className="sm:ml-auto"
                          onClick={() =>
                            setPendingConfirm({ kind: "unpublish", proposal })
                          }
                        >
                          Tarik dari promo
                        </Button>
                      </>
                    ) : proposal.status === "rejected" ? (
                      <>
                        <p className="text-xs font-medium text-ink-muted">
                          Usulan ini telah ditolak. Anda bisa merancang ulang
                          harga dan pesan promo untuk diajukan kembali.
                        </p>
                        <Button
                          variant="primary"
                          disabled={isBusy || isExpired}
                          className="sm:ml-auto"
                          onClick={() => handleReplan(proposal)}
                        >
                          {isBusy
                            ? "Merancang ulang..."
                            : "Rancang ulang & ajukan kembali"}
                        </Button>
                      </>
                    ) : proposal.status !== "pending" ? (
                      <p className="text-xs font-medium text-ink-muted">
                        {proposal.status === "donated"
                          ? "Stok dari usulan ini telah dialihkan ke donasi."
                          : "Usulan ini sudah selesai diproses."}
                      </p>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          disabled={isBusy || isExpired}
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
                        >
                          Setujui &amp; tayangkan
                        </Button>

                        <Button
                          variant="outline"
                          disabled={isBusy || isExpired}
                          onClick={() => handleReplan(proposal)}
                        >
                          Sesuaikan harga aman
                        </Button>

                        <Button
                          variant="safe"
                          disabled={isBusy || isExpired}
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
                        >
                          Alihkan ke donasi
                        </Button>

                        <Button
                          variant="outline"
                          disabled={isBusy}
                          className="text-danger hover:bg-[#FBE3E3] hover:border-danger/30"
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
                        >
                          Tolak
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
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
