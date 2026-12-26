# RuteSegar

**Agen AI Penyelamatan Stok & Flash Sale Cerdas untuk UMKM Kuliner / Toko Roti**

RuteSegar membantu pemilik toko roti memantau stok harian yang mendekati kedaluwarsa, menghitung skor risiko dan batas diskon aman secara deterministik, serta mencegah pangan terbuang (*food waste*) dan kerugian modal (HPP).

> **Status Proyek:** Tahap **Fondasi** (Tech League 2026 — Software Development). Fitur lanjutan ditandai sebagai *(direncanakan)*.

---

## 1. Project Header & Latar Belakang

UMKM toko roti memproduksi barang segar berumur simpan pendek setiap hari. Tanpa pemantauan sisa jam kedaluwarsa dan perhitungan diskon yang terukur, stok berisiko terbuang atau dijual rugi di bawah Harga Pokok Produksi (HPP). RuteSegar memisahkan perhitungan finansial deterministik di backend dari layer bahasa AI, dengan kendali persetujuan manusia (*Human-in-the-Loop*).

---

## 2. Key Features

### Tersedia pada Tahap Fondasi
- **Skema Basis Data Relasional & RLS (`supabase/schema.sql`)**: 6 tabel inti dengan constraint nilai non-negatif dan *Row Level Security* aktif pada seluruh tabel (akses khusus server).
- **Rumus Deterministik & Pengujian (`src/lib/formulas.ts`)**: Fungsi murni untuk menghitung `RiskScore`, `BreakEvenDiscount`, `SuggestedDiscount`, `PromoPrice`, `IsBelowHPP`, dan klasifikasi status (`Aman`, `Waspada`, `Kritis`, `Kedaluwarsa`) yang diuji dengan Vitest.
- **Data Contoh Relatif (`scripts/seed.ts`)**: Seeder otomatis untuk 10 produk roti sintetis dengan waktu kedaluwarsa relatif terhadap saat `npm run seed` dijalankan.
- **Endpoint Stok Batch (`GET /api/batches`)**: Mengambil data batch beserta info produk, sisa jam, dan status risiko yang dihitung saat dibaca.
- **Dasbor Stok Awal (`/`)**: Tabel stok responsif bertema *Roti Hangat* berbahasa Indonesia dengan status memuat, kosong, dan error.

### Fitur Tahap Lanjutan *(direncanakan)*
- Integrasi Agen AI Gemini (`GEMINI_MODEL`) dengan *function calling* & fallback deterministik *(direncanakan)*.
- Halaman Persetujuan Pemilik / *Approval Gate* (Setujui & Tayang, Ubah Diskon, Alihkan ke Donasi, Tolak) *(direncanakan)*.
- Katalog Flash Sale Publik (`/promo`) *(direncanakan)*.
- Riwayat Keputusan & Audit Log (`/audit`) *(direncanakan)*.
- Impor CSV stok massal & grafik dampak pemulihan modal *(direncanakan)*.

---

## 3. Tech Stack & Daftar Library

| Kategori | Teknologi |
| :--- | :--- |
| Framework Web & API | Next.js (App Router, Route Handlers) |
| Antarmuka | React + Tailwind CSS |
| Bahasa | TypeScript (`strict: true`) |
| Basis Data | Supabase (PostgreSQL) |
| Pengujian | Vitest |
| Target Deploy | Vercel *(direncanakan)* |

### Versi & Lisensi Library Terpasang

| Paket | Versi | Lisensi | Peran |
| :--- | :--- | :--- | :--- |
| `next` | `16.5.3` | MIT | Framework full-stack React & API Route Handlers |
| `react` | `19.3.1` | MIT | Pustaka komponen antarmuka |
| `react-dom` | `19.3.1` | MIT | Renderer DOM untuk React |
| `@supabase/supabase-js` | `2.121.0` | MIT | Klien PostgreSQL/Supabase khusus server |
| `tailwindcss` | `4.3.5` | MIT | Utilitas styling tema Roti Hangat |
| `@tailwindcss/postcss` | `4.3.5` | MIT | Plugin PostCSS Tailwind CSS v4 |
| `typescript` | `5.9.3` | Apache-2.0 | Pemeriksaan tipe statis (`strict`) |
| `vitest` | `4.1.12` | MIT | Pengujian unit rumus deterministik |
| `@types/node` | `24.19.5` | MIT | Definisi tipe Node.js |
| `@types/react` | `19.3.4` | MIT | Definisi tipe React |
| `@types/react-dom` | `19.3.0` | MIT | Definisi tipe React DOM |

