import { KatalogGrid } from "@/components/KatalogGrid";
import { SharePromoButton } from "@/components/SharePromoButton";
import {
  STORE_CITY,
  STORE_NAME,
  getPublicCatalogItems,
  type PublicCatalogItem,
} from "@/lib/db";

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
    <div className="min-h-screen flex flex-col bg-cream text-[#333333]">
      {/* Customer-Only Top Strip */}
      <div className="bg-[#222222] text-[#F2F2F2] text-[0.72rem]">
        <div className="max-w-[1160px] mx-auto px-5 min-h-[34px] py-1 flex flex-wrap items-center justify-between gap-2">
          <div>
            Penawaran roti segar hari ini | Pengambilan langsung di toko sampai 21.00 WIB
          </div>
          <div className="text-[#E0E0E0]">
            {STORE_NAME}, {STORE_CITY}
          </div>
        </div>
      </div>

      {/* Customer-Only Minimal Header */}
      <header className="bg-white border-b border-[#EAEAEA]">
        <div className="max-w-[1160px] mx-auto px-5 min-h-[72px] flex items-center justify-between gap-4">
          <div className="hidden sm:flex items-center gap-2 text-[0.78rem] text-[#666666]">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#E5A93B"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span>{STORE_CITY}, Jawa Timur</span>
          </div>

          <a
            href="/katalog"
            className="inline-flex flex-col items-center py-1 px-2 focus:outline-none"
            aria-label={STORE_NAME}
          >
            <svg
              className="-mb-1"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#E5A93B"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22V6" />
              <path d="M12 8C9 8 7.5 6 8 4c2 0 4 1.5 4 4Z" />
              <path d="M12 8c3 0 4.5-2 4-4-2 0-4 1.5-4 4Z" />
              <path d="M12 13c-3 0-4.5-2-4-4 2 0 4 1.5 4 4Z" />
              <path d="M12 13c3 0 4.5-2 4-4-2 0-4 1.5-4 4Z" />
            </svg>
            <span className="text-[1.45rem] font-bold tracking-[-0.03em] text-[#222222] leading-[1.1]">
              Rute<span className="text-[#E5A93B]">Segar</span>
            </span>
          </a>

          <SharePromoButton />
        </div>
      </header>

      {/* Hero Band */}
      <section className="bg-[#FFF4E8] border-b border-[#F0DFC8] py-10">
        <div className="max-w-[1160px] mx-auto px-5 flex flex-wrap items-center justify-between gap-[18px]">
          <div>
            <div className="text-[0.78rem] font-medium text-[#8E7462] tracking-[0.03em] mb-1">
              Penawaran spesial hari ini
            </div>
            <h1 className="m-0 mb-1 text-[1.75rem] font-bold text-[#222222] tracking-[-0.02em]">
              Roti hangat hemat dari {STORE_NAME}
            </h1>
            <p className="m-0 text-[0.8rem] text-[#666666] max-w-[540px]">
              Stok pilihan yang dipanggang segar hari ini dengan harga khusus. Pesan lebih awal sebelum kehabisan.
            </p>
          </div>
          <div className="text-[0.78rem] font-semibold text-[#222222] bg-white border border-[#EBD5B6] px-4 py-2.5 rounded-[2px]">
            {items.length} promo tersedia
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <main className="flex-1 max-w-[1160px] w-full mx-auto px-5 py-[52px]">
        {loadError ? (
          <div className="border border-[#D91E26] bg-[#FDF2F2] p-5 text-[0.82rem] text-[#D91E26] text-center" role="alert">
            {loadError}
          </div>
        ) : (
          <KatalogGrid items={items} storeName={STORE_NAME} />
        )}
      </main>

      {/* Customer-Only Clean Footer */}
      <footer className="border-t border-[#EAEAEA] bg-white">
        <div className="max-w-[1160px] mx-auto px-5 py-7 flex flex-wrap items-center justify-between gap-3 text-[0.75rem] text-[#666666]">
          <div>
            <strong className="text-[#222222]">{STORE_NAME}</strong> | {STORE_CITY}, Jawa Timur
          </div>
          <div>Jam pengambilan setiap hari: 07.00 - 21.00 WIB</div>
        </div>
      </footer>
    </div>
  );
}
