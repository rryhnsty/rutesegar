# RuteSegar

**Agen AI Penyelamatan Stok & Flash Sale Cerdas untuk UMKM Kuliner / Toko Roti**

RuteSegar membantu pemilik toko roti memantau stok harian yang mendekati kedaluwarsa, menghitung skor risiko dan batas diskon aman secara deterministik, menyusun usulan promo satuan maupun Paket Hemat dengan kendali persetujuan manusia (*Human-in-the-Loop*), serta menampilkan katalog promo publik untuk pelanggan tanpa login.

> **Status Proyek:** Seluruh modul utama (Fondasi serta Modul 1 sampai 4) sudah berjalan di lokal. Deployment publik ke Vercel ditandai sebagai *(direncanakan)*.

---

## 1. Project Header & Latar Belakang

UMKM toko roti memproduksi barang segar berumur simpan pendek setiap hari. Tanpa pemantauan sisa jam kedaluwarsa dan perhitungan diskon yang terukur, stok berisiko terbuang atau dijual rugi di bawah Harga Pokok Produksi (HPP). RuteSegar memisahkan perhitungan finansial deterministik di backend dari layer bahasa AI, sehingga keputusan penayangan promo selalu berada di tangan pemilik toko.

---

## 2. Key Features

### Sudah Tersedia
- **Beranda & Manajemen Stok (`/`)**:
  - 3 kartu ringkasan stok (produk dipantau, perlu perhatian `<= 48 jam`, segera ditangani `< 24 jam`).
  - Etalase foto produk beserta status risiko batch terdekat dan tombol hapus produk (dengan `ConfirmDialog`).
  - Tabel stok responsif dengan pencarian, filter status (`Aman`, `Waspada`, `Kritis`, `Kedaluwarsa`), paginasi 10 produk per halaman, modal **+ Produk Baru** (kategori kustom dan upload foto), modal **Stok Harian** (input massal dan upload Excel `.xlsx`), serta modal **Edit stok**.
  - Pratinjau jumlah baris file Excel melalui konfirmasi sebelum data disimpan ke basis data.
- **Persetujuan Promo / Approval Gate (`/approval`)**:
  - Analisis stok otomatis melalui pipeline agen AI (`POST /api/agent/analyze`) menggunakan Gemini API (dibaca dari `GEMINI_MODEL`) dengan fallback template deterministik.
  - Usulan diskon satuan dan **Paket Hemat 2 produk**, lengkap dengan slider diskon real-time, perbandingan HPP vs harga promo, peringatan rugi di bawah HPP, dan draf pesan WhatsApp siap edit/salin.
  - Kendali tombol aksi kontekstual:
    - **Menunggu Persetujuan**: *Setujui & tayangkan*, *Sesuaikan harga aman*, *Alihkan ke donasi*, dan *Tolak*.
    - **Sedang Tayang**: keterangan tayang dan tombol *Tarik dari promo*.
    - **Ditolak**: tombol *Rancang ulang & ajukan kembali* (menghitung ulang harga aman dan mengembalikan usulan ke status menunggu).
    - **Dialihkan ke Donasi / Selesai**: keterangan status akhir tanpa tombol aksi.
  - Seluruh aksi penting menggunakan komponen bersama `ConfirmDialog` (mendukung `Esc`, fokus awal di `Batal`, warna bahaya `#9B2C2C`, dan peringatan nominal rugi jika di bawah HPP).
- **Promo Aktif Pemilik (`/promo`)**:
  - Menampilkan daftar promo yang sedang tayang dari `GET /api/flash-sales`.
  - Tombol **Lihat tampilan pelanggan** (`/katalog`), **Salin tautan katalog**, **Salin pesan WA** (notifikasi `Tersalin`), dan **Tarik promo** dengan `ConfirmDialog`.
- **Katalog Publik Pelanggan (`/katalog`)**:
  - Halaman murni pelanggan tanpa login dan tanpa menu pemilik maupun tombol salin WA.
  - Disaring di server (`getPublicCatalogItems`): promo yang lewat masa aktif, stok habis, ditarik, atau batch kedaluwarsa otomatis disembunyikan.
  - Data yang dikirim ke pelanggan tidak memuat HPP, untung/rugi, pesan internal, atau log.
