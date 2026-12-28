import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import {
  STORE_CITY,
  STORE_NAME,
  getPublicCatalogItems,
  type PublicCatalogItem,
} from "@/lib/db";
import {
  formatDateTime,
  formatRemainingHours,
  formatRupiah,
  getProductDescription,
  getProductImage,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function KatalogPage() {
  let items: PublicCatalogItem[] = [];
  let loadError: string | null = null;

  try {
    items = await getPublicCatalogItems(new Date());
  } catch {
    loadError =
      "Katalog promo sedang tidak dapat dimuat. Silakan muat ulang halaman beberapa saat lagi.";
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <header className="border-b border-border-warm bg-wheat/80">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Image
              src="/images/logo-rutesegar.svg"
              alt="RuteSegar"
              width={132}
              height={38}
              priority
            />
            <div className="hidden sm:block h-6 w-px bg-border-warm" />
            <span className="text-xs font-medium text-ink-muted">
              {STORE_NAME} · {STORE_CITY}
            </span>
          </div>
          <Badge variant="safe">Katalog Flash Sale Aktif</Badge>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 md:py-8 space-y-6">
        <section className="space-y-1.5 border-b border-border-warm pb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent-hover">
            {STORE_NAME}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Roti Segar Harga Hemat Hari Ini
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Promo berlaku selama persediaan masih ada dan belum melewati batas
            waktu pengambilan. Produk yang habis atau lewat waktu disembunyikan
            secara otomatis.
          </p>
        </section>

        {loadError ? (
          <Card variant="surface" className="border-danger/30 bg-[#FBE3E3]">
            <p className="text-sm font-medium text-danger text-center" role="alert">
              {loadError}
            </p>
          </Card>
        ) : items.length === 0 ? (
          <Card variant="surface">
            <div className="py-10 text-center space-y-2">
              <p className="text-lg font-semibold text-ink">
                Belum ada promo aktif saat ini
              </p>
              <p className="text-sm text-ink-muted">
                Silakan kunjungi kembali nanti atau tanyakan langsung ke kasir{" "}
                {STORE_NAME}.
              </p>
            </div>
          </Card>
        ) : (
          <section
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Daftar promo untuk pelanggan"
          >
            {items.map((item) => (
              <Card
                key={item.id}
                variant="surface"
                className="!p-0 overflow-hidden"
              >
                <div className="relative aspect-[4/3] bg-wheat/50 overflow-hidden">
                  <Image
                    src={getProductImage(
                      item.sku_name,
                      item.category,
                      item.image_url,
                    )}
                    alt={item.title}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    {item.is_bundle ? (
                      <Badge variant="accent">Paket Hemat</Badge>
                    ) : (
                      <Badge variant="warning">Hemat {item.discount_percent}%</Badge>
                    )}
                  </div>
                </div>

                <div className="p-4 md:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                      {item.item_names.join(" + ")}
                    </p>
                    <h2 className="text-lg font-semibold text-ink leading-snug">
                      {item.title}
                    </h2>
                    <p className="text-xs text-ink-muted leading-relaxed">
                      {getProductDescription(item.sku_name, item.category)}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-border-warm/60">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-2xl font-bold text-safe tabular-nums">
                        {formatRupiah(item.sale_price)}
                      </span>
                      <span className="text-sm text-ink-muted line-through tabular-nums">
                        {formatRupiah(item.normal_price)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-wheat/55 p-3 text-xs">
                      <div>
                        <span className="text-ink-muted">Sisa jumlah</span>
                        <p className="mt-0.5 font-semibold text-ink tabular-nums">
                          {item.qty_available} {item.is_bundle ? "paket" : "pcs"}
                        </p>
                      </div>
                      <div>
                        <span className="text-ink-muted">Berlaku hingga</span>
                        <p className="mt-0.5 font-semibold text-ink">
                          {formatDateTime(item.active_until)} WIB
                        </p>
                      </div>
                    </div>

                    <p className="text-xs font-medium text-accent-hover">
                      Sisa waktu promo: {formatRemainingHours(item.sisa_jam)}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </section>
        )}
      </main>

      <footer className="border-t border-border-warm bg-wheat/55 mt-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-4 text-center text-xs text-ink-muted">
          {STORE_NAME} · {STORE_CITY}, Indonesia — Katalog pelanggan tanpa login.
        </div>
      </footer>
    </div>
  );
}
