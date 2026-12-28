import { BatchStockTable } from "@/components/BatchStockTable";
import { SiteChrome } from "@/components/SiteChrome";
import { buttonClasses } from "@/components/ui/Button";

export default function HomePage() {
  return (
    <SiteChrome>
      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">
        <section className="hero-panel">
          <div className="relative z-10 max-w-xl p-6 md:p-10 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-hover">
              Asisten Usaha Kuliner Harian
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink leading-tight">
              Stok segar tetap laku, modal tetap aman.
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              Pantau produk yang mendekati batas simpan, dapatkan saran diskon
              yang terukur, lalu selamatkan sebelum kehilangan nilai penjualan.
            </p>
            <div className="pt-1">
              <a
                href="#stok-harian"
                className={buttonClasses("primary", false)}
              >
                Lihat persediaan <span aria-hidden="true">&gt;</span>
              </a>
            </div>
          </div>
        </section>

        <BatchStockTable />
      </main>
    </SiteChrome>
  );
}