- **Riwayat & Laporan (`/audit`)**:
  - 4 kartu ringkasan operasional dan 3 kartu untung/rugi berlabel **Perkiraan**.
  - 2 grafik SVG murni tanpa library grafik tambahan: *HPP vs Hasil Promo* dan *Jumlah Keputusan per Status*.
  - Tabel log aktivitas dengan pencarian, filter periode (`Semua`, `Hari ini`, `7 hari`, `30 hari`), filter status keputusan, paginasi, dan tombol **Unduh laporan Excel** (`/api/report/xlsx`).
- **Impor & Ekspor Excel (`.xlsx`)**:
  - Template impor stok (`/api/batches/template`), impor massal dengan mode pratinjau (`/api/batches/import-xlsx`), dan laporan harian 3 tab berumus otomatis (`/api/report/xlsx`).
- **Skema Basis Data & Rumus Deterministik**:
  - 6 tabel PostgreSQL di `supabase/schema.sql` dengan constraint non-negatif dan *Row Level Security (RLS)* aktif pada seluruh tabel (akses khusus server).
  - Fungsi murni di `src/lib/formulas.ts` yang diuji dengan Vitest (`7/7` tes lulus).

### Direncanakan
- Deployment produksi live ke Vercel *(direncanakan)*.

---

## 3. Tech Stack & Daftar Library

| Kategori | Teknologi |
| :--- | :--- |
| Framework Web & API | Next.js (App Router, Route Handlers) |
| Antarmuka | React + Tailwind CSS v4 |
| Bahasa | TypeScript (`strict: true`) |
| Basis Data & Storage | Supabase (PostgreSQL, RLS, Storage foto produk) |
| AI Copywriting | Gemini API (`GEMINI_MODEL`) + fallback template deterministik |
| Excel (.xlsx) | ExcelJS |
| Pengujian | Vitest |
| Target Deploy | Vercel *(direncanakan)* |

### Versi & Lisensi Library Terpasang

| Paket | Versi | Lisensi | Peran |
| :--- | :--- | :--- | :--- |
| `next` | `16.5.3` | MIT | Framework full-stack React & API Route Handlers |
| `react` | `19.3.1` | MIT | Pustaka komponen antarmuka |
| `react-dom` | `19.3.1` | MIT | Renderer DOM untuk React |
| `@supabase/supabase-js` | `2.121.0` | MIT | Klien PostgreSQL & Storage Supabase khusus server |
| `exceljs` | `4.4.0` | MIT | Template impor, pembacaan, dan ekspor laporan `.xlsx` |
| `tailwindcss` | `4.3.5` | MIT | Utilitas styling dan token warna antarmuka |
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
- Akun dan proyek **Supabase** (PostgreSQL + Storage)
- Kunci **Gemini API** (opsional; bila kosong, aplikasi otomatis memakai fallback template deterministik)
- Akun **Vercel** untuk deployment produksi *(direncanakan)*

---

## 5. Environment Variables

Salin `.env.example` menjadi `.env.local` (jangan pernah commit `.env.local` ke Git). Seluruh variabel bersifat khusus server dan tidak memakai awalan `NEXT_PUBLIC_`.

| Variabel | Status | Keterangan |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Wajib | Project URL Supabase (`https://<project-ref>.supabase.co`, tanpa `/rest/v1/`) |
| `SUPABASE_SECRET_KEY` | Wajib | Secret key (`sb_secret_...` atau `service_role`) untuk akses server |
| `GEMINI_API_KEY` | Opsional | Kunci API Gemini untuk penyusunan teks promo dan rekomendasi |
| `GEMINI_MODEL` | Opsional | Nama model Gemini (misalnya `gemini-3.1-flash-lite`) |

---

## 6. Getting Started

1. **Pasang dependensi**
   ```bash
   npm install
   ```

