import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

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
    <html lang="id" className={poppins.variable}>
      <body className="min-h-screen antialiased bg-cream text-ink font-sans">
        {children}
      </body>
    </html>
  );
}
