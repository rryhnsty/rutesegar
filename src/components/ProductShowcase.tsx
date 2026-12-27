import Image from "next/image";
import {
  formatRemainingHours,
  formatRupiah,
  getProductImage,
} from "@/lib/format";
import type { BatchWithProduct, ProductRecord, RiskStatus } from "@/lib/types";

const statusStyle: Record<RiskStatus, string> = {
  Aman: "status-safe",
  Waspada: "status-watch",
  Kritis: "status-critical",
  Kedaluwarsa: "status-expired",
};

interface ProductShowcaseProps {
  products: ProductRecord[];
  batches: BatchWithProduct[];
  loading: boolean;
  error: string | null;
}

export function ProductShowcase({
  products,
  batches,
  loading,
  error,
}: ProductShowcaseProps) {
  const earliestBatch = new Map<string, BatchWithProduct>();
  for (const batch of batches) {
    if (batch.qty_remaining > 0 && !earliestBatch.has(batch.product_id)) {
      earliestBatch.set(batch.product_id, batch);
    }
  }

  return (
    <section className="catalog-section" aria-labelledby="catalog-title">
      <h2 id="catalog-title">Produk di etalase</h2>
      {error ? (
        <p className="empty-state" role="alert">
          {error}
        </p>
      ) : loading ? (
        <p className="empty-state" role="status">
          Memuat produk...
        </p>
      ) : products.length === 0 ? (
        <p className="empty-state">Belum ada produk yang cocok.</p>
      ) : (
        <div className="product-gallery">
          {products.map((product) => {
            const batch = earliestBatch.get(product.id);
            return (
              <article className="product-card" key={product.id}>
                <div className="product-photo">
                  <Image
                    src={getProductImage(
                      product.sku_name,
                      product.category,
                      product.image_url ?? batch?.product.image_url,
                    )}
                    alt={product.sku_name}
                    fill
                    unoptimized
                    sizes="(max-width: 700px) 50vw, 25vw"
                  />
                  {batch && (
                    <span
                      className={
                        "status-chip product-status " +
                        statusStyle[batch.status]
                      }
                    >
                      {batch.status}
                    </span>
                  )}
                </div>
                <div className="product-card-copy">
                  <span>{product.category}</span>
                  <h3>{product.sku_name}</h3>
                  <b>{formatRupiah(product.normal_price)}</b>
                  {batch && (
                    <small>
                      Sisa waktu batch terdekat{" "}
                      {formatRemainingHours(batch.sisa_jam)}
                    </small>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