---

## 4. System Prerequisites

- **Node.js** versi 22.18+ / 24.x (mendukung eksekusi TypeScript langsung untuk `scripts/seed.ts`)
- **npm** versi 10+ / 11+
- Akun & proyek **Supabase** (PostgreSQL)
- Akun **Vercel** untuk deployment produksi *(direncanakan)*

---

## 5. Environment Variables

Salin `.env.example` menjadi `.env.local` (jangan pernah commit `.env.local` ke Git). Seluruh variabel bersifat khusus server dan tidak memakai awalan `NEXT_PUBLIC_`.

| Variabel | Status | Keterangan |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Wajib (Fondasi) | URL proyek Supabase Anda (`https://<project-ref>.supabase.co`) |
| `SUPABASE_SECRET_KEY` | Wajib (Fondasi) | Secret key / service role key Supabase untuk akses server |
| `GEMINI_API_KEY` | Kosong *(direncanakan)* | Kunci API Gemini untuk tahap integrasi agen AI |
| `GEMINI_MODEL` | Kosong *(direncanakan)* | Nama model Gemini yang akan dibaca di tahap berikutnya |

---

## 6. Getting Started

1. **Pasang dependensi**
   ```bash
   npm install
   ```

2. **Siapkan skema basis data Supabase**
   - Buat proyek baru di [Supabase](https://supabase.com/).
   - Buka **SQL Editor** di dashboard Supabase, lalu jalankan seluruh isi berkas `supabase/schema.sql`.

3. **Konfigurasi variabel lingkungan**
   ```bash
   cp .env.example .env.local
   ```
   Isi `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` di `.env.local` dengan kredensial proyek Supabase Anda.

4. **Isi data contoh (seed)**
   ```bash
   npm run seed
   ```

5. **Jalankan pengujian & verifikasi build**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

6. **Jalankan server pengembangan lokal**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

---

## 7. Usage Example

### Mengecek Endpoint `GET /api/batches`

```bash
curl http://localhost:3000/api/batches
```

Contoh struktur respons JSON:

```json
{
  "batches": [
    {
      "id": "uuid-batch",
      "product_id": "uuid-product",
      "qty_remaining": 8,
      "expiry_at": "2026-12-27T00:00:00.000Z",
      "product": {
        "id": "uuid-product",
        "sku_name": "Kue Lapis Legit",
        "category": "Kue Tradisional",
        "hpp_price": 15000,
        "normal_price": 25000
      },
      "sisa_jam": 8,
      "status": "Kritis"
    }
  ],
  "generated_at": "2026-12-26T16:00:00.000Z"
}
```

### Memantau Stok di Halaman `/`

Buka `http://localhost:3000` untuk melihat tabel stok roti beserta label status (`Aman`, `Waspada`, `Kritis`, `Kedaluwarsa`) yang dihitung langsung dari `expiry_at`.

---

## 8. Demo Credentials

- **Akses Lokal:** Tidak memerlukan login (aplikasi dirancang untuk satu pengguna utama pemilik toko roti pada tahap fondasi).
- **Live Demo URL:** *(direncanakan — akan ditambahkan setelah deployment ke Vercel pada tahap berikutnya).*

---

## 9. License & Acknowledgments

- **Kompetisi:** Tech League 2026 — GDGoC IPB University (Cabang Software Development).
- **Deklarasi AI:** Integrasi Gemini API belum diaktifkan pada tahap fondasi; nantinya akan digunakan hanya untuk penyusunan copywriting/rekomendasi paket pada tahap berikutnya, sementara seluruh perhitungan finansial tetap deterministik di backend.
- **Lisensi Proyek:** Dikembangkan untuk kebutuhan lomba Tech League 2026. Setiap pustaka pihak ketiga tunduk pada lisensi masing-masing sebagaimana tercantum pada tabel di bagian 3.
