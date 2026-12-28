"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

export function SiteHeader() {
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

  const navItems = [
    { href: "/", label: "Beranda", enabled: true },
    { href: "/approval", label: "Persetujuan", enabled: true },
    { href: "/promo", label: "Promo", enabled: true },
    { href: "/audit", label: "Riwayat", enabled: true },
  ] as const;

  return (
    <header className="border-b border-border-warm bg-cream">
      <div className="bg-ink text-cream text-xs">
        <div className="mx-auto font-bold max-w-6xl px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-wheat/85">
          <span>Toko Roti Mentari · Malang</span>
          <span className="hidden sm:inline text-wheat/85">
            RuteSegar · Penyelamatan Stok Harian
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <span className="hidden font-bold sm:block text-xs text-ink-muted">
          Malang, Indonesia
        </span>

        <Link
          href="/"
          className="justify-self-center inline-flex items-center"
          aria-label="RuteSegar, beranda"
        >
          <Image
            src="/images/logo-rutesegar.svg"
            alt="RuteSegar"
            width={148}
            height={42}
            priority
          />
        </Link>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button
            variant="primary"
            className="w-full sm:w-[136px]"
            onClick={() => triggerHomeAction("product")}
          >
            + Produk Baru
          </Button>
          <Button
            variant="outline"
            className="w-full sm:w-[136px]"
            onClick={() => triggerHomeAction("stock")}
          >
            Stok Harian
          </Button>
        </div>
      </div>

      <nav
        aria-label="Navigasi utama"
        className="mx-auto max-w-6xl px-4 sm:px-6 flex items-center gap-6 overflow-x-auto border-t border-border-warm/60"
      >
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          if (!item.enabled) {
            return (
              <span
                key={item.href}
                aria-disabled="true"
                title="Tersedia pada Modul 4"
                className="py-3 text-sm font-medium text-ink-muted/50 whitespace-nowrap cursor-default"
              >
                {item.label}
              </span>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                isActive
                  ? "border-accent text-accent-hover"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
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
    <footer className="mt-12 border-t border-border-warm bg-cream text-ink">
      

      

      {/* Kolom utama footer */}
      <div className="bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
          <div className="space-y-3">
            <Link href="/" aria-label="RuteSegar, beranda" className="inline-flex">
              <Image
                src="/images/logo-rutesegar.svg"
                alt="RuteSegar"
                width={126}
                height={36}
              />
            </Link>
            <p className="max-w-xs text-xs leading-relaxed text-ink-muted">
              Membantu toko roti menjual stok segar harian dengan cepat sambil
              tetap menjaga modal usaha.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-ink">Menu</h3>
            <ul className="space-y-2 text-xs text-ink-muted">
              <li>
                <Link href="/" className="hover:text-accent-hover transition-colors">
                  Beranda
                </Link>
              </li>
              <li>
                <Link
                  href="/approval"
                  className="hover:text-accent-hover transition-colors"
                >
                  Persetujuan Promo
                </Link>
              </li>
              <li>
                <Link
                  href="/promo"
                  className="hover:text-accent-hover transition-colors"
                >
                  Promo Hari Ini
                </Link>
              </li>
              <li>
                <Link
                  href="/audit"
                  className="hover:text-accent-hover transition-colors"
                >
                  Riwayat Aktivitas
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-ink">Tentang Toko</h3>
            <ul className="space-y-2 text-xs text-ink-muted">
              <li>Jam ambil s.d. 21.00 WIB</li>
              <li>Dipanggang segar harian</li>
              <li>Harga hemat transparan</li>
              <li>Kurangi roti terbuang</li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-ink">Akses Cepat</h3>
            <ul className="space-y-2 text-xs text-ink-muted">
              <li>
                <button
                  type="button"
                  onClick={() => triggerHomeAction("product")}
                  className="hover:text-accent-hover transition-colors cursor-pointer"
                >
                  + Produk Baru
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => triggerHomeAction("stock")}
                  className="hover:text-accent-hover transition-colors cursor-pointer"
                >
                  Stok Harian
                </button>
              </li>
              <li>
                <a
                  href="/api/batches/template"
                  className="hover:text-accent-hover transition-colors"
                >
                  Unduh Contoh File
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-ink">Bantuan</h3>
            <ul className="space-y-2 text-xs text-ink-muted">
              <li>Toko Roti Mentari</li>
              <li>Malang, Jawa Timur</li>
              <li>Setiap hari 07.00 - 21.00</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Baris hak cipta */}
      <div className="border-t border-border-warm bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-ink-muted">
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
