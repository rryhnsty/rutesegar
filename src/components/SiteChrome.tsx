"use client";

import Image from "next/image";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="store-ribbon">Toko Roti Mentari · Malang</div>
      <div className="site-masthead">
        <span className="store-location">Toko Roti Mentari, Malang</span>
        <a href="/" className="brand" aria-label="RuteSegar, beranda">
          <Image
            src="/images/logo-rutesegar.svg"
            alt="RuteSegar"
            width={148}
            height={42}
            priority
          />
        </a>
        <div className="header-actions">
          <button
            className="button button-primary"
            type="button"
            onClick={() =>
              window.dispatchEvent(new Event("rutesegar:new-product"))
            }
          >
            + Produk Baru
          </button>
          <button
            className="button button-light"
            type="button"
            onClick={() =>
              window.dispatchEvent(new Event("rutesegar:new-stock"))
            }
          >
            Stok Harian
          </button>
        </div>
      </div>
      <nav aria-label="Navigasi utama">
        <a href="/" className="nav-link is-active" aria-current="page">
          Beranda
        </a>
        <a href="/approval" className="nav-link">
          Persetujuan
        </a>
        <span className="nav-link is-disabled" aria-disabled="true">
          Promo
        </span>
        <span className="nav-link is-disabled" aria-disabled="true">
          Riwayat
        </span>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a href="/" aria-label="RuteSegar, beranda">
        <Image
          src="/images/logo-rutesegar.svg"
          alt="RuteSegar"
          width={112}
          height={32}
        />
      </a>
      <nav aria-label="Tautan kaki halaman">
        <a href="/approval">Persetujuan</a>
        <a href="#stok-harian">Daftar stok</a>
      </nav>
      <span>Toko Roti Mentari · Malang, Indonesia</span>
    </footer>
  );
}

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
