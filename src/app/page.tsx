import { BatchStockTable } from "@/components/BatchStockTable";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FBF6EE] text-[#2E1E14]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <header className="rounded-2xl border border-[#9C5221]/25 bg-[#F7E8D0] px-6 py-5 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-block rounded-full bg-[#D98E32]/25 px-3 py-0.5 text-xs font-semibold text-[#9C5221]">
                Fondasi Inventori Bakery
              </span>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#2E1E14] sm:text-3xl">
                RuteSegar — Pantau Stok Harian
              </h1>
              <p className="mt-1 text-sm text-[#2E1E14]/80">
                Memantau batch produk roti dan tingkat risiko kedaluwarsa secara
                real-time untuk mencegah pangan terbuang.
              </p>
            </div>
          </div>
        </header>

        <BatchStockTable />
      </div>
    </main>
  );
}
