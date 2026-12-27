import { BatchStockTable } from "@/components/BatchStockTable";
import { SiteChrome } from "@/components/SiteChrome";

export default function HomePage() {
  return (
    <SiteChrome>
      <main className="dashboard-shell">
        <section className="hero-panel">
          <div className="hero-copy">
            <span className="eyebrow">Asisten Usaha Kuliner Harian</span>
            <h1>
              Stok segar tetap laku,
              <br />
              modal tetap aman.
            </h1>
            <p>
              Pantau produk yang mendekati batas simpan, dapatkan saran diskon
              yang tepat bagi penjual, lalu selamatkan sebelum kehilangan nilai
              penjualan.
            </p>
            <a href="#stok-harian" className="button button-primary">
              Lihat persediaan <span aria-hidden="true">&gt;</span>
            </a>
          </div>
          <div
            className="hero-image"
            role="img"
            aria-label="Croissant segar di meja bakery"
          />
        </section>
        <BatchStockTable />
      </main>
    </SiteChrome>
  );
}
