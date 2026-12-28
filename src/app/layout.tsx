import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RuteSegar | Pemantau Stok & Kedaluwarsa Bakery",
  description:
    "Aplikasi web RuteSegar untuk memantau stok produk roti, status risiko kedaluwarsa, dan persetujuan promo.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased bg-cream text-ink">
        {children}
      </body>
    </html>
  );
}
