"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ProductShowcase } from "@/components/ProductShowcase";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  formatHomeRemainingTime,
  formatRupiah,
  getProductImage,
} from "@/lib/format";
import { calcRemainingHours, getRiskStatus } from "@/lib/formulas";
import type {
  BatchWithProduct,
  ProductRecord,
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

const STATUS_BADGE: Record<RiskStatus, BadgeVariant> = {
  Aman: "safe",
  Waspada: "warning",
  Kritis: "danger",
  Kedaluwarsa: "neutral",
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
  const [batches, setBatches] = useState<BatchWithProduct[]>([]);
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [summary, setSummary] = useState<SummaryApiResponse["summary"] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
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
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const referenceTime = generatedAt ?? Date.now();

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
      const serverReferenceTime = Date.parse(batchData.generated_at ?? "");
      setGeneratedAt(Number.isNaN(serverReferenceTime) ? null : serverReferenceTime);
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
      }
    } catch (err) {
      setError(messageOf(err, "Tidak dapat memuat data."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();

    const params = new URLSearchParams(window.location.search);
    const initialModal = params.get("modal");
    if (initialModal === "product" || initialModal === "stock") {
      setModalNotice("");
      setModal(initialModal);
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
    window.addEventListener("rutesegar:refresh", refresh);
    window.addEventListener("rutesegar:new-product", productModal);
    window.addEventListener("rutesegar:new-stock", stockModal);
    return () => {
      window.removeEventListener("rutesegar:refresh", refresh);
      window.removeEventListener("rutesegar:new-product", productModal);
      window.removeEventListener("rutesegar:new-stock", stockModal);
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
        <div
          role={pageNotice.type === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
            pageNotice.type === "success"
              ? "bg-safe-bg border-safe/30 text-safe"
              : "bg-[#FBE3E3] border-danger/30 text-danger"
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
      ) : null}

      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4"
        aria-label="Ringkasan stok"
      >
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <span className="text-xs font-medium text-ink-muted">
              {metric.label}
            </span>
            <b
              className={`mt-2 text-2xl font-bold tabular-nums ${metric.valueClass}`}
            >
              {metric.value}
            </b>
            <small className="mt-1 text-xs text-ink-muted">{metric.note}</small>
          </Card>
        ))}
      </section>

      <ProductShowcase
        products={visibleProducts}
        batches={filtered}
        loading={loading}
        error={productError ?? error}
        referenceTime={referenceTime}
        onDeleteProduct={(product) =>
          setPendingConfirm({ kind: "delete-product", product })
        }
      />

      <section id="stok-harian" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-hover">
              Operasional toko
            </p>
            <h2 className="text-lg font-semibold text-ink">
              Daftar stok &amp; batas simpan
            </h2>
            <p className="text-xs text-ink-muted">
              Periksa jumlah stok dan sisa waktu setiap batch.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              setModalNotice("");
              setTab("manual");
              setModal("stock");
            }}
          >
            + Tambah stok
          </Button>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex-1">
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama produk atau kategori"
              aria-label="Cari produk"
            />
          </div>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Filter status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option>Semua status</option>
              <option>Aman</option>
              <option>Waspada</option>
              <option>Kritis</option>
              <option>Kedaluwarsa</option>
            </Select>
          </div>
          <Button
            variant="outline"
            onClick={() => void loadData()}
            disabled={loading}
          >
            Muat ulang
          </Button>
        </div>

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
            <p className="text-sm text-ink-muted text-center" role="status">
              Memuat data stok...
            </p>
          </Card>
        ) : filtered.length === 0 ? (
          <Card variant="surface">
            <p className="text-sm text-ink-muted text-center">
              Tidak ada batch yang sesuai filter.
            </p>
          </Card>
        ) : (
          <Card variant="surface" className="overflow-hidden !p-0">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-wheat text-accent-hover border-b border-border-warm text-xs font-semibold">
                    <th className="px-4 py-3">Produk</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3 text-right">HPP</th>
                    <th className="px-4 py-3 text-right">Harga jual</th>
                    <th className="px-4 py-3 text-right">Stok</th>
                    <th className="px-4 py-3 text-center">Sisa jam</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm/60">
                  {paginatedBatches.map((batch) => (
                    <tr key={batch.id} className="hover:bg-wheat/35">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={getProductImage(
                              batch.product.sku_name,
                              batch.product.category,
                              batch.product.image_url,
                            )}
                            alt=""
                            className="h-10 w-10 rounded-lg object-cover border border-border-warm shrink-0"
                          />
                          <div>
                            <p className="font-semibold text-ink">
                              {batch.product.sku_name}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {new Date(batch.expiry_at).toLocaleString(
                                "id-ID",
                                {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                },
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-muted">
                        {batch.product.category || "-"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                        {formatRupiah(batch.product.hpp_price)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-ink">
                        {formatRupiah(batch.product.normal_price)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-ink">
                        {batch.qty_remaining} pcs
                      </td>
                      <td className="px-4 py-3 text-center tabular-nums text-ink">
                        {formatHomeRemainingTime(batch.expiry_at, referenceTime)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge variant={STATUS_BADGE[batch.status]}
                        className="w-24 justify-center"
                        >
                          {batch.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            className="w-20"
                            onClick={() => openEditBatch(batch)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            className="w-20"
                            onClick={() =>
                              setPendingConfirm({
                                kind: "delete-batch",
                                batch,
                              })
                            }
                          >
                            Hapus
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-border-warm/60 md:hidden">
              {paginatedBatches.map((batch) => (
                <article key={batch.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getProductImage(
                          batch.product.sku_name,
                          batch.product.category,
                          batch.product.image_url,
                        )}
                        alt=""
                        className="h-10 w-10 rounded-lg object-cover border border-border-warm shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-ink truncate">
                          {batch.product.sku_name}
                        </h3>
                        <p className="text-xs text-ink-muted">
                          {batch.product.category || "-"}
                        </p>
                      </div>
                    </div>
                    <Badge variant={STATUS_BADGE[batch.status]}>
                      {batch.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-wheat/55 p-3 text-xs">
                    <div>
                      <span className="text-ink-muted">Sisa stok</span>
                      <p className="font-semibold text-ink tabular-nums">
                        {batch.qty_remaining} pcs
                      </p>
                    </div>
                    <div>
                      <span className="text-ink-muted">Sisa waktu</span>
                      <p className="font-semibold text-ink tabular-nums">
                        {formatHomeRemainingTime(batch.expiry_at, referenceTime)}
                      </p>
                    </div>
                    <div>
                      <span className="text-ink-muted">HPP</span>
                      <p className="font-medium text-ink tabular-nums">
                        {formatRupiah(batch.product.hpp_price)}
                      </p>
                    </div>
                    <div>
                      <span className="text-ink-muted">Harga jual</span>
                      <p className="font-medium text-ink tabular-nums">
                        {formatRupiah(batch.product.normal_price)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => openEditBatch(batch)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      fullWidth
                      onClick={() =>
                        setPendingConfirm({ kind: "delete-batch", batch })
                      }
                    >
                      Hapus
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </Card>
        )}

        {!loading && !error && totalPages > 1 ? (
          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-muted tabular-nums">
              Halaman {safePage} dari {totalPages} ({paginatedBatches.length}{" "}
              produk)
            </p>
            <nav
              aria-label="Navigasi halaman stok"
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                aria-label="Halaman sebelumnya"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-warm bg-white text-sm font-medium text-ink transition-colors hover:bg-wheat/65 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                      isActive
                        ? "border-accent bg-accent text-ink"
                        : "border-border-warm bg-white text-ink hover:bg-wheat/65"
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-warm bg-white text-sm font-medium text-ink transition-colors hover:bg-wheat/65 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                &gt;
              </button>
            </nav>
          </div>
        ) : null}
      </section>

      <Modal
        open={modal === "product"}
        onClose={() => setModal(null)}
        disableClose={saving}
        eyebrow="Katalog toko"
        title="Produk baru"
        description="Tambahkan produk beserta stok pertamanya."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setModal(null)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="form-new-product"
              variant="primary"
              disabled={saving}
            >
              {saving ? "Menyimpan..." : "Simpan produk"}
            </Button>
          </>
        }
      >
        <form
          id="form-new-product"
          className="space-y-3"
          onSubmit={saveProduct}
        >
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">Nama produk</span>
            <Input
              name="name"
              required
              maxLength={120}
              placeholder="Contoh: Croissant Butter"
            />
          </label>

          <div className="space-y-1.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">Kategori</span>
              {showNewCategory ? (
                <Input
                  name="category"
                  required
                  maxLength={60}
                  placeholder="Nama kategori baru"
                />
              ) : (
                <Select name="category" required defaultValue="">
                  <option value="" disabled>
                    Pilih kategori
                  </option>
                  {categories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                  {categories.length === 0 && (
                    <option value="Umum">Umum</option>
                  )}
                </Select>
              )}
            </label>
            <button
              type="button"
              onClick={() => setShowNewCategory(!showNewCategory)}
              className="text-xs font-semibold text-accent-hover hover:underline cursor-pointer"
            >
              {showNewCategory
                ? "Pilih kategori yang ada"
                : "+ Tambah kategori baru"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">HPP</span>
              <Input name="hpp" type="number" min="0" step="1" required />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">Harga jual</span>
              <Input
                name="normal_price"
                type="number"
                min="1"
                step="1"
                required
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">Stok awal</span>
              <Input name="quantity" type="number" min="1" step="1" required />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">Sisa jam</span>
              <Input
                name="hours"
                type="number"
                min="0.1"
                max="720"
                step="0.1"
                defaultValue="24"
                required
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">
              Foto produk{" "}
              <span className="font-normal text-ink-muted">
                (opsional, JPG/PNG/WebP maks. 3 MB)
              </span>
            </span>
            <input
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-ink"
            />
          </label>

          {modalNotice ? (
            <p
              className="rounded-lg border border-danger/30 bg-[#FBE3E3] px-3 py-2 text-xs font-medium text-danger"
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
        eyebrow="Persediaan toko"
        title="Stok harian"
        description="Catat beberapa produk sekaligus atau unggah file Excel."
        footer={
          tab === "manual" ? (
            <>
              <Button
                variant="outline"
                onClick={() => setModal(null)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button
                type="submit"
                form="form-new-batches"
                variant="primary"
                disabled={saving}
              >
                {saving ? "Menyimpan..." : "Simpan stok"}
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              onClick={() => setModal(null)}
              disabled={previewingExcel}
            >
              Tutup
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 gap-2 border-b border-border-warm pb-3 mb-4">
          <Button
            variant={tab === "manual" ? "primary" : "outline"}
            fullWidth
            onClick={() => {
              setModalNotice("");
              setTab("manual");
            }}
          >
            Input produk
          </Button>
          <Button
            variant={tab === "excel" ? "primary" : "outline"}
            fullWidth
            onClick={() => {
              setModalNotice("");
              setTab("excel");
            }}
          >
            Upload Excel
          </Button>
        </div>

        {tab === "manual" ? (
          <form
            id="form-new-batches"
            className="space-y-3"
            onSubmit={saveBatches}
          >
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {drafts.map((draft, index) => (
                <div
                  className="rounded-xl border border-border-warm bg-wheat/45 p-3 space-y-2.5"
                  key={index}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">
                      Produk {index + 1}
                    </span>
                    {drafts.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-danger hover:underline cursor-pointer"
                        onClick={() =>
                          setDrafts((rows) =>
                            rows.filter((_, i) => i !== index),
                          )
                        }
                      >
                        Hapus baris
                      </button>
                    ) : null}
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs text-ink-muted">Produk</span>
                    <Select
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
                    >
                      <option value="" disabled>
                        Pilih produk
                      </option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.sku_name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs text-ink-muted">Jumlah</span>
                      <Input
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
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-ink-muted">Sisa jam</span>
                      <Input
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
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <Button
              variant="outline"
              onClick={() => setDrafts((rows) => [...rows, blankRow()])}
            >
              + Tambah produk lain
            </Button>

            {modalNotice ? (
              <p
                className="rounded-lg border border-danger/30 bg-[#FBE3E3] px-3 py-2 text-xs font-medium text-danger"
                role="alert"
              >
                {modalNotice}
              </p>
            ) : null}
          </form>
        ) : (
          <div className="space-y-3 text-sm text-ink-muted">
            <p>
              Pilih file .xlsx sesuai template RuteSegar. Jumlah baris valid
              akan diperiksa terlebih dahulu sebelum Anda konfirmasi simpan.
            </p>
            <div>
              <a
                className="text-xs font-semibold text-accent-hover underline"
                href="/api/batches/template"
              >
                Unduh template Excel
              </a>
            </div>
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-warm bg-wheat/40 p-5 text-center cursor-pointer">
              <span className="text-sm font-semibold text-ink">
                {previewingExcel
                  ? "Memeriksa jumlah baris file Excel..."
                  : "Pilih file Excel (.xlsx)"}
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
                className="max-w-full text-xs text-ink-muted"
              />
            </label>
            {modalNotice ? (
              <p
                className="rounded-lg border border-danger/30 bg-[#FBE3E3] px-3 py-2 text-xs font-medium text-danger"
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
            <Button
              variant="outline"
              onClick={() => setModal(null)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="form-edit-batch"
              variant="primary"
              disabled={saving}
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </>
        }
      >
        <form
          id="form-edit-batch"
          className="space-y-3"
          onSubmit={saveEditedBatch}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">
                Jumlah stok
              </span>
              <Input
                type="number"
                min="0"
                step="1"
                required
                value={editQuantity}
                onChange={(event) => setEditQuantity(event.target.value)}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink">Sisa jam</span>
              <Input
                type="number"
                step="0.1"
                required
                value={editHours}
                onChange={(event) => setEditHours(event.target.value)}
              />
            </label>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border-warm bg-wheat/55 px-3 py-2.5 text-xs">
            <span className="text-ink-muted">Pratinjau status</span>
            <Badge variant={STATUS_BADGE[getRiskStatus(Number(editHours) || 0)]}>
              {getRiskStatus(Number(editHours) || 0)}
            </Badge>
          </div>
          {modalNotice ? (
            <p
              className="rounded-lg border border-danger/30 bg-[#FBE3E3] px-3 py-2 text-xs font-medium text-danger"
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
