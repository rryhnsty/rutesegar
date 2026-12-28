import Image from "next/image";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  formatHomeRemainingTime,
  formatRupiah,
  getProductImage,
} from "@/lib/format";
import type { BatchWithProduct, ProductRecord, RiskStatus } from "@/lib/types";

const STATUS_BADGE: Record<RiskStatus, BadgeVariant> = {
  Aman: "safe",
  Waspada: "warning",
  Kritis: "danger",
  Kedaluwarsa: "neutral",
};

interface ProductShowcaseProps {
  products: ProductRecord[];
  batches: BatchWithProduct[];
  loading: boolean;
  error: string | null;
  referenceTime: number;
  onDeleteProduct?: (product: ProductRecord) => void;
}

export function ProductShowcase({
  products,
  batches,
  loading,
  error,
  referenceTime,
  onDeleteProduct,
}: ProductShowcaseProps) {
  const earliestBatch = new Map<string, BatchWithProduct>();
  for (const batch of batches) {
    if (batch.qty_remaining > 0 && !earliestBatch.has(batch.product_id)) {
      earliestBatch.set(batch.product_id, batch);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="catalog-title">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent-hover">
            Etalase toko
          </p>
          <h2 id="catalog-title" className="text-lg font-semibold text-ink">
            Produk di etalase
          </h2>
        </div>
        <p className="text-xs text-ink-muted">
          Menampilkan produk beserta batch paling dekat kedaluwarsa.
        </p>
      </div>

      {error ? (
        <Card variant="surface">
          <p className="text-sm text-danger text-center" role="alert">
            {error}
          </p>
        </Card>
      ) : loading ? (
        <Card variant="surface">
          <p className="text-sm text-ink-muted text-center" role="status">
            Memuat produk...
          </p>
        </Card>
      ) : products.length === 0 ? (
        <Card variant="surface">
          <p className="text-sm text-ink-muted text-center">
            Belum ada produk yang cocok.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {products.map((product) => {
            const batch = earliestBatch.get(product.id);
            return (
              <Card
                key={product.id}
                variant="surface"
                className="overflow-hidden !p-0"
              >
                <div className="relative aspect-[1.18] bg-wheat/45 overflow-hidden">
                  <Image
                    src={getProductImage(
                      product.sku_name,
                      product.category,
                      product.image_url ?? batch?.product.image_url,
                    )}
                    alt={product.sku_name}
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 50vw, 25vw"
                    className="object-cover"
                  />
                  {batch ? (
                    <div className="absolute top-2.5 right-2.5 z-10">
                      <Badge variant={STATUS_BADGE[batch.status]}>
                        {batch.status}
                      </Badge>
                    </div>
                  ) : null}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                      {product.category}
                    </p>
                    <h3 className="text-sm font-semibold text-ink line-clamp-1">
                      {product.sku_name}
                    </h3>
                    <p className="text-sm font-bold text-ink tabular-nums">
                      {formatRupiah(product.normal_price)}
                    </p>
                    {batch ? (
                      <p className="text-xs text-ink-muted">
                        Sisa waktu terdekat{" "}
                        {formatHomeRemainingTime(batch.expiry_at, referenceTime)}
                      </p>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Belum ada stok aktif
                      </p>
                    )}
                  </div>

                  {onDeleteProduct ? (
                    <Button
                      variant="outline"
                      fullWidth
                      className="text-danger hover:bg-[#FBE3E3] hover:border-danger/30"
                      onClick={() => onDeleteProduct(product)}
                    >
                      Hapus
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