2. **Siapkan skema basis data Supabase**
   - Buat proyek baru di [Supabase](https://supabase.com/).
   - Buka **SQL Editor**, jalankan seluruh isi berkas `supabase/schema.sql`.
   - Jika memakai fitur upload foto produk, pastikan bucket publik `product-images` tersedia di **Storage**.

3. **Konfigurasi variabel lingkungan**
   ```bash
   cp .env.example .env.local
   ```
   Isi `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` (serta `GEMINI_API_KEY` dan `GEMINI_MODEL` jika ingin mengaktifkan Gemini API).

4. **Isi data contoh (seed)**
   ```bash
   npm run seed
   ```

5. **Jalankan pengujian, cek tipe, dan build**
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

### Alur Halaman Aplikasi

| Halaman | Peran | Fungsi Utama |
| :--- | :--- | :--- |
| `/` | Pemilik | Ringkasan stok, etalase foto, tabel stok (10/halaman), CRUD produk & batch, impor Excel |
| `/approval` | Pemilik | Analisis agen AI, slider diskon, draf WA, persetujuan, donasi, tolak, dan rancang ulang |
| `/promo` | Pemilik | Daftar promo tayang, salin tautan katalog, salin pesan WA, tarik promo |
| `/katalog` | Pelanggan | Katalog promo publik tanpa login dan tanpa data HPP/log |
| `/audit` | Pemilik | Ringkasan operasional, kartu perkiraan untung/rugi, 2 grafik SVG, log, ekspor `.xlsx` |

### Daftar Endpoint API

| Method | Endpoint | Fungsi |
| :--- | :--- | :--- |
| `GET` / `POST` | `/api/batches` | Daftar batch beserta sisa jam & status, atau tambah stok batch |
| `PATCH` / `DELETE` | `/api/batches/:id` | Ubah jumlah/sisa jam batch atau hapus batch |
| `GET` | `/api/batches/template` | Unduh template impor Excel `.xlsx` |
| `POST` | `/api/batches/import-xlsx` | Pratinjau (`?preview=1`) dan impor massal stok dari Excel `.xlsx` |
| `GET` / `POST` | `/api/products` | Daftar produk unik atau tambah produk baru (+ upload foto) |
| `DELETE` | `/api/products/:id` | Hapus produk beserta batch yang belum terhubung promo |
| `POST` | `/api/agent/analyze` | Jalankan analisis agen AI + pembuatan usulan promo |
| `GET` | `/api/proposals` | Daftar seluruh usulan promo beserta status tayang |
| `POST` | `/api/proposals/:id/decide` | Simpan keputusan pemilik (`approve`, `donate`, `reject`) |
| `POST` | `/api/proposals/:id/replan` | Hitung ulang harga aman & ajukan kembali usulan yang ditolak |
| `POST` | `/api/proposals/:id/unpublish` | Tarik promo aktif dari katalog pelanggan |
| `GET` | `/api/flash-sales` | Daftar promo aktif yang sudah disaring dari stok habis/kedaluwarsa |
| `GET` | `/api/summary` | Ringkasan stok, promo, metrik untung/rugi, dan log |
| `GET` | `/api/audit-logs` | Daftar riwayat keputusan dan pemanggilan alat |
| `GET` | `/api/report/xlsx` | Unduh laporan harian Excel `.xlsx` (filter `?period=today\|7d\|30d\|all`) |

### Contoh Cek Endpoint `GET /api/batches`

```bash
curl http://localhost:3000/api/batches
```

---

## 8. Demo Credentials

- **Akses Lokal:** Tidak memerlukan login. Aplikasi dirancang untuk satu pengguna utama pemilik toko roti (`Toko Roti Mentari, Malang`), sementara `/katalog` terbuka untuk pelanggan tanpa login.
- **Live Demo URL:** *(direncanakan, akan ditambahkan setelah deployment ke Vercel).*

---

## 9. License & Acknowledgments

- **Kompetisi:** Tech League 2026, GDGoC IPB University (Cabang Software Development).
- **Tim Pengembang:**
  - Zaki Arif Efendi (Kapten)
  - Ariq Dwi Anugrah
  - Muhammad Reyhan Setya
  - Razan Fauzan Himawan
- **Deklarasi Penggunaan AI:** Aplikasi mendukung integrasi **Gemini API** (nama model dibaca dari `GEMINI_MODEL`) khusus untuk menyusun judul, rekomendasi paket, dan draf pesan promo. Seluruh perhitungan uang, HPP, skor risiko, dan batas diskon aman dijalankan secara deterministik di kode backend (`src/lib/formulas.ts`).
- **Lisensi Proyek:** Dikembangkan untuk kebutuhan lomba Tech League 2026. Setiap pustaka pihak ketiga tunduk pada lisensi masing-masing pada tabel bagian 3.
