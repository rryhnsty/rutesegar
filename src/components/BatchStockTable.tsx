"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ProductShowcase } from "@/components/ProductShowcase";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  formatExpiryCountdown,
  formatRupiah,
  getProductImage,
} from "@/lib/format";
import { calcRemainingHours, getRiskStatus } from "@/lib/formulas";
import type {
  BatchWithProduct,
  FlashSaleItem,
  ProductRecord,
  ProposalWithDetails,
  RiskStatus,
  SummaryApiResponse,
} from "@/lib/types";

type ProductPayload = {
  products: ProductRecord[];
  categories: string[];
  error?: string;
};
type RowDraft = { product_id: string; quantity: string; hours: string };
type ModalKind = "product" | "stock" | "edit" | null;

type PendingConfirm =
  | { kind: "mark-empty"; batch: BatchWithProduct }
  | { kind: "delete-batch"; batch: BatchWithProduct }
  | { kind: "delete-product"; product: ProductRecord }
  | {
      kind: "import-excel";
      file: File;
      count: number;
      sampleNames: string[];
    }
  | null;

const STOCK_PAGE_SIZE = 10;

const STATUS_LABEL_FLAT: Record<RiskStatus, string> = {
  Kritis: "Segera Jual",
  Waspada: "Waspada",
  Aman: "Aman",
  Kedaluwarsa: "Kedaluwarsa",
};

const STATUS_BADGE_FLAT: Record<RiskStatus, string> = {
  Kritis: "bg-[#D91E26] text-white",
  Waspada: "bg-[#D98E32] text-white",
  Aman: "bg-[#2E7D44] text-white",
  Kedaluwarsa: "bg-[#5C534D] text-white",
};

const blankRow = (): RowDraft => ({
  product_id: "",
  quantity: "",
  hours: "24",
});

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function refreshEvent() {
  window.dispatchEvent(new Event("rutesegar:refresh"));
}

