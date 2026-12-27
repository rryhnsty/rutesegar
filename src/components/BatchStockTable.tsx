"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  BatchWithProduct,
  ProductRecord,
  RiskStatus,
  SummaryApiResponse,
} from "@/lib/types";
import { formatRupiah, getProductImage } from "@/lib/format";
import { calcRemainingHours, getRiskStatus } from "@/lib/formulas";
import { ProductShowcase } from "@/components/ProductShowcase";

type ProductPayload = {
  products: ProductRecord[];
  categories: string[];
  error?: string;
};
type RowDraft = { product_id: string; quantity: string; hours: string };
type Modal = "product" | "stock" | "edit" | null;

const STATUS_STYLE: Record<RiskStatus, string> = {
  Aman: "status-safe",
  Waspada: "status-watch",
  Kritis: "status-critical",
  Kedaluwarsa: "status-expired",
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
  const [modal, setModal] = useState<Modal>(null);
  const [editingBatch, setEditingBatch] = useState<BatchWithProduct | null>(
    null,
  );
  const [editQuantity, setEditQuantity] = useState("");
  const [editHours, setEditHours] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"manual" | "excel">("manual");
  const [drafts, setDrafts] = useState<RowDraft[]>([blankRow()]);
  const [showNewCategory, setShowNewCategory] = useState(false);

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
        Partial<{ batches: BatchWithProduct[]; error: string }>,
        ProductPayload,
        Partial<SummaryApiResponse> & { error?: string },
      ];
      if (!batchResponse.ok)
        throw new Error(batchData.error ?? "Gagal memuat data stok.");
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
      if (summaryResponse.ok) setSummary(summaryData.summary ?? null);
    } catch (err) {
      setError(messageOf(err, "Tidak dapat memuat data."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const refresh = () => {
      void loadData();
    };
    const productModal = () => {
      setNotice("");
      setModal("product");
    };
    const stockModal = () => {
      setNotice("");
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
    setNotice("");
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
        setNotice(imageError);
        setSaving(false);
        return;
      }
    }
    try {
      const response = await fetch("/api/products", {
        method: "POST",
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Produk gagal disimpan.");
      setModal(null);
      refreshEvent();
    } catch (err) {
      setNotice(messageOf(err, "Produk gagal disimpan."));
    } finally {
      setSaving(false);
    }
  }

  async function saveBatches(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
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
      setNotice("Pilih produk dan isi stok serta sisa jam di setiap baris.");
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
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Stok gagal disimpan.");
      setModal(null);
      setDrafts([blankRow()]);
      refreshEvent();
    } catch (err) {
      setNotice(messageOf(err, "Stok gagal disimpan."));
    } finally {
      setSaving(false);
    }
  }

  async function uploadExcel(file: File | undefined) {
    if (!file) return;
    setSaving(true);
    setNotice("");
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/batches/import-xlsx", {
        method: "POST",
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unggah Excel gagal.");
      setNotice(`${body.imported} baris stok berhasil diunggah.`);
      refreshEvent();
    } catch (err) {
      setNotice(messageOf(err, "Unggah Excel gagal."));
    } finally {
      setSaving(false);
    }
  }

  async function editBatch(batch: BatchWithProduct) {
    const initialHours = calcRemainingHours(batch.expiry_at);
    setEditingBatch({ ...batch, sisa_jam: initialHours });
    setEditQuantity(String(batch.qty_remaining));
    setEditHours(String(initialHours));
    setNotice("");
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
      setNotice("Jumlah stok atau sisa jam tidak valid.");
      return;
    }
    setSaving(true);
    setNotice("");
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
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Perubahan gagal.");
      setModal(null);
      setEditingBatch(null);
      refreshEvent();
    } catch (err) {
      setNotice(messageOf(err, "Perubahan gagal."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteBatch(batch: BatchWithProduct) {
    if (
      !window.confirm(`Hapus batch ${batch.product.sku_name} dari daftar stok?`)
    )
      return;
    try {
      const response = await fetch(
        `/api/batches/${encodeURIComponent(batch.id)}`,
        { method: "DELETE" },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Penghapusan gagal.");
      refreshEvent();
    } catch (err) {
      window.alert(messageOf(err, "Penghapusan gagal."));
    }
  }

  const matchingProductIds = new Set(filtered.map((batch) => batch.product_id));
  const normalizedQuery = query.trim().toLowerCase();
  const visibleProducts = products.filter((product) => {
    return status === "Semua status"
      ? (product.sku_name + " " + product.category)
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
      color: "metric-amber",
    },
    {
      label: "Stok perlu perhatian",
      value: summary?.at_risk_count ?? atRisk.length,
      note: "kedaluwarsa dalam 48 jam",
      color: "metric-green",
    },
    {
      label: "Segera ditangani",
      value: summary?.critical_count ?? critical.length,
      note: "sisa waktu di bawah 24 jam",
      color: "metric-red",
    },
  ];

  return (
    <>
      <section className="summary-grid" aria-label="Ringkasan stok">
        {metrics.map((metric) => (
          <article
            className={`summary-card ${metric.color}`}
            key={metric.label}
          >
            <span>{metric.label}</span>
            <b>{metric.value}</b>
            <small>{metric.note}</small>
          </article>
        ))}
      </section>
      <ProductShowcase
        products={visibleProducts}
        batches={filtered}
        loading={loading}
        error={productError ?? error}
      />
      <section id="stok-harian" className="stock-section">
        <div className="section-heading stock-heading">
          <div>
            <span className="eyebrow">Operasional toko</span>
            <h2>Daftar stok &amp; batas simpan</h2>
            <p>Periksa jumlah stok dan sisa waktu setiap batch.</p>
          </div>
          <button
            className="button button-primary"
            type="button"
            onClick={() => {
              setTab("manual");
              setModal("stock");
            }}
          >
            + Tambah stok
          </button>
        </div>
        <div className="stock-toolbar">
          <label className="search-field">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama produk atau kategori"
              aria-label="Cari produk"
            />
          </label>
          <label className="filter-field">
            <span>Filter status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option>Semua status</option>
              <option>Aman</option>
              <option>Waspada</option>
              <option>Kritis</option>
              <option>Kedaluwarsa</option>
            </select>
          </label>
          <button
            className="button button-light"
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
          >
            Muat ulang
          </button>
        </div>
        {error ? (
          <div className="inline-error" role="alert">
            {error}
            <button type="button" onClick={() => void loadData()}>
              Coba lagi
            </button>
          </div>
        ) : loading ? (
          <p className="empty-state">Memuat data stok...</p>
        ) : filtered.length === 0 ? (
          <p className="empty-state">Tidak ada batch yang sesuai filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Kategori</th>
                  <th>HPP</th>
                  <th>Harga jual</th>
                  <th>Stok</th>
                  <th>Sisa jam</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      <div className="table-product">
                        <img
                          src={getProductImage(
                            batch.product.sku_name,
                            batch.product.category,
                            batch.product.image_url,
                          )}
                          alt=""
                        />
                        <span>
                          <b>{batch.product.sku_name}</b>
                          <small>
                            {new Date(batch.expiry_at).toLocaleString("id-ID", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>{batch.product.category || "-"}</td>
                    <td>{formatRupiah(batch.product.hpp_price)}</td>
                    <td>{formatRupiah(batch.product.normal_price)}</td>
                    <td>{batch.qty_remaining} pcs</td>
                    <td>{batch.sisa_jam.toFixed(1)} jam</td>
                    <td>
                      <span
                        className={`status-chip ${STATUS_STYLE[batch.status]}`}
                      >
                        {batch.status}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          onClick={() => void editBatch(batch)}
                        >
                          Edit
                        </button>
                        <button
                          className="delete-action"
                          type="button"
                          onClick={() => void deleteBatch(batch)}
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {(modal === "product" || modal === "stock") && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
          >
            <button
              type="button"
              className="dialog-close"
              onClick={() => setModal(null)}
              aria-label="Tutup"
            >
              ×
            </button>
            {modal === "product" ? (
              <>
                <span className="eyebrow">Katalog toko</span>
                <h2 id="dialog-title">Produk baru</h2>
                <p className="dialog-intro">
                  Tambahkan produk beserta stok pertamanya.
                </p>
                <form className="dialog-form" onSubmit={saveProduct}>
                  <label>
                    Nama produk
                    <input
                      name="name"
                      required
                      maxLength={120}
                      placeholder="Contoh: Croissant Butter"
                    />
                  </label>
                  <label>
                    Kategori
                    {showNewCategory ? (
                      <input
                        name="category"
                        required
                        maxLength={60}
                        placeholder="Nama kategori baru"
                      />
                    ) : (
                      <select name="category" required defaultValue="">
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
                    )}
                  </label>
                  <button
                    className="text-action category-toggle"
                    type="button"
                    onClick={() => setShowNewCategory(!showNewCategory)}
                  >
                    {showNewCategory
                      ? "Pilih kategori yang ada"
                      : "+ Tambah kategori"}
                  </button>
                  <div className="form-columns">
                    <label>
                      HPP
                      <input
                        name="hpp"
                        type="number"
                        min="0"
                        step="1"
                        required
                      />
                    </label>
                    <label>
                      Harga jual
                      <input
                        name="normal_price"
                        type="number"
                        min="1"
                        step="1"
                        required
                      />
                    </label>
                    <label>
                      Stok awal
                      <input
                        name="quantity"
                        type="number"
                        min="1"
                        step="1"
                        required
                      />
                    </label>
                    <label>
                      Sisa jam
                      <input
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
                  <label>
                    Foto produk{" "}
                    <span className="optional">
                      (opsional, JPG/PNG/WebP maks. 3 MB)
                    </span>
                    <input
                      name="image"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                    />
                  </label>
                  {notice && (
                    <p className="form-notice" role="alert">
                      {notice}
                    </p>
                  )}
                  <button
                    className="button button-primary dialog-submit"
                    disabled={saving}
                  >
                    {saving ? "Menyimpan..." : "Simpan produk"}
                  </button>
                </form>
              </>
            ) : modal === "stock" ? (
              <>
                <span className="eyebrow">Persediaan toko</span>
                <h2 id="dialog-title">Stok harian</h2>
                <p className="dialog-intro">
                  Catat beberapa produk sekaligus atau unggah file Excel.
                </p>
                <div className="dialog-tabs">
                  <button
                    className={tab === "manual" ? "selected" : ""}
                    type="button"
                    onClick={() => setTab("manual")}
                  >
                    Input beberapa produk
                  </button>
                  <button
                    className={tab === "excel" ? "selected" : ""}
                    type="button"
                    onClick={() => setTab("excel")}
                  >
                    Upload Excel
                  </button>
                </div>
                {tab === "manual" ? (
                  <form className="dialog-form" onSubmit={saveBatches}>
                    <div className="batch-drafts">
                      {drafts.map((draft, index) => (
                        <div className="batch-draft" key={index}>
                          <b>Produk {index + 1}</b>
                          <label>
                            Produk
                            <select
                              required
                              value={draft.product_id}
                              onChange={(event) =>
                                setDrafts((rows) =>
                                  rows.map((row, i) =>
                                    i === index
                                      ? {
                                          ...row,
                                          product_id: event.target.value,
                                        }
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
                            </select>
                          </label>
                          <div className="form-columns">
                            <label>
                              Jumlah
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={draft.quantity}
                                onChange={(event) =>
                                  setDrafts((rows) =>
                                    rows.map((row, i) =>
                                      i === index
                                        ? {
                                            ...row,
                                            quantity: event.target.value,
                                          }
                                        : row,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <label>
                              Sisa jam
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
                              />
                            </label>
                          </div>
                          {drafts.length > 1 && (
                            <button
                              type="button"
                              className="text-action"
                              onClick={() =>
                                setDrafts((rows) =>
                                  rows.filter((_, i) => i !== index),
                                )
                              }
                            >
                              Hapus baris
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setDrafts((rows) => [...rows, blankRow()])}
                    >
                      + Tambah produk lain
                    </button>
                    {notice && (
                      <p className="form-notice" role="alert">
                        {notice}
                      </p>
                    )}
                    <button
                      className="button button-primary dialog-submit"
                      disabled={saving}
                    >
                      {saving ? "Menyimpan..." : "Simpan stok"}
                    </button>
                  </form>
                ) : (
                  <div className="excel-panel">
                    <p>
                      Pilih file .xlsx dengan format template RuteSegar. Tiap
                      baris produk valid dibuat sebagai stok baru.
                    </p>
                    <a className="template-link" href="/api/batches/template">
                      Unduh template Excel
                    </a>
                    <label className="upload-drop">
                      {saving
                        ? "Mengunggah file..."
                        : "Pilih file Excel (.xlsx)"}
                      <input
                        type="file"
                        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        disabled={saving}
                        onChange={(event) =>
                          void uploadExcel(event.target.files?.[0])
                        }
                      />
                    </label>
                    {notice && (
                      <p className="form-notice" role="status">
                        {notice}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : null}
          </section>
        </div>
      )}
      {modal === "edit" && editingBatch && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-title"
          >
            <button
              type="button"
              className="dialog-close"
              onClick={() => setModal(null)}
              aria-label="Tutup"
            >
              x
            </button>
            <span className="eyebrow">Perbarui persediaan</span>
            <h2 id="edit-title">Edit stok</h2>
            <p className="dialog-intro">{editingBatch.product.sku_name}</p>
            <form className="dialog-form" onSubmit={saveEditedBatch}>
              <div className="form-columns">
                <label>
                  Jumlah stok
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={editQuantity}
                    onChange={(event) => setEditQuantity(event.target.value)}
                  />
                </label>
                <label>
                  Sisa jam
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={editHours}
                    onChange={(event) => setEditHours(event.target.value)}
                  />
                </label>
              </div>
              <div className="status-preview">
                <span>Pratinjau status</span>
                <b
                  className={`status-chip ${STATUS_STYLE[getRiskStatus(Number(editHours) || 0)]}`}
                >
                  {getRiskStatus(Number(editHours) || 0)}
                </b>
              </div>
              {notice && (
                <p className="form-notice" role="alert">
                  {notice}
                </p>
              )}
              <button
                className="button button-primary dialog-submit"
                disabled={saving}
              >
                {saving ? "Menyimpan..." : "Simpan perubahan"}
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
