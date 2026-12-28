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
  return (
    <footer className="border-t border-border-warm bg-wheat/55 mt-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-ink-muted">
        <Link href="/" aria-label="RuteSegar, beranda">
          <Image
            src="/images/logo-rutesegar.svg"
            alt="RuteSegar"
            width={112}
            height={32}
          />
        </Link>
        <nav aria-label="Tautan kaki halaman" className="flex flex-wrap gap-5">
          <Link href="/" className="hover:text-accent-hover font-medium">
            Beranda
          </Link>
          <Link href="/approval" className="hover:text-accent-hover font-medium">
            Persetujuan
          </Link>
          <Link href="/promo" className="hover:text-accent-hover font-medium">
            Promo
          </Link>
          <Link href="/audit" className="hover:text-accent-hover font-medium">
            Riwayat
          </Link>
        </nav>
        <span>Toko Roti Mentari · Malang, Indonesia</span>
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