export function BatchStockTable() {
  const router = useRouter();
  const [batches, setBatches] = useState<BatchWithProduct[]>([]);
  const [flashSales, setFlashSales] = useState<FlashSaleItem[]>([]);
  const [proposals, setProposals] = useState<ProposalWithDetails[]>([]);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [summary, setSummary] = useState<SummaryApiResponse["summary"] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [productError, setProductError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Semua status");
  const [currentPage, setCurrentPage] = useState(1);
  const [modal, setModal] = useState<ModalKind>(null);
  const [editingBatch, setEditingBatch] = useState<BatchWithProduct | null>(
    null,
  );
  const [editQuantity, setEditQuantity] = useState("");
  const [editHours, setEditHours] = useState("");
  const [modalNotice, setModalNotice] = useState("");
  const [pageNotice, setPageNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewingExcel, setPreviewingExcel] = useState(false);
  const [tab, setTab] = useState<"manual" | "excel">("manual");
  const [drafts, setDrafts] = useState<RowDraft[]>([blankRow()]);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [productImagePreview, setProductImagePreview] = useState<string | null>(null);
  const [productImageName, setProductImageName] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  useEffect(() => {
    return () => {
      if (productImagePreview) URL.revokeObjectURL(productImagePreview);
    };
  }, [productImagePreview]);

  useEffect(() => {
    if (modal !== "product") {
      setProductImagePreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setProductImageName("");
    }
  }, [modal]);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [batchResponse, productResponse, summaryResponse] =
        await Promise.all([
          fetch("/api/batches", { cache: "no-store" }),
          fetch("/api/products", { cache: "no-store" }),
          fetch("/api/summary", { cache: "no-store" }),
        ]);
      const [batchData, productData, summaryData] = (await Promise.all([
        batchResponse.json(),
        productResponse.json(),
        summaryResponse.json(),
      ])) as [
        Partial<{ batches: BatchWithProduct[]; error: string; generated_at: string }>,
        ProductPayload,
        Partial<SummaryApiResponse> & { error?: string },
      ];
      if (!batchResponse.ok) {
        throw new Error(batchData.error ?? "Gagal memuat data stok.");
      }
      setBatches(batchData.batches ?? []);
      if (productResponse.ok) {
        setProducts(productData.products ?? []);
        setCategories(productData.categories ?? []);
      }
      setProductError(
        productResponse.ok
          ? null
          : (productData.error ?? "Daftar produk tidak dapat dimuat."),
      );
      if (summaryResponse.ok) {
        setSummary(summaryData.summary ?? null);
        setFlashSales(summaryData.flash_sales ?? []);
        setProposals(summaryData.proposals ?? []);
      }
    } catch (err) {
      setError(messageOf(err, "Tidak dapat memuat data."));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAnalyze = useCallback(async () => {
    setAnalyzing(true);
    try {
      const res = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxHours: 48 }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        createdOrUpdated?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? "Belum berhasil menyiapkan rekomendasi.");
      }
      setPageNotice({
        type: "success",
        text: `${json.createdOrUpdated ?? 0} saran promo siap kamu tinjau.`,
      });
      router.push("/approval");
    } catch (err) {
      setPageNotice({
        type: "error",
        text: messageOf(err, "Terjadi kendala saat membuat saran."),
      });
    } finally {
      setAnalyzing(false);
    }
  }, [router]);

  useEffect(() => {
    void loadData();

    const params = new URLSearchParams(window.location.search);
    const initialModal = params.get("modal");
    if (initialModal === "product" || initialModal === "stock") {
      setModalNotice("");
      setModal(initialModal);
    }
    const initialQuery = params.get("q");
    if (initialQuery) {
      setQuery(initialQuery);
      setCurrentPage(1);
    }

    const refresh = () => {
      void loadData();
    };
    const productModal = () => {
      setModalNotice("");
      setModal("product");
    };
    const stockModal = () => {
      setModalNotice("");
      setTab("manual");
      setModal("stock");
    };
    const handleSearch = (e: Event) => {
      const val = (e as CustomEvent<string>).detail ?? "";
      setQuery(String(val));
      setCurrentPage(1);
    };
    window.addEventListener("rutesegar:refresh", refresh);
    window.addEventListener("rutesegar:new-product", productModal);
    window.addEventListener("rutesegar:new-stock", stockModal);
    window.addEventListener("rutesegar:search", handleSearch);
    return () => {
      window.removeEventListener("rutesegar:refresh", refresh);
      window.removeEventListener("rutesegar:new-product", productModal);
      window.removeEventListener("rutesegar:new-stock", stockModal);
      window.removeEventListener("rutesegar:search", handleSearch);
    };
  }, [loadData]);

  const filtered = useMemo(
    () =>
      batches.filter((batch) => {
        const matchesQuery =
          `${batch.product.sku_name} ${batch.product.category}`
            .toLowerCase()
            .includes(query.trim().toLowerCase());
        return (
          matchesQuery && (status === "Semua status" || batch.status === status)
        );
      }),
    [batches, query, status],
  );

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setModalNotice("");
    const form = new FormData(event.currentTarget);
    const image = form.get("image");
    if (image instanceof File && image.size) {
      const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
      const imageError = !allowed.includes(image.type.toLowerCase())
        ? "Format foto harus JPG, PNG, atau WebP."
        : image.size > 3 * 1024 * 1024
          ? "Ukuran foto maksimal 3 MB."
          : null;
      if (imageError) {
        setModalNotice(imageError);
        setSaving(false);
        return;
      }
    }
    try {
      const response = await fetch("/api/products", {
        method: "POST",
        body: form,
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Produk gagal disimpan.");
      }
      setModal(null);
      setPageNotice({
        type: "success",
        text: "Produk baru beserta stok awalnya berhasil disimpan.",
      });
      refreshEvent();
    } catch (err) {
      setModalNotice(messageOf(err, "Produk gagal disimpan."));
    } finally {
      setSaving(false);
    }
  }

  async function saveBatches(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setModalNotice("");
    const validRows = drafts.filter((row) => row.product_id || row.quantity);
    if (
      !validRows.length ||
      validRows.some(
        (row) =>
          !row.product_id ||
          !row.quantity ||
          Number(row.quantity) < 1 ||
          Number(row.hours) <= 0,
      )
    ) {
      setModalNotice("Pilih produk dan isi stok serta sisa jam di setiap baris.");
      setSaving(false);
      return;
    }
    try {
      const response = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: validRows.map((row) => ({
            product_id: row.product_id,
            quantity: Number(row.quantity),
            hours: Number(row.hours),
          })),
        }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Stok gagal disimpan.");
      }
      setModal(null);
      setDrafts([blankRow()]);
      setPageNotice({
        type: "success",
        text: `${validRows.length} baris stok harian berhasil ditambahkan.`,
      });
      refreshEvent();
    } catch (err) {
      setModalNotice(messageOf(err, "Stok gagal disimpan."));
    } finally {
      setSaving(false);
    }
  }

  async function handleSelectExcel(file: File | undefined) {
    if (!file) return;
    setPreviewingExcel(true);
    setModalNotice("");
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/batches/import-xlsx?preview=1", {
        method: "POST",
        body: form,
      });
      const body = (await response.json()) as {
        count?: number;
        sample_names?: string[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(body.error ?? "Gagal membaca file Excel.");
      }
      setPendingConfirm({
        kind: "import-excel",
        file,
        count: body.count ?? 0,
        sampleNames: body.sample_names ?? [],
      });
    } catch (err) {
      setModalNotice(messageOf(err, "Gagal membaca file Excel."));
    } finally {
      setPreviewingExcel(false);
    }
  }

  function openEditBatch(batch: BatchWithProduct) {
    const initialHours = calcRemainingHours(batch.expiry_at);
    setEditingBatch({ ...batch, sisa_jam: initialHours });
    setEditQuantity(String(batch.qty_remaining));
    setEditHours(String(initialHours));
    setModalNotice("");
    setModal("edit");
  }

  async function saveEditedBatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingBatch) return;
    const quantity = Number(editQuantity);
    const hours = Number(editHours);
    const expiryChanged = hours !== editingBatch.sisa_jam;
    if (
      !editQuantity.trim() ||
      !editHours.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      !Number.isFinite(hours) ||
      (expiryChanged && Math.abs(hours) > 720)
    ) {
      setModalNotice("Jumlah stok atau sisa jam tidak valid.");
      return;
    }
    setSaving(true);
    setModalNotice("");
    try {
      const response = await fetch(
        `/api/batches/${encodeURIComponent(editingBatch.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quantity,
            hours: expiryChanged ? hours : undefined,
          }),
        },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Perubahan gagal.");
      }
      const productName = editingBatch.product.sku_name;
      setModal(null);
      setEditingBatch(null);
      setPageNotice({
        type: "success",
        text: `Stok "${productName}" berhasil diperbarui.`,
      });
      refreshEvent();
    } catch (err) {
      setModalNotice(messageOf(err, "Perubahan gagal."));
    } finally {
      setSaving(false);
    }
  }

  async function executePendingConfirm() {
    if (!pendingConfirm) return;

    if (pendingConfirm.kind === "mark-empty") {
      const { batch } = pendingConfirm;
      const response = await fetch(
        `/api/batches/${encodeURIComponent(batch.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ qty_remaining: 0 }),
        },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Gagal memperbarui stok.");
      }
      setPendingConfirm(null);
      setPageNotice({
        type: "success",
        text: `Stok "${batch.product.sku_name}" ditandai habis terjual (0 pcs).`,
      });
      refreshEvent();
      return;
    }

    if (pendingConfirm.kind === "delete-batch") {
      const { batch } = pendingConfirm;
      const response = await fetch(
        `/api/batches/${encodeURIComponent(batch.id)}`,
        { method: "DELETE" },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Penghapusan stok gagal.");
      }
      setPendingConfirm(null);
      setPageNotice({
        type: "success",
        text: `Batch stok "${batch.product.sku_name}" berhasil dihapus.`,
      });
      refreshEvent();
      return;
    }

    if (pendingConfirm.kind === "delete-product") {
      const { product } = pendingConfirm;
      const response = await fetch(
        `/api/products/${encodeURIComponent(product.id)}`,
        { method: "DELETE" },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Penghapusan produk gagal.");
      }
      setPendingConfirm(null);
      setPageNotice({
        type: "success",
        text: `Produk "${product.sku_name}" berhasil dihapus.`,
      });
      refreshEvent();
      return;
    }

    if (pendingConfirm.kind === "import-excel") {
      const { file } = pendingConfirm;
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/batches/import-xlsx", {
        method: "POST",
        body: form,
      });
      const body = (await response.json()) as {
        imported?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(body.error ?? "Unggah Excel gagal.");
      }
      setPendingConfirm(null);
      setModal(null);
      setPageNotice({
        type: "success",
        text: `${body.imported ?? 0} baris stok dari "${file.name}" berhasil disimpan.`,
      });
      refreshEvent();
    }
  }

  const matchingProductIds = new Set(filtered.map((batch) => batch.product_id));
  const totalPages = Math.max(1, Math.ceil(filtered.length / STOCK_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBatches = filtered.slice(
    (safePage - 1) * STOCK_PAGE_SIZE,
    safePage * STOCK_PAGE_SIZE,
  );
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  useEffect(() => {
    setCurrentPage(1);
  }, [query, status]);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleProducts = products.filter((product) => {
    return status === "Semua status"
      ? `${product.sku_name} ${product.category}`
          .toLowerCase()
          .includes(normalizedQuery)
      : matchingProductIds.has(product.id);
  });

  const active = batches.filter((batch) => batch.qty_remaining > 0);
  const atRisk = active.filter(
    (batch) => batch.sisa_jam > 0 && batch.sisa_jam <= 48,
  );
  const critical = atRisk.filter((batch) => batch.sisa_jam <= 24);
  const metrics = [
    {
      label: "Produk dipantau",
      value: summary?.total_batches ?? active.length,
      note: "batch stok aktif",
      valueClass: "text-ink",
    },
    {
      label: "Stok perlu perhatian",
      value: summary?.at_risk_count ?? atRisk.length,
      note: "kedaluwarsa dalam 48 jam",
      valueClass: "text-warning",
    },
    {
      label: "Segera ditangani",
      value: summary?.critical_count ?? critical.length,
      note: "sisa waktu di bawah 24 jam",
      valueClass: "text-danger",
    },
  ];

  const confirmCopy = useMemo(() => {
    if (!pendingConfirm) return null;
    if (pendingConfirm.kind === "mark-empty") {
      return {
        title: `Tandai ${pendingConfirm.batch.product.sku_name} habis?`,
        description: `Jumlah stok (${pendingConfirm.batch.qty_remaining} pcs) akan diubah menjadi 0 pcs sebagai terjual habis.`,
        confirmLabel: "Ya, tandai habis",
        tone: "primary" as const,
      };
    }
    if (pendingConfirm.kind === "delete-batch") {
      return {
        title: `Hapus stok ${pendingConfirm.batch.product.sku_name}?`,
        description: `Batch stok sebanyak ${pendingConfirm.batch.qty_remaining} pcs akan dihapus permanen dan tidak bisa dikembalikan.`,
        confirmLabel: "Hapus",
        tone: "danger" as const,
      };
    }
    if (pendingConfirm.kind === "delete-product") {
      return {
        title: `Hapus produk ${pendingConfirm.product.sku_name}?`,
        description:
          "Data produk beserta seluruh batch stok yang belum masuk promo akan dihapus dan tidak bisa dikembalikan.",
        confirmLabel: "Hapus",
        tone: "danger" as const,
      };
    }
    const sampleText =
      pendingConfirm.sampleNames.length > 0
        ? ` (contoh: ${pendingConfirm.sampleNames.join(", ")})`
        : "";
    return {
      title: `Impor ${pendingConfirm.count} baris stok dari Excel?`,
      description: `File "${pendingConfirm.file.name}" berisi ${pendingConfirm.count} baris produk valid${sampleText}. Semua baris tersebut akan disimpan sebagai stok baru.`,
      confirmLabel: "Impor",
      tone: "primary" as const,
    };
  }, [pendingConfirm]);

  return (
    <>
      {pageNotice ? (
        <div className="max-w-[1160px] mx-auto px-5 pt-6">
          <div
            role={pageNotice.type === "error" ? "alert" : "status"}
            className={`border px-4 py-3 text-[0.8rem] font-medium flex items-center justify-between gap-3 ${
              pageNotice.type === "success"
                ? "bg-[#F1F7F2] border-[#2E6A3B]/30 text-[#2E6A3B]"
                : "bg-[#FDF2F2] border-[#D91E26]/30 text-[#D91E26]"
            }`}
          >
            <span>{pageNotice.text}</span>
            <button
              type="button"
              onClick={() => setPageNotice(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      ) : null}

      {/* 3-Column Warm Cream Summary Cards (matching Next) */}
      <section className="pt-11 pb-4" aria-label="Ringkasan stok">
        <div className="max-w-[1160px] mx-auto px-5 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-[#E8DCCB] px-6 py-[26px] flex flex-col items-start gap-1">
            <div className="text-[0.72rem] text-[#666666]">
              {summary?.at_risk_count ?? atRisk.length} produk mendekati batas simpan
            </div>
            <div className="text-[1.6rem] font-bold text-[#222222] tracking-[-0.02em] leading-[1.2] tabular-nums">
              {formatRupiah(summary?.threat_hpp ?? 0)}
            </div>
            <div className="text-[0.85rem] font-semibold text-[#333333] mb-2">
              Modal yang perlu dijaga
            </div>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void handleAnalyze()}
              className="text-[#CE9124] hover:text-[#222222] disabled:opacity-60 text-[0.7rem] font-bold tracking-[0.06em] cursor-pointer focus:outline-none"
            >
              {analyzing ? "MEMPROSES..." : "CEK REKOMENDASI >"}
            </button>
          </div>

          <div className="bg-white border border-[#E8DCCB] px-6 py-[26px] flex flex-col items-start gap-1">
            <div className="text-[0.72rem] text-[#666666]">
              {summary?.live_promo_count ?? 0} promo sedang tayang
            </div>
            <div className="text-[1.6rem] font-bold text-[#2E6A3B] tracking-[-0.02em] leading-[1.2] tabular-nums">
              {formatRupiah(summary?.saved_sales ?? 0)}
            </div>
            <div className="text-[0.85rem] font-semibold text-[#333333] mb-2">
              Estimasi penjualan selamat
            </div>
            <Link
              href="/promo"
              className="text-[#CE9124] hover:text-[#222222] text-[0.7rem] font-bold tracking-[0.06em]"
            >
              LIHAT PROMO &gt;
            </Link>
          </div>

          <div className="bg-white border border-[#E8DCCB] px-6 py-[26px] flex flex-col items-start gap-1">
            <div className="text-[0.72rem] text-[#666666]">
              {summary?.expired_count ?? 0} item lewat batas simpan otomatis dikunci
            </div>
            <div className="text-[1.6rem] font-bold text-[#D91E26] tracking-[-0.02em] leading-[1.2] tabular-nums">
              {summary?.pending_count ?? 0} produk
            </div>
            <div className="text-[0.85rem] font-semibold text-[#333333] mb-2">
              Menunggu persetujuanmu
            </div>
            <Link
              href="/approval"
              className="text-[#CE9124] hover:text-[#222222] text-[0.7rem] font-bold tracking-[0.06em]"
            >
              TINJAU SEKARANG &gt;
            </Link>
          </div>
        </div>
      </section>

      <ProductShowcase
        products={visibleProducts}
        batches={filtered}
        flashSales={flashSales}
        proposals={proposals}
        loading={loading}
        error={productError ?? error}
        nowMs={nowMs}
        onAnalyze={() => void handleAnalyze()}
        onDeleteProduct={(product) =>
          setPendingConfirm({ kind: "delete-product", product })
        }
      />

      {/* Full-Width Balanced Inventory Table (matching Next) */}
      <section id="stok-harian" className="pt-4 pb-10">
        <div className="max-w-[1160px] mx-auto px-5">
          <div className="flex flex-col gap-3 pb-3 border-b border-[#EAEAEA] mb-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="m-0 text-[1.05rem] font-bold text-[#222222]">
                  Daftar stok &amp; batas simpan
                </h2>
                <p className="m-0 mt-0.5 text-[0.76rem] text-[#666666]">
                  Pantau jumlah stok, biaya modal, dan sisa waktu layak jual setiap produk hari ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalNotice("");
                  setTab("manual");
                  setModal("stock");
                }}
                className="bg-[#E5A93B] hover:bg-[#CE9124] text-white text-[0.76rem] font-semibold px-4 h-[36px] rounded-[2px] cursor-pointer focus:outline-none whitespace-nowrap inline-flex items-center justify-center"
              >
                + Tambah stok
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_auto] gap-2.5">
              <div className="relative flex items-center border border-[#D5D5D5] bg-white h-[36px] w-full rounded-[2px]">
                <svg
                  className="ml-2.5 text-[#666666] shrink-0"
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
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Cari nama produk atau kategori"
                  aria-label="Cari nama produk atau kategori"
                  className="flex-1 min-w-0 px-2.5 text-[0.76rem] text-[#333333] bg-transparent outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setCurrentPage(1);
                    }}
                    aria-label="Hapus pencarian"
                    className="px-2 text-[#666666] hover:text-[#222222] text-[0.9rem] leading-none cursor-pointer focus:outline-none"
                  >
                    &times;
                  </button>
                )}
              </div>

              <div className="relative inline-flex items-center w-full">
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="clean-select border border-[#D5D5D5] bg-white h-[36px] leading-[34px] py-0 pl-3 pr-9 w-full text-[0.76rem] text-[#333333] outline-none focus:border-[#E5A93B] cursor-pointer rounded-[2px]"
                >
                  <option value="Semua status">Semua status ({batches.length})</option>
                  <option value="Kritis">Segera Jual ({batches.filter((b) => b.status === "Kritis").length})</option>
                  <option value="Waspada">Waspada ({batches.filter((b) => b.status === "Waspada").length})</option>
                  <option value="Aman">Aman ({batches.filter((b) => b.status === "Aman").length})</option>
                  <option value="Kedaluwarsa">Kedaluwarsa ({batches.filter((b) => b.status === "Kedaluwarsa").length})</option>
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

              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                className="border border-[#D5D5D5] bg-white hover:border-[#222222] disabled:opacity-50 text-[#222222] text-[0.76rem] font-semibold px-3.5 h-[36px] rounded-[2px] cursor-pointer focus:outline-none inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <svg
                  className={loading ? "animate-spin" : ""}
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                <span>{loading ? "Memuat..." : "Muat ulang"}</span>
              </button>
            </div>
          </div>

          {error ? (
            <div className="border border-[#D91E26] bg-[#FDF2F2] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[0.82rem] text-[#D91E26]">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="bg-[#D91E26] hover:bg-[#B81920] text-white text-[0.76rem] font-semibold px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
              >
                Coba lagi
              </button>
            </div>
          ) : loading ? (
            <div className="bg-white border border-[#EAEAEA] py-10 text-center text-[0.82rem] text-[#666666]" role="status">
              Memuat data stok...
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white border border-[#EAEAEA] py-10 text-center text-[0.82rem] text-[#666666]">
              Tidak ada produk yang sesuai filter.
            </div>
          ) : (
            <div className="bg-white border border-[#EAEAEA] overflow-hidden">
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[880px] table-fixed border-collapse text-[0.8rem]">
                  <colgroup>
                    <col className="w-[21%]" />
                    <col className="w-[13%]" />
                    <col className="w-[8%]" />
                    <col className="w-[10%]" />
                    <col className="w-[12%]" />
                    <col className="w-[10%]" />
                    <col className="w-[11%]" />
                    <col className="w-[15%]" />
                  </colgroup>
                  <thead className="bg-wheat">
                    <tr>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-left py-3.5 px-4 border-b border-border-warm whitespace-nowrap">
                        Produk
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-left py-3.5 px-3 border-b border-border-warm whitespace-nowrap">
                        Kategori
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-center py-3.5 px-3 border-b border-border-warm whitespace-nowrap">
                        Jumlah
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-right py-3.5 px-3 border-b border-border-warm whitespace-nowrap">
                        Modal
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-right py-3.5 px-3 border-b border-border-warm whitespace-nowrap">
                        Harga Normal
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-center py-3.5 px-3 border-b border-border-warm whitespace-nowrap">
                        Sisa Waktu
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-center py-3.5 px-3 border-b border-border-warm whitespace-nowrap">
                        Status
                      </th>
                      <th className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-accent-hover text-center py-3.5 px-4 border-b border-border-warm whitespace-nowrap">
                        Tindakan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedBatches.map((batch) => {
                      const cd = formatExpiryCountdown(batch.expiry_at, nowMs);
                      return (
                        <tr key={batch.id} className="hover:bg-[#FCFAF7]">
                          <td className="py-2.5 px-4 border-b border-[#EAEAEA]">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={getProductImage(
                                  batch.product.sku_name,
                                  batch.product.category,
                                  batch.product.image_url,
                                )}
                                alt={batch.product.sku_name}
                                className="w-[40px] h-[40px] shrink-0 object-cover border border-[#F0EAE2] bg-white rounded-[2px]"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-[#222222] truncate">
                                  {batch.product.sku_name}
                                </div>
                                <div className="text-[0.68rem] text-[#888888] tabular-nums truncate">
                                  {new Date(batch.expiry_at).toLocaleString(
                                    "id-ID",
                                    { dateStyle: "medium", timeStyle: "short" },
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 border-b border-[#EAEAEA] text-[0.76rem] text-[#666666] truncate">
                            {batch.product.category || "-"}
                          </td>
                          <td className="py-2.5 px-3 border-b border-[#EAEAEA] text-center tabular-nums">
                            {batch.qty_remaining} pcs
                          </td>
                          <td className="py-2.5 px-3 border-b border-[#EAEAEA] text-right tabular-nums">
                            {formatRupiah(batch.product.hpp_price)}
                          </td>
                          <td className="py-2.5 px-3 border-b border-[#EAEAEA] text-right tabular-nums">
                            {formatRupiah(batch.product.normal_price)}
                          </td>
                          <td className="py-2.5 px-3 border-b border-[#EAEAEA] text-center tabular-nums">
                            {cd.expired ? (
                              <span className="text-[0.72rem] font-semibold text-[#8C7D70] whitespace-nowrap">
                                {cd.expiredLabel}
                              </span>
                            ) : cd.days > 0 ? (
                              <div className="leading-[1.25]">
                                <div className="text-[0.68rem] text-[#666666]">
                                  {cd.days} hari
                                </div>
                                <div className="text-[0.78rem] font-semibold text-[#222222] tabular-nums">
                                  {cd.clock}
                                </div>
                              </div>
                            ) : (
                              <span
                                className={`text-[0.78rem] font-semibold tabular-nums whitespace-nowrap ${
                                  cd.urgent ? "text-[#D91E26]" : "text-[#222222]"
                                }`}
                              >
                                {cd.clock}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 border-b border-[#EAEAEA] text-center">
                              <span
                                className={`inline-block w-28 text-center whitespace-nowrap text-[0.65rem] font-bold uppercase tracking-[0.04em] px-2 py-0.5 ${STATUS_BADGE_FLAT[batch.status]}`}
                              >
                                {STATUS_LABEL_FLAT[batch.status]}
                              </span>
                            </td>
                          <td className="py-2.5 px-4 border-b border-[#EAEAEA] text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditBatch(batch)}
                              className="inline-flex items-center justify-center min-w-[46px] h-[28px] text-[0.72rem] font-semibold text-[#CE9124] hover:text-[#222222] px-1.5 rounded-[2px] cursor-pointer focus:outline-none"
                            >
                              Edit
                            </button>
                            {batch.qty_remaining > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    kind: "mark-empty",
                                    batch,
                                  })
                                }
                                className="inline-flex items-center justify-center min-w-[46px] h-[28px] text-[0.72rem] font-semibold text-[#666666] hover:text-[#222222] px-1.5 rounded-[2px] cursor-pointer focus:outline-none"
                              >
                                Habis
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  kind: "delete-batch",
                                  batch,
                                })
                              }
                              className="inline-flex items-center justify-center min-w-[46px] h-[28px] text-[0.72rem] font-semibold text-[#666666] hover:text-[#D91E26] px-1.5 rounded-[2px] cursor-pointer focus:outline-none"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-[#EAEAEA] md:hidden">
                {paginatedBatches.map((batch) => {
                  const cd = formatExpiryCountdown(batch.expiry_at, nowMs);
                  const timeText = cd.expired
                    ? cd.expiredLabel
                    : cd.days > 0
                      ? `${cd.days} hari ${cd.clock}`
                      : cd.clock;
                  return (
                    <article key={batch.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={getProductImage(
                              batch.product.sku_name,
                              batch.product.category,
                              batch.product.image_url,
                            )}
                            alt={batch.product.sku_name}
                            className="h-10 w-10 rounded-[2px] object-cover border border-[#EAEAEA] shrink-0"
                          />
                          <div className="min-w-0">
                            <h3 className="text-[0.84rem] font-semibold text-[#222222] truncate">
                              {batch.product.sku_name}
                            </h3>
                            <p className="text-[0.72rem] text-[#666666]">
                              {batch.product.category || "-"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`inline-block w-28 text-center whitespace-nowrap rounded-[2px] text-[0.65rem] font-bold uppercase tracking-[0.04em] px-2 py-0.5 ${STATUS_BADGE_FLAT[batch.status]}`}
                        >
                          {STATUS_LABEL_FLAT[batch.status]}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-[#FFF4E8] p-3 text-[0.74rem]">
                        <div>
                          <span className="text-[#666666]">Sisa stok</span>
                          <p className="font-semibold text-[#222222] tabular-nums">
                            {batch.qty_remaining} pcs
                          </p>
                        </div>
                        <div>
                          <span className="text-[#666666]">Sisa waktu</span>
                          <p className="font-semibold text-[#222222] tabular-nums">
                            {timeText}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#666666]">Modal</span>
                          <p className="font-medium text-[#222222] tabular-nums">
                            {formatRupiah(batch.product.hpp_price)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#666666]">Harga normal</span>
                          <p className="font-medium text-[#222222] tabular-nums">
                            {formatRupiah(batch.product.normal_price)}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`grid gap-2 ${
                          batch.qty_remaining > 0 ? "grid-cols-3" : "grid-cols-2"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openEditBatch(batch)}
                          className="border border-[#D5D5D5] bg-white hover:border-[#222222] text-[#222222] text-[0.74rem] font-semibold py-2 rounded-[2px] cursor-pointer focus:outline-none"
                        >
                          Edit
                        </button>
                        {batch.qty_remaining > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({ kind: "mark-empty", batch })
                            }
                            className="border border-[#D5D5D5] bg-white hover:border-[#222222] text-[#666666] hover:text-[#222222] text-[0.74rem] font-semibold py-2 rounded-[2px] cursor-pointer focus:outline-none"
                          >
                            Habis
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({ kind: "delete-batch", batch })
                          }
                          className="border border-[#D91E26] bg-white hover:bg-[#D91E26] hover:text-white text-[#D91E26] text-[0.74rem] font-semibold py-2 rounded-[2px] cursor-pointer focus:outline-none"
                        >
                          Hapus
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {!loading && !error && filtered.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-[0.74rem] text-[#666666]">
              <span className="tabular-nums">
                Halaman {safePage} dari {totalPages} ({filtered.length} produk)
              </span>
              {totalPages > 1 ? (
                <nav
                  aria-label="Navigasi halaman stok"
                  className="flex items-center gap-1"
                >
                  <button
                    type="button"
                    aria-label="Halaman sebelumnya"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="h-[32px] px-3 border border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus:outline-none"
                  >
                    &lt;
                  </button>
                  {pageNumbers.map((pageNum) => {
                    const isActive = pageNum === safePage;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`h-[32px] min-w-[32px] px-2 border text-[0.74rem] font-semibold tabular-nums cursor-pointer focus:outline-none ${
                          isActive
                            ? "border-[#E5A93B] bg-[#E5A93B] text-white"
                            : "border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222]"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label="Halaman berikutnya"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="h-[32px] px-3 border border-[#D5D5D5] bg-white text-[#222222] hover:border-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus:outline-none"
                  >
                    &gt;
                  </button>
                </nav>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {/* Dark Mid-Page Strip (flush between cream body and white footer) */}
      <section className="relative z-10 bg-[#2C211A] text-white mt-6 -mb-10">
        <div className="max-w-[1160px] mx-auto px-5 min-h-[68px] flex items-center justify-center text-center text-[0.85rem] font-semibold tracking-[0.14em]">
          <span>JAGA MODAL USAHA, SELAMATKAN STOK HARI INI</span>
        </div>
      </section>

      <Modal
        open={modal === "product"}
        onClose={() => setModal(null)}
        disableClose={saving}
        title="Tambah produk baru"
        description="Tambahkan produk beserta stok pertamanya."
        footer={
          <>
            <button
              type="button"
              onClick={() => setModal(null)}
              disabled={saving}
              className="border border-[#D5D5D5] bg-white text-[#333333] hover:border-[#222222] disabled:opacity-50 text-[0.76rem] font-medium px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              Batal
            </button>
            <button
              type="submit"
              form="form-new-product"
              disabled={saving}
              className="bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-60 text-white text-[0.78rem] font-semibold px-5 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              {saving ? "Menyimpan..." : "Simpan produk"}
            </button>
          </>
        }
      >
        <form
          id="form-new-product"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={saveProduct}
        >
          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333] sm:col-span-2">
            <span>Nama produk</span>
            <input
              name="name"
              required
              maxLength={120}
              placeholder="Contoh: Croissant Butter"
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B]"
            />
          </label>

          <div className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333] sm:col-span-2">
            <span>Kategori</span>
            {showNewCategory ? (
              <input
                name="category"
                required
                maxLength={60}
                placeholder="Nama kategori baru"
                className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B]"
              />
            ) : (
              <div className="relative inline-flex items-center w-full">
                <select
                  name="category"
                  required
                  defaultValue=""
                  className="clean-select w-full border border-[#D5D5D5] px-2.5 pr-8 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B] cursor-pointer"
                >
                  <option value="" disabled>
                    Pilih kategori
                  </option>
                  {categories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                  {categories.length === 0 && (
                    <option value="Umum">Umum</option>
                  )}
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
            )}
            <button
              type="button"
              onClick={() => setShowNewCategory(!showNewCategory)}
              className="self-start mt-0.5 text-[0.72rem] font-semibold text-[#CE9124] hover:text-[#222222] cursor-pointer focus:outline-none"
            >
              {showNewCategory
                ? "Pilih kategori yang ada"
                : "+ Tambah kategori baru"}
            </button>
          </div>

          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333]">
            <span>Biaya modal per pcs (Rp)</span>
            <input
              name="hpp"
              type="number"
              min="0"
              step="1"
              required
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333]">
            <span>Harga jual normal (Rp)</span>
            <input
              name="normal_price"
              type="number"
              min="1"
              step="1"
              required
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333]">
            <span>Jumlah awal (pcs)</span>
            <input
              name="quantity"
              type="number"
              min="1"
              step="1"
              required
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333]">
            <span>Sisa waktu layak jual (jam)</span>
            <input
              name="hours"
              type="number"
              min="0.1"
              max="720"
              step="0.1"
              defaultValue="24"
              required
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.8rem] font-normal bg-white outline-none focus:border-[#E5A93B] tabular-nums"
            />
          </label>

          <div className="flex flex-col gap-1.5 text-[0.73rem] font-semibold text-[#333333] sm:col-span-2">
            <span>Foto produk (opsional)</span>
            <div className="flex items-center gap-3 border border-dashed border-[#D5D5D5] bg-[#F9F9F9] p-2.5">
              <div className="w-[54px] h-[54px] shrink-0 bg-white border border-[#EAEAEA] overflow-hidden flex items-center justify-center">
                {productImagePreview ? (
                  <img
                    src={productImagePreview}
                    alt="Preview foto produk"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#9A9A9A"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="1" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[0.74rem] font-normal text-[#333333] truncate">
                  {productImageName ||
                    "Tampil otomatis di Beranda, Persetujuan, Promo & Katalog."}
                </div>
                <div className="text-[0.68rem] font-normal text-[#888888] mt-0.5">
                  Format JPG, PNG, WebP (maks. 3 MB)
                </div>
              </div>
              <label className="shrink-0 border border-[#D5D5D5] bg-white hover:border-[#E5A93B] text-[#222222] text-[0.71rem] font-semibold px-3 py-1.5 rounded-[2px] cursor-pointer">
                {productImageName ? "Ganti" : "Pilih foto"}
                <input
                  name="image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (productImagePreview) URL.revokeObjectURL(productImagePreview);
                    if (file) {
                      setProductImagePreview(URL.createObjectURL(file));
                      setProductImageName(file.name);
                    } else {
                      setProductImagePreview(null);
                      setProductImageName("");
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {modalNotice ? (
            <p
              className="sm:col-span-2 border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] px-3 py-2 text-[0.74rem] font-medium text-[#D91E26]"
              role="alert"
            >
              {modalNotice}
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={modal === "stock"}
        onClose={() => setModal(null)}
        disableClose={saving || previewingExcel}
        title="Stok harian"
        description="Catat beberapa produk sekaligus atau unggah file Excel."
        footer={
          tab === "manual" ? (
            <>
              <button
                type="button"
                onClick={() => setModal(null)}
                disabled={saving}
                className="border border-[#D5D5D5] bg-white text-[#333333] hover:border-[#222222] disabled:opacity-50 text-[0.76rem] font-medium px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
              >
                Batal
              </button>
              <button
                type="submit"
                form="form-new-batches"
                disabled={saving}
                className="bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-60 text-white text-[0.78rem] font-semibold px-5 py-2 rounded-[2px] cursor-pointer focus:outline-none"
              >
                {saving ? "Menyimpan..." : "Simpan stok"}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setModal(null)}
              disabled={previewingExcel}
              className="border border-[#D5D5D5] bg-white text-[#333333] hover:border-[#222222] disabled:opacity-50 text-[0.76rem] font-medium px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              Tutup
            </button>
          )
        }
      >
        <div className="flex gap-5 border-b border-[#EAEAEA] mb-4">
          <button
            type="button"
            onClick={() => {
              setModalNotice("");
              setTab("manual");
            }}
            className={`pb-2 text-[0.78rem] border-b-2 cursor-pointer focus:outline-none ${
              tab === "manual"
                ? "border-[#E5A93B] text-[#222222] font-semibold"
                : "border-transparent text-[#666666] hover:text-[#222222]"
            }`}
          >
            Input produk
          </button>
          <button
            type="button"
            onClick={() => {
              setModalNotice("");
              setTab("excel");
            }}
            className={`pb-2 text-[0.78rem] border-b-2 cursor-pointer focus:outline-none ${
              tab === "excel"
                ? "border-[#E5A93B] text-[#222222] font-semibold"
                : "border-transparent text-[#666666] hover:text-[#222222]"
            }`}
          >
            Upload Excel (.xlsx)
          </button>
        </div>

        {tab === "manual" ? (
          <form
            id="form-new-batches"
            className="flex flex-col gap-3"
            onSubmit={saveBatches}
          >
            <div className="flex flex-col gap-2.5 max-h-[280px] overflow-y-auto pr-1">
              {drafts.map((draft, index) => (
                <div
                  className="border border-[#EAEAEA] bg-[#F9F9F9] p-3 flex flex-col gap-2.5"
                  key={index}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[0.73rem] font-semibold text-[#222222]">
                      Produk {index + 1}
                    </span>
                    {drafts.length > 1 ? (
                      <button
                        type="button"
                        title={`Hapus baris Produk ${index + 1}`}
                        aria-label={`Hapus baris Produk ${index + 1}`}
                        className="inline-flex items-center justify-center w-7 h-7 text-[#888888] hover:text-[#D91E26] hover:bg-[#FDF2F2] rounded-[2px] transition-colors cursor-pointer focus:outline-none"
                        onClick={() =>
                          setDrafts((rows) =>
                            rows.filter((_, i) => i !== index),
                          )
                        }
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
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.7rem] text-[#666666]">Produk</span>
                    <div className="relative inline-flex items-center w-full">
                      <select
                        required
                        value={draft.product_id}
                        onChange={(event) =>
                          setDrafts((rows) =>
                            rows.map((row, i) =>
                              i === index
                                ? { ...row, product_id: event.target.value }
                                : row,
                            ),
                          )
                        }
                        className="clean-select w-full border border-[#D5D5D5] px-2.5 pr-8 py-2 text-[0.78rem] bg-white outline-none focus:border-[#E5A93B] cursor-pointer"
                      >
                        <option value="" disabled>
                          Pilih produk
                        </option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.sku_name}
                          </option>
                        ))}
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
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-[0.7rem] text-[#666666]">Jumlah (pcs)</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={draft.quantity}
                        onChange={(event) =>
                          setDrafts((rows) =>
                            rows.map((row, i) =>
                              i === index
                                ? { ...row, quantity: event.target.value }
                                : row,
                            ),
                          )
                        }
                        className="border border-[#D5D5D5] px-2.5 py-2 text-[0.78rem] bg-white outline-none focus:border-[#E5A93B] tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[0.7rem] text-[#666666]">Sisa jam</span>
                      <input
                        type="number"
                        min="0.1"
                        max="720"
                        step="0.1"
                        value={draft.hours}
                        onChange={(event) =>
                          setDrafts((rows) =>
                            rows.map((row, i) =>
                              i === index
                                ? { ...row, hours: event.target.value }
                                : row,
                            ),
                          )
                        }
                        className="border border-[#D5D5D5] px-2.5 py-2 text-[0.78rem] bg-white outline-none focus:border-[#E5A93B] tabular-nums"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDrafts((rows) => [...rows, blankRow()])}
              className="self-start border border-[#D5D5D5] bg-white hover:border-[#222222] text-[#222222] text-[0.74rem] font-semibold px-3.5 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              + Tambah produk lain
            </button>

            {modalNotice ? (
              <p
                className="border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] px-3 py-2 text-[0.74rem] font-medium text-[#D91E26]"
                role="alert"
              >
                {modalNotice}
              </p>
            ) : null}
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-[0.76rem] text-[#666666] leading-relaxed">
              Unduh template resmi Excel, isi stok harianmu, lalu pilih file `.xlsx`. Jumlah baris valid akan diperiksa sebelum konfirmasi simpan.
            </p>
            <label className="border border-dashed border-[#D5D5D5] bg-[#F9F9F9] hover:border-[#E5A93B] py-8 px-4 text-center cursor-pointer transition-colors flex flex-col items-center gap-1.5">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#E5A93B"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span className="text-[0.82rem] font-semibold text-[#222222]">
                {previewingExcel
                  ? "Memeriksa jumlah baris file Excel..."
                  : "Klik untuk memilih file Excel (.xlsx)"}
              </span>
              <span className="text-[0.71rem] text-[#888888]">
                Mendukung file .xlsx sesuai template RuteSegar
              </span>
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={previewingExcel}
                onChange={(event) => {
                  const chosen = event.target.files?.[0];
                  event.target.value = "";
                  void handleSelectExcel(chosen);
                }}
                className="hidden"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[0.74rem]">
              <a
                className="text-[#CE9124] hover:text-[#222222] font-semibold uppercase tracking-[0.04em]"
                href="/api/batches/template"
                download="Template_Stok_RuteSegar.xlsx"
              >
                Unduh template Excel (.xlsx)
              </a>
              <span className="text-[#888888]">Format: .xlsx</span>
            </div>
            {modalNotice ? (
              <p
                className="border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] px-3 py-2 text-[0.74rem] font-medium text-[#D91E26]"
                role="alert"
              >
                {modalNotice}
              </p>
            ) : null}
          </div>
        )}
      </Modal>

      <Modal
        open={modal === "edit" && Boolean(editingBatch)}
        onClose={() => setModal(null)}
        disableClose={saving}
        eyebrow="Perbarui persediaan"
        title="Edit stok"
        description={editingBatch?.product.sku_name}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModal(null)}
              disabled={saving}
              className="border border-[#D5D5D5] bg-white text-[#333333] hover:border-[#222222] disabled:opacity-50 text-[0.76rem] font-medium px-4 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              Batal
            </button>
            <button
              type="submit"
              form="form-edit-batch"
              disabled={saving}
              className="bg-[#E5A93B] hover:bg-[#CE9124] disabled:opacity-60 text-white text-[0.78rem] font-semibold px-5 py-2 rounded-[2px] cursor-pointer focus:outline-none"
            >
              {saving ? "Menyimpan..." : "Simpan perubahan"}
            </button>
          </>
        }
      >
        <form
          id="form-edit-batch"
          className="flex flex-col gap-3"
          onSubmit={saveEditedBatch}
        >
          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333]">
            <span>Jumlah tersisa (pcs)</span>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={editQuantity}
              onChange={(event) => setEditQuantity(event.target.value)}
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.84rem] font-normal bg-white outline-none focus:border-[#E5A93B] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1 text-[0.73rem] font-semibold text-[#333333]">
            <span>Perkiraan sisa waktu layak jual (jam)</span>
            <input
              type="number"
              step="0.1"
              required
              value={editHours}
              onChange={(event) => setEditHours(event.target.value)}
              className="border border-[#D5D5D5] px-2.5 py-[9px] text-[0.84rem] font-normal bg-white outline-none focus:border-[#E5A93B] tabular-nums"
            />
          </label>
          <div className="bg-[#F9F9F9] border border-[#EAEAEA] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[0.76rem]">
              <span className="text-[#666666] font-medium">Status otomatis</span>
              <span
                className={`inline-block w-28 text-center whitespace-nowrap rounded-[2px] text-[0.65rem] font-bold uppercase tracking-[0.04em] px-2 py-0.5 ${
                  STATUS_BADGE_FLAT[getRiskStatus(Number(editHours) || 0)]
                }`}
              >
                {STATUS_LABEL_FLAT[getRiskStatus(Number(editHours) || 0)]}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EAEAEA] text-[0.69rem] text-center">
              <div>
                <div className="font-semibold text-[#222222]">&gt; 48 jam</div>
                <div className="text-[#2E6A3B] font-medium">Aman</div>
              </div>
              <div>
                <div className="font-semibold text-[#222222]">25 - 48 jam</div>
                <div className="text-[#A06512] font-medium">Waspada</div>
              </div>
              <div>
                <div className="font-semibold text-[#222222]">1 - 24 jam</div>
                <div className="text-[#D91E26] font-medium">Segera Jual</div>
              </div>
            </div>
          </div>
          {modalNotice ? (
            <p
              className="border-l-[3px] border-l-[#D91E26] bg-[#FDF2F2] px-3 py-2 text-[0.74rem] font-medium text-[#D91E26]"
              role="alert"
            >
              {modalNotice}
            </p>
          ) : null}
        </form>
      </Modal>

      {confirmCopy ? (
        <ConfirmDialog
          open={Boolean(pendingConfirm)}
          onClose={() => setPendingConfirm(null)}
          onConfirm={executePendingConfirm}
          title={confirmCopy.title}
          description={confirmCopy.description}
          confirmLabel={confirmCopy.confirmLabel}
          tone={confirmCopy.tone}
        />
      ) : null}
    </>
  );
}
