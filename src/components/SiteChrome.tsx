"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

const primaryLinks = [
  { href: "/", label: "Beranda" },
  { href: "/approval", label: "Persetujuan" },
  { href: "/promo", label: "Promo" },
  { href: "/audit", label: "Riwayat" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [livePromoCount, setLivePromoCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/summary", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as {
          summary?: { pending_count?: number; live_promo_count?: number };
        };
        if (!active) return;
        setPendingCount(json.summary?.pending_count ?? 0);
        setLivePromoCount(json.summary?.live_promo_count ?? 0);
      } catch {
        // silent fallback
      }
    })();
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("q") ?? "";
      setSearch(q);
    }
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("rutesegar:search", { detail: val }));
    }
  };

  const triggerHomeAction = (action: "product" | "stock") => {
    if (pathname === "/") {
      window.dispatchEvent(
        new Event(
          action === "product" ? "rutesegar:new-product" : "rutesegar:new-stock",
        ),
      );
      return;
    }
    router.push(`/?modal=${action}`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const q = search.trim();
    if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("rutesegar:search", { detail: q }));
      document.getElementById("stok-harian")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    router.push(q ? `/?q=${encodeURIComponent(q)}#stok-harian` : "/");
  };

  const navClass = (href: string) =>
    `relative inline-flex min-h-[var(--action-button-height)] items-center gap-1.5 rounded-sm px-3 py-2 text-[0.75rem] font-semibold uppercase tracking-[0.05em] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#CE9124] md:rounded-none md:px-0 md:py-3.5 ${
      pathname === href
        ? "bg-cream text-[#8A5300] md:bg-transparent md:text-[#E5A93B] md:after:content-[''] md:after:absolute md:after:inset-x-0 md:after:bottom-0 md:after:h-[2px] md:after:bg-[#E5A93B]"
        : "text-[#222222] hover:text-[#E5A93B]"
    }`;

  return (
    <>
      {/* Top Info Strip */}
      <div className="hidden bg-[#222222] text-[#F2F2F2] text-[0.72rem] md:block">
        <div className="max-w-[1160px] mx-auto px-5 min-h-[34px] py-1 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            Hemat stok harian &amp; kurangi makanan terbuang bersama RuteSegar
          </div>
          <div className="flex items-center gap-4">
            <Link href="/approval" className="text-[#E0E0E0] hover:text-[#E5A93B]">
              Persetujuan
            </Link>
            <Link href="/promo" className="text-[#E0E0E0] hover:text-[#E5A93B]">
              Promo Hari Ini
            </Link>
            <Link href="/audit" className="text-[#E0E0E0] hover:text-[#E5A93B]">
              Riwayat
            </Link>
          </div>
        </div>
      </div>

      {/* Two-Tier Header */}
      <header
        className="relative border-b border-[#EAEAEA] bg-white md:border-b-0"
        onKeyDown={(event) => {
          if (event.key === "Escape" && mobileMenuOpen && mobileMenuButton.current?.offsetWidth) {
            setMobileMenuOpen(false);
            mobileMenuButton.current.focus();
          }
        }}
      >
        <div className="max-w-[1160px] mx-auto grid min-h-14 grid-cols-[1fr_auto] items-center gap-4 px-3 md:min-h-[76px] md:grid-cols-[1fr_auto_1fr] md:px-5">
          <div className="hidden md:flex items-center gap-2 text-[0.78rem] text-[#666666]">
            <svg
              width="16"
              height="16"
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
            <span>Toko Roti Mentari, Malang</span>
          </div>

          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex flex-col items-center justify-self-start py-1 focus-visible:outline-2 focus-visible:outline-[#CE9124] md:justify-self-auto md:px-2"
            aria-label="RuteSegar Beranda"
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
            <span className="text-[1.55rem] font-bold tracking-[-0.03em] text-[#222222] leading-[1.1]">
              Rute<span className="text-[#E5A93B]">Segar</span>
            </span>
          </Link>

          <button
            ref={mobileMenuButton}
            type="button"
            aria-label={mobileMenuOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="site-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex size-[var(--action-button-height)] cursor-pointer items-center justify-center rounded-sm text-[#222222] hover:bg-cream focus-visible:outline-2 focus-visible:outline-[#CE9124] md:hidden"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d={mobileMenuOpen ? "m6 6 12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"} />
            </svg>
          </button>

          <div className="hidden md:flex items-center justify-end gap-3.5">
            <div className="hidden md:flex items-center gap-2 mr-1">
              <button
                type="button"
                onClick={() => triggerHomeAction("product")}
                className="bg-[#E5A93B] hover:bg-[#CE9124] text-white text-[0.7rem] font-semibold px-3 py-1.5 rounded-[2px] whitespace-nowrap cursor-pointer transition-colors focus:outline-none"
              >
                + Produk baru
              </button>
              <button
                type="button"
                onClick={() => triggerHomeAction("stock")}
                className="border border-[#D5D5D5] bg-white hover:border-[#222222] text-[#222222] text-[0.7rem] font-semibold px-3 py-1.5 rounded-[2px] whitespace-nowrap cursor-pointer transition-colors focus:outline-none"
              >
                Stok harian
              </button>
            </div>
            <Link
              href="/approval"
              className="relative inline-flex items-center p-1 text-[#222222] hover:text-[#E5A93B]"
              title="Menunggu Persetujuan"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
              {pendingCount > 0 && (
                <span className="absolute -top-[3px] -right-[7px] min-w-[16px] h-[16px] px-1 rounded-full bg-[#D91E26] text-white text-[0.62rem] font-bold inline-flex items-center justify-center tabular-nums">
                  {pendingCount}
                </span>
              )}
            </Link>
            <Link
              href="/promo"
              className="relative inline-flex items-center p-1 text-[#222222] hover:text-[#E5A93B]"
              title="Promo Sedang Tayang"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <span className="absolute -top-[3px] -right-[7px] min-w-[16px] h-[16px] px-1 rounded-full bg-[#E5A93B] text-white text-[0.62rem] font-bold inline-flex items-center justify-center tabular-nums">
                {livePromoCount}
              </span>
            </Link>
          </div>
        </div>

        <div
          id="site-navigation"
          className={`${mobileMenuOpen ? "block" : "hidden"} absolute inset-x-0 top-full z-20 border-b border-[#EAEAEA] bg-white shadow-md md:static md:block md:border-t md:shadow-none`}
        >
          <div className="max-w-[1160px] mx-auto flex min-h-[48px] flex-col justify-between gap-2 px-3 pt-2 pb-3 md:flex-row md:items-center md:gap-4 md:px-5 md:py-0">
            <nav
              className="flex flex-col md:flex-row md:items-center md:gap-[22px] md:overflow-x-auto"
              aria-label="Menu utama"
            >
              {primaryLinks.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className={navClass(href)}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {label}
                  {href === "/approval" && pendingCount > 0 && (
                    <span className="bg-[#D91E26] text-white text-[0.56rem] font-bold px-1.5 py-[1px] leading-[1.3] tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                  {href === "/promo" && (
                    <span className="bg-[#E5A93B] text-[#222222] text-[0.56rem] font-bold px-1.5 py-[1px] leading-[1.3] tabular-nums md:hidden">
                      {livePromoCount}
                    </span>
                  )}
                </Link>
              ))}
            </nav>

            <form
              onSubmit={handleSubmit}
              className="flex items-center border border-[#D5D5D5] h-[34px] w-full md:w-auto md:min-w-[230px] bg-white"
              role="search"
            >
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Cari produk..."
                aria-label="Cari produk"
                className="flex-1 min-w-0 px-2.5 text-[0.75rem] text-[#333333] bg-transparent outline-none"
              />
              <button
                type="submit"
                className="h-full px-2.5 text-[#666666] hover:text-[#222222] inline-flex items-center cursor-pointer focus:outline-none"
                aria-label="Cari"
              >
                <svg
                  width="15"
                  height="15"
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
              </button>
            </form>
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  const pathname = usePathname();
  const router = useRouter();

  const triggerHomeAction = (action: "product" | "stock") => {
    if (pathname === "/") {
      window.dispatchEvent(
        new Event(
          action === "product" ? "rutesegar:new-product" : "rutesegar:new-stock",
        ),
      );
      return;
    }
    router.push(`/?modal=${action}`);
  };

  return (
    <footer className="mt-10 border-t border-[#EAEAEA] bg-white">
      <div className="max-w-[1160px] mx-auto px-5 pt-10 pb-8 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-[1.5fr_1fr_1.15fr_1fr_1fr] gap-x-6 gap-y-8">
        <div className="col-span-2 md:col-span-4 lg:col-span-1 pb-2 lg:pb-0 border-b border-[#EAEAEA] lg:border-b-0">
          <Link
            href="/"
            aria-label="RuteSegar, beranda"
            className="inline-block text-[1.3rem] font-bold tracking-[-0.03em] text-[#222222] mb-2"
          >
            Rute<span className="text-[#E5A93B]">Segar</span>
          </Link>
          <p className="m-0 text-[0.75rem] text-[#666666] max-w-[360px] lg:max-w-[240px] leading-relaxed">
            Membantu toko roti menjual stok segar harian dengan cepat sambil tetap menjaga modal usaha.
          </p>
        </div>

        <div>
          <h4 className="m-0 mb-3 text-[0.8rem] font-semibold text-[#222222]">
            Menu
          </h4>
          <Link href="/" className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124]">
            Beranda
          </Link>
          <Link href="/approval" className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124]">
            Persetujuan Promo
          </Link>
          <Link href="/promo" className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124]">
            Promo Hari Ini
          </Link>
          <Link href="/audit" className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124]">
            Riwayat Aktivitas
          </Link>
        </div>

        <div>
          <h4 className="m-0 mb-3 text-[0.8rem] font-semibold text-[#222222]">
            Tentang Toko
          </h4>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Jam ambil s.d. 21.00 WIB
          </span>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Dipanggang segar harian
          </span>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Harga hemat transparan
          </span>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Kurangi roti terbuang
          </span>
        </div>

        <div>
          <h4 className="m-0 mb-3 text-[0.8rem] font-semibold text-[#222222]">
            Akses Cepat
          </h4>
          <button
            type="button"
            onClick={() => triggerHomeAction("product")}
            className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124] text-left cursor-pointer focus:outline-none"
          >
            Produk Baru
          </button>
          <button
            type="button"
            onClick={() => triggerHomeAction("stock")}
            className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124] text-left cursor-pointer focus:outline-none"
          >
            Stok Harian
          </button>
          <a
            href="/api/batches/template"
            download="Template_Stok_RuteSegar.xlsx"
            className="block mb-[7px] text-[0.74rem] text-[#666666] hover:text-[#CE9124]"
          >
            Unduh Template Excel
          </a>
        </div>

        <div>
          <h4 className="m-0 mb-3 text-[0.8rem] font-semibold text-[#222222]">
            Bantuan
          </h4>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Toko Roti Mentari
          </span>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Malang, Jawa Timur
          </span>
          <span className="block mb-[7px] text-[0.74rem] text-[#666666]">
            Setiap hari 07.00 - 21.00
          </span>
        </div>
      </div>

      <div className="border-t border-[#EAEAEA]">
        <div className="max-w-[1160px] mx-auto px-5 min-h-[46px] py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[0.72rem] text-[#888888]">
          <span>RuteSegar | Pengelolaan Stok &amp; Promo Toko Roti</span>
          <span>Hak cipta dilindungi</span>
        </div>
      </div>
    </footer>
  );
}

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-cream text-ink">
      <SiteHeader />
      <div className="flex-1">{children}</div>
      <SiteFooter />
    </div>
  );
}
