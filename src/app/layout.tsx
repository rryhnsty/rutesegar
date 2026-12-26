import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RuteSegar — Pemantau Stok & Kedaluwarsa Bakery",
  description:
    "Fondasi aplikasi web RuteSegar untuk memantau stok produk roti dan status risiko kedaluwarsa.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased bg-[#FBF6EE] text-[#2E1E14]">
        {children}
      </body>
    </html>
  );
}
